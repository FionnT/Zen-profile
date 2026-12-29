/*
 * Zen Profile — startup bootstrap.
 *
 * Loaded once per browser window by Sine. Waits for Zen's startup to settle,
 * claims the one-shot startup slot for this process, checks suppression and
 * preferences, then opens the profile picker overlay.
 */
(function (root) {
  "use strict";

  const ZP = root.ZenProfile = root.ZenProfile || {};

  function getStartupKey(platform) {
    try {
      const info = platform.Services.startup.getStartupInfo();
      if (info && info.process && typeof info.process.getTime === "function") {
        return String(info.process.getTime());
      }
    } catch {
      // Fall through.
    }
    try {
      return String(platform.Services.appinfo.processID || Date.now());
    } catch {
      return String(Date.now());
    }
  }

  function waitForStartup(win, platform) {
    return new Promise((resolve) => {
      let finished = false;
      let timer = null;

      const observer = {
        observe(_subject, topic) {
          if (topic === "sessionstore-windows-restored") finish();
        },
      };

      function finish() {
        if (finished) return;
        finished = true;
        if (timer) clearTimeout(timer);
        try {
          platform.Services.obs.removeObserver(observer, "sessionstore-windows-restored");
        } catch {
          // Already removed.
        }
        try {
          win.removeEventListener("unload", finish);
        } catch {
          // Window is gone.
        }
        resolve();
      }

      try {
        platform.Services.obs.addObserver(observer, "sessionstore-windows-restored");
      } catch {
        // Observer unavailable; timeout/delayed-startup fallback still works.
      }
      try {
        win.addEventListener("unload", finish, { once: true });
      } catch {
        // Ignore.
      }

      // Fallback if sessionstore-windows-restored already fired or never fires.
      timer = setTimeout(finish, 1800);

      try {
        const delayed = win.gBrowserInit && win.gBrowserInit.delayedStartupFinished;
        if (delayed && typeof delayed.then === "function") {
          delayed
            .then(() => {
              if (!win.gZenStartup || win.gZenStartup.isReady !== false) {
                setTimeout(finish, 150);
              }
            })
            .catch(() => {});
        } else if (win.gZenStartup && win.gZenStartup.isReady) {
          setTimeout(finish, 150);
        }
      } catch {
        // Best-effort readiness check.
      }
    });
  }

  async function init(win) {
    if (!win || !win.document || !win.gBrowser) return;
    const platform = ZP.platform;
    if (!platform || !ZP.controller || !ZP.services || !ZP.ui) return;
    if (!win.document.getElementById("browser")) return;

    // Replace a previous controller if the mod was reloaded in this window.
    if (win.__zenProfileController) {
      try {
        win.__zenProfileController.destroy();
      } catch {
        // Old controller may already be destroyed.
      }
      win.__zenProfileController = null;
    }

    const controller = ZP.controller.create(win);
    win.__zenProfileController = controller;

    platform.addUnloadListener(win, () => {
      if (win.__zenProfileController === controller) {
        win.__zenProfileController = null;
      }
      controller.destroy();
    });

    const startupKey = getStartupKey(platform);
    const handledKey = platform.getPref("sine.zen-profile._startup-handled", "");
    if (handledKey === startupKey) {
      // Another window in this process already handled startup.
      return;
    }
    // Claim immediately so restored sibling windows don't also show the picker.
    platform.setPref("sine.zen-profile._startup-handled", startupKey);

    await waitForStartup(win, platform);

    if (platform.getPref("sine.zen-profile.picker.enabled", true) !== true) {
      return;
    }

    let currentProfile = null;
    try {
      const list = await ZP.services.profiles.listProfiles();
      currentProfile = list.find((profile) => profile.isCurrent) || null;
    } catch (error) {
      console.warn("[Zen Profile] Could not read profiles during startup:", error);
    }

    const launcherProfile = String(
      platform.getPref("sine.zen-profile.launcher-profile", "") || ""
    ).trim();
    if (launcherProfile) {
      const matches =
        currentProfile &&
        (currentProfile.canonicalName === launcherProfile ||
          currentProfile.id === launcherProfile);
      if (!matches) return;
    }

    try {
      const suppressed = await ZP.services.launcher.isSuppressed(
        currentProfile ? currentProfile.id : null
      );
      if (suppressed) return;
    } catch (error) {
      console.warn("[Zen Profile] Suppression check failed:", error);
    }

    await controller.show();
  }

  ZP.bootstrap = { init };

  const win = typeof window !== "undefined" ? window : null;
  if (win) {
    init(win).catch((error) => {
      console.error("[Zen Profile] Bootstrap failed:", error);
    });
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { init };
})(typeof window !== "undefined" ? window : globalThis);
