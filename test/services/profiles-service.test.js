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
const profilesService = require("../../src/services/profiles-service.uc.js");

const core = { paths, validation, settingsStore, appConfig, theme, launchArgs };

test("listProfiles maps profile service entries with current and default flags", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const zenPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ab12cd34.zen");
  const workPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ef56gh78.work");
  const first = platform.addProfile("Zen", zenPath);
  platform.addProfile("Work", workPath);
  platform.profileService.currentProfile = first;
  platform.profileService.defaultProfile = first;

  const service = profilesService.create(platform, core);
  const list = await service.listProfiles();

  assert.deepEqual(list, [
    {
      id: "Profiles/ab12cd34.zen",
      canonicalName: "Zen",
      path: "Profiles/ab12cd34.zen",
      absolutePath: zenPath,
      isDefault: true,
      isCurrent: true,
    },
    {
      id: "Profiles/ef56gh78.work",
      canonicalName: "Work",
      path: "Profiles/ef56gh78.work",
      absolutePath: workPath,
      isDefault: false,
      isCurrent: false,
    },
  ]);
});

test("listProfiles falls back to the active profile directory when currentProfile is null", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const zenPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ab12cd34.zen");
  const workPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ef56gh78.work");
  platform.addProfile("Zen", zenPath);
  platform.addProfile("Work", workPath);
  platform.profileService.currentProfile = null;
  platform.profileDir = workPath;

  const service = profilesService.create(platform, core);
  const list = await service.listProfiles();

  assert.equal(list[0].isCurrent, false);
  assert.equal(list[1].isCurrent, true);
});

test("createProfile rejects invalid names", async () => {
  const platform = createFakePlatform();
  const service = profilesService.create(platform, core);

  await assert.rejects(
    () => service.createProfile("   "),
    { message: "Profile name cannot be empty." }
  );
  await assert.rejects(
    () => service.createProfile("a/b"),
    { message: "Profile name contains invalid characters." }
  );
  assert.equal(platform.profileService.createCalls.length, 0);
});

test("createProfile rejects duplicate names case-insensitively", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  platform.addProfile("Work", platform.joinPath(ctx.zenConfigDir, "Profiles", "work.zen"));
  const service = profilesService.create(platform, core);

  await assert.rejects(
    () => service.createProfile("  work  "),
    { message: 'A profile named "Work" already exists.' }
  );
  assert.equal(platform.profileService.createCalls.length, 0);
  assert.equal(platform.profileService.asyncFlushCalls, 0);
});

test("createProfile rejects when the profile list is outdated", async () => {
  const platform = createFakePlatform();
  platform.profileService.isListOutdated = true;
  const service = profilesService.create(platform, core);

  await assert.rejects(
    () => service.createProfile("New Profile"),
    { message: "Zen's profile list changed on disk. Restart Zen and try again." }
  );
  assert.equal(platform.profileService.createCalls.length, 0);
});

test("createProfile creates, flushes, ensures directory, and returns profile shape", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const existingPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ab12cd34.zen");
  platform.addProfile("Zen", existingPath);
  const newPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "new12345.Research");
  platform.profileService._createProfileImpl = (rootDir, name, prefix) => {
    const profile = { name, rootDir: { path: newPath } };
    platform.profileService._profiles.push(profile);
    return profile;
  };

  const service = profilesService.create(platform, core);
  const created = await service.createProfile("  Research  ");

  assert.deepEqual(platform.profileService.createCalls, [
    { rootDir: null, name: "Research", prefix: "zen-profile" },
  ]);
  assert.equal(platform.profileService.asyncFlushCalls, 1);
  assert.ok(platform.calls.makeDir.includes(newPath));
  assert.deepEqual(created, {
    id: "Profiles/new12345.Research",
    canonicalName: "Research",
    path: "Profiles/new12345.Research",
    absolutePath: newPath,
    isDefault: false,
    isCurrent: false,
  });
});

test("createProfile does not make the directory when it already exists", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const newPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "new12345.Research");
  platform.seedDir(newPath);
  platform.profileService._createProfileImpl = (rootDir, name) => {
    const profile = { name, rootDir: { path: newPath } };
    platform.profileService._profiles.push(profile);
    return profile;
  };

  const service = profilesService.create(platform, core);
  await service.createProfile("Research");

  assert.equal(platform.calls.makeDir.includes(newPath), false);
});

test("createProfile wraps createProfile and flush errors", async () => {
  const platform = createFakePlatform();
  const service = profilesService.create(platform, core);

  platform.profileService.createProfileError = new Error("boom");
  await assert.rejects(
    () => service.createProfile("Work"),
    { message: "Failed to create profile: boom" }
  );

  platform.profileService.createProfileError = null;
  platform.profileService.asyncFlushError = new Error("flush failed");
  await assert.rejects(
    () => service.createProfile("Work"),
    { message: "Failed to save profile list: flush failed" }
  );
});

test("createProfile rejects when the service returns a raced existing profile", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const existingPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ab12cd34.zen");
  const existing = platform.addProfile("Zen", existingPath);
  platform.seedDir(existingPath);
  platform.profileService._createProfileImpl = () => existing;

  const service = profilesService.create(platform, core);
  await assert.rejects(
    () => service.createProfile("Fresh Name"),
    { message: 'A profile named "Zen" already exists.' }
  );
});

test("listProfiles QueryInterfaces nsISimpleEnumerator entries to nsIToolkitProfile", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const existingPath = platform.joinPath(ctx.zenConfigDir, "Profiles", "ab12cd34.zen");
  const real = platform.addProfile("Work", existingPath);
  platform.profileService._profiles = [
    {
      QueryInterface(iface) {
        assert.equal(iface, platform.Ci.nsIToolkitProfile);
        return real;
      },
    },
  ];
  platform.profileService.currentProfile = {
    QueryInterface(iface) {
      assert.equal(iface, platform.Ci.nsIToolkitProfile);
      return real;
    },
  };
  platform.profileService.defaultProfile = {
    QueryInterface(iface) {
      assert.equal(iface, platform.Ci.nsIToolkitProfile);
      return real;
    },
  };

  const service = profilesService.create(platform, core);
  const profiles = await service.listProfiles();

  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].canonicalName, "Work");
  assert.equal(profiles[0].id, "Profiles/ab12cd34.zen");
  assert.equal(profiles[0].absolutePath, existingPath);
  assert.equal(profiles[0].isCurrent, true);
  assert.equal(profiles[0].isDefault, true);
});
