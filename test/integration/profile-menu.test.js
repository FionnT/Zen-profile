"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

require("../../src/ui/profile-menu.uc.js");
const profileModel = require("../../src/core/profile-model.uc.js");

function createFakeItem(tag) {
  const attrs = new Map();
  const classes = new Set();
  const listeners = new Map();
  return {
    tagName: tag,
    id: "",
    hidden: false,
    children: [],
    parentNode: null,
    classList: {
      add(...names) {
        for (const name of names) classes.add(name);
      },
      remove(...names) {
        for (const name of names) classes.delete(name);
      },
      contains(name) {
        return classes.has(name);
      },
    },
    setAttribute(name, value) {
      attrs.set(name, String(value));
    },
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = listeners.get(type) || [];
      const index = list.indexOf(fn);
      if (index >= 0) list.splice(index, 1);
    },
    dispatch(type, event) {
      for (const fn of (listeners.get(type) || []).slice()) fn(event);
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const index = this.children.indexOf(child);
      if (index >= 0) this.children.splice(index, 1);
      child.parentNode = null;
      return child;
    },
    get firstChild() {
      return this.children[0] || null;
    },
    get childNodes() {
      return this.children.slice();
    },
  };
}

function setupMenuTest() {
  const menu = createFakeItem("menu");
  menu.id = "profiles-menu";
  menu.hidden = true;

  const popup = createFakeItem("menupopup");
  popup.id = "menu_ProfilesPopup";
  const originalNew = createFakeItem("menuitem");
  originalNew.id = "menu_newProfile";
  popup.appendChild(originalNew);

  const popupListeners = [];
  const originalAdd = popup.addEventListener.bind(popup);
  const originalRemove = popup.removeEventListener.bind(popup);
  popup.addEventListener = function (type, fn, capture) {
    popupListeners.push({ type, fn, capture });
    originalAdd(type, fn, capture);
  };
  popup.removeEventListener = function (type, fn, capture) {
    const index = popupListeners.findIndex(
      (entry) => entry.type === type && entry.fn === fn && entry.capture === capture
    );
    if (index >= 0) popupListeners.splice(index, 1);
    originalRemove(type, fn, capture);
  };

  const doc = {
    getElementById(id) {
      if (id === "profiles-menu") return menu;
      if (id === "menu_ProfilesPopup") return popup;
      return null;
    },
    createXULElement(tag) {
      return createFakeItem(tag);
    },
    l10n: {
      attrs: [],
      setAttributes(element, id, args) {
        this.attrs.push({ element, id, args });
        element.setAttribute("data-l10n-id", id);
      },
    },
  };

  let toggleCalls = [];
  const win = {
    document: doc,
    gProfiles: {
      toggleProfileMenus(enabled) {
        toggleCalls.push(enabled);
        menu.hidden = true;
      },
    },
  };

  const rawProfiles = [
    {
      id: "Profiles/a.zen",
      canonicalName: "Zen",
      path: "Profiles/a.zen",
      absolutePath: "/x/Profiles/a.zen",
      isDefault: true,
      isCurrent: true,
    },
    {
      id: "Profiles/b.work",
      canonicalName: "Work",
      path: "Profiles/b.work",
      absolutePath: "/x/Profiles/b.work",
      isDefault: false,
      isCurrent: false,
    },
  ];
  const settings = {
    profiles: {
      "Profiles/a.zen": { display_name: "Personal", avatar: "a.png" },
    },
    extra: {},
  };
  const ZP = globalThis.ZenProfile;
  const previousServices = ZP.services;
  const previousCore = ZP.core;
  ZP.core = { profileModel };
  ZP.services = {
    profiles: {
      async listProfiles() {
        return rawProfiles.slice();
      },
    },
    settings: {
      async loadSettings() {
        return settings;
      },
    },
    avatars: {
      async loadAllAvatars(models) {
        return models.map((model) =>
          Object.assign({}, model, {
            avatar: model.id === "Profiles/a.zen" ? "data:image/png;base64,AAA" : null,
          })
        );
      },
    },
  };

  const hooks = {
    calls: [],
    showPicker() {
      hooks.calls.push(["showPicker"]);
    },
    showNewProfile() {
      hooks.calls.push(["showNewProfile"]);
    },
    showSettings() {
      hooks.calls.push(["showSettings"]);
    },
    launchProfile(profile) {
      hooks.calls.push(["launchProfile", profile.id]);
    },
  };

  const api = ZP.ui.profileMenu.create(win, hooks);
  return {
    ZP,
    api,
    menu,
    popup,
    doc,
    win,
    hooks,
    rawProfiles,
    settings,
    popupListeners,
    toggleCalls,
    originalNew,
    restore() {
      ZP.services = previousServices;
      ZP.core = previousCore;
    },
  };
}

