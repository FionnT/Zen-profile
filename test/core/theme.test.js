"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const theme = require("../../src/core/theme.uc.js");

test("VALID_THEMES contains supported values", () => {
  assert.deepEqual(theme.VALID_THEMES, ["system", "dark", "light"]);
});

test("normalizeTheme lowercases valid values and defaults to system", () => {
  assert.equal(theme.normalizeTheme("dark"), "dark");
  assert.equal(theme.normalizeTheme("LIGHT"), "light");
  assert.equal(theme.normalizeTheme("  System "), "system");
  assert.equal(theme.normalizeTheme("neon"), "system");
  assert.equal(theme.normalizeTheme(null), "system");
  assert.equal(theme.normalizeTheme(42), "system");
});

test("resolveTheme resolves system with prefersDark", () => {
  assert.equal(theme.resolveTheme("dark", false), "dark");
  assert.equal(theme.resolveTheme("light", true), "light");
  assert.equal(theme.resolveTheme("system", true), "dark");
  assert.equal(theme.resolveTheme("system", false), "light");
  assert.equal(theme.resolveTheme("bogus", true), "dark");
  assert.equal(theme.resolveTheme("bogus", false), "light");
});
