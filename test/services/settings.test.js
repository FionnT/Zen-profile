"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const paths = require("../../src/core/paths.uc.js");
const validation = require("../../src/core/validation.uc.js");
const settingsStore = require("../../src/core/settings-store.uc.js");
const appConfig = require("../../src/core/app-config.uc.js");
const theme = require("../../src/core/theme.uc.js");
const launchArgs = require("../../src/core/launch-args.uc.js");
const { createFakePlatform } = require("../helpers/fake-platform.js");
const settingsService = require("../../src/services/settings.uc.js");

const core = { paths, validation, settingsStore, appConfig, theme, launchArgs };

test("loadSettings returns defaults when settings.json is missing", async () => {
  const platform = createFakePlatform();
  const service = settingsService.create(platform, core);
  assert.deepEqual(await service.loadSettings(), { profiles: {}, extra: {} });
});

test("saveSettings and loadSettings round-trip", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);
  const settings = {
    profiles: {
      "Profiles/a": {
        display_name: "Work",
        avatar: "a.png",
        extra: { favorite: true },
      },
    },
    extra: { root_field: 42 },
  };

  await service.saveSettings(settings);

  assert.ok(platform.calls.makeDir.includes(ctx.appDataDir));
  const text = platform.readFileText(ctx.settingsPath);
  assert.ok(text.endsWith("\n"));
  assert.deepEqual(await service.loadSettings(), settings);
});

test("loadSettings returns defaults for corrupt settings and propagates read errors", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);

  platform.seedFile(ctx.settingsPath, "{ not json");
  assert.deepEqual(await service.loadSettings(), { profiles: {}, extra: {} });

  platform.readErrorPaths.add(ctx.settingsPath);
  await assert.rejects(() => service.loadSettings(), /Failed to read/);
});

test("renameProfile, setAvatar, and removeAvatar update persisted settings", async () => {
  const platform = createFakePlatform();
  const service = settingsService.create(platform, core);

  await service.renameProfile("Profiles/a", "  Work  ");
  let loaded = await service.loadSettings();
  assert.equal(loaded.profiles["Profiles/a"].display_name, "Work");

  await service.setAvatar("Profiles/a", "a.png");
  loaded = await service.loadSettings();
  assert.equal(loaded.profiles["Profiles/a"].avatar, "a.png");
  assert.equal(loaded.profiles["Profiles/a"].display_name, "Work");

  await service.removeAvatar("Profiles/a");
  loaded = await service.loadSettings();
  assert.equal(loaded.profiles["Profiles/a"].avatar, null);
  assert.equal(loaded.profiles["Profiles/a"].display_name, "Work");
});

test("loadAppConfig returns default, parses existing config, and falls back on errors", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);

  assert.deepEqual(await service.loadAppConfig(), {
    theme: "dark",
    launch_at_login: false,
    extra: {},
  });

  platform.seedFile(
    ctx.appConfigPath,
    JSON.stringify({ theme: "light", launch_at_login: true, future_field: "kept" })
  );
  assert.deepEqual(await service.loadAppConfig(), {
    theme: "light",
    launch_at_login: true,
    extra: { future_field: "kept" },
  });

  platform.seedFile(ctx.appConfigPath, "not json");
  assert.deepEqual(await service.loadAppConfig(), {
    theme: "dark",
    launch_at_login: false,
    extra: {},
  });

  platform.readErrorPaths.add(ctx.appConfigPath);
  assert.deepEqual(await service.loadAppConfig(), {
    theme: "dark",
    launch_at_login: false,
    extra: {},
  });
});

test("ensureThemeMigrated respects an existing theme pref user value", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  platform.setPref("sine.zen-profile.theme", "light");
  platform.seedFile(ctx.appConfigPath, JSON.stringify({ theme: "dark" }));
  const before = platform.calls.setPref.length;
  const service = settingsService.create(platform, core);

  assert.equal(await service.ensureThemeMigrated(), "light");
  assert.equal(platform.calls.setPref.length, before);

  platform.setPref("sine.zen-profile.theme", "bogus");
  assert.equal(await service.ensureThemeMigrated(), "system");
});

test("ensureThemeMigrated migrates theme from app_config.json when no pref exists", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  platform.seedFile(ctx.appConfigPath, JSON.stringify({ theme: "light" }));
  const service = settingsService.create(platform, core);

  assert.equal(await service.ensureThemeMigrated(), "light");
  assert.equal(platform.getPref("sine.zen-profile.theme", "system"), "light");
  assert.equal(platform.prefHasUserValue("sine.zen-profile.theme"), true);
});

test("ensureThemeMigrated defaults to system without pref or app_config", async () => {
  const platform = createFakePlatform();
  const service = settingsService.create(platform, core);

  assert.equal(await service.ensureThemeMigrated(), "system");
  assert.equal(platform.calls.setPref.length, 0);
});

test("launch token can be written, consumed once, and cleared", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);
  const before = Date.now();

  const written = await service.writeLaunchToken("Profiles/a", 5000);
  assert.equal(written.profileId, "Profiles/a");
  assert.ok(written.expires >= before + 5000);
  assert.ok(platform.calls.makeDir.includes(ctx.appDataDir));
  assert.ok(platform.hasFile(ctx.tokenPath));

  const stored = JSON.parse(platform.readFileText(ctx.tokenPath));
  assert.deepEqual(stored, { profileId: "Profiles/a", expires: written.expires });

  assert.equal(await service.consumeLaunchToken("Profiles/a"), true);
  assert.equal(platform.hasFile(ctx.tokenPath), false);
  assert.equal(await service.consumeLaunchToken("Profiles/a"), false);

  await service.writeLaunchToken("Profiles/a");
  await service.clearLaunchToken();
  assert.equal(platform.hasFile(ctx.tokenPath), false);
  await service.clearLaunchToken();
});

test("consumeLaunchToken rejects expired and mismatched tokens", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);

  await service.writeLaunchToken("Profiles/a", 60000);
  assert.equal(await service.consumeLaunchToken("Profiles/b"), false);
  assert.equal(platform.hasFile(ctx.tokenPath), true);

  await service.writeLaunchToken("Profiles/a", -1000);
  assert.equal(await service.consumeLaunchToken("Profiles/a"), false);
  assert.equal(platform.hasFile(ctx.tokenPath), false);

  platform.seedFile(ctx.tokenPath, "{ broken");
  assert.equal(await service.consumeLaunchToken("Profiles/a"), false);
  assert.equal(platform.hasFile(ctx.tokenPath), false);
});

test("getSettingsDir and openSettingsFolder expose the app data directory", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const service = settingsService.create(platform, core);

  assert.equal(await service.getSettingsDir(), ctx.appDataDir);

  await service.openSettingsFolder();
  assert.ok(platform.calls.makeDir.includes(ctx.appDataDir));
  assert.deepEqual(platform.calls.launchFile, [ctx.appDataDir]);
});