test("Profiles menu unhides and lists profiles with avatars, current marker, and actions", async () => {
  const h = setupMenuTest();
  try {
    await h.api.refresh();
    assert.equal(h.menu.hidden, false);
    const items = h.popup.children;
    assert.equal(items[0].tagName, "menuitem");
    assert.equal(items[0].getAttribute("data-zp-profile-id"), "Profiles/a.zen");
    assert.equal(items[0].getAttribute("image"), "data:image/png;base64,AAA");
    assert.equal(items[0].getAttribute("data-l10n-id"), "menu-profiles-current");
    assert.equal(h.doc.l10n.attrs[0].args.profileName, "Personal");
    assert.equal(items[1].getAttribute("label"), "Work");
    assert.equal(
      items[1].getAttribute("image"),
      "chrome://browser/skin/fxa/avatar-empty.svg"
    );
    const ids = items.map((item) => item.id).filter(Boolean);
    assert.deepEqual(ids, [
      "zen-profile-menu-new",
      "zen-profile-menu-open",
      "zen-profile-menu-settings",
    ]);
    assert.equal(items.find((item) => item.id === "zen-profile-menu-open").getAttribute("acceltext"), "Alt+Shift+P");
  } finally {
    h.restore();
  }
});

test("Profiles menu commands launch other profiles and open picker actions", async () => {
  const h = setupMenuTest();
  try {
    await h.api.refresh();
    const items = h.popup.children;
    const current = items[0];
    const work = items[1];
    let stopped = false;
    current.dispatch("command", { stopPropagation() { stopped = true; } });
    assert.equal(stopped, true);
    work.dispatch("command", { stopPropagation() {} });
    assert.deepEqual(h.hooks.calls, [
      ["showPicker"],
      ["launchProfile", "Profiles/b.work"],
    ]);

    const byId = (id) => items.find((item) => item.id === id);
    byId("zen-profile-menu-new").dispatch("command", { stopPropagation() {} });
    byId("zen-profile-menu-open").dispatch("command", { stopPropagation() {} });
    byId("zen-profile-menu-settings").dispatch("command", { stopPropagation() {} });
    assert.deepEqual(h.hooks.calls.slice(2), [
      ["showNewProfile"],
      ["showPicker"],
      ["showSettings"],
    ]);
  } finally {
    h.restore();
  }
});

test("Profiles menu stops built-in popupshowing handling and refreshes profile data", async () => {
  const h = setupMenuTest();
  try {
    await h.api.refresh();
    const work = h.rawProfiles[1];
    work.canonicalName = "Renamed";
    let stopped = false;
    const showing = h.popupListeners.find(
      (entry) => entry.type === "popupshowing" && entry.capture === true
    );
    assert.ok(showing, "capture popupshowing listener registered");
    showing.fn({ stopPropagation() { stopped = true; } });
    assert.equal(stopped, true);
    await h.api.refresh();
    const workItem = h.popup.children.find(
      (item) => item.getAttribute("data-zp-profile-id") === "Profiles/b.work"
    );
    assert.equal(workItem.getAttribute("label"), "Renamed");
  } finally {
    h.restore();
  }
});

test("Profiles menu keeps the menu visible after built-in toggle and restores on destroy", async () => {
  const h = setupMenuTest();
  try {
    await h.api.refresh();
    h.win.gProfiles.toggleProfileMenus(false);
    assert.equal(h.menu.hidden, false);
    h.api.destroy();
    assert.equal(h.menu.hidden, true);
    assert.deepEqual(h.popup.children, [h.originalNew]);
    assert.equal(h.popupListeners.length, 0);
    assert.notEqual(h.win.gProfiles.toggleProfileMenus, undefined);
  } finally {
    h.restore();
  }
});
