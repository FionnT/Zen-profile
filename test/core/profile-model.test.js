"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const profileModel = require("../../src/core/profile-model.uc.js");

function sampleProfiles() {
  return [
    {
      id: "Profiles/ab12cd34.zen",
      canonicalName: "zen",
      path: "Profiles/ab12cd34.zen",
      absolutePath: "/config/Profiles/ab12cd34.zen",
      isDefault: true,
      isCurrent: false,
    },
    {
      id: "Profiles/ef56gh78.work",
      canonicalName: "work",
      path: "Profiles/ef56gh78.work",
      absolutePath: "/config/Profiles/ef56gh78.work",
      isDefault: false,
      isCurrent: false,
    },
  ];
}

test("merges display name override and keeps canonicalName unchanged", () => {
  const profiles = sampleProfiles();
  const snapshot = JSON.parse(JSON.stringify(profiles));
  const settings = {
    profiles: {
      "Profiles/ab12cd34.zen": {
        display_name: "Stellar Proof",
        avatar: "ab12cd34.zen.png",
        extra: {},
      },
    },
    extra: {},
  };

  const merged = profileModel.mergeProfiles(profiles, settings, "Profiles/ef56gh78.work");
  assert.deepEqual(profiles, snapshot);

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, "Profiles/ab12cd34.zen");
  assert.equal(merged[0].canonicalName, "zen");
  assert.equal(merged[0].displayName, "Stellar Proof");
  assert.equal(merged[0].name, "Stellar Proof");
  assert.equal(merged[0].avatar, "ab12cd34.zen.png");
  assert.equal(merged[0].isDefault, true);
  assert.equal(merged[0].isCurrent, false);

  assert.equal(merged[1].canonicalName, "work");
  assert.equal(merged[1].displayName, null);
  assert.equal(merged[1].name, "work");
  assert.equal(merged[1].avatar, null);
  assert.equal(merged[1].isCurrent, true);
});

test("respects profile isCurrent flag and tolerates missing settings", () => {
  const profiles = sampleProfiles();
  profiles[0].isCurrent = true;
  const merged = profileModel.mergeProfiles(profiles, null, null);
  assert.equal(merged[0].isCurrent, true);
  assert.equal(merged[1].isCurrent, false);
  assert.equal(merged[0].displayName, null);
  assert.equal(merged[0].name, "zen");
  assert.equal(merged[0].avatar, null);
});

test("passes through path, absolutePath, and isDefault", () => {
  const profiles = sampleProfiles();
  const merged = profileModel.mergeProfiles(profiles, { profiles: {}, extra: {} }, null);
  assert.equal(merged[0].path, "Profiles/ab12cd34.zen");
  assert.equal(merged[0].absolutePath, "/config/Profiles/ab12cd34.zen");
  assert.equal(merged[1].isDefault, false);
});
