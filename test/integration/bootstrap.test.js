"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  setupIntegration,
  addTestProfile,
  createFakeWindow,
  flush,
} = require("../helpers/fake-window.js");

require("../../src/bootstrap.uc.js");

function installFakeController(h, options = {}) {
  const created = [];
  h.ZP.controller = {
    create(win) {
      const controller = {
        win,
        showCalls: 0,
        destroyCalls: 0,
        destroyed: false,
        async show() {
          this.showCalls += 1;
          if (typeof options.onShow === "function") return options.onShow(this);
          return undefined;
        },
        dismiss() {},
        destroy() {
          if (this.destroyed) return;
          this.destroyed = true;
          this.destroyCalls += 1;
        },
        isOpen() {
          return false;
        },
        getView() {
          return "picker";
        },
      };
      created.push(controller);
      return controller;
    },
  };
  return created;
}

async function setupBootstrap(options = {}) {
  const h = setupIntegration(options);
  const controllers = installFakeController(h, options.controller || {});
  const zen = await addTestProfile(h.platform, "Zen", "ab.zen", {
    current: true,
    default: true,
  });
  const work = await addTestProfile(h.platform, "Work", "cd.work");
  return Object.assign(h, { controllers, zen, work });
}

async function runInit(h, win = h.win) {
  const promise = h.ZP.bootstrap.init(win);
  h.platform.triggerObs("sessionstore-windows-restored");
  await promise;
  await flush();
}

async function withoutConsoleWarn(fn) {
  const original = console.warn;
  const logs = [];
  console.warn = (...args) => {
    logs.push(args);
  };
  try {
    return { value: await fn(), logs };
  } finally {
    console.warn = original;
  }
}

test("startup pref is claimed once per process and a second window with the same key does not show", async () => {
  const h = await setupBootstrap({ platform: { startupTime: 5000 } });

  await runInit(h, h.win);

  assert.equal(h.controllers.length, 1);
  assert.equal(h.controllers[0].showCalls, 1);
  assert.equal(h.platform.getPref("sine.zen-profile._startup-handled", ""), "5000");
  assert.equal(
    h.platform.calls.setPref.filter(
      (call) => call.name === "sine.zen-profile._startup-handled"
    ).length,
    1
  );

  const win2 = createFakeWindow();
  await runInit(h, win2);

  assert.equal(h.controllers.length, 2);
  assert.equal(h.controllers[1].win, win2);
  assert.equal(h.controllers[1].showCalls, 0);
  assert.equal(win2.__zenProfileController, h.controllers[1]);
  assert.equal(
    h.platform.calls.setPref.filter(
      (call) => call.name === "sine.zen-profile._startup-handled"
    ).length,
    1
  );
});

test("a new process startup key claims the pref and shows the picker", async () => {
  const h = await setupBootstrap({ platform: { startupTime: 5000 } });
  await runInit(h, h.win);

  h.platform.setStartupTime(6000);
  const win2 = createFakeWindow();
  await runInit(h, win2);

  assert.equal(h.controllers.length, 2);
  assert.equal(h.controllers[1].showCalls, 1);
  assert.equal(h.platform.getPref("sine.zen-profile._startup-handled", ""), "6000");
  assert.equal(
    h.platform.calls.setPref.filter(
      (call) => call.name === "sine.zen-profile._startup-handled"
    ).length,
    2
  );
});

test("bootstrap respects picker.enabled false after claiming the startup slot", async () => {
  const h = await setupBootstrap();
  h.platform.setPref("sine.zen-profile.picker.enabled", false);

  await runInit(h);

  assert.equal(h.controllers.length, 1);
  assert.equal(h.controllers[0].showCalls, 0);
  assert.equal(h.platform.getPref("sine.zen-profile._startup-handled", ""), "1000");
});

test("launcher-profile pref requires a matching current profile by canonical name or id", async () => {
  let h = await setupBootstrap();
  h.platform.setPref("sine.zen-profile.launcher-profile", "Work");
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 0);

  h = await setupBootstrap();
  h.platform.setPref("sine.zen-profile.launcher-profile", "Zen");
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 1);

  h = await setupBootstrap();
  h.platform.setPref("sine.zen-profile.launcher-profile", h.zen.id);
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 1);
});

