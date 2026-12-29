"use strict";

// Classic Sine scripts attach to `window` when it exists, otherwise to the
// global object. Integration tests deliberately keep `globalThis.window`
// undefined and pass fake windows explicitly so the bootstrap script does not
// auto-initialise on require.
if (!globalThis.ZenProfile) globalThis.ZenProfile = {};

const paths = require("../../src/core/paths.uc.js");
const validation = require("../../src/core/validation.uc.js");
const settingsStore = require("../../src/core/settings-store.uc.js");
const appConfig = require("../../src/core/app-config.uc.js");
const theme = require("../../src/core/theme.uc.js");
const launchArgs = require("../../src/core/launch-args.uc.js");
const profileModel = require("../../src/core/profile-model.uc.js");
const profilesIni = require("../../src/core/profiles-ini.uc.js");

const settingsService = require("../../src/services/settings.uc.js");
const profilesService = require("../../src/services/profiles-service.uc.js");
const filePickerService = require("../../src/services/file-picker.uc.js");
const avatarsService = require("../../src/services/avatars.uc.js");
const launcherService = require("../../src/services/launcher.uc.js");

const { createFakePlatform } = require("./fake-platform.js");

const coreModules = {
  paths,
  validation,
  settingsStore,
  appConfig,
  theme,
  launchArgs,
  profileModel,
  profilesIni,
};

function attachEventMethods(target) {
  target._listeners = [];

  target.addEventListener = function (type, fn, options) {
    if (typeof fn !== "function") return;
    const capture = typeof options === "boolean" ? options : Boolean(options && options.capture);
    const once = Boolean(options && options.once);
    target._listeners.push({ type, fn, capture, once });
  };

  target.removeEventListener = function (type, fn, options) {
    const capture = typeof options === "boolean" ? options : Boolean(options && options.capture);
    target._listeners = target._listeners.filter(
      (entry) => !(entry.type === type && entry.fn === fn && entry.capture === capture)
    );
  };

  target.dispatchEvent = function (event) {
    if (!event || !event.type) return false;
    if (event.target === undefined) event.target = target;
    if (typeof event.preventDefault !== "function") {
      event.preventDefault = function () {
        event.defaultPrevented = true;
      };
    }
    if (typeof event.stopPropagation !== "function") {
      event.stopPropagation = function () {
        event.propagationStopped = true;
      };
    }
    const matching = target._listeners
      .filter((entry) => entry.type === event.type)
      .sort((a, b) => Number(b.capture) - Number(a.capture));
    for (const entry of matching.slice()) {
      if (entry.once) {
        target._listeners = target._listeners.filter((item) => item !== entry);
      }
      entry.fn.call(target, event);
    }
    return !event.defaultPrevented;
  };

  target.listenerCount = function (type, capture) {
    return target._listeners.filter((entry) => {
      if (entry.type !== type) return false;
      if (capture === undefined) return true;
      return entry.capture === Boolean(capture);
    }).length;
  };

  return target;
}

