/*
 * Zen Profile — privileged browser API wrapper.
 *
 * All chrome-only access lives here so services can be unit-tested against a
 * fake platform in Node. This file is a classic Sine script (loaded via
 * loadSubScript into the browser window).
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};

  const PREF_BOOL = 128;
  const PREF_INT = 64;
  const PREF_STRING = 32;

  function getPlatformName() {
    const os = Services.appinfo.OS;
    if (os === "Darwin") return "macos";
    if (os === "WINNT") return "windows";
    return "linux";
  }

  function getHomeDir() {
    try {
      return Services.dirsvc.get("Home", Ci.nsIFile).path;
    } catch {
      return "";
    }
  }

  function getEnv(name) {
    try {
      return Services.env.get(name) || "";
    } catch {
      return "";
    }
  }

  function getProfileDir() {
    try {
      return PathUtils.profileDir;
    } catch {
      return Services.dirsvc.get("ProfD", Ci.nsIFile).path;
    }
  }

  function getExecutablePath() {
    try {
      return Services.dirsvc.get("XREExeF", Ci.nsIFile).path;
    } catch {
      return "";
    }
  }

  async function exists(path) {
    try {
      return await IOUtils.exists(path);
    } catch {
      return false;
    }
  }

  async function readUTF8(path) {
    return IOUtils.readUTF8(path);
  }

  async function writeUTF8(path, text) {
    await IOUtils.writeUTF8(path, text);
  }

  async function readJSON(path) {
    return IOUtils.readJSON(path);
  }

  async function writeJSON(path, value) {
    await IOUtils.writeJSON(path, value);
  }

  async function makeDir(path) {
    await IOUtils.makeDirectory(path, {
      ignoreExisting: true,
      createAncestors: true,
    });
  }

  async function copy(source, dest) {
    await IOUtils.copy(source, dest);
  }

  async function remove(path) {
    try {
      await IOUtils.remove(path, { ignoreAbsent: true });
    } catch {
      // Best-effort cleanup.
    }
  }

  async function readBytes(path) {
    return IOUtils.read(path);
  }

  function joinPath(...parts) {
    return PathUtils.join(...parts);
  }

  async function getPathContext() {
    const platformName = getPlatformName();
    const home = getHomeDir();
    const env = {
      APPDATA: getEnv("APPDATA"),
      XDG_CONFIG_HOME: getEnv("XDG_CONFIG_HOME"),
    };
    const opts = { platform: platformName, home, env };
    const corePaths = ZP.core && ZP.core.paths;

    const pjoin = (...parts) =>
      corePaths ? corePaths.joinPath(platformName, ...parts) : joinPath(...parts);

    let zenConfigDir;
    if (platformName === "linux") {
      const xdgBase = env.XDG_CONFIG_HOME || pjoin(home, ".config");
      const xdg = pjoin(xdgBase, "zen");
      const legacy = pjoin(home, ".zen");
      if (await exists(xdg)) {
        zenConfigDir = xdg;
      } else if (await exists(legacy)) {
        zenConfigDir = legacy;
      } else {
        zenConfigDir = xdg;
      }
    } else if (corePaths) {
      zenConfigDir = corePaths.zenConfigDir({ ...opts, exists: () => false });
    } else {
      zenConfigDir = "";
    }

    const derive = (fn) => (corePaths ? corePaths[fn](opts) : "");
    return {
      platform: platformName,
      home,
      env,
      zenConfigDir,
      appDataDir: derive("appDataDir"),
      avatarsDir: derive("avatarsDir"),
      settingsPath: derive("settingsPath"),
      appConfigPath: derive("appConfigPath"),
      tokenPath: derive("tokenPath"),
    };
  }

  function getProfileService() {
    return Cc["@mozilla.org/toolkit/profile-service;1"].getService(
      Ci.nsIToolkitProfileService
    );
  }

  function createFile(path) {
    const file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
    file.initWithPath(path);
    return file;
  }

  function getPref(name, fallback) {
    try {
      const type = Services.prefs.getPrefType(name);
      if (type === PREF_BOOL) return Services.prefs.getBoolPref(name, fallback);
      if (type === PREF_INT) return Services.prefs.getIntPref(name, fallback);
      if (type === PREF_STRING) return Services.prefs.getStringPref(name, fallback);
      return fallback;
    } catch {
      return fallback;
    }
  }

  function setPref(name, value) {
    try {
      if (typeof value === "boolean") {
        Services.prefs.setBoolPref(name, value);
      } else if (typeof value === "number") {
        Services.prefs.setIntPref(name, value);
      } else {
        Services.prefs.setStringPref(name, String(value ?? ""));
      }
      return true;
    } catch (error) {
      console.error("[Zen Profile] Failed to set pref", name, error);
      return false;
    }
  }

  function prefHasUserValue(name) {
    try {
      return Services.prefs.prefHasUserValue(name);
    } catch {
      return false;
    }
  }

  function observePref(name, callback) {
    const observer = {
      observe(_subject, _topic, data) {
        if (!data || data === name) {
          try {
            callback();
          } catch (error) {
            console.error("[Zen Profile] Pref observer failed", error);
          }
        }
      },
    };
    Services.prefs.addObserver(name, observer);
    return () => {
      try {
        Services.prefs.removeObserver(name, observer);
      } catch {
        // Already removed.
      }
    };
  }

  async function spawn(plan) {
    const { Subprocess } = ChromeUtils.importESModule(
      "resource://gre/modules/Subprocess.sys.mjs"
    );
    return Subprocess.call({
      command: plan.command,
      arguments: plan.arguments || [],
      environment: plan.environment || {},
      environmentAppend: true,
      stderr: "ignore",
    });
  }

  function launchFile(path) {
    const file = createFile(path);
    if (!file.exists()) {
      throw new Error(`Path does not exist: ${path}`);
    }
    file.launch();
  }

  function openUrl(win, url) {
    try {
      if (win && typeof win.openTrustedLinkIn === "function") {
        win.openTrustedLinkIn(url, "tab", { inBackground: false });
        return;
      }
    } catch {
      // Fall through to the external protocol handler.
    }
    const uri = Services.io.newURI(url);
    Cc["@mozilla.org/uriloader/external-protocol-service;1"]
      .getService(Ci.nsIExternalProtocolService)
      .loadURI(uri);
  }

  function addUnloadListener(win, callback) {
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      try {
        callback();
      } catch (error) {
        console.error("[Zen Profile] Unload cleanup failed", error);
      }
    };
    try {
      if (typeof win.addUnloadListener === "function") {
        win.addUnloadListener(cleanup);
      }
    } catch {
      // Sine's addUnloadListener is best-effort.
    }
    win.addEventListener("unload", cleanup, { once: true });
    return cleanup;
  }

  const platform = {
    Services,
    Cc,
    Ci,
    ChromeUtils,
    IOUtils,
    PathUtils,
    getOS: getPlatformName,
    getHomeDir,
    getEnv,
    getProfileDir,
    getExecutablePath,
    exists,
    readUTF8,
    writeUTF8,
    readJSON,
    writeJSON,
    makeDir,
    copy,
    remove,
    readBytes,
    joinPath,
    getPathContext,
    getProfileService,
    createFile,
    getPref,
    setPref,
    prefHasUserValue,
    observePref,
    spawn,
    launchFile,
    openUrl,
    addUnloadListener,
  };

  ZP.platform = platform;
  if (typeof module !== "undefined" && module.exports) module.exports = platform;
})(typeof window !== "undefined" ? window : globalThis);
