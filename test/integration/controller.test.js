"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  setupIntegration,
  addTestProfile,
  lastPickerRender,
  lastSettingsRender,
  dispatchKey,
  waitFor,
} = require("../helpers/fake-window.js");

require("../../src/controller.uc.js");
const theme = require("../../theme.json");

async function setupWithProfiles(options = {}) {
  const h = setupIntegration(options);
  const zen = await addTestProfile(h.platform, "Zen", "ab.zen", {
    current: true,
    default: true,
  });
  const work = await addTestProfile(h.platform, "Work", "cd.work");
  const controller = h.ZP.controller.create(h.win);
  return Object.assign(h, { controller, zen, work });
}

function workModelOf(h) {
  return lastPickerRender(h.ui).state.profiles.find((profile) => profile.id === h.work.id);
}

async function withoutConsoleError(fn) {
  const original = console.error;
  const logs = [];
  console.error = (...args) => {
    logs.push(args);
  };
  try {
    return { value: await fn(), logs };
  } finally {
    console.error = original;
  }
}

test("show mounts overlay, migrates theme, loads profiles/settings/avatars and renders picker", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(
    h.zen.ctx.appConfigPath,
    JSON.stringify({ theme: "dark", launch_at_login: false, extra: {} })
  );
  h.platform.seedFile(
    h.zen.ctx.settingsPath,
    JSON.stringify({
      profiles: {
        [h.work.id]: { display_name: "Work Stuff", avatar: "work.png" },
      },
    })
  );
  h.platform.seedFile(
    h.platform.joinPath(h.zen.ctx.avatarsDir, "work.png"),
    "avatar-bytes"
  );

  await h.controller.show();

  assert.equal(h.controller.isOpen(), true);
  assert.equal(h.controller.getView(), "picker");
  assert.equal(h.ui.calls.overlayCreates.length, 1);

  const overlay = h.ui.calls.overlayCreates[0];
  assert.equal(overlay.win, h.win);
  assert.deepEqual(overlay.themes, ["dark"]);
  assert.equal(h.platform.getPref("sine.zen-profile.theme", ""), "dark");

  const render = lastPickerRender(h.ui);
  assert.equal(render.doc, h.win.document);
  assert.equal(render.container, overlay.content);
  assert.equal(render.state.loading, false);
  assert.equal(render.state.error, null);
  assert.equal(render.state.currentProfileId, h.zen.id);
  assert.equal(render.state.version, theme.version);
  assert.equal(render.state.profiles.length, 2);

  const zenModel = render.state.profiles.find((profile) => profile.id === h.zen.id);
  const workModel = render.state.profiles.find((profile) => profile.id === h.work.id);
  assert.equal(zenModel.isCurrent, true);
  assert.equal(zenModel.isDefault, true);
  assert.equal(workModel.displayName, "Work Stuff");
  assert.equal(workModel.name, "Work Stuff");
  assert.equal(
    workModel.avatar,
    `data:image/png;base64,${Buffer.from("avatar-bytes").toString("base64")}`
  );

  for (const name of [
    "onLaunch",
    "onNewProfile",
    "onAvatarClick",
    "onAvatarRemove",
    "onRename",
    "onContinue",
    "onRetry",
    "onOpenSettings",
  ]) {
    assert.equal(typeof render.handlers[name], "function", `${name} handler`);
  }
});

test("show is idempotent while open/concurrent and can reopen after dismiss", async () => {
  const h = await setupWithProfiles();

  const first = h.controller.show();
  const second = h.controller.show();
  await Promise.all([first, second]);
  assert.equal(h.ui.calls.overlayCreates.length, 1);

  await h.controller.show();
  assert.equal(h.ui.calls.overlayCreates.length, 1);

  const overlay = h.ui.calls.overlayCreates[0];
  h.controller.dismiss();
  assert.equal(h.controller.isOpen(), false);
  assert.equal(h.controller.getView(), "picker");
  assert.equal(overlay.destroyCalls, 1);
  assert.equal(h.win.gURLBar.focused, 1);

  h.controller.dismiss();
  assert.equal(overlay.destroyCalls, 1);

  await h.controller.show();
  assert.equal(h.controller.isOpen(), true);
  assert.equal(h.ui.calls.overlayCreates.length, 2);
});

