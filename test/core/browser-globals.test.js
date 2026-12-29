"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "../..");

function loadCoreIntoBrowserGlobal() {
  const theme = JSON.parse(fs.readFileSync(path.join(ROOT, "theme.json"), "utf8"));
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);

  const coreScripts = Object.keys(theme.scripts).filter((scriptPath) =>
    scriptPath.startsWith("src/core/")
  );
  assert.ok(coreScripts.length >= 8, "expected core scripts in theme.json");

  for (const scriptPath of coreScripts) {
    const source = fs.readFileSync(path.join(ROOT, scriptPath), "utf8");
    vm.runInContext(source, sandbox, { filename: scriptPath });
  }

  return sandbox.window.ZenProfile;
}

test("core scripts register nested namespaces on window.ZenProfile.core", () => {
  const ZP = loadCoreIntoBrowserGlobal();
  const expected = [
    "paths",
    "validation",
    "profilesIni",
    "settingsStore",
    "appConfig",
    "profileModel",
    "launchArgs",
    "theme",
  ];

  for (const name of expected) {
    assert.ok(ZP.core, "ZP.core should exist");
    assert.equal(typeof ZP.core[name], "object", `ZP.core.${name} should be an object`);
    assert.ok(
      Object.keys(ZP.core[name]).length > 0,
      `ZP.core.${name} should expose functions`
    );
  }

  // Regression: the controller previously failed with "core.theme is undefined"
  // because core modules attached directly to ZP.core instead of ZP.core.theme.
  assert.equal(ZP.core.theme.normalizeTheme("Dark"), "dark");
  assert.equal(ZP.core.theme.resolveTheme("system", true), "dark");
  assert.equal(ZP.core.validation.validateProfileName("  Work  ").value, "Work");
  assert.equal(
    ZP.core.paths.basename("/Users/x/Library/Application Support/zen/Profiles/a.b"),
    "a.b"
  );
  assert.equal(typeof ZP.core.launchArgs.buildLaunchPlan, "function");
  assert.equal(typeof ZP.core.profileModel.mergeProfiles, "function");
  assert.equal(typeof ZP.core.settingsStore.parseSettings, "function");
  assert.equal(typeof ZP.core.profilesIni.parseProfilesIni, "function");
  assert.equal(typeof ZP.core.appConfig.parseAppConfig, "function");
});
