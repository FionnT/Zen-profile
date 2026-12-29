/*
 * Zen Profile — file picker service.
 *
 * Wraps nsIFilePicker so avatar selection can be mocked in Node tests.
 */
(function (root) {
  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.services = ZP.services || {};

  function create(platform) {
    async function pickImage(win) {
      try {
        const browsingContext = win && win.browsingContext;
        if (!browsingContext) {
          throw new Error("window has no browsing context");
        }
        const picker = platform.Cc["@mozilla.org/filepicker/filepicker;1"].createInstance(
          platform.Ci.nsIFilePicker
        );
        picker.init(
          browsingContext,
          "Choose avatar",
          platform.Ci.nsIFilePicker.modeOpen
        );
        if (typeof picker.appendFilters === "function") {
          picker.appendFilters(platform.Ci.nsIFilePicker.filterImages);
        }
        const result = await new Promise((resolve) => picker.open(resolve));
        if (result !== platform.Ci.nsIFilePicker.returnOK) {
          return null;
        }
        const file = picker.file;
        if (!file) return null;
        return {
          path: file.path,
          name: file.leafName,
        };
      } catch (error) {
        throw new Error(`Failed to open file picker: ${error.message || error}`);
      }
    }

    return {
      pickImage,
    };
  }

  if (ZP.platform && ZP.core) ns.filePicker = create(ZP.platform, ZP.core);
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
