(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const core = ZP.core = ZP.core || {};
  const ns = core.profilesIni = core.profilesIni || {};

  const PROFILE_SECTION = /^Profile(\d+)$/;

  function parseIni(text) {
    const sections = [];
    let current = null;
    const lines = String(text === null || text === undefined ? "" : text).split(/\r\n|\n|\r/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line[0] === "#" || line[0] === ";") continue;

      if (line[0] === "[" && line[line.length - 1] === "]") {
        const name = line.slice(1, -1).trim();
        current = { name: name, props: Object.create(null) };
        sections.push(current);
        continue;
      }

      if (!current) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const value = line.slice(eq + 1).trim();
      if (!key) continue;
      current.props[key.toLowerCase()] = { key: key, value: value };
    }

    return sections;
  }

  function parseProfilesIni(text) {
    const sections = parseIni(text);
    const profiles = [];

    for (const section of sections) {
      if (!PROFILE_SECTION.test(section.name)) continue;
      const props = section.props;
      const nameProp = props.name;
      const pathProp = props.path;
      const defaultProp = props.default;

      const path = pathProp ? pathProp.value : "";
      profiles.push({
        id: path,
        name: nameProp ? nameProp.value : "Unknown",
        path: path,
        isDefault: defaultProp ? defaultProp.value === "1" : false,
      });
    }

    return profiles;
  }

  function findNextProfileN(text) {
    const sections = parseIni(text);
    let max = null;
    for (const section of sections) {
      const match = PROFILE_SECTION.exec(section.name);
      if (!match) continue;
      const n = parseInt(match[1], 10);
      if (!Number.isFinite(n)) continue;
      if (max === null || n > max) max = n;
    }
    return max === null ? 0 : max + 1;
  }

  const api = {
    parseProfilesIni,
    findNextProfileN,
  };

  Object.assign(ns, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
