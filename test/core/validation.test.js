"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const validation = require("../../src/core/validation.uc.js");

test("validates and trims profile names", () => {
  assert.deepEqual(validation.validateProfileName("  work  "), {
    valid: true,
    value: "work",
    error: null,
  });
  assert.equal(validation.validateProfileName("x".repeat(100)).valid, true);

  assert.deepEqual(validation.validateProfileName(""), {
    valid: false,
    value: "",
    error: "Profile name cannot be empty.",
  });
  assert.deepEqual(validation.validateProfileName("   "), {
    valid: false,
    value: "",
    error: "Profile name cannot be empty.",
  });
  assert.deepEqual(validation.validateProfileName("a/b"), {
    valid: false,
    value: "a/b",
    error: "Profile name contains invalid characters.",
  });
  assert.deepEqual(validation.validateProfileName("name\0null"), {
    valid: false,
    value: "name\0null",
    error: "Profile name contains invalid characters.",
  });
  assert.deepEqual(validation.validateProfileName("x".repeat(101)), {
    valid: false,
    value: "x".repeat(101),
    error: "Profile name is too long (max 100 characters).",
  });
});

test("generates an eight character lowercase alphanumeric id", () => {
  const id = validation.generateProfileId();
  assert.equal(id.length, 8);
  assert.match(id, /^[a-z0-9]{8}$/);

  assert.equal(validation.generateProfileId(() => 0), "aaaaaaaa");
  assert.equal(validation.generateProfileId(() => 0.999999999), "99999999");
});

test("detects duplicate names case-insensitively with trimming", () => {
  const profiles = [
    { canonicalName: "Work" },
    { name: "Personal" },
  ];
  assert.equal(validation.hasDuplicateName(profiles, "  work "), true);
  assert.equal(validation.hasDuplicateName(profiles, "PERSONAL"), true);
  assert.equal(validation.hasDuplicateName(profiles, "other"), false);
  assert.equal(validation.hasDuplicateName(profiles, ""), false);
});

test("supports image extensions case-insensitively with or without dot", () => {
  for (const ext of ["png", ".PNG", "jpg", ".JPG", "jpeg", ".jpeg", "webp", ".WebP"]) {
    assert.equal(validation.isSupportedImageExtension(ext), true, ext);
  }
  for (const ext of ["gif", ".svg", "", null, undefined, "pngx"]) {
    assert.equal(validation.isSupportedImageExtension(ext), false, String(ext));
  }
});
