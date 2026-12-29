(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.theme = core.theme || {};

  const VALID_THEMES = ["system", "dark", "light"];

  function normalizeTheme(value) {
    if (typeof value !== "string") return "system";
    const normalized = value.trim().toLowerCase();
    if (VALID_THEMES.indexOf(normalized) !== -1) return normalized;
    return "system";
  }

  function resolveTheme(theme, prefersDark) {
    const normalized = normalizeTheme(theme);
    if (normalized === "system") return prefersDark ? "dark" : "light";
    return normalized;
  }

  const api = {
    VALID_THEMES,
    normalizeTheme,
    resolveTheme,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
