"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "../..");

function loadPlatform({ os = "Linux", home = "/home/x", env = {}, existing = [] }) {
  const existingPaths = new Set(existing);
  const sandbox = {
    window: {},
    console,
    Services: {
      appinfo: { OS: os },
      dirsvc: {
        get(key) {
          if (key === "Home") return { path: home };
          throw new Error(`unexpected dirsvc key: ${key}`);
        },
      },
      env: {
        get(name) {
          return env[name] || "";
        },
      },
    },
    Ci: {},
    Cc: {},
    ChromeUtils: {},
    PathUtils: {
      join: (...parts) => parts.filter(Boolean).join("/").replace(/\/+/g, "/"),
      profileDir: `${home}/profile`,
    },
    IOUtils: {
      exists: async (p) => existingPaths.has(p),
    },
  };
  vm.createContext(sandbox);
  for (const rel of ["src/core/paths.uc.js", "src/chrome/platform.uc.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), sandbox, {
      filename: rel,
    });
  }
  return sandbox.window.ZenProfile;
}

test("Linux getPathContext uses XDG config dir and derives relative profile IDs", async () => {
  const ZP = loadPlatform({});
  const ctx = await ZP.platform.getPathContext();

  assert.equal(ctx.platform, "linux");
  assert.equal(ctx.zenConfigDir, "/home/x/.config/zen");
  assert.equal(ctx.appDataDir, "/home/x/.config/zen-profile");
  assert.equal(
    ZP.core.paths.profileIdFromPath("/home/x/.config/zen/Profiles/ab12.zen", ctx.zenConfigDir),
    "Profiles/ab12.zen"
  );
});

test("Linux getPathContext honors XDG_CONFIG_HOME and existing XDG/legacy dirs", async () => {
  const ZP = loadPlatform({ env: { XDG_CONFIG_HOME: "/home/x/custom" } });
  let ctx = await ZP.platform.getPathContext();
  assert.equal(ctx.zenConfigDir, "/home/x/custom/zen");
  assert.equal(ctx.appDataDir, "/home/x/custom/zen-profile");

  const ZPExisting = loadPlatform({ existing: ["/home/x/.config/zen"] });
  ctx = await ZPExisting.platform.getPathContext();
  assert.equal(ctx.zenConfigDir, "/home/x/.config/zen");

  const ZPLegacy = loadPlatform({ existing: ["/home/x/.zen"] });
  ctx = await ZPLegacy.platform.getPathContext();
  assert.equal(ctx.zenConfigDir, "/home/x/.zen");
});