test("missing current profile prevents launcher-profile matching but still shows when unrestricted", async () => {
  let h = await setupBootstrap();
  h.platform.profileService.currentProfile = null;
  h.platform.profileDir = "";
  h.platform.setPref("sine.zen-profile.launcher-profile", "Zen");
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 0);

  h = await setupBootstrap();
  h.platform.profileService.currentProfile = null;
  h.platform.profileDir = "";
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 1);
});

test("bootstrap suppresses picker when env suppression is set and clears the launch token", async () => {
  const h = await setupBootstrap();
  await h.services.settings.writeLaunchToken(h.zen.id);
  assert.equal(h.platform.hasFile(h.zen.ctx.tokenPath), true);
  h.platform.env.ZEN_PROFILE_PICKER_SUPPRESS = "1";

  await runInit(h);

  assert.equal(h.controllers[0].showCalls, 0);
  assert.equal(h.platform.hasFile(h.zen.ctx.tokenPath), false);
});

test("bootstrap consumes a matching launch token but ignores a mismatched token", async () => {
  let h = await setupBootstrap();
  await h.services.settings.writeLaunchToken(h.zen.id);
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 0);
  assert.equal(h.platform.hasFile(h.zen.ctx.tokenPath), false);

  h = await setupBootstrap();
  await h.services.settings.writeLaunchToken(h.work.id);
  await runInit(h);
  assert.equal(h.controllers[0].showCalls, 1);
  assert.equal(h.platform.hasFile(h.zen.ctx.tokenPath), true);
});

test("waitForStartup resolves on sessionstore-windows-restored and removes observer and unload listener", async () => {
  const h = await setupBootstrap();

  const promise = h.ZP.bootstrap.init(h.win);
  assert.equal(h.platform.Services.obs.count("sessionstore-windows-restored"), 1);
  assert.equal(h.win.listenerCount("unload"), 2);
  h.platform.triggerObs("sessionstore-windows-restored");
  await promise;

  assert.equal(h.platform.Services.obs.count("sessionstore-windows-restored"), 0);
  assert.equal(h.win.listenerCount("unload"), 1);
  assert.equal(h.controllers[0].showCalls, 1);
});

test("waitForStartup falls back to the 1800ms timer when sessionstore event never fires", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = await setupBootstrap();

  const promise = h.ZP.bootstrap.init(h.win);
  await Promise.resolve();
  assert.equal(h.controllers.length, 1);
  assert.equal(h.controllers[0].showCalls, 0);

  t.mock.timers.tick(1799);
  await flush();
  assert.equal(h.controllers[0].showCalls, 0);

  t.mock.timers.tick(1);
  await promise;
  assert.equal(h.controllers[0].showCalls, 1);
  assert.equal(h.platform.Services.obs.count("sessionstore-windows-restored"), 0);
});

test("waitForStartup honors delayedStartupFinished and Zen readiness", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = await setupBootstrap({
    windowOptions: {
      gBrowserInit: { delayedStartupFinished: Promise.resolve() },
      gZenStartup: { isReady: true },
    },
  });

  const promise = h.ZP.bootstrap.init(h.win);
  await flush();
  t.mock.timers.tick(149);
  await flush();
  assert.equal(h.controllers[0].showCalls, 0);

  t.mock.timers.tick(1);
  await promise;
  assert.equal(h.controllers[0].showCalls, 1);
});

test("waitForStartup waits for the fallback when Zen is not ready yet", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = await setupBootstrap({
    windowOptions: {
      gBrowserInit: { delayedStartupFinished: Promise.resolve() },
      gZenStartup: { isReady: false },
    },
  });

  const promise = h.ZP.bootstrap.init(h.win);
  await flush();
  t.mock.timers.tick(150);
  await flush();
  assert.equal(h.controllers[0].showCalls, 0);

  t.mock.timers.tick(1650);
  await promise;
  assert.equal(h.controllers[0].showCalls, 1);
});