test("launching another profile spawns it and closes the window when close-window-after-launch is true", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(h.platform.executablePath, "binary");
  await h.controller.show();

  const workModel = workModelOf(h);
  await lastPickerRender(h.ui).handlers.onLaunch(workModel);

  assert.equal(h.platform.calls.spawn.length, 1);
  assert.deepEqual(h.platform.calls.spawn[0].arguments, ["-P", "Work"]);
  assert.equal(h.platform.calls.spawn[0].environment.ZEN_PROFILE_PICKER_SUPPRESS, "1");
  assert.equal(h.win.closeCalls, 1);
  assert.equal(h.platform.promptAlerts.length, 0);
});

test("launching another profile dismisses without closing when close-window-after-launch is false", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(h.platform.executablePath, "binary");
  h.platform.setPref("sine.zen-profile.close-window-after-launch", false);
  await h.controller.show();

  const overlay = h.ui.calls.overlayCreates[0];
  await lastPickerRender(h.ui).handlers.onLaunch(workModelOf(h));

  assert.equal(h.platform.calls.spawn.length, 1);
  assert.equal(h.win.closeCalls, 0);
  assert.equal(overlay.destroyCalls, 1);
  assert.equal(h.controller.isOpen(), false);
  assert.equal(h.win.gURLBar.focused, 1);
});

test("dismisses when window.close throws after launching another profile", async () => {
  const h = await setupWithProfiles({ windowOptions: { closeThrows: true } });
  h.platform.seedFile(h.platform.executablePath, "binary");
  await h.controller.show();
  const overlay = h.ui.calls.overlayCreates[0];

  await lastPickerRender(h.ui).handlers.onLaunch(workModelOf(h));

  assert.equal(h.platform.calls.spawn.length, 1);
  assert.equal(h.win.closeCalls, 1);
  assert.equal(overlay.destroyCalls, 1);
  assert.equal(h.controller.isOpen(), false);
});

test("launching the current profile dismisses without spawning or closing", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(h.platform.executablePath, "binary");
  await h.controller.show();

  const zenModel = lastPickerRender(h.ui).state.profiles.find(
    (profile) => profile.id === h.zen.id
  );
  await lastPickerRender(h.ui).handlers.onLaunch(zenModel);

  assert.equal(h.platform.calls.spawn.length, 0);
  assert.equal(h.win.closeCalls, 0);
  assert.equal(h.controller.isOpen(), false);
  assert.equal(h.win.gURLBar.focused, 1);
});

test("launch errors are reported via prompt.alert and leave the overlay open", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(h.platform.executablePath, "binary");
  h.platform.spawnError = new Error("boom");
  await h.controller.show();

  const { logs } = await withoutConsoleError(async () => {
    await lastPickerRender(h.ui).handlers.onLaunch(workModelOf(h));
  });

  assert.equal(h.platform.promptAlerts.length, 1);
  assert.equal(h.platform.promptAlerts[0].win, h.win);
  assert.equal(h.platform.promptAlerts[0].title, "Zen Profile");
  assert.equal(h.platform.promptAlerts[0].message, "Failed to launch Zen: boom");
  assert.equal(logs.length, 1);
  assert.equal(h.win.closeCalls, 0);
  assert.equal(h.controller.isOpen(), true);
});

test("new profile modal creates a profile, refreshes the picker and destroys the modal", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  lastPickerRender(h.ui).handlers.onNewProfile();
  assert.equal(h.ui.calls.modalCreates.length, 1);
  const modal = h.ui.calls.modalCreates[0];
  const overlay = h.ui.calls.overlayCreates[0];
  assert.equal(modal.element.parentNode, overlay.root);
  assert.equal(modal.focusCalls, 1);

  // Requesting another modal while one is open is ignored.
  lastPickerRender(h.ui).handlers.onNewProfile();
  assert.equal(h.ui.calls.modalCreates.length, 1);

  await modal.options.onCreate("Fresh", false);

  assert.equal(modal.destroyed, true);
  assert.equal(modal.destroyCalls, 1);
  assert.equal(modal.element.parentNode, null);
  assert.equal(h.platform.profileService.createCalls.length, 1);
  assert.equal(h.platform.profileService.createCalls[0].name, "Fresh");
  assert.equal(h.platform.calls.spawn.length, 0);
  assert.equal(h.win.closeCalls, 0);

  const render = lastPickerRender(h.ui);
  assert.ok(render.state.profiles.some((profile) => profile.canonicalName === "Fresh"));
});

