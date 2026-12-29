"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const paths = require("../../src/core/paths.uc.js");

test("joinPath uses platform separators and collapses duplicates", () => {
  assert.equal(paths.joinPath("macos", "/Users/fionn", "Library", "zen"), "/Users/fionn/Library/zen");
  assert.equal(paths.joinPath("linux", "/home/fionn//", "/.config/", "zen"), "/home/fionn/.config/zen");
  assert.equal(paths.joinPath("windows", "C:\\Users\\fionn\\", "AppData", "zen"), "C:\\Users\\fionn\\AppData\\zen");
  assert.equal(paths.joinPath("windows", "C:/Users/fionn", "AppData"), "C:\\Users\\fionn\\AppData");
  assert.equal(paths.joinPath("macos", "a", "", "b"), "a/b");
});

test("basename and normalizePath", () => {
  assert.equal(paths.basename("/a/b/c.txt"), "c.txt");
  assert.equal(paths.basename("C:\\a\\b\\c.txt"), "c.txt");
  assert.equal(paths.basename("/a/b/"), "b");
  assert.equal(paths.basename(""), "");
  assert.equal(paths.normalizePath("C:\\Users\\fionn\\zen"), "C:/Users/fionn/zen");
  assert.equal(paths.normalizePath("/a/b"), "/a/b");
});

test("appDataDir matches legacy platform directories", () => {
  assert.equal(
    paths.appDataDir({ platform: "macos", home: "/Users/fionn", env: {} }),
    "/Users/fionn/Library/Application Support/zen-profile"
  );
  assert.equal(
    paths.appDataDir({ platform: "windows", home: "C:\\Users\\fionn", env: { APPDATA: "C:\\Users\\fionn\\AppData\\Roaming" } }),
    "C:\\Users\\fionn\\AppData\\Roaming\\zen-profile"
  );
  assert.equal(
    paths.appDataDir({ platform: "linux", home: "/home/fionn", env: {} }),
    "/home/fionn/.config/zen-profile"
  );
  assert.equal(
    paths.appDataDir({ platform: "linux", home: "/home/fionn", env: { XDG_CONFIG_HOME: "/custom/config" } }),
    "/custom/config/zen-profile"
  );
});

test("zenConfigDir matches legacy platform directories", () => {
  assert.equal(
    paths.zenConfigDir({ platform: "macos", home: "/Users/fionn", env: {} }),
    "/Users/fionn/Library/Application Support/zen"
  );
  assert.equal(
    paths.zenConfigDir({ platform: "windows", home: "C:\\Users\\fionn", env: { APPDATA: "C:\\Users\\fionn\\AppData\\Roaming" } }),
    "C:\\Users\\fionn\\AppData\\Roaming\\zen"
  );

  const xdg = "/home/fionn/.config/zen";
  const legacy = "/home/fionn/.zen";

  assert.equal(
    paths.zenConfigDir({ platform: "linux", home: "/home/fionn", env: {}, exists: (p) => p === xdg }),
    xdg
  );
  assert.equal(
    paths.zenConfigDir({ platform: "linux", home: "/home/fionn", env: {}, exists: (p) => p === legacy }),
    legacy
  );
  assert.equal(
    paths.zenConfigDir({ platform: "linux", home: "/home/fionn", env: {}, exists: () => false }),
    xdg
  );
  assert.equal(
    paths.zenConfigDir({ platform: "linux", home: "/home/fionn", env: {} }),
    xdg
  );
});

test("derived app data paths", () => {
  const opts = { platform: "macos", home: "/Users/fionn", env: {} };
  assert.equal(paths.avatarsDir(opts), "/Users/fionn/Library/Application Support/zen-profile/avatars");
  assert.equal(paths.settingsPath(opts), "/Users/fionn/Library/Application Support/zen-profile/settings.json");
  assert.equal(paths.appConfigPath(opts), "/Users/fionn/Library/Application Support/zen-profile/app_config.json");
  assert.equal(paths.tokenPath(opts), "/Users/fionn/Library/Application Support/zen-profile/launch-token.json");
});

test("profileIdFromPath returns relative path inside config directory", () => {
  const configDir = "/Users/fionn/Library/Application Support/zen";
  assert.equal(
    paths.profileIdFromPath(configDir + "/Profiles/ab12cd34.zen", configDir),
    "Profiles/ab12cd34.zen"
  );
  assert.equal(
    paths.profileIdFromPath("C:\\Users\\fionn\\AppData\\Roaming\\zen\\Profiles\\ab12cd34.zen", "C:\\Users\\fionn\\AppData\\Roaming\\zen"),
    "Profiles/ab12cd34.zen"
  );
  assert.equal(
    paths.profileIdFromPath("c:/users/fionn/appdata/roaming/zen/Profiles/ab12cd34.zen", "C:/Users/fionn/AppData/Roaming/zen"),
    "Profiles/ab12cd34.zen"
  );
  assert.equal(
    paths.profileIdFromPath("/other/Profiles/ab12cd34.zen", configDir),
    "/other/Profiles/ab12cd34.zen"
  );
});
