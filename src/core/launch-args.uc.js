(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.launchArgs = core.launchArgs || {};

  function tokenizeArgs(str) {
    if (str === null || str === undefined) return [];
    const input = String(str);
    const args = [];
    let current = "";
    let tokenStarted = false;
    let quote = null;

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quote) {
        if (ch === quote) {
          quote = null;
        } else {
          current += ch;
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        tokenStarted = true;
        continue;
      }
      if (/\s/.test(ch)) {
        if (tokenStarted) {
          args.push(current);
          current = "";
          tokenStarted = false;
        }
        continue;
      }
      current += ch;
      tokenStarted = true;
    }
    if (tokenStarted) args.push(current);
    return args;
  }

  function resolveExecutablePath(customPath, defaultExecutable) {
    if (typeof customPath === "string") {
      const trimmed = customPath.trim();
      if (trimmed) return trimmed;
    }
    return defaultExecutable;
  }

  function appBundleFromExecutable(executable) {
    if (typeof executable !== "string" || !executable) return null;
    const normalized = executable.replace(/\\/g, "/");
    if (normalized[0] !== "/") return null;
    const parts = normalized.split("/");
    let appIndex = -1;
    for (let i = 0; i < parts.length; i++) {
      if (/\.app$/i.test(parts[i])) {
        appIndex = i;
        break;
      }
    }
    if (appIndex === -1) return null;
    const bundleParts = parts.slice(0, appIndex + 1).filter(Boolean);
    if (bundleParts.length === 0) return null;
    return "/" + bundleParts.join("/");
  }

  function buildLaunchPlan(options) {
    const opts = options || {};
    const platform = opts.platform;
    const mode = opts.mode;
    const executable = opts.executable;
    const appBundlePath = opts.appBundlePath;
    const profileName = opts.profileName;

    if (typeof profileName !== "string" || !profileName.trim()) {
      throw new Error("Profile name is required");
    }

    const extra = Array.isArray(opts.extraArgs)
      ? opts.extraArgs.slice()
      : tokenizeArgs(opts.extraArgs);
    const environment = { ZEN_PROFILE_PICKER_SUPPRESS: "1" };

    if (platform === "macos" && mode === "open") {
      if (typeof appBundlePath !== "string" || !appBundlePath.trim()) {
        throw new Error("App bundle path is required for open mode");
      }
      return {
        command: "/usr/bin/open",
        arguments: ["-na", appBundlePath, "--args", "-P", profileName, ...extra],
        environment: environment,
      };
    }

    return {
      command: executable,
      arguments: ["-P", profileName, ...extra],
      environment: environment,
    };
  }

  const api = {
    tokenizeArgs,
    resolveExecutablePath,
    appBundleFromExecutable,
    buildLaunchPlan,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