test("new profile modal launches the created profile when launch-after is requested", async () => {
  const h = await setupWithProfiles();
  h.platform.seedFile(h.platform.executablePath, "binary");
  await h.controller.show();

  lastPickerRender(h.ui).handlers.onNewProfile();
  const modal = h.ui.calls.modalCreates[0];

  await modal.options.onCreate("Fresh", true);

  assert.equal(modal.destroyed, true);
  assert.equal(h.platform.calls.spawn.length, 1);
  assert.deepEqual(h.platform.calls.spawn[0].arguments, ["-P", "Fresh"]);
  assert.equal(h.win.closeCalls, 1);
});

test("new profile modal surfaces thrown string errors and keeps the modal mounted", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  lastPickerRender(h.ui).handlers.onNewProfile();
  const modal = h.ui.calls.modalCreates[0];
  const overlay = h.ui.calls.overlayCreates[0];

  await assert.rejects(
    () => modal.options.onCreate("   ", false),
    (error) => {
      assert.equal(typeof error, "string");
      assert.equal(error, "Profile name cannot be empty.");
      return true;
    }
  );

  assert.equal(modal.destroyed, false);
  assert.equal(modal.element.parentNode, overlay.root);
  assert.equal(h.platform.profileService.createCalls.length, 0);
});

test("modal close callback destroys the modal and allows reopening", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  lastPickerRender(h.ui).handlers.onNewProfile();
  const firstModal = h.ui.calls.modalCreates[0];
  firstModal.options.onClose();
  assert.equal(firstModal.destroyed, true);
  assert.equal(firstModal.element.parentNode, null);

  lastPickerRender(h.ui).handlers.onNewProfile();
  assert.equal(h.ui.calls.modalCreates.length, 2);
});

test("rename handler persists display names and falls back to the canonical name when blank", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  const initial = workModelOf(h);
  await lastPickerRender(h.ui).handlers.onRename(initial, "  Renamed  ");

  let settings = await h.services.settings.loadSettings();
  assert.equal(settings.profiles[h.work.id].display_name, "Renamed");
  let updated = workModelOf(h);
  assert.equal(updated.displayName, "Renamed");
  assert.equal(updated.name, "Renamed");

  await lastPickerRender(h.ui).handlers.onRename(updated, "   ");
  settings = await h.services.settings.loadSettings();
  assert.equal(settings.profiles[h.work.id].display_name, null);
  updated = workModelOf(h);
  assert.equal(updated.displayName, null);
  assert.equal(updated.name, "Work");
});

test("avatar click/remove update settings, files and picker state", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  // Cancelled picker does nothing.
  h.platform.pickerResult = h.platform.Ci.nsIFilePicker.returnCancel;
  await lastPickerRender(h.ui).handlers.onAvatarClick(workModelOf(h));
  let settings = await h.services.settings.loadSettings();
  assert.equal(settings.profiles[h.work.id], undefined);

  h.platform.pickerResult = h.platform.Ci.nsIFilePicker.returnOK;
  h.platform.pickerFile = { path: "/tmp/photo.png", leafName: "photo.png" };
  h.platform.seedFile("/tmp/photo.png", "png-data");

  await lastPickerRender(h.ui).handlers.onAvatarClick(workModelOf(h));

  const filename = "cd.work.png";
  const avatarPath = h.platform.joinPath(h.work.ctx.avatarsDir, filename);
  settings = await h.services.settings.loadSettings();
  assert.equal(settings.profiles[h.work.id].avatar, filename);
  assert.equal(h.platform.hasFile(avatarPath), true);
  let updated = workModelOf(h);
  assert.equal(
    updated.avatar,
    `data:image/png;base64,${Buffer.from("png-data").toString("base64")}`
  );

  await lastPickerRender(h.ui).handlers.onAvatarRemove(updated);

  settings = await h.services.settings.loadSettings();
  assert.equal(settings.profiles[h.work.id].avatar, null);
  assert.equal(h.platform.hasFile(avatarPath), false);
  updated = workModelOf(h);
  assert.equal(updated.avatar, null);
});