test("creates a controller per window, reload replaces old controller, and unload cleans up", async () => {
  const h = await setupBootstrap({ platform: { startupTime: 5000 } });

  await runInit(h, h.win);
  const first = h.controllers[0];
  assert.equal(h.win.__zenProfileController, first);
  assert.equal(first.showCalls, 1);

  // Reloading the mod in the same window destroys the old controller.
  await h.ZP.bootstrap.init(h.win);
  assert.equal(h.controllers.length, 2);
  const second = h.controllers[1];
  assert.equal(first.destroyCalls, 1);
  assert.equal(second.destroyCalls, 0);
  assert.equal(h.win.__zenProfileController, second);
  assert.equal(second.showCalls, 0);

  h.win.dispatchEvent({ type: "unload" });
  assert.equal(h.win.__zenProfileController, null);
  assert.equal(second.destroyCalls, 1);
  assert.equal(first.destroyCalls, 1);

  h.win.dispatchEvent({ type: "unload" });
  assert.equal(second.destroyCalls, 1);
});

test("separate windows with distinct process keys each get their own controller and show", async () => {
  const h = await setupBootstrap({ platform: { startupTime: 5000 } });
  await runInit(h, h.win);

  h.platform.setStartupTime(6000);
  const win2 = createFakeWindow();
  await runInit(h, win2);

  assert.equal(h.controllers.length, 2);
  assert.equal(h.controllers[0].win, h.win);
  assert.equal(h.controllers[1].win, win2);
  assert.deepEqual(h.controllers.map((controller) => controller.showCalls), [1, 1]);
  assert.equal(h.win.__zenProfileController, h.controllers[0]);
  assert.equal(win2.__zenProfileController, h.controllers[1]);
});

test("startup key falls back to appinfo processID when startup info is unavailable", async () => {
  const h = await setupBootstrap({
    platform: { startupError: new Error("no startup info"), processID: 4321 },
  });

  await runInit(h);

  assert.equal(h.platform.getPref("sine.zen-profile._startup-handled", ""), "4321");
  assert.equal(h.controllers[0].showCalls, 1);
});

test("suppression check failure is logged and the picker still shows", async () => {
  const h = await setupBootstrap();
  h.services.launcher.isSuppressed = async () => {
    throw new Error("suppression check failed");
  };

  const { logs } = await withoutConsoleWarn(async () => {
    await runInit(h);
  });

  assert.equal(logs.length, 1);
  assert.match(String(logs[0][0]), /Suppression check failed/);
  assert.equal(h.controllers[0].showCalls, 1);
});

test("profile read failure is logged and prevents launcher-profile matching", async () => {
  const h = await setupBootstrap();
  h.services.profiles.listProfiles = async () => {
    throw new Error("profiles unreadable");
  };
  h.platform.setPref("sine.zen-profile.launcher-profile", "Zen");

  const { logs } = await withoutConsoleWarn(async () => {
    await runInit(h);
  });

  assert.equal(logs.length, 1);
  assert.match(String(logs[0][0]), /Could not read profiles/);
  assert.equal(h.controllers[0].showCalls, 0);
});

test("init ignores windows without a document, gBrowser, or #browser element", async () => {
  const h = await setupBootstrap();

  assert.equal(await h.ZP.bootstrap.init(null), undefined);
  assert.equal(h.controllers.length, 0);

  const noBrowserWin = createFakeWindow({ withBrowser: false });
  await h.ZP.bootstrap.init(noBrowserWin);
  assert.equal(h.controllers.length, 0);

  const noGBrowserWin = createFakeWindow({ gBrowser: null });
  await h.ZP.bootstrap.init(noGBrowserWin);
  assert.equal(h.controllers.length, 0);

  const noDocWin = createFakeWindow();
  delete noDocWin.document;
  await h.ZP.bootstrap.init(noDocWin);
  assert.equal(h.controllers.length, 0);
});
