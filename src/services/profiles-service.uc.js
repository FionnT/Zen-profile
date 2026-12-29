/*
 * Zen Profile — profiles service.
 *
 * Lists and creates Zen profiles through nsIToolkitProfileService. This is the
 * only service that touches Zen's own profile store; profiles.ini is never
 * edited by hand.
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.services = ZP.services || {};

  function create(platform, core) {
    function toToolkitProfile(profile) {
      if (!profile) return null;
      try {
        const iface = platform.Ci && platform.Ci.nsIToolkitProfile;
        if (iface && typeof profile.QueryInterface === "function") {
          return profile.QueryInterface(iface);
        }
      } catch (error) {
        // Fall through to using the object directly (fake/plain objects in tests).
      }
      return profile;
    }

    function rootPathOf(profile) {
      try {
        const resolved = toToolkitProfile(profile);
        return resolved && resolved.rootDir ? String(resolved.rootDir.path || "") : "";
      } catch (error) {
        return "";
      }
    }

    function isCurrentProfile(profile, service, ctx, rootPath) {
      try {
        if (service.currentProfile) {
          return rootPathOf(service.currentProfile) === rootPath;
        }
      } catch (error) {
        // Fall through to the active profile directory check.
      }
      try {
        return platform.getProfileDir() === rootPath;
      } catch (error) {
        return false;
      }
    }

    function isDefaultProfile(profile, service, rootPath) {
      try {
        if (!service.defaultProfile) return false;
        return rootPathOf(service.defaultProfile) === rootPath;
      } catch (error) {
        return false;
      }
    }

    function toProfileEntry(profile, service, ctx) {
      const resolved = toToolkitProfile(profile);
      const rootPath = rootPathOf(resolved);
      const canonicalName = resolved && resolved.name !== null && resolved.name !== undefined
        ? String(resolved.name)
        : "";
      const id = core.paths.profileIdFromPath(rootPath, ctx.zenConfigDir);
      return {
        id: id,
        canonicalName: canonicalName,
        path: id,
        absolutePath: rootPath,
        isDefault: isDefaultProfile(profile, service, rootPath),
        isCurrent: isCurrentProfile(profile, service, ctx, rootPath),
      };
    }

    function readProfiles(service, ctx) {
      const entries = [];
      const enumerator = service.profiles;
      if (!enumerator) return entries;

      if (typeof enumerator.hasMoreElements === "function" && typeof enumerator.getNext === "function") {
        while (enumerator.hasMoreElements()) {
          const profile = toToolkitProfile(enumerator.getNext());
          if (!profile) continue;
          entries.push(toProfileEntry(profile, service, ctx));
        }
        return entries;
      }

      if (Array.isArray(enumerator)) {
        for (const rawProfile of enumerator) {
          const profile = toToolkitProfile(rawProfile);
          if (!profile) continue;
          entries.push(toProfileEntry(profile, service, ctx));
        }
      }
      return entries;
    }

    async function listProfiles() {
      const ctx = await platform.getPathContext();
      const service = platform.getProfileService();
      return readProfiles(service, ctx);
    }

    async function createProfile(name) {
      const validation = core.validation.validateProfileName(name);
      if (!validation.valid) {
        throw new Error(validation.error);
      }
      const trimmed = validation.value;

      const ctx = await platform.getPathContext();
      const service = platform.getProfileService();
      const existing = readProfiles(service, ctx);

      if (core.validation.hasDuplicateName(existing, trimmed)) {
        const duplicate = existing.find((profile) => {
          return String(profile.canonicalName || "").trim().toLowerCase() === trimmed.toLowerCase();
        });
        const existingName = duplicate && duplicate.canonicalName
          ? duplicate.canonicalName
          : trimmed;
        throw new Error(`A profile named "${existingName}" already exists.`);
      }

      let outdated = false;
      try {
        outdated = Boolean(service.isListOutdated);
      } catch (error) {
        outdated = false;
      }
      if (outdated) {
        throw new Error("Zen's profile list changed on disk. Restart Zen and try again.");
      }

      const profileCountBefore = (() => {
        try {
          return typeof service.profileCount === "number"
            ? service.profileCount
            : readProfiles(service, ctx).length;
        } catch (error) {
          return existing.length;
        }
      })();

      let profile;
      try {
        profile = toToolkitProfile(service.createProfile(null, trimmed, "zen-profile"));
      } catch (error) {
        throw new Error(`Failed to create profile: ${error.message || error}`);
      }
      if (!profile) {
        throw new Error("Failed to create profile: profile service returned no profile.");
      }

      // nsIToolkitProfileService.createProfile returns an existing profile when
      // a profile with the same name already exists. Detect that raced duplicate
      // by checking that the in-memory profile count actually increased.
      const profileCountAfter = (() => {
        try {
          return typeof service.profileCount === "number"
            ? service.profileCount
            : readProfiles(service, ctx).length;
        } catch (error) {
          return profileCountBefore + 1;
        }
      })();
      if (profileCountAfter <= profileCountBefore) {
        const existingName =
          profile && profile.name ? String(profile.name) : trimmed;
        throw new Error(`A profile named "${existingName}" already exists.`);
      }

      try {
        await service.asyncFlush();
      } catch (error) {
        throw new Error(`Failed to save profile list: ${error.message || error}`);
      }

      const rootPath = rootPathOf(profile);
      if (rootPath) {
        try {
          const dirExists = await platform.exists(rootPath);
          if (!dirExists) {
            await platform.makeDir(rootPath);
          }
        } catch (error) {
          throw new Error(`Failed to create profile directory: ${error.message || error}`);
        }
      }

      return toProfileEntry(profile, service, ctx);
    }

    return {
      listProfiles,
      createProfile,
    };
  }

  if (ZP.platform && ZP.core) ns.profiles = create(ZP.platform, ZP.core);
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