test("settings open/back/theme/folder/URL handlers are wired to state and services", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  await lastPickerRender(h.ui).handlers.onOpenSettings();
  assert.equal(h.controller.getView(), "settings");

  let render = lastSettingsRender(h.ui);
  assert.equal(render.doc, h.win.document);
  assert.equal(render.container, h.ui.calls.overlayCreates[0].content);
  assert.equal(render.state.theme, "system");
  assert.equal(render.state.settingsDir, h.zen.ctx.appDataDir);
  assert.equal(render.state.version, theme.version);
  assert.equal(render.state.platform, "macos");
  for (const name of ["onThemeChange", "onOpenFolder", "onBack", "onOpenUrl"]) {
    assert.equal(typeof render.handlers[name], "function", `${name} handler`);
  }

  render.handlers.onThemeChange("dark");
  assert.equal(h.platform.getPref("sine.zen-profile.theme", ""), "dark");
  const overlay = h.ui.calls.overlayCreates[0];
  assert.equal(overlay.themes[overlay.themes.length - 1], "dark");
  assert.equal(lastSettingsRender(h.ui).state.theme, "dark");

  lastSettingsRender(h.ui).handlers.onThemeChange("neon");
  assert.equal(h.platform.getPref("sine.zen-profile.theme", ""), "system");
  assert.equal(lastSettingsRender(h.ui).state.theme, "system");

  await lastSettingsRender(h.ui).handlers.onOpenFolder();
  assert.ok(h.platform.calls.launchFile.includes(h.zen.ctx.appDataDir));

  lastSettingsRender(h.ui).handlers.onOpenUrl("https://example.com");
  assert.deepEqual(h.platform.calls.openUrl[h.platform.calls.openUrl.length - 1], {
    win: h.win,
    url: "https://example.com",
  });

  lastSettingsRender(h.ui).handlers.onBack();
  assert.equal(h.controller.getView(), "picker");
  assert.equal(lastPickerRender(h.ui).state.profiles.length, 2);
});

test("theme pref observer and system color-scheme changes update the overlay and settings view", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  const overlay = h.ui.calls.overlayCreates[0];
  assert.deepEqual(overlay.themes, ["light"]);

  h.win.mediaQuery.setMatches(true);
  assert.equal(overlay.themes[overlay.themes.length - 1], "dark");
  h.win.mediaQuery.setMatches(false);
  assert.equal(overlay.themes[overlay.themes.length - 1], "light");

  // Explicit theme wins over system changes.
  h.platform.setPref("sine.zen-profile.theme", "light");
  assert.equal(overlay.themes[overlay.themes.length - 1], "light");
  h.win.mediaQuery.setMatches(true);
  assert.equal(overlay.themes[overlay.themes.length - 1], "light");

  await lastPickerRender(h.ui).handlers.onOpenSettings();
  const settingsRendersBefore = h.ui.calls.settingsRenders.length;
  h.platform.setPref("sine.zen-profile.theme", "dark");
  assert.ok(h.ui.calls.settingsRenders.length > settingsRendersBefore);
  assert.equal(lastSettingsRender(h.ui).state.theme, "dark");
  assert.equal(overlay.themes[overlay.themes.length - 1], "dark");
});

test("show falls back to the theme pref when theme migration fails", async () => {
  const h = await setupWithProfiles();
  h.platform.setPref("sine.zen-profile.theme", "dark");
  h.services.settings.ensureThemeMigrated = async () => {
    throw new Error("migration failed");
  };

  await h.controller.show();
  assert.deepEqual(h.ui.calls.overlayCreates[0].themes, ["dark"]);
});

test("profile load errors are shown in picker state and retry reloads profiles", async () => {
  const h = await setupWithProfiles();
  const original = h.services.profiles.listProfiles.bind(h.services.profiles);
  h.services.profiles.listProfiles = async () => {
    throw new Error("profiles unavailable");
  };

  await h.controller.show();
  let render = lastPickerRender(h.ui);
  assert.equal(render.state.loading, false);
  assert.equal(render.state.error, "profiles unavailable");
  assert.deepEqual(render.state.profiles, []);

  h.services.profiles.listProfiles = original;
  await render.handlers.onRetry();
  render = lastPickerRender(h.ui);
  assert.equal(render.state.error, null);
  assert.equal(render.state.loading, false);
  assert.equal(render.state.profiles.length, 2);
});

