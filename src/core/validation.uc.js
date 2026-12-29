(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.validation = core.validation || {};

  function validateProfileName(name) {
    const trimmed = name === null || name === undefined ? "" : String(name).trim();

    if (trimmed.length === 0) {
      return { valid: false, value: trimmed, error: "Profile name cannot be empty." };
    }
    if (trimmed.length > 100) {
      return {
        valid: false,
        value: trimmed,
        error: "Profile name is too long (max 100 characters).",
      };
    }
    if (trimmed.indexOf("/") !== -1 || trimmed.indexOf("\0") !== -1) {
      return {
        valid: false,
        value: trimmed,
        error: "Profile name contains invalid characters.",
      };
    }
    return { valid: true, value: trimmed, error: null };
  }

  function generateProfileId(random) {
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
    const rng = typeof random === "function" ? random : Math.random;
    let id = "";
    for (let i = 0; i < 8; i++) {
      let value = Number(rng());
      if (!Number.isFinite(value)) value = 0;
      if (value < 0) value = 0;
      if (value >= 1) value = 0.9999999999999999;
      id += alphabet[Math.floor(value * alphabet.length) % alphabet.length];
    }
    return id;
  }

  function hasDuplicateName(profiles, name) {
    const target = name === null || name === undefined ? "" : String(name).trim().toLowerCase();
    if (!target) return false;
    if (!Array.isArray(profiles)) return false;
    for (const profile of profiles) {
      if (!profile) continue;
      const candidate = profile.canonicalName || profile.name;
      if (candidate === null || candidate === undefined) continue;
      if (String(candidate).trim().toLowerCase() === target) return true;
    }
    return false;
  }

  function isSupportedImageExtension(ext) {
    if (ext === null || ext === undefined) return false;
    const normalized = String(ext).trim().toLowerCase().replace(/^\./, "");
    return normalized === "png" || normalized === "jpg" || normalized === "jpeg" || normalized === "webp";
  }

  const api = {
    validateProfileName,
    generateProfileId,
    hasDuplicateName,
    isSupportedImageExtension,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
