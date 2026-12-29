"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const launchArgs = require("../../src/core/launch-args.uc.js");

test("tokenizeArgs splits whitespace and respects quotes", () => {
  assert.deepEqual(launchArgs.tokenizeArgs(""), []);
  assert.deepEqual(launchArgs.tokenizeArgs("   "), []);
  assert.deepEqual(launchArgs.tokenizeArgs("--new-instance --no-remote"), ["--new-instance", "--no-remote"]);
  assert.deepEqual(
    launchArgs.tokenizeArgs('--foo "hello world" --bar=\'a b\''),
    ["--foo", "hello world", "--bar=a b"]
  );
  assert.deepEqual(launchArgs.tokenizeArgs("--name=\"My Profile\""), ["--name=My Profile"]);
});

test("resolveExecutablePath prefers trimmed custom path", () => {
  assert.equal(launchArgs.resolveExecutablePath("  /opt/zen/zen  ", "/usr/bin/zen"), "/opt/zen/zen");
  assert.equal(launchArgs.resolveExecutablePath("", "/usr/bin/zen"), "/usr/bin/zen");
  assert.equal(launchArgs.resolveExecutablePath("   ", "/usr/bin/zen"), "/usr/bin/zen");
  assert.equal(launchArgs.resolveExecutablePath(null, "/usr/bin/zen"), "/usr/bin/zen");
});

test("appBundleFromExecutable extracts macOS app bundle", () => {
  assert.equal(
    launchArgs.appBundleFromExecutable("/Applications/Zen.app/Contents/MacOS/zen"),
    "/Applications/Zen.app"
  );
  assert.equal(
    launchArgs.appBundleFromExecutable("/Users/fionn/Applications/Zen Browser.app/Contents/MacOS/zen"),
    "/Users/fionn/Applications/Zen Browser.app"
  );
  assert.equal(launchArgs.appBundleFromExecutable("/usr/bin/zen"), null);
  assert.equal(launchArgs.appBundleFromExecutable("C:\\Program Files\\Zen\\zen.exe"), null);
  assert.equal(launchArgs.appBundleFromExecutable(""), null);
});

test("direct launch plans for each platform", () => {
  for (const platform of ["macos", "windows", "linux"]) {
    const plan = launchArgs.buildLaunchPlan({
      platform,
      mode: "direct",
      executable: platform === "windows" ? "C:\\Zen\\zen.exe" : "/usr/bin/zen",
      profileName: "Profiles/ab12cd34.zen",
      extraArgs: "",
    });
    assert.equal(plan.command, platform === "windows" ? "C:\\Zen\\zen.exe" : "/usr/bin/zen");
    assert.deepEqual(plan.arguments, ["-P", "Profiles/ab12cd34.zen"]);
    assert.deepEqual(plan.environment, { ZEN_PROFILE_PICKER_SUPPRESS: "1" });
  }
});

test("open launch plan for macOS", () => {
  const plan = launchArgs.buildLaunchPlan({
    platform: "macos",
    mode: "open",
    executable: "/Applications/Zen.app/Contents/MacOS/zen",
    appBundlePath: "/Applications/Zen.app",
    profileName: "work",
    extraArgs: '--new-instance "--profile "',
  });
  assert.equal(plan.command, "/usr/bin/open");
  assert.deepEqual(plan.arguments, [
    "-na",
    "/Applications/Zen.app",
    "--args",
    "-P",
    "work",
    "--new-instance",
    "--profile ",
  ]);
  assert.deepEqual(plan.environment, { ZEN_PROFILE_PICKER_SUPPRESS: "1" });
});

test("open mode requires appBundlePath", () => {
  assert.throws(() => {
    launchArgs.buildLaunchPlan({
      platform: "macos",
      mode: "open",
      executable: "/Applications/Zen.app/Contents/MacOS/zen",
      profileName: "work",
    });
  }, /app bundle/i);
});

test("extra args with quotes are tokenized", () => {
  const plan = launchArgs.buildLaunchPlan({
    platform: "linux",
    mode: "direct",
    executable: "/usr/bin/zen",
    profileName: "work",
    extraArgs: "--title 'My Work' --flag",
  });
  assert.deepEqual(plan.arguments, ["-P", "work", "--title", "My Work", "--flag"]);
});

test("empty or whitespace profile name throws", () => {
  for (const profileName of ["", "   ", null, undefined]) {
    assert.throws(() => {
      launchArgs.buildLaunchPlan({
        platform: "linux",
        mode: "direct",
        executable: "/usr/bin/zen",
        profileName,
      });
    }, /Profile name is required/);
  }
});