test("keyboard shortcuts toggle overlay, gate modal/settings by view, and handle Escape precedence", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();
  const overlay1 = h.ui.calls.overlayCreates[0];

  // Alt+Shift+P uses event.code KeyP so macOS Option+Shift+P (π) still works.
  let event = dispatchKey(h.win, {
    key: "π",
    code: "KeyP",
    altKey: true,
    shiftKey: true,
  });
  assert.equal(event.defaultPrevented, true);
  assert.equal(event.propagationStopped, true);
  assert.equal(h.controller.isOpen(), false);
  assert.equal(overlay1.destroyCalls, 1);

  event = dispatchKey(h.win, {
    key: "π",
    code: "KeyP",
    altKey: true,
    shiftKey: true,
  });
  assert.equal(event.defaultPrevented, true);
  await waitFor(
    () =>
      h.ui.calls.overlayCreates.length === 2 &&
      lastPickerRender(h.ui).state.loading === false
  );
  assert.equal(h.controller.isOpen(), true);
  const overlay2 = h.ui.calls.overlayCreates[1];

  // Cmd+N opens the modal only while the picker is open and no modal exists.
  event = dispatchKey(h.win, { key: "n", code: "KeyN", metaKey: true });
  assert.equal(event.defaultPrevented, true);
  assert.equal(h.ui.calls.modalCreates.length, 1);
  const modal = h.ui.calls.modalCreates[0];

  event = dispatchKey(h.win, { key: "n", code: "KeyN", ctrlKey: true });
  assert.equal(event.defaultPrevented, false);
  assert.equal(h.ui.calls.modalCreates.length, 1);

  // Escape closes the modal first without closing the overlay.
  event = dispatchKey(h.win, { key: "Escape", code: "Escape" });
  assert.equal(event.defaultPrevented, true);
  assert.equal(modal.destroyed, true);
  assert.equal(h.controller.isOpen(), true);
  assert.equal(h.controller.getView(), "picker");

  // Ctrl+, opens settings.
  event = dispatchKey(h.win, { key: ",", code: "Comma", ctrlKey: true });
  assert.equal(event.defaultPrevented, true);
  await waitFor(
    () => h.controller.getView() === "settings" && lastSettingsRender(h.ui) !== null
  );

  // Cmd+N and Ctrl+, are ignored while already in settings.
  event = dispatchKey(h.win, { key: "n", code: "KeyN", metaKey: true });
  assert.equal(event.defaultPrevented, false);
  assert.equal(h.ui.calls.modalCreates.length, 1);

  event = dispatchKey(h.win, { key: ",", code: "Comma", ctrlKey: true });
  assert.equal(event.defaultPrevented, false);

  // Escape from settings returns to picker; another Escape dismisses overlay.
  event = dispatchKey(h.win, { key: "Escape", code: "Escape" });
  assert.equal(event.defaultPrevented, true);
  assert.equal(h.controller.getView(), "picker");
  assert.equal(h.controller.isOpen(), true);

  event = dispatchKey(h.win, { key: "Escape", code: "Escape" });
  assert.equal(event.defaultPrevented, true);
  assert.equal(h.controller.isOpen(), false);
  assert.equal(overlay2.destroyCalls, 1);

  event = dispatchKey(h.win, { key: "Escape", code: "Escape" });
  assert.equal(event.defaultPrevented, false);
});

test("keyboard shortcuts ignore editable targets so inline rename can cancel", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();
  const input = { tagName: "INPUT" };

  let event = dispatchKey(h.win, { key: "Escape", code: "Escape", target: input });
  assert.equal(event.defaultPrevented, false);
  assert.equal(event.propagationStopped, false);
  assert.equal(h.controller.isOpen(), true);

  event = dispatchKey(h.win, {
    key: "n",
    code: "KeyN",
    metaKey: true,
    target: input,
  });
  assert.equal(event.defaultPrevented, false);
  assert.equal(h.ui.calls.modalCreates.length, 0);

  // A non-editable target still gets the normal Escape behavior.
  event = dispatchKey(h.win, { key: "Escape", code: "Escape" });
  assert.equal(event.defaultPrevented, true);
  assert.equal(h.controller.isOpen(), false);
});

