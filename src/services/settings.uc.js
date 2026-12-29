/*
 * Zen Profile — settings service.
 *
 * Persists per-profile metadata (settings.json), legacy app configuration
 * (app_config.json), theme migration, and the one-shot launch token.
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.services = ZP.services || {};

  const THEME_PREF = "sine.zen-profile.theme";

  function create(platform, core, deps = {}) {
    void deps;

    async function loadSettings() {
      const ctx = await platform.getPathContext();
      if (!(await platform.exists(ctx.settingsPath))) {
        return core.settingsStore.defaultSettings();
      }
      const content = await platform.readUTF8(ctx.settingsPath);
      return core.settingsStore.parseSettings(content);
    }

    async function saveSettings(settings) {
      const ctx = await platform.getPathContext();
      await platform.makeDir(ctx.appDataDir);
      await platform.writeUTF8(
        ctx.settingsPath,
        core.settingsStore.serializeSettings(settings) + "\n"
      );
      return settings;
    }

    async function renameProfile(profileId, displayName) {
      const settings = await loadSettings();
      const next = core.settingsStore.setDisplayName(settings, profileId, displayName);
      await saveSettings(next);
      return next;
    }

    async function setAvatar(profileId, filename) {
      const settings = await loadSettings();
      const next = core.settingsStore.setAvatar(settings, profileId, filename);
      await saveSettings(next);
      return next;
    }

    async function removeAvatar(profileId) {
      const settings = await loadSettings();
      const next = core.settingsStore.clearAvatar(settings, profileId);
      await saveSettings(next);
      return next;
    }

    async function loadAppConfig() {
      const ctx = await platform.getPathContext();
      if (!(await platform.exists(ctx.appConfigPath))) {
        return core.appConfig.defaultAppConfig();
      }
      try {
        const content = await platform.readUTF8(ctx.appConfigPath);
        return core.appConfig.parseAppConfig(content);
      } catch (error) {
        return core.appConfig.defaultAppConfig();
      }
    }

    async function ensureThemeMigrated() {
      if (platform.prefHasUserValue(THEME_PREF)) {
        return core.theme.normalizeTheme(platform.getPref(THEME_PREF, "system"));
      }

      const ctx = await platform.getPathContext();
      if (!(await platform.exists(ctx.appConfigPath))) {
        return "system";
      }

      let theme = "system";
      try {
        const content = await platform.readUTF8(ctx.appConfigPath);
        const config = core.appConfig.parseAppConfig(content);
        theme = core.theme.normalizeTheme(config.theme);
      } catch (error) {
        theme = core.theme.normalizeTheme(core.appConfig.defaultAppConfig().theme);
      }
      platform.setPref(THEME_PREF, theme);
      return theme;
    }

    async function writeLaunchToken(profileId, ttlMs = 60000) {
      const ctx = await platform.getPathContext();
      await platform.makeDir(ctx.appDataDir);
      const token = {
        profileId: profileId,
        expires: Date.now() + ttlMs,
      };
      await platform.writeJSON(ctx.tokenPath, token);
      return token;
    }

    async function consumeLaunchToken(profileId) {
      const ctx = await platform.getPathContext();
      if (!(await platform.exists(ctx.tokenPath))) return false;

      let token = null;
      try {
        token = await platform.readJSON(ctx.tokenPath);
      } catch (error) {
        await platform.remove(ctx.tokenPath);
        return false;
      }

      if (!token || typeof token !== "object") {
        await platform.remove(ctx.tokenPath);
        return false;
      }

      const expires = typeof token.expires === "number" ? token.expires : NaN;
      if (!Number.isFinite(expires) || Date.now() >= expires) {
        await platform.remove(ctx.tokenPath);
        return false;
      }

      if (token.profileId === profileId) {
        await platform.remove(ctx.tokenPath);
        return true;
      }
      return false;
    }

    async function clearLaunchToken() {
      const ctx = await platform.getPathContext();
      await platform.remove(ctx.tokenPath);
    }

    async function getSettingsDir() {
      const ctx = await platform.getPathContext();
      return ctx.appDataDir;
    }

    async function openSettingsFolder() {
      const ctx = await platform.getPathContext();
      await platform.makeDir(ctx.appDataDir);
      await platform.launchFile(ctx.appDataDir);
    }

    return {
      loadSettings,
      saveSettings,
      renameProfile,
      setAvatar,
      removeAvatar,
      loadAppConfig,
      ensureThemeMigrated,
      writeLaunchToken,
      consumeLaunchToken,
      clearLaunchToken,
      getSettingsDir,
      openSettingsFolder,
    };
  }

  if (ZP.platform && ZP.core) ns.settings = create(ZP.platform, ZP.core);
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
