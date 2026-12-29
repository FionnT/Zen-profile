(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.profileModel = core.profileModel || {};

  function mergeProfiles(profiles, settings, currentProfileId) {
    const list = Array.isArray(profiles) ? profiles : [];
    const settingsProfiles = settings && settings.profiles && typeof settings.profiles === "object"
      ? settings.profiles
      : {};

    return list.map((profile) => {
      const id = profile.id;
      const setting = settingsProfiles[id];
      const displayName = setting && setting.display_name ? setting.display_name : null;
      const canonicalName = profile.canonicalName !== undefined && profile.canonicalName !== null
        ? profile.canonicalName
        : (profile.name !== undefined && profile.name !== null ? profile.name : "");
      const avatar = setting && setting.avatar ? setting.avatar : null;
      const isCurrent = Boolean(profile.isCurrent) || (currentProfileId !== undefined && currentProfileId !== null && profile.id === currentProfileId);

      return {
        id: id,
        canonicalName: canonicalName,
        displayName: displayName,
        name: displayName || canonicalName,
        path: profile.path,
        absolutePath: profile.absolutePath,
        isDefault: Boolean(profile.isDefault),
        isCurrent: isCurrent,
        avatar: avatar,
      };
    });
  }

  const api = {
    mergeProfiles,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