test("destroy removes window/media/pref listeners, closes modal, and unmounts overlay idempotently", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  lastPickerRender(h.ui).handlers.onNewProfile();
  const modal = h.ui.calls.modalCreates[0];
  const overlay = h.ui.calls.overlayCreates[0];

  assert.equal(h.win.listenerCount("keydown", true), 1);
  assert.equal(h.win.mediaQuery.listenerCount(), 1);
  assert.equal(h.platform.prefObserverCount("sine.zen-profile.theme"), 1);

  h.controller.destroy();

  assert.equal(modal.destroyed, true);
  assert.equal(overlay.destroyCalls, 1);
  assert.equal(h.controller.isOpen(), false);
  assert.equal(h.win.listenerCount("keydown", true), 0);
  assert.equal(h.win.mediaQuery.listenerCount(), 0);
  assert.equal(h.platform.prefObserverCount("sine.zen-profile.theme"), 0);

  h.controller.destroy();
  assert.equal(overlay.destroyCalls, 1);

  await h.controller.show();
  assert.equal(h.controller.isOpen(), false);
  assert.equal(h.ui.calls.overlayCreates.length, 1);

  const event = dispatchKey(h.win, {
    key: "p",
    code: "KeyP",
    altKey: true,
    shiftKey: true,
  });
  assert.equal(event.defaultPrevented, false);
});

test("service failures in rename, avatar, settings folder and URL handlers are reported", async () => {
  const h = await setupWithProfiles();
  await h.controller.show();

  const { logs } = await withoutConsoleError(async () => {
    h.platform.writeErrorPaths.add(h.zen.ctx.settingsPath);
    await lastPickerRender(h.ui).handlers.onRename(workModelOf(h), "New");
    assert.equal(h.platform.promptAlerts.length, 1);
    assert.match(h.platform.promptAlerts[0].message, /Failed to write/);
    h.platform.writeErrorPaths.delete(h.zen.ctx.settingsPath);

    await lastPickerRender(h.ui).handlers.onOpenSettings();
    h.platform.launchFileError = new Error("open failed");
    await lastSettingsRender(h.ui).handlers.onOpenFolder();
    assert.equal(h.platform.promptAlerts.length, 2);
    assert.equal(h.platform.promptAlerts[1].message, "open failed");

    const originalOpenUrl = h.platform.openUrl;
    h.platform.openUrl = () => {
      throw new Error("url failed");
    };
    lastSettingsRender(h.ui).handlers.onOpenUrl("https://example.com");
    assert.equal(h.platform.promptAlerts.length, 3);
    assert.equal(h.platform.promptAlerts[2].message, "url failed");
    h.platform.openUrl = originalOpenUrl;

    lastSettingsRender(h.ui).handlers.onBack();
    h.platform.pickerResult = h.platform.Ci.nsIFilePicker.returnOK;
    h.platform.pickerFile = { path: "/tmp/cat.gif", leafName: "cat.gif" };
    await lastPickerRender(h.ui).handlers.onAvatarClick(workModelOf(h));
    assert.equal(h.platform.promptAlerts.length, 4);
    assert.match(h.platform.promptAlerts[3].message, /Unsupported image format/);
  });

  assert.equal(logs.length, 4);
});

test("controller creates Profiles menu hooks and routes menu actions", async () => {
  const h = await setupWithProfiles();
  assert.equal(h.ui.calls.profileMenus.length, 1);
  const menu = h.ui.calls.profileMenus[0];
  assert.equal(menu.win, h.win);

  await menu.hooks.showNewProfile();
  assert.equal(h.ui.calls.modalCreates.length, 1);
  assert.equal(h.controller.getView(), "picker");

  await menu.hooks.showSettings();
  assert.equal(h.controller.getView(), "settings");

  await menu.hooks.showPicker();
  assert.equal(h.controller.isOpen(), true);

  const work = workModelOf(h);
  h.platform.seedFile(h.platform.executablePath, "binary");
  await menu.hooks.launchProfile(work);
  assert.equal(h.platform.calls.spawn.length, 1);
  assert.equal(h.platform.calls.spawn[0].arguments.includes("Work"), true);
  assert.equal(h.win.closeCalls, 0);

  h.controller.destroy();
  assert.equal(h.ui.calls.profileMenuDestroys, 1);
});
