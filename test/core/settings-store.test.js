"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const settingsStore = require("../../src/core/settings-store.uc.js");

test("defaultSettings returns empty fresh settings", () => {
  const a = settingsStore.defaultSettings();
  const b = settingsStore.defaultSettings();
  assert.deepEqual(a, { profiles: {}, extra: {} });
  assert.notEqual(a, b);
  assert.notEqual(a.profiles, b.profiles);
});

test("empty, whitespace, and {} content yields defaults", () => {
  for (const content of ["", "   ", "{}", " \n {} \n"]) {
    assert.deepEqual(settingsStore.parseSettings(content), { profiles: {}, extra: {} });
  }
});

test("invalid JSON yields defaults", () => {
  assert.deepEqual(settingsStore.parseSettings("{not json"), { profiles: {}, extra: {} });
  assert.deepEqual(settingsStore.parseSettings("null"), { profiles: {}, extra: {} });
  assert.deepEqual(settingsStore.parseSettings("[]"), { profiles: {}, extra: {} });
});

test("migrates Format A flat avatar map", () => {
  const json = JSON.stringify({
    "Profiles/default": "avatar.png",
    "Profiles/work": "work_avatar.jpg",
  });
  const settings = settingsStore.parseSettings(json);

  assert.equal(Object.keys(settings.profiles).length, 2);
  assert.deepEqual(settings.profiles["Profiles/default"], {
    display_name: null,
    avatar: "avatar.png",
    extra: {},
  });
  assert.deepEqual(settings.profiles["Profiles/work"], {
    display_name: null,
    avatar: "work_avatar.jpg",
    extra: {},
  });
  assert.deepEqual(settings.extra, {});
});

test("migrates Format C flat profile object map", () => {
  const json = JSON.stringify({
    "Profiles/work": {
      display_name: "Work Profile",
      avatar: "work.png",
    },
  });
  const settings = settingsStore.parseSettings(json);

  assert.equal(Object.keys(settings.profiles).length, 1);
  const profile = settings.profiles["Profiles/work"];
  assert.equal(profile.display_name, "Work Profile");
  assert.equal(profile.avatar, "work.png");
  assert.deepEqual(profile.extra, {});
});

test("parses Format B and preserves extra fields", () => {
  const json = JSON.stringify({
    profiles: {
      "Profiles/work": {
        display_name: "Work",
        avatar: "work.png",
        favorite: true,
        launch_count: 42,
        custom_future_field: "hello-world",
      },
    },
    root_level_extra_field: 12345,
  });
  const settings = settingsStore.parseSettings(json);

  assert.equal(Object.keys(settings.profiles).length, 1);
  const profile = settings.profiles["Profiles/work"];
  assert.equal(profile.display_name, "Work");
  assert.equal(profile.avatar, "work.png");
  assert.equal(profile.extra.favorite, true);
  assert.equal(profile.extra.launch_count, 42);
  assert.equal(profile.extra.custom_future_field, "hello-world");
  assert.equal(settings.extra.root_level_extra_field, 12345);
});

test("normalizes missing display_name and avatar to null", () => {
  const settings = settingsStore.parseSettings(JSON.stringify({
    profiles: { "Profiles/a": { favorite: true } },
  }));
  assert.deepEqual(settings.profiles["Profiles/a"], {
    display_name: null,
    avatar: null,
    extra: { favorite: true },
  });
});

test("serializeSettings roundtrips and preserves unknown fields", () => {
  const settings = {
    profiles: {
      "Profiles/work": {
        display_name: "Work",
        avatar: "work.png",
        extra: { favorite: true, nested: { a: 1 } },
      },
    },
    extra: { root_level_extra_field: 12345 },
  };
  const serialized = settingsStore.serializeSettings(settings);
  assert.equal(serialized.includes("\n  \"profiles\""), true);
  const raw = JSON.parse(serialized);
  assert.equal(Object.prototype.hasOwnProperty.call(raw, "extra"), false);
  assert.equal(raw.root_level_extra_field, 12345);
  assert.equal(raw.profiles["Profiles/work"].favorite, true);
  assert.deepEqual(raw.profiles["Profiles/work"].nested, { a: 1 });

  const reparsed = settingsStore.parseSettings(serialized);
  assert.deepEqual(reparsed, settings);
});

test("getProfileSettings returns defaults for missing profiles", () => {
  const settings = settingsStore.defaultSettings();
  assert.deepEqual(settingsStore.getProfileSettings(settings, "Profiles/none"), {
    display_name: null,
    avatar: null,
    extra: {},
  });
  const existing = { display_name: "A", avatar: "a.png", extra: {} };
  settings.profiles["Profiles/a"] = existing;
  assert.equal(settingsStore.getProfileSettings(settings, "Profiles/a"), existing);
});

test("immutable helpers preserve other fields and do not mutate input", () => {
  const original = settingsStore.parseSettings(JSON.stringify({
    profiles: {
      "Profiles/a": {
        display_name: "Old",
        avatar: "a.png",
        favorite: true,
      },
      "Profiles/b": { display_name: "B", avatar: "b.png" },
    },
    root_extra: "keep",
  }));
  const snapshot = JSON.parse(JSON.stringify(original));

  const renamed = settingsStore.setDisplayName(original, "Profiles/a", "  New Name  ");
  assert.equal(renamed.profiles["Profiles/a"].display_name, "New Name");
  assert.equal(renamed.profiles["Profiles/a"].avatar, "a.png");
  assert.equal(renamed.profiles["Profiles/a"].extra.favorite, true);
  assert.equal(renamed.extra.root_extra, "keep");
  assert.deepEqual(original, snapshot);
  assert.notEqual(renamed, original);

  const cleared = settingsStore.setDisplayName(original, "Profiles/a", "   ");
  assert.equal(cleared.profiles["Profiles/a"].display_name, null);
  assert.equal(cleared.profiles["Profiles/a"].avatar, "a.png");

  const clearedNull = settingsStore.setDisplayName(original, "Profiles/a", null);
  assert.equal(clearedNull.profiles["Profiles/a"].display_name, null);

  const withAvatar = settingsStore.setAvatar(original, "Profiles/b", "new.webp");
  assert.equal(withAvatar.profiles["Profiles/b"].avatar, "new.webp");
  assert.equal(withAvatar.profiles["Profiles/b"].display_name, "B");
  assert.deepEqual(original, snapshot);

  const removedAvatar = settingsStore.clearAvatar(original, "Profiles/a");
  assert.equal(removedAvatar.profiles["Profiles/a"].avatar, null);
  assert.equal(removedAvatar.profiles["Profiles/a"].display_name, "Old");
  assert.deepEqual(original, snapshot);
});