function createFakeElement(tag, doc) {
  const el = attachEventMethods({
    tagName: String(tag || "div").toUpperCase(),
    id: "",
    className: "",
    textContent: "",
    hidden: false,
    style: {},
    dataset: {},
    attributes: {},
    children: [],
    parentNode: null,
    isConnected: false,
    ownerDocument: doc || null,
    focusCalls: 0,
    selectCalls: 0,
  });

  el.childNodes = el.children;
  el.classList = {
    add(...names) {
      const current = new Set(el.className.split(/\s+/).filter(Boolean));
      for (const name of names) current.add(name);
      el.className = Array.from(current).join(" ");
    },
    remove(...names) {
      const current = new Set(el.className.split(/\s+/).filter(Boolean));
      for (const name of names) current.delete(name);
      el.className = Array.from(current).join(" ");
    },
    contains(name) {
      return el.className.split(/\s+/).filter(Boolean).includes(name);
    },
    toggle(name, force) {
      const has = el.classList.contains(name);
      const shouldAdd = force === undefined ? !has : Boolean(force);
      if (shouldAdd) el.classList.add(name);
      else el.classList.remove(name);
      return shouldAdd;
    },
  };

  el.setAttribute = function (name, value) {
    el.attributes[name] = String(value);
    if (name === "id") el.id = String(value);
    if (name === "class") el.className = String(value);
    if (name === "hidden") el.hidden = true;
  };

  el.getAttribute = function (name) {
    if (name === "id") return el.id;
    if (name === "class") return el.className;
    return Object.prototype.hasOwnProperty.call(el.attributes, name)
      ? el.attributes[name]
      : null;
  };

  el.removeAttribute = function (name) {
    delete el.attributes[name];
    if (name === "hidden") el.hidden = false;
  };

  el.appendChild = function (child) {
    if (!child) return child;
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = el;
    el.children.push(child);
    return child;
  };

  el.removeChild = function (child) {
    const index = el.children.indexOf(child);
    if (index === -1) return child;
    el.children.splice(index, 1);
    child.parentNode = null;
    return child;
  };

  el.remove = function () {
    if (el.parentNode) el.parentNode.removeChild(el);
  };

  Object.defineProperty(el, "firstChild", {
    enumerable: true,
    get() {
      return el.children[0] || null;
    },
  });

  el.focus = function () {
    el.focusCalls += 1;
    if (doc) doc.activeElement = el;
  };

  el.select = function () {
    el.selectCalls += 1;
  };

  el.getBoundingClientRect = function () {
    return { top: 0, left: 0, width: 1024, height: 768, right: 1024, bottom: 768 };
  };

  function matches(selector) {
    const value = String(selector || "").trim();
    if (!value) return false;
    if (value.startsWith("#")) return el.id === value.slice(1);
    if (value.startsWith(".")) return el.classList.contains(value.slice(1));
    return el.tagName === value.toUpperCase();
  }

  function walk(node, visit) {
    for (const child of node.children) {
      if (visit(child)) return child;
      const nested = walk(child, visit);
      if (nested) return nested;
    }
    return null;
  }

  el.querySelector = function (selector) {
    return walk(el, (child) => matches.call(child, selector));
  };

  el.querySelectorAll = function (selector) {
    const results = [];
    const visit = (node) => {
      for (const child of node.children) {
        if (matches.call(child, selector)) results.push(child);
        visit(child);
      }
    };
    visit(el);
    return results;
  };

  el.closest = function (selector) {
    let current = el;
    while (current) {
      if (matches.call(current, selector)) return current;
      current = current.parentNode;
    }
    return null;
  };

  return el;
}

function createFakeDocument(options = {}) {
  const doc = attachEventMethods({
    activeElement: null,
    _browser: null,
  });

  const documentElement = createFakeElement("html", doc);
  documentElement.isConnected = true;
  const body = createFakeElement("body", doc);
  documentElement.appendChild(body);

  doc.documentElement = documentElement;
  doc.body = body;

  if (options.withBrowser !== false) {
    const browser = createFakeElement("div", doc);
    browser.id = "browser";
    body.appendChild(browser);
    doc._browser = browser;
  }

  doc.createElement = function (tag) {
    return createFakeElement(tag, doc);
  };

  doc.createElementNS = function (_namespace, tag) {
    return createFakeElement(tag, doc);
  };

  doc.getElementById = function (id) {
    if (id === "browser" && doc._browser) return doc._browser;
    const visit = (node) => {
      for (const child of node.children) {
        if (child.id === id) return child;
        const nested = visit(child);
        if (nested) return nested;
      }
      return null;
    };
    return visit(documentElement);
  };

  doc.querySelector = function (selector) {
    const value = String(selector || "").trim();
    if (value.startsWith("#")) return doc.getElementById(value.slice(1));
    const visit = (node) => {
      for (const child of node.children) {
        const result = child.querySelector(selector);
        if (result) return result;
        if (value.startsWith(".") && child.classList.contains(value.slice(1))) return child;
        if (child.tagName === value.toUpperCase()) return child;
      }
      return null;
    };
    return visit(documentElement);
  };

  doc.querySelectorAll = function (selector) {
    return documentElement.querySelectorAll(selector);
  };

  return doc;
}

