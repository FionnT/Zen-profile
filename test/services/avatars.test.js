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
const avatarsService = require("../../src/services/avatars.uc.js");

const core = { paths, validation, settingsStore, appConfig, theme, launchArgs };

function setup(pickImage) {
  const platform = createFakePlatform();
  const settings = settingsService.create(platform, core);
  const filePicker = { pickImage };
  const avatars = avatarsService.create(platform, core, { settings, filePicker });
  return { platform, settings, filePicker, avatars };
}

test("selectAndSaveAvatar rejects unsupported image extensions", async () => {
  const { platform, settings, avatars } = setup(async () => ({
    path: "/tmp/cat.gif",
    name: "cat.gif",
  }));

  await assert.rejects(
    () => avatars.selectAndSaveAvatar({}, "Profiles/ab12cd34.zen"),
    { message: 'Unsupported image format ".gif". Please select a PNG, JPG, or WebP file.' }
  );
  assert.equal(platform.calls.copy.length, 0);
  assert.deepEqual((await settings.loadSettings()).profiles, {});
});

test("selectAndSaveAvatar returns null when the picker is cancelled", async () => {
  const { platform, avatars } = setup(async () => null);
  assert.equal(await avatars.selectAndSaveAvatar({}, "Profiles/ab12cd34.zen"), null);
  assert.equal(platform.calls.copy.length, 0);
});

test("selectAndSaveAvatar copies the file and records its filename", async () => {
  const { platform, settings, avatars } = setup(async () => ({
    path: "/tmp/My Photo.PNG",
    name: "My Photo.PNG",
  }));
  const ctx = await platform.getPathContext();
  platform.seedFile("/tmp/My Photo.PNG", "png-bytes");
  const profileId = "Profiles/ab12cd34.zen";

  const filename = await avatars.selectAndSaveAvatar({}, profileId);

  assert.equal(filename, "ab12cd34.zen.png");
  const dest = platform.joinPath(ctx.avatarsDir, filename);
  assert.deepEqual(platform.calls.copy, [{ source: "/tmp/My Photo.PNG", dest }]);
  assert.ok(platform.calls.makeDir.includes(ctx.avatarsDir));
  assert.equal(platform.readFileText(dest), "png-bytes");
  const loaded = await settings.loadSettings();
  assert.equal(loaded.profiles[profileId].avatar, filename);
});

test("selectAndSaveAvatar uses the profile id basename for the filename", async () => {
  const { platform, avatars } = setup(async () => ({
    path: "/tmp/photo.jpeg",
    name: "photo.jpeg",
  }));
  const ctx = await platform.getPathContext();
  platform.seedFile("/tmp/photo.jpeg", "jpeg-bytes");

  const filename = await avatars.selectAndSaveAvatar({}, "Profiles/../../evil");

  assert.equal(filename, "evil.jpeg");
  assert.ok(platform.hasFile(platform.joinPath(ctx.avatarsDir, "evil.jpeg")));
});

test("loadAvatarDataUrl encodes png, jpeg, and webp files with the right mime", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const avatars = avatarsService.create(platform, core, {
    settings: settingsService.create(platform, core),
    filePicker: { pickImage: async () => null },
  });
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpgBytes = Buffer.from("jpg-bytes");
  const webpBytes = Buffer.from("webp-bytes");
  platform.seedFile(platform.joinPath(ctx.avatarsDir, "a.png"), pngBytes);
  platform.seedFile(platform.joinPath(ctx.avatarsDir, "b.jpg"), jpgBytes);
  platform.seedFile(platform.joinPath(ctx.avatarsDir, "c.webp"), webpBytes);

  assert.equal(
    await avatars.loadAvatarDataUrl("a.png"),
    `data:image/png;base64,${pngBytes.toString("base64")}`
  );
  assert.equal(
    await avatars.loadAvatarDataUrl("b.jpg"),
    `data:image/jpeg;base64,${jpgBytes.toString("base64")}`
  );
  assert.equal(
    await avatars.loadAvatarDataUrl("c.webp"),
    `data:image/webp;base64,${webpBytes.toString("base64")}`
  );
});

