(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.settingsStore = core.settingsStore || {};

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function defaultSettings() {
    return { profiles: {}, extra: {} };
  }

  function defaultProfileSettings() {
    return { display_name: null, avatar: null, extra: {} };
  }

  function parseProfileEntry(raw) {
    const entry = defaultProfileSettings();
    if (!isPlainObject(raw)) return entry;
    for (const key of Object.keys(raw)) {
      if (key === "display_name") {
        entry.display_name = typeof raw[key] === "string" ? raw[key] : null;
      } else if (key === "avatar") {
        entry.avatar = typeof raw[key] === "string" ? raw[key] : null;
      } else {
        entry.extra[key] = raw[key];
      }
    }
    return entry;
  }

  function parseSettings(content) {
    if (typeof content !== "string") return defaultSettings();
    const trimmed = content.trim();
    if (trimmed === "" || trimmed === "{}") return defaultSettings();

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      return defaultSettings();
    }
    if (!isPlainObject(parsed)) return defaultSettings();

    const keys = Object.keys(parsed);

    // Format B: { "profiles": { ... }, ...rootExtra }
    if (Object.prototype.hasOwnProperty.call(parsed, "profiles") && isPlainObject(parsed.profiles)) {
      const settings = defaultSettings();
      for (const key of keys) {
        if (key === "profiles") continue;
        settings.extra[key] = parsed[key];
      }
      for (const id of Object.keys(parsed.profiles)) {
        settings.profiles[id] = parseProfileEntry(parsed.profiles[id]);
      }
      return settings;
    }

    // Format A: flat { "<id>": "avatar.png" }
    if (keys.length > 0 && keys.every((key) => typeof parsed[key] === "string")) {
      const settings = defaultSettings();
      for (const id of keys) {
        settings.profiles[id] = {
          display_name: null,
          avatar: parsed[id],
          extra: {},
        };
      }
      return settings;
    }

    // Format C: flat { "<id>": { display_name?, avatar?, ... } }
    if (keys.length > 0 && keys.every((key) => isPlainObject(parsed[key]))) {
      const settings = defaultSettings();
      for (const id of keys) {
        settings.profiles[id] = parseProfileEntry(parsed[id]);
      }
      return settings;
    }

    return defaultSettings();
  }

  function serializeProfileEntry(profile) {
    const source = isPlainObject(profile) ? profile : {};
    const extra = isPlainObject(source.extra) ? source.extra : {};
    const out = {
      display_name: source.display_name === undefined ? null : source.display_name,
      avatar: source.avatar === undefined ? null : source.avatar,
    };
    for (const key of Object.keys(extra)) {
      if (key === "display_name" || key === "avatar") continue;
      out[key] = extra[key];
    }
    return out;
  }

  function serializeSettings(settings) {
    const source = isPlainObject(settings) ? settings : {};
    const profiles = isPlainObject(source.profiles) ? source.profiles : {};
    const extra = isPlainObject(source.extra) ? source.extra : {};
    const out = { profiles: {} };

    for (const id of Object.keys(profiles)) {
      out.profiles[id] = serializeProfileEntry(profiles[id]);
    }
    for (const key of Object.keys(extra)) {
      if (key === "profiles") continue;
      out[key] = extra[key];
    }

    return JSON.stringify(out, null, 2);
  }

  function getProfileSettings(settings, id) {
    if (isPlainObject(settings) && isPlainObject(settings.profiles)) {
      const existing = settings.profiles[id];
      if (isPlainObject(existing)) return existing;
    }
    return defaultProfileSettings();
  }

  function cloneSettings(settings) {
    const source = isPlainObject(settings) ? settings : {};
    const profiles = isPlainObject(source.profiles) ? source.profiles : {};
    const extra = isPlainObject(source.extra) ? source.extra : {};
    const clonedProfiles = {};
    for (const id of Object.keys(profiles)) {
      clonedProfiles[id] = cloneProfileSettings(profiles[id]);
    }
    return {
      profiles: clonedProfiles,
      extra: Object.assign({}, extra),
    };
  }

  function cloneProfileSettings(profile) {
    const source = isPlainObject(profile) ? profile : {};
    const extra = isPlainObject(source.extra) ? source.extra : {};
    return {
      display_name: source.display_name === undefined ? null : source.display_name,
      avatar: source.avatar === undefined ? null : source.avatar,
      extra: Object.assign({}, extra),
    };
  }

  function setDisplayName(settings, id, displayName) {
    const next = cloneSettings(settings);
    const current = isPlainObject(next.profiles[id]) ? next.profiles[id] : defaultProfileSettings();
    const trimmed = displayName === null || displayName === undefined ? "" : String(displayName).trim();
    current.display_name = trimmed.length === 0 ? null : trimmed;
    next.profiles[id] = current;
    return next;
  }

  function setAvatar(settings, id, filename) {
    const next = cloneSettings(settings);
    const current = isPlainObject(next.profiles[id]) ? next.profiles[id] : defaultProfileSettings();
    current.avatar = typeof filename === "string" ? filename : null;
    next.profiles[id] = current;
    return next;
  }

  function clearAvatar(settings, id) {
    const next = cloneSettings(settings);
    if (isPlainObject(next.profiles[id])) {
      next.profiles[id].avatar = null;
    } else {
      const current = defaultProfileSettings();
      current.avatar = null;
      next.profiles[id] = current;
    }
    return next;
  }

  const api = {
    defaultSettings,
    parseSettings,
    serializeSettings,
    getProfileSettings,
    setDisplayName,
    setAvatar,
    clearAvatar,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
