"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const appConfig = require("../../src/core/app-config.uc.js");

test("default app config", () => {
  assert.deepEqual(appConfig.defaultAppConfig(), {
    theme: "dark",
    launch_at_login: false,
    extra: {},
  });
  assert.deepEqual(appConfig.parseAppConfig(""), appConfig.defaultAppConfig());
  assert.deepEqual(appConfig.parseAppConfig("not json"), appConfig.defaultAppConfig());
  assert.deepEqual(appConfig.parseAppConfig("null"), appConfig.defaultAppConfig());
});

test("invalid theme falls back to dark", () => {
  const config = appConfig.parseAppConfig(JSON.stringify({
    theme: "neon",
    launch_at_login: true,
  }));
  assert.equal(config.theme, "dark");
  assert.equal(config.launch_at_login, true);
});

test("app config roundtrip", () => {
  const config = {
    theme: "system",
    launch_at_login: true,
    extra: {},
  };
  const restored = appConfig.parseAppConfig(appConfig.serializeAppConfig(config));
  assert.equal(restored.theme, "system");
  assert.equal(restored.launch_at_login, true);
});

test("theme serialization", () => {
  for (const theme of ["dark", "light", "system"]) {
    const json = appConfig.serializeAppConfig({ theme, launch_at_login: false, extra: {} });
    assert.equal(JSON.parse(json).theme, theme);
  }
});

test("extra fields preserved and reserialized", () => {
  const json = JSON.stringify({
    theme: "dark",
    launch_at_login: false,
    future_feature: true,
    nested: { a: 1 },
  });
  const config = appConfig.parseAppConfig(json);
  assert.equal(config.theme, "dark");
  assert.equal(config.extra.future_feature, true);
  assert.deepEqual(config.extra.nested, { a: 1 });

  const out = JSON.parse(appConfig.serializeAppConfig(config));
  assert.equal(out.future_feature, true);
  assert.deepEqual(out.nested, { a: 1 });
  assert.equal(Object.prototype.hasOwnProperty.call(out, "extra"), false);
});