test("loadAvatarDataUrl sanitizes paths and returns null for missing or unreadable files", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const avatars = avatarsService.create(platform, core, {
    settings: settingsService.create(platform, core),
    filePicker: { pickImage: async () => null },
  });
  const bytes = Buffer.from("avatar");
  const safePath = platform.joinPath(ctx.avatarsDir, "avatar.png");
  platform.seedFile(safePath, bytes);

  assert.equal(
    await avatars.loadAvatarDataUrl("../../avatar.png"),
    `data:image/png;base64,${bytes.toString("base64")}`
  );
  assert.equal(await avatars.loadAvatarDataUrl("missing.png"), null);
  assert.equal(await avatars.loadAvatarDataUrl(""), null);
  assert.equal(await avatars.loadAvatarDataUrl(null), null);

  platform.readErrorPaths.add(safePath);
  assert.equal(await avatars.loadAvatarDataUrl("avatar.png"), null);
});

test("removeAvatar clears the setting and deletes the stored file", async () => {
  const { platform, settings, avatars } = setup(async () => null);
  const ctx = await platform.getPathContext();
  const profileId = "Profiles/ab12cd34.zen";
  const avatarPath = platform.joinPath(ctx.avatarsDir, "ab12cd34.zen.png");
  platform.seedFile(avatarPath, "bytes");
  await settings.setAvatar(profileId, "ab12cd34.zen.png");

  assert.equal(await avatars.removeAvatar(profileId), null);
  assert.equal(platform.hasFile(avatarPath), false);
  assert.ok(platform.calls.remove.includes(avatarPath));
  const loaded = await settings.loadSettings();
  assert.equal(loaded.profiles[profileId].avatar, null);
});

test("loadAllAvatars replaces filenames with data URLs or null", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const avatars = avatarsService.create(platform, core, {
    settings: settingsService.create(platform, core),
    filePicker: { pickImage: async () => null },
  });
  const bytes = Buffer.from("avatar");
  platform.seedFile(platform.joinPath(ctx.avatarsDir, "a.png"), bytes);

  const result = await avatars.loadAllAvatars([
    { id: "a", avatar: "a.png" },
    { id: "b", avatar: null },
    { id: "c", avatar: "missing.png" },
  ]);

  assert.equal(result[0].id, "a");
  assert.equal(result[0].avatar, `data:image/png;base64,${bytes.toString("base64")}`);
  assert.equal(result[1].avatar, null);
  assert.equal(result[2].avatar, null);
});

test("loadAllAvatars falls back to legacy <profileFolder>.<ext> files when settings has no avatar", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const avatars = avatarsService.create(platform, core, {
    settings: settingsService.create(platform, core),
    filePicker: { pickImage: async () => null },
  });
  const bytes = Buffer.from("legacy-work");
  platform.seedFile(platform.joinPath(ctx.avatarsDir, "ab12cd34.zen.jpg"), bytes);

  const result = await avatars.loadAllAvatars([
    { id: "Profiles/ab12cd34.zen", avatar: null },
    { id: "Profiles/missing", avatar: null },
  ]);

  assert.equal(
    result[0].avatar,
    `data:image/jpeg;base64,${bytes.toString("base64")}`
  );
  assert.equal(result[1].avatar, null);
});

test("removeAvatar also deletes a legacy conventional avatar file when settings has no mapping", async () => {
  const platform = createFakePlatform();
  const ctx = await platform.getPathContext();
  const profileId = "Profiles/ab12cd34.zen";
  const avatarPath = platform.joinPath(ctx.avatarsDir, "ab12cd34.zen.png");
  platform.seedFile(avatarPath, "legacy-bytes");
  const settings = settingsService.create(platform, core);
  const avatars = avatarsService.create(platform, core, {
    settings,
    filePicker: { pickImage: async () => null },
  });

  assert.equal(await avatars.removeAvatar(profileId), null);
  assert.equal(platform.hasFile(avatarPath), false);
  assert.ok(platform.calls.remove.includes(avatarPath));
});
