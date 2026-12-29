(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.paths = core.paths || {};

  function separatorFor(platform) {
    return platform === "windows" ? "\\" : "/";
  }

  function joinPath(platform, ...parts) {
    const sep = separatorFor(platform);
    const rawParts = parts.filter((part) => part !== null && part !== undefined).map(String);
    if (rawParts.length === 0) return "";

    let leading = false;
    for (const part of rawParts) {
      if (part.length === 0) continue;
      if (part[0] === "/" || part[0] === "\\") leading = true;
      break;
    }

    const components = [];
    for (const part of rawParts) {
      const pieces = part.split(/[\\/]+/);
      for (const piece of pieces) {
        if (piece) components.push(piece);
      }
    }

    const joined = components.join(sep);
    if (!leading) return joined;
    if (platform === "windows" && joined.length === 0) return sep;
    return sep + joined;
  }

  function basename(path) {
    if (path === null || path === undefined) return "";
    const str = String(path);
    const pieces = str.split(/[\\/]+/).filter(Boolean);
    return pieces.length ? pieces[pieces.length - 1] : "";
  }

  function normalizePath(path) {
    if (path === null || path === undefined) return "";
    return String(path).replace(/\\/g, "/");
  }

  function appDataDir(options) {
    const opts = options || {};
    const platform = opts.platform;
    const home = opts.home || "";
    const env = opts.env || {};

    if (platform === "macos") {
      return joinPath(platform, home, "Library", "Application Support", "zen-profile");
    }
    if (platform === "windows") {
      return joinPath(platform, env.APPDATA || "", "zen-profile");
    }
    const configHome = env.XDG_CONFIG_HOME || joinPath(platform, home, ".config");
    return joinPath(platform, configHome, "zen-profile");
  }

  function zenConfigDir(options) {
    const opts = options || {};
    const platform = opts.platform;
    const home = opts.home || "";
    const env = opts.env || {};
    const exists = typeof opts.exists === "function" ? opts.exists : function () { return false; };

    if (platform === "macos") {
      return joinPath(platform, home, "Library", "Application Support", "zen");
    }
    if (platform === "windows") {
      return joinPath(platform, env.APPDATA || "", "zen");
    }

    const configHome = env.XDG_CONFIG_HOME || joinPath(platform, home, ".config");
    const xdg = joinPath(platform, configHome, "zen");
    if (exists(xdg)) return xdg;
    const legacy = joinPath(platform, home, ".zen");
    if (exists(legacy)) return legacy;
    return xdg;
  }

  function avatarsDir(options) {
    const opts = options || {};
    return joinPath(opts.platform, appDataDir(opts), "avatars");
  }

  function settingsPath(options) {
    const opts = options || {};
    return joinPath(opts.platform, appDataDir(opts), "settings.json");
  }

  function appConfigPath(options) {
    const opts = options || {};
    return joinPath(opts.platform, appDataDir(opts), "app_config.json");
  }

  function tokenPath(options) {
    const opts = options || {};
    return joinPath(opts.platform, appDataDir(opts), "launch-token.json");
  }

  function isWindowsLikePath(path) {
    return /^[A-Za-z]:\//.test(path) || /^\/\//.test(path);
  }

  function profileIdFromPath(absPath, configDir) {
    const abs = normalizePath(absPath);
    const dir = normalizePath(configDir);
    if (!dir) return abs;

    const dirWithSlash = dir.endsWith("/") ? dir : dir + "/";
    const caseInsensitive = isWindowsLikePath(abs) || isWindowsLikePath(dir);
    const cmpAbs = caseInsensitive ? abs.toLowerCase() : abs;
    const cmpDir = caseInsensitive ? dirWithSlash.toLowerCase() : dirWithSlash;

    if (cmpAbs.startsWith(cmpDir)) {
      return abs.slice(dirWithSlash.length);
    }
    if (cmpAbs === (caseInsensitive ? dir.toLowerCase() : dir)) {
      return "";
    }
    return abs;
  }

  const api = {
    joinPath,
    basename,
    normalizePath,
    appDataDir,
    zenConfigDir,
    avatarsDir,
    settingsPath,
    appConfigPath,
    tokenPath,
    profileIdFromPath,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
