/*
 * Zen Profile — launcher service.
 *
 * Builds and spawns Zen's launch command for another profile and handles the
 * one-shot token that suppresses the picker in the newly launched browser.
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.services = ZP.services || {};

  function create(platform, core, deps = {}) {
    function resolveSettings() {
      if (deps && deps.settings) return deps.settings;
      const services = root.ZenProfile && root.ZenProfile.services;
      return services ? services.settings : null;
    }

    function requireSettings() {
      const settings = resolveSettings();
      if (!settings) {
        throw new Error("Zen Profile settings service is not available.");
      }
      return settings;
    }

    async function launchProfile(profile) {
      if (!profile || typeof profile.canonicalName !== "string" || !profile.canonicalName.trim()) {
        throw new Error("Profile canonical name is required.");
      }

      const settings = requireSettings();
      const ctx = await platform.getPathContext();
      const platformName = ctx.platform;

      const defaultExe = platform.getExecutablePath();
      const customPath = platform.getPref("sine.zen-profile.zen.path", "");
      const executable = core.launchArgs.resolveExecutablePath(customPath, defaultExe);
      const mode = platform.getPref("sine.zen-profile.launch.mode", "direct");
      const extraArgs = platform.getPref("sine.zen-profile.launch.extra-args", "");

      const appBundlePath = core.launchArgs.appBundleFromExecutable(executable);
      const plan = core.launchArgs.buildLaunchPlan({
        platform: platformName,
        mode: mode,
        executable: executable,
        appBundlePath: appBundlePath,
        profileName: profile.canonicalName,
        extraArgs: extraArgs,
      });

      const commandToCheck = platformName === "macos" && mode === "open"
        ? "/usr/bin/open"
        : executable;
      const commandExists = await platform.exists(commandToCheck);
      if (!commandExists) {
        throw new Error(
          `Zen executable was not found at ${executable}. Set a custom path in Settings.`
        );
      }

      await settings.writeLaunchToken(profile.id);
      try {
        await platform.spawn(plan);
      } catch (error) {
        await settings.clearLaunchToken();
        throw new Error(`Failed to launch Zen: ${error.message || error}`);
      }
      return plan;
    }

    async function isSuppressed(currentProfileId) {
      const settings = requireSettings();
      if (platform.getEnv("ZEN_PROFILE_PICKER_SUPPRESS") === "1") {
        await settings.clearLaunchToken();
        return true;
      }
      if (!currentProfileId) return false;
      return await settings.consumeLaunchToken(currentProfileId);
    }

    async function resolveCurrentProfileId() {
      const services = root.ZenProfile && root.ZenProfile.services;
      const profiles = deps && deps.profiles
        ? deps.profiles
        : (services ? services.profiles : null);
      if (!profiles || typeof profiles.listProfiles !== "function") return null;
      const list = await profiles.listProfiles();
      const current = list.find((profile) => profile && profile.isCurrent);
      return current ? current.id : null;
    }

    return {
      launchProfile,
      isSuppressed,
      resolveCurrentProfileId,
    };
  }

  if (ZP.platform && ZP.core) ns.launcher = create(ZP.platform, ZP.core);
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