function createFakeMediaQuery(initialMatches) {
  const listeners = [];
  const mediaQuery = attachEventMethods({
    media: "(prefers-color-scheme: dark)",
    matches: Boolean(initialMatches),
  });

  mediaQuery.addEventListener = function (type, fn) {
    if (type !== "change" || typeof fn !== "function") return;
    listeners.push(fn);
  };

  mediaQuery.removeEventListener = function (type, fn) {
    if (type !== "change") return;
    const index = listeners.indexOf(fn);
    if (index !== -1) listeners.splice(index, 1);
  };

  mediaQuery.addListener = function (fn) {
    if (typeof fn === "function") listeners.push(fn);
  };

  mediaQuery.removeListener = function (fn) {
    const index = listeners.indexOf(fn);
    if (index !== -1) listeners.splice(index, 1);
  };

  mediaQuery.listenerCount = function () {
    return listeners.length;
  };

  mediaQuery.setMatches = function (value) {
    mediaQuery.matches = Boolean(value);
    for (const fn of listeners.slice()) {
      fn.call(mediaQuery, { matches: mediaQuery.matches, media: mediaQuery.media });
    }
  };

  return mediaQuery;
}

function createFakeWindow(options = {}) {
  const doc = options.document || createFakeDocument({ withBrowser: options.withBrowser });
  const mediaQuery = createFakeMediaQuery(Boolean(options.dark));

  const win = attachEventMethods({
    document: doc,
    browsingContext: options.browsingContext || { id: "fake-browsing-context" },
    innerWidth: options.innerWidth || 1024,
    innerHeight: options.innerHeight || 768,
    gBrowser: options.gBrowser !== undefined ? options.gBrowser : {},
    gURLBar: options.gURLBar !== undefined
      ? options.gURLBar
      : {
          focused: 0,
          focus() {
            this.focused += 1;
          },
        },
    gBrowserInit: options.gBrowserInit,
    gZenStartup: options.gZenStartup,
    closeCalls: 0,
    closed: false,
    mediaQuery,
    close() {
      win.closeCalls += 1;
      if (options.closeThrows) {
        throw new Error(options.closeMessage || "close failed");
      }
      win.closed = true;
    },
  });

  if (options.matchMedia === undefined) {
    win.matchMedia = function () {
      return mediaQuery;
    };
  } else if (typeof options.matchMedia === "function") {
    win.matchMedia = options.matchMedia;
  } else {
    win.matchMedia = undefined;
  }

  return win;
}

function dispatchKey(win, init = {}) {
  const event = {
    type: "keydown",
    key: init.key || "",
    code: init.code || "",
    altKey: Boolean(init.altKey),
    shiftKey: Boolean(init.shiftKey),
    ctrlKey: Boolean(init.ctrlKey),
    metaKey: Boolean(init.metaKey),
    repeat: Boolean(init.repeat),
    target: init.target || null,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
    stopPropagation() {
      event.propagationStopped = true;
    },
  };
  win.dispatchEvent(event);
  return event;
}

