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
const launcherService = require("../../src/services/launcher.uc.js");

const core = { paths, validation, settingsStore, appConfig, theme, launchArgs };

function setup(options) {
  const platform = createFakePlatform(options);
  const settings = settingsService.create(platform, core);
  const launcher = launcherService.create(platform, core, { settings });
  return { platform, settings, launcher };
}

test("launchProfile builds a direct plan with canonicalName and writes the token before spawn", async () => {
  const { platform, launcher } = setup();
  const ctx = await platform.getPathContext();
  platform.seedFile(platform.executablePath, "binary");
  let tokenAtSpawn = null;
  platform.onSpawn = async () => {
    tokenAtSpawn = platform.hasFile(ctx.tokenPath)
      ? JSON.parse(platform.readFileText(ctx.tokenPath))
      : null;
  };

  const profile = {
    id: "Profiles/work",
    canonicalName: "Profiles/work.zen",
    displayName: "Pretty Work",
  };
  const plan = await launcher.launchProfile(profile);

  assert.equal(plan.command, platform.executablePath);
  assert.deepEqual(plan.arguments, ["-P", "Profiles/work.zen"]);
  assert.deepEqual(plan.environment, { ZEN_PROFILE_PICKER_SUPPRESS: "1" });
  assert.equal(platform.calls.spawn.length, 1);
  assert.deepEqual(platform.calls.spawn[0], plan);
  assert.ok(tokenAtSpawn);
  assert.equal(tokenAtSpawn.profileId, "Profiles/work");
  assert.equal(platform.hasFile(ctx.tokenPath), true);
});

test("launchProfile supports macOS open mode, custom executable path, and extra args", async () => {
  const { platform, launcher } = setup();
  platform.setPref("sine.zen-profile.launch.mode", "open");
  platform.setPref("sine.zen-profile.launch.extra-args", '--new-instance "--foo bar"');
  platform.seedFile("/usr/bin/open", "open");
  const profile = { id: "Profiles/work", canonicalName: "Profiles/work.zen" };

  const plan = await launcher.launchProfile(profile);

  assert.equal(plan.command, "/usr/bin/open");
  assert.deepEqual(plan.arguments, [
    "-na",
    "/Applications/Zen.app",
    "--args",
    "-P",
    "Profiles/work.zen",
    "--new-instance",
    "--foo bar",
  ]);

  const custom = setup();
  custom.platform.setPref("sine.zen-profile.zen.path", "/opt/zen/zen");
  custom.platform.seedFile("/opt/zen/zen", "binary");
  const customPlan = await custom.launcher.launchProfile(profile);
  assert.equal(customPlan.command, "/opt/zen/zen");
});

test("launchProfile requires canonicalName and never falls back to displayName", async () => {
  const { platform, launcher } = setup();
  platform.seedFile(platform.executablePath, "binary");

  await assert.rejects(
    () => launcher.launchProfile({ id: "Profiles/a", displayName: "Display Only" }),
    /canonical/i
  );
  assert.equal(platform.calls.spawn.length, 0);
});

test("launchProfile reports a missing executable without spawning or writing a token", async () => {
  const { platform, launcher } = setup();
  const ctx = await platform.getPathContext();
  const profile = { id: "Profiles/a", canonicalName: "Profiles/a.zen" };

  await assert.rejects(
    () => launcher.launchProfile(profile),
    {
      message:
        `Zen executable was not found at ${platform.executablePath}. ` +
        "Set a custom path in Settings.",
    }
  );
  assert.equal(platform.calls.spawn.length, 0);
  assert.equal(platform.hasFile(ctx.tokenPath), false);
});

test("launchProfile clears the token and wraps spawn failures", async () => {
  const { platform, launcher } = setup();
  const ctx = await platform.getPathContext();
  platform.seedFile(platform.executablePath, "binary");
  platform.spawnError = new Error("boom");
  let tokenSeen = false;
  platform.onSpawn = async () => {
    tokenSeen = platform.hasFile(ctx.tokenPath);
  };

  await assert.rejects(
    () => launcher.launchProfile({ id: "Profiles/a", canonicalName: "Profiles/a.zen" }),
    { message: "Failed to launch Zen: boom" }
  );
  assert.equal(tokenSeen, true);
  assert.equal(platform.hasFile(ctx.tokenPath), false);
  assert.equal(platform.calls.spawn.length, 1);
});

test("isSuppressed honors the suppress env var and consumes the launch token", async () => {
  const { platform, settings, launcher } = setup();
  const ctx = await platform.getPathContext();

  platform.env.ZEN_PROFILE_PICKER_SUPPRESS = "1";
  await settings.writeLaunchToken("Profiles/a");
  assert.equal(await launcher.isSuppressed("Profiles/a"), true);
  assert.equal(platform.hasFile(ctx.tokenPath), false);

  platform.env.ZEN_PROFILE_PICKER_SUPPRESS = "";
  await settings.writeLaunchToken("Profiles/a");
  assert.equal(await launcher.isSuppressed("Profiles/a"), true);
  assert.equal(platform.hasFile(ctx.tokenPath), false);
  assert.equal(await launcher.isSuppressed("Profiles/a"), false);
});

test("isSuppressed returns false without consuming the token when there is no current profile", async () => {
  const { platform, settings, launcher } = setup();
  const ctx = await platform.getPathContext();
  await settings.writeLaunchToken("Profiles/a");

  assert.equal(await launcher.isSuppressed(null), false);
  assert.equal(platform.hasFile(ctx.tokenPath), true);
});
