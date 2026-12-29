"use strict";

const corePaths = require("../../src/core/paths.uc.js");

function toBytes(value) {
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  }
  return new Uint8Array(Buffer.from(String(value), "utf8"));
}

function fromBytes(bytes) {
  return Buffer.from(bytes).toString("utf8");
}

function normalize(path) {
  return corePaths.normalizePath(String(path));
}

function createFakePlatform(options = {}) {
  const platformName = options.platform || "macos";
  const home = options.home || (platformName === "windows" ? "C:\\Users\\tester" : "/Users/tester");
  const defaultEnv = platformName === "windows"
    ? { APPDATA: "C:\\Users\\tester\\AppData\\Roaming" }
    : {};
  const env = Object.assign({}, defaultEnv, options.env || {});

  const files = new Map();
  const dirs = new Set();
  const prefs = new Map();
  const userPrefs = new Set();

  const calls = {
    exists: [],
    makeDir: [],
    readUTF8: [],
    writeUTF8: [],
    writeJSON: [],
    readBytes: [],
    copy: [],
    remove: [],
    spawn: [],
    launchFile: [],
    getPref: [],
    setPref: [],
    openUrl: [],
  };

  const Ci = {
    nsIFilePicker: {
      modeOpen: 0,
      modeSave: 1,
      modeGetFolder: 2,
      filterImages: 1,
      filterAll: 0,
      filterHTML: 2,
      filterText: 4,
      filterXML: 8,
      filterXUL: 16,
      filterApps: 32,
      returnOK: 0,
      returnCancel: 1,
      returnReplace: 2,
    },
    nsIFile: { __name: "nsIFile" },
    nsIToolkitProfile: { __name: "nsIToolkitProfile" },
  };

  const platform = {
    Services: {},
    ChromeUtils: {},
    IOUtils: {},
    PathUtils: {},
    platformName,
    home,
    env,
    zenConfigDir: options.zenConfigDir || null,
    profileDir: options.profileDir || "",
    executablePath: options.executablePath !== undefined
      ? options.executablePath
      : (platformName === "macos"
        ? "/Applications/Zen.app/Contents/MacOS/zen"
        : (platformName === "windows" ? "C:\\Program Files\\Zen\\zen.exe" : "/usr/bin/zen")),
    files,
    dirs,
    prefs,
    userPrefs,
    calls,
    readErrorPaths: new Set(),
    writeErrorPaths: new Set(),
    spawnError: null,
    onSpawn: null,
    launchFileError: null,
    pickerResult: undefined,
    pickerFile: null,
    pickerError: null,
    lastPicker: null,
    pickerCreateCalls: 0,
  };

  platform.seedFile = function (path, content) {
    files.set(path, toBytes(content));
    return platform;
  };

  platform.seedDir = function (path) {
    dirs.add(path);
    return platform;
  };

  platform.hasFile = function (path) {
    return files.has(path);
  };

  platform.readFileText = function (path) {
    if (!files.has(path)) return null;
    return fromBytes(files.get(path));
  };

  platform.setPref = function (name, value) {
    calls.setPref.push({ name, value });
    if (typeof value === "boolean") {
      prefs.set(name, value);
    } else if (typeof value === "number") {
      prefs.set(name, value);
    } else {
      prefs.set(name, String(value === null || value === undefined ? "" : value));
    }
    userPrefs.add(name);
    return true;
  };

  function pathExists(target) {
    const value = String(target || "");
    if (!value) return false;
    if (files.has(value) || dirs.has(value)) return true;
    const base = normalize(value).replace(/\/+$/, "");
    if (!base) return false;
    const prefix = base + "/";
    for (const dir of dirs) {
      const normalized = normalize(dir);
      if (normalized === base || normalized.startsWith(prefix)) return true;
    }
    for (const file of files.keys()) {
      const normalized = normalize(file);
      if (normalized === base || normalized.startsWith(prefix)) return true;
    }
    return false;
  }

  function hasPathPrefix(candidate, base) {
    const normalizedCandidate = normalize(candidate);
    const normalizedBase = normalize(base).replace(/\/+$/, "");
    if (!normalizedBase) return false;
    return normalizedCandidate === normalizedBase || normalizedCandidate.startsWith(normalizedBase + "/");
  }

  function currentZenConfigDir() {
    if (platform.zenConfigDir) return platform.zenConfigDir;
    const envSnapshot = {
      APPDATA: platform.env.APPDATA || "",
      XDG_CONFIG_HOME: platform.env.XDG_CONFIG_HOME || "",
    };
    if (platformName === "linux") {
      const xdgBase = envSnapshot.XDG_CONFIG_HOME || corePaths.joinPath("linux", platform.home, ".config");
      const xdg = corePaths.joinPath("linux", xdgBase, "zen");
      const legacy = corePaths.joinPath("linux", platform.home, ".zen");
      if (pathExists(xdg)) return xdg;
      if (pathExists(legacy)) return legacy;
      return xdg;
    }
    return corePaths.zenConfigDir({
      platform: platformName,
      home: platform.home,
      env: envSnapshot,
      exists: () => false,
    });
  }

  function createProfileService() {
    const service = {
      _profiles: [],
      currentProfile: null,
      defaultProfile: null,
      isListOutdated: false,
      createCalls: [],
      asyncFlushCalls: 0,
      _nextId: 1,
    };

    Object.defineProperty(service, "profiles", {
      enumerable: true,
      configurable: true,
      get() {
        const list = service._profiles.slice();
        let index = 0;
        return {
          hasMoreElements() {
            return index < list.length;
          },
          getNext() {
            return list[index++];
          },
        };
      },
    });

    service.asyncFlush = async function () {
      service.asyncFlushCalls += 1;
      if (service.asyncFlushError) throw service.asyncFlushError;
    };

    service.createProfile = function (rootDir, name, prefix) {
      service.createCalls.push({ rootDir, name, prefix });
      if (service.createProfileError) throw service.createProfileError;
      if (typeof service._createProfileImpl === "function") {
        return service._createProfileImpl(rootDir, name, prefix);
      }
      const id = service._nextId++;
      const dirName = `${prefix || "profile"}-${id}.${name}`;
      const rootPath = platform.joinPath(currentZenConfigDir(), "Profiles", dirName);
      const profile = { name, rootDir: { path: rootPath } };
      service._profiles.push(profile);
      return profile;
    };

    return service;
  }

  platform.profileService = createProfileService();

  platform.addProfile = function (name, rootPath) {
    const profile = { name, rootDir: { path: rootPath } };
    platform.profileService._profiles.push(profile);
    return profile;
  };

  const Cc = {
    "@mozilla.org/filepicker/filepicker;1": {
      createInstance() {
        platform.pickerCreateCalls += 1;
        const picker = {
          initCalls: [],
          openCalls: 0,
          filters: [],
          init(browsingContext, title, mode) {
            this.initCalls.push({ browsingContext, title, mode });
          },
          appendFilters(filter) {
            this.filters.push(filter);
          },
          open(callback) {
            this.openCalls += 1;
            if (platform.pickerError) throw platform.pickerError;
            const result = platform.pickerResult !== undefined
              ? platform.pickerResult
              : Ci.nsIFilePicker.returnOK;
            callback(result);
          },
          get file() {
            return platform.pickerFile;
          },
        };
        platform.lastPicker = picker;
        return picker;
      },
    },
  };

  platform.Ci = Ci;
  platform.Cc = Cc;

  platform.getOS = function () {
    return platformName;
  };

  platform.getHomeDir = function () {
    return platform.home;
  };

  platform.getEnv = function (name) {
    const value = platform.env ? platform.env[name] : "";
    return value === null || value === undefined ? "" : String(value);
  };

  platform.getProfileDir = function () {
    return platform.profileDir;
  };

  platform.getExecutablePath = function () {
    return platform.executablePath;
  };

  platform.getPathContext = async function () {
    const envSnapshot = {
      APPDATA: platform.env.APPDATA || "",
      XDG_CONFIG_HOME: platform.env.XDG_CONFIG_HOME || "",
    };
    const opts = { platform: platformName, home: platform.home, env: envSnapshot };
    return {
      platform: platformName,
      home: platform.home,
      env: envSnapshot,
      zenConfigDir: currentZenConfigDir(),
      appDataDir: corePaths.appDataDir(opts),
      avatarsDir: corePaths.avatarsDir(opts),
      settingsPath: corePaths.settingsPath(opts),
      appConfigPath: corePaths.appConfigPath(opts),
      tokenPath: corePaths.tokenPath(opts),
    };
  };

  platform.exists = async function (path) {
    calls.exists.push(path);
    return pathExists(path);
  };

  platform.readUTF8 = async function (path) {
    calls.readUTF8.push(path);
    if (platform.readErrorPaths.has(path)) {
      throw new Error(`Failed to read ${path}`);
    }
    if (!files.has(path)) {
      throw new Error(`File not found: ${path}`);
    }
    return fromBytes(files.get(path));
  };

  platform.writeUTF8 = async function (path, text) {
    calls.writeUTF8.push({ path, text });
    if (platform.writeErrorPaths.has(path)) {
      throw new Error(`Failed to write ${path}`);
    }
    files.set(path, toBytes(String(text)));
  };

  platform.readJSON = async function (path) {
    const text = await platform.readUTF8(path);
    return JSON.parse(text);
  };

  platform.writeJSON = async function (path, value) {
    calls.writeJSON.push({ path, value });
    if (platform.writeErrorPaths.has(path)) {
      throw new Error(`Failed to write ${path}`);
    }
    files.set(path, toBytes(JSON.stringify(value)));
  };

  platform.makeDir = async function (path) {
    calls.makeDir.push(path);
    dirs.add(path);
  };

  platform.copy = async function (source, dest) {
    calls.copy.push({ source, dest });
    if (!files.has(source)) {
      throw new Error(`Source file not found: ${source}`);
    }
    files.set(dest, new Uint8Array(files.get(source)));
  };

  platform.remove = async function (path) {
    calls.remove.push(path);
    files.delete(path);
    dirs.delete(path);
    for (const file of Array.from(files.keys())) {
      if (hasPathPrefix(file, path)) files.delete(file);
    }
    for (const dir of Array.from(dirs)) {
      if (hasPathPrefix(dir, path)) dirs.delete(dir);
    }
  };

  platform.readBytes = async function (path) {
    calls.readBytes.push(path);
    if (platform.readErrorPaths.has(path)) {
      throw new Error(`Failed to read ${path}`);
    }
    if (!files.has(path)) {
      throw new Error(`File not found: ${path}`);
    }
    return new Uint8Array(files.get(path));
  };

  platform.joinPath = function (...parts) {
    return corePaths.joinPath(platformName, ...parts);
  };

  platform.getProfileService = function () {
    return platform.profileService;
  };

  platform.createFile = function (path) {
    return {
      path,
      exists: () => pathExists(path),
      launch: () => {
        calls.launchFile.push(path);
      },
    };
  };

  platform.getPref = function (name, fallback) {
    calls.getPref.push({ name, fallback });
    return prefs.has(name) ? prefs.get(name) : fallback;
  };

  platform.prefHasUserValue = function (name) {
    return userPrefs.has(name);
  };

  platform.observePref = function () {
    return () => {};
  };

  platform.spawn = async function (plan) {
    calls.spawn.push(plan);
    if (typeof platform.onSpawn === "function") {
      await platform.onSpawn(plan);
    }
    if (platform.spawnError) throw platform.spawnError;
    return { pid: 4242 };
  };

  platform.launchFile = async function (path) {
    calls.launchFile.push(path);
    if (platform.launchFileError) throw platform.launchFileError;
    if (!pathExists(path)) {
      throw new Error(`Path does not exist: ${path}`);
    }
  };

  platform.openUrl = function (win, url) {
    calls.openUrl.push({ win, url });
  };

  platform.addUnloadListener = function (win, callback) {
    void win;
    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      callback();
    };
  };

  return platform;
}

module.exports = {
  createFakePlatform,
};