function createIntegrationPlatform(options = {}) {
  const platform = createFakePlatform(options);
  const prefObservers = new Map();
  const baseSetPref = platform.setPref.bind(platform);

  function notifyPrefObservers(name) {
    const set = prefObservers.get(name);
    if (!set) return;
    for (const callback of Array.from(set)) callback();
  }

  platform.setPref = function (name, value) {
    const result = baseSetPref(name, value);
    if (options.notifyPrefObservers !== false) {
      notifyPrefObservers(name);
    }
    return result;
  };

  platform.observePref = function (name, callback) {
    let set = prefObservers.get(name);
    if (!set) {
      set = new Set();
      prefObservers.set(name, set);
    }
    set.add(callback);
    return function unsubscribe() {
      const current = prefObservers.get(name);
      if (!current) return;
      current.delete(callback);
      if (current.size === 0) prefObservers.delete(name);
    };
  };

  platform.notifyPrefObservers = notifyPrefObservers;

  platform.prefObserverCount = function (name) {
    const set = prefObservers.get(name);
    return set ? set.size : 0;
  };

  const alerts = [];

  platform.Services = {
    prompt: {
      alerts,
      alert(win, title, message) {
        alerts.push({ win, title, message: String(message) });
      },
    },
    startup: {
      info: options.startupInfo !== undefined
        ? options.startupInfo
        : {
            process: {
              getTime() {
                return options.startupTime !== undefined ? options.startupTime : 1000;
              },
            },
          },
      error: options.startupError || null,
      getStartupInfo() {
        if (this.error) throw this.error;
        return this.info;
      },
    },
    appinfo: {
      processID: options.processID !== undefined ? options.processID : 777,
      OS: platform.platformName === "macos"
        ? "Darwin"
        : (platform.platformName === "windows" ? "WINNT" : "Linux"),
    },
    obs: {
      observers: [],
      addObserver(observer, topic) {
        this.observers.push({ observer, topic });
      },
      removeObserver(observer, topic) {
        this.observers = this.observers.filter(
          (entry) => !(entry.observer === observer && entry.topic === topic)
        );
      },
      trigger(topic, data = "") {
        for (const entry of this.observers.slice()) {
          if (entry.topic === topic) {
            entry.observer.observe(null, topic, data);
          }
        }
      },
      count(topic) {
        return this.observers.filter((entry) => entry.topic === topic).length;
      },
    },
  };

  platform.promptAlerts = alerts;
  platform.triggerObs = function (topic, data) {
    platform.Services.obs.trigger(topic, data);
  };

  platform.setStartupTime = function (time) {
    platform.Services.startup.info = {
      process: {
        getTime() {
          return time;
        },
      },
    };
  };

  platform.addUnloadListener = function (win, callback) {
    let removed = false;
    const cleanup = function () {
      if (removed) return;
      removed = true;
      try {
        if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("unload", cleanup);
        }
      } catch {
        // Ignore.
      }
      callback();
    };
    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("unload", cleanup, { once: true });
    }
    return cleanup;
  };

  return platform;
}

