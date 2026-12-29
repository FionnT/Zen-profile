/*
 * Zen Profile — avatars service.
 *
 * Copies a picked image into the avatars directory, records its filename in
 * settings.json, and loads avatar files as base64 data URLs for the UI.
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.services = ZP.services || {};

  function create(platform, core, deps = {}) {
    function resolveService(name) {
      if (deps && deps[name]) return deps[name];
      const services = root.ZenProfile && root.ZenProfile.services;
      return services ? services[name] : null;
    }

    function requireService(name) {
      const service = resolveService(name);
      if (!service) {
        throw new Error(`Zen Profile ${name} service is not available.`);
      }
      return service;
    }

    function extensionOf(path) {
      const base = core.paths.basename(path);
      const dot = base.lastIndexOf(".");
      if (dot <= 0 || dot === base.length - 1) return "";
      return base.slice(dot + 1).toLowerCase();
    }

    function mimeForExtension(ext) {
      const normalized = String(ext || "").toLowerCase();
      if (normalized === "jpg" || normalized === "jpeg") return "image/jpeg";
      if (normalized === "webp") return "image/webp";
      return "image/png";
    }

    function encodeBase64(bytes) {
      let data = bytes;
      if (data instanceof ArrayBuffer) {
        data = new Uint8Array(data);
      } else if (ArrayBuffer.isView(data) && !(data instanceof Uint8Array)) {
        data = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      }
      if (!data) data = new Uint8Array(0);

      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < data.length; i += chunkSize) {
        const chunk = data.subarray
          ? data.subarray(i, i + chunkSize)
          : Array.prototype.slice.call(data, i, i + chunkSize);
        binary += String.fromCharCode.apply(null, chunk);
      }
      const encode = typeof btoa === "function" ? btoa : root.btoa;
      return encode(binary);
    }

    async function selectAndSaveAvatar(win, profileId) {
      const filePicker = requireService("filePicker");
      const settings = requireService("settings");

      const picked = await filePicker.pickImage(win);
      if (!picked) return null;

      const sourcePath = picked.path;
      const ext = extensionOf(sourcePath || picked.name || "");
      if (!core.validation.isSupportedImageExtension(ext)) {
        throw new Error(
          `Unsupported image format ".${ext}". Please select a PNG, JPG, or WebP file.`
        );
      }
      if (!sourcePath) {
        throw new Error("Selected file does not have a path.");
      }

      const ctx = await platform.getPathContext();
      await platform.makeDir(ctx.avatarsDir);
      const folder = core.paths.basename(profileId);
      const filename = `${folder}.${ext}`;
      const dest = platform.joinPath(ctx.avatarsDir, filename);
      await platform.copy(sourcePath, dest);
      await settings.setAvatar(profileId, filename);
      return filename;
    }

    async function loadAvatarDataUrl(filename) {
      if (!filename) return null;
      const safe = core.paths.basename(filename);
      if (!safe) return null;

      try {
        const ctx = await platform.getPathContext();
        const path = platform.joinPath(ctx.avatarsDir, safe);
        if (!(await platform.exists(path))) return null;
        const bytes = await platform.readBytes(path);
        if (!bytes) return null;
        const mime = mimeForExtension(extensionOf(safe));
        return `data:${mime};base64,${encodeBase64(bytes)}`;
      } catch (error) {
        return null;
      }
    }

    async function findConventionalAvatar(profileId) {
      const folder = core.paths.basename(profileId);
      if (!folder) return null;
      try {
        const ctx = await platform.getPathContext();
        for (const ext of ["png", "jpg", "jpeg", "webp"]) {
          const filename = `${folder}.${ext}`;
          const path = platform.joinPath(ctx.avatarsDir, filename);
          if (await platform.exists(path)) return filename;
        }
      } catch (error) {
        return null;
      }
      return null;
    }

    async function removeAvatar(profileId) {
      const settings = requireService("settings");
      let filename = null;
      try {
        const settingsData = await settings.loadSettings();
        const entry = core.settingsStore.getProfileSettings(settingsData, profileId);
        filename = entry && entry.avatar ? entry.avatar : null;
      } catch (error) {
        filename = null;
      }
      if (!filename) {
        filename = await findConventionalAvatar(profileId);
      }

      await settings.removeAvatar(profileId);

      if (filename) {
        try {
          const safe = core.paths.basename(filename);
          if (safe) {
            const ctx = await platform.getPathContext();
            const path = platform.joinPath(ctx.avatarsDir, safe);
            await platform.remove(path);
          }
        } catch (error) {
          // Best-effort cleanup; the settings entry is already cleared.
        }
      }
      return null;
    }

    async function loadAllAvatars(profiles) {
      const list = Array.isArray(profiles) ? profiles : [];
      return Promise.all(
        list.map(async (profile) => {
          if (!profile) return profile;
          let filename = profile.avatar || null;
          if (!filename) {
            filename = await findConventionalAvatar(profile.id);
          }
          const avatar = filename
            ? await loadAvatarDataUrl(filename)
            : null;
          return Object.assign({}, profile, { avatar: avatar });
        })
      );
    }

    return {
      selectAndSaveAvatar,
      loadAvatarDataUrl,
      removeAvatar,
      loadAllAvatars,
    };
  }

  if (ZP.platform && ZP.core) ns.avatars = create(ZP.platform, ZP.core);
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
