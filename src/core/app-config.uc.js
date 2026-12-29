(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.appConfig = core.appConfig || {};

  const VALID_CONFIG_THEMES = ["system", "dark", "light"];

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function defaultAppConfig() {
    return { theme: "dark", launch_at_login: false, extra: {} };
  }

  function parseAppConfig(content) {
    if (typeof content !== "string") return defaultAppConfig();
    const trimmed = content.trim();
    if (!trimmed) return defaultAppConfig();

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      return defaultAppConfig();
    }
    if (!isPlainObject(parsed)) return defaultAppConfig();

    const config = defaultAppConfig();

    if (typeof parsed.theme === "string") {
      const theme = parsed.theme.toLowerCase();
      if (VALID_CONFIG_THEMES.indexOf(theme) !== -1) config.theme = theme;
    }
    if (typeof parsed.launch_at_login === "boolean") {
      config.launch_at_login = parsed.launch_at_login;
    }

    for (const key of Object.keys(parsed)) {
      if (key === "theme" || key === "launch_at_login") continue;
      config.extra[key] = parsed[key];
    }

    return config;
  }

  function serializeAppConfig(config) {
    const source = isPlainObject(config) ? config : {};
    const extra = isPlainObject(source.extra) ? source.extra : {};
    const theme = typeof source.theme === "string" && VALID_CONFIG_THEMES.indexOf(source.theme) !== -1
      ? source.theme
      : "dark";
    const out = {
      theme: theme,
      launch_at_login: source.launch_at_login === true,
    };
    for (const key of Object.keys(extra)) {
      if (key === "theme" || key === "launch_at_login") continue;
      out[key] = extra[key];
    }
    return JSON.stringify(out, null, 2);
  }

  const api = {
    defaultAppConfig,
    parseAppConfig,
    serializeAppConfig,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