function createRecordingUI() {
  const calls = {
    overlayCreates: [],
    overlayThemes: [],
    overlayDestroys: [],
    pickerRenders: [],
    settingsRenders: [],
    modalCreates: [],
    modalDestroys: [],
    profileMenus: [],
    profileMenuDestroys: 0,
  };

  const ui = {
    calls,
    overlay: {
      createOverlay(win) {
        const root = createFakeElement("div");
        const content = createFakeElement("div");
        root.appendChild(content);
        let destroyed = false;
        const overlay = {
          win,
          root,
          content,
          themes: [],
          destroyCalls: 0,
          onDestroy: null,
          setTheme(theme) {
            if (destroyed) return;
            this.themes.push(theme);
            calls.overlayThemes.push(theme);
          },
          destroy() {
            if (destroyed) return;
            if (typeof this.onDestroy === "function") this.onDestroy();
            destroyed = true;
            this.destroyCalls += 1;
            calls.overlayDestroys.push(this);
            if (root.parentNode) root.parentNode.removeChild(root);
          },
          isDestroyed() {
            return destroyed;
          },
        };
        calls.overlayCreates.push(overlay);
        return overlay;
      },
    },
    pickerView: {
      render(doc, container, state, handlers) {
        calls.pickerRenders.push({ doc, container, state, handlers });
        return { destroy() {} };
      },
    },
    settingsView: {
      render(doc, container, state, handlers) {
        calls.settingsRenders.push({ doc, container, state, handlers });
        return { destroy() {} };
      },
    },
    newProfileModal: {
      createModal(doc, options) {
        const element = createFakeElement("div");
        const modal = {
          doc,
          options,
          element,
          focusCalls: 0,
          destroyCalls: 0,
          destroyed: false,
          focus() {
            this.focusCalls += 1;
          },
          destroy() {
            if (this.destroyed) return;
            this.destroyed = true;
            this.destroyCalls += 1;
            calls.modalDestroys.push(this);
            if (element.parentNode) element.parentNode.removeChild(element);
          },
          close() {
            if (this.destroyed) return;
            if (typeof options.onClose === "function") options.onClose();
          },
        };
        calls.modalCreates.push(modal);
        return modal;
      },
    },
    profileCard: {
      createProfileCard() {
        return createFakeElement("div");
      },
    },
    profileMenu: {
      create(win, hooks) {
        const menu = {
          win,
          hooks,
          refreshCalls: 0,
          destroyCalls: 0,
          refresh: async function () {
            this.refreshCalls += 1;
          },
          destroy: function () {
            this.destroyCalls += 1;
            calls.profileMenuDestroys += 1;
          },
        };
        calls.profileMenus.push(menu);
        return menu;
      },
    },
    icons: {
      svgIcon() {
        return createFakeElement("svg");
      },
    },
  };

  return ui;
}

function setupIntegration(options = {}) {
  const ZP = globalThis.ZenProfile;
  const platform = createIntegrationPlatform(options.platform || {});
  const core = Object.assign({}, coreModules);
  const services = {};

  services.settings = settingsService.create(platform, core, {});
  services.profiles = profilesService.create(platform, core, {});
  services.filePicker = filePickerService.create(platform, core, {});
  services.avatars = avatarsService.create(platform, core, {
    settings: services.settings,
    filePicker: services.filePicker,
  });
  services.launcher = launcherService.create(platform, core, {
    settings: services.settings,
    profiles: services.profiles,
  });

  ZP.platform = platform;
  ZP.core = core;
  ZP.services = services;

  const ui = options.ui || createRecordingUI();
  ZP.ui = ui;

  const win = options.window || createFakeWindow(options.windowOptions || {});

  return { ZP, platform, core, services, ui, win };
}

async function addTestProfile(platform, name, dirName, options = {}) {
  const ctx = await platform.getPathContext();
  const dir = dirName || `${String(name || "profile").toLowerCase().replace(/\s+/g, "-")}.profile`;
  const rootPath = platform.joinPath(ctx.zenConfigDir, "Profiles", dir);
  const profile = platform.addProfile(name, rootPath);
  const id = paths.profileIdFromPath(rootPath, ctx.zenConfigDir);
  if (options.current) platform.profileService.currentProfile = profile;
  if (options.default) platform.profileService.defaultProfile = profile;
  return { profile, id, canonicalName: name, rootPath, ctx };
}

function lastPickerRender(ui) {
  const list = ui.calls.pickerRenders;
  return list.length ? list[list.length - 1] : null;
}

function lastSettingsRender(ui) {
  const list = ui.calls.settingsRenders;
  return list.length ? list[list.length - 1] : null;
}

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

async function waitFor(predicate, timeout = 1000) {
  const start = Date.now();
  for (;;) {
    if (await predicate()) return;
    if (Date.now() - start > timeout) {
      throw new Error("Timed out waiting for condition");
    }
    await new Promise((resolve) => setImmediate(resolve));
  }
}

module.exports = {
  coreModules,
  createFakeElement,
  createFakeDocument,
  createFakeMediaQuery,
  createFakeWindow,
  dispatchKey,
  createIntegrationPlatform,
  createRecordingUI,
  setupIntegration,
  addTestProfile,
  lastPickerRender,
  lastSettingsRender,
  flush,
  waitFor,
};
