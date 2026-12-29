/*
 * Zen Profile — Profiles menu integration.
 *
 * Zen ships Firefox's #profiles-menu in the menubar but hides it behind
 * browser.profiles.enabled=false. This module unhides it and populates it with
 * the mod's profiles (avatars, display names, current marker) plus actions.
 */
(function (root) {
  "use strict";

  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.ui = ZP.ui || {};

  const XUL_NS = "http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul";
  const DEFAULT_AVATAR = "chrome://browser/skin/fxa/avatar-empty.svg";

  function createXULElement(doc, tag) {
    if (doc && typeof doc.createXULElement === "function") {
      return doc.createXULElement(tag);
    }
    return doc.createElementNS(XUL_NS, tag);
  }

  function create(win, hooks) {
    const doc = win && win.document;
    const menu = doc && doc.getElementById("profiles-menu");
    const popup = doc && doc.getElementById("menu_ProfilesPopup");
    const h = hooks || {};

    if (!menu || !popup) {
      return {
        refresh: async function () {},
        destroy: function () {},
      };
    }

    const originalChildren = Array.from(popup.childNodes || []);
    const wasHidden = Boolean(menu.hidden);
    let destroyed = false;
    let populateSeq = 0;
    let originalToggle = null;
    let wrappedToggle = false;

    function unhideMenu() {
      if (destroyed) return;
      menu.hidden = false;
      menu.removeAttribute("hidden");
    }

    try {
      const gp = win.gProfiles;
      if (gp && typeof gp.toggleProfileMenus === "function") {
        originalToggle = gp.toggleProfileMenus;
        gp.toggleProfileMenus = function (enabled) {
          try {
            originalToggle.call(gp, enabled);
          } catch (error) {
            // Ignore and keep the mod's menu visible.
          }
          unhideMenu();
        };
        wrappedToggle = true;
      }
    } catch (error) {
      // gProfiles is an implementation detail; capture listener still works.
    }

    function clearPopup() {
      while (popup.firstChild) {
        popup.removeChild(popup.firstChild);
      }
    }

    function addAction(id, label, callback, accelText) {
      const item = createXULElement(doc, "menuitem");
      item.id = id;
      item.setAttribute("label", label);
      if (accelText) item.setAttribute("acceltext", accelText);
      item.addEventListener("command", function (event) {
        try {
          event.stopPropagation();
        } catch (error) {
          // Ignore event quirks.
        }
        if (typeof callback === "function") callback();
      });
      popup.appendChild(item);
      return item;
    }

    function appendActions() {
      popup.appendChild(createXULElement(doc, "menuseparator"));
      addAction("zen-profile-menu-new", "New Profile…", h.showNewProfile);
      addAction(
        "zen-profile-menu-open",
        "Open Profile Picker…",
        h.showPicker,
        "Alt+Shift+P"
      );
      addAction("zen-profile-menu-settings", "Settings…", h.showSettings);
    }

    function renderProfiles(models) {
      clearPopup();
      const sorted = models.slice().sort(function (a, b) {
        if (Boolean(a.isCurrent) !== Boolean(b.isCurrent)) {
          return a.isCurrent ? -1 : 1;
        }
        return String(a.name || "").localeCompare(String(b.name || ""));
      });

      for (const profile of sorted) {
        const item = createXULElement(doc, "menuitem");
        item.classList.add(
          "menuitem-iconic",
          "menuitem-iconic-profile",
          "zen-profile-menu-item"
        );
        item.setAttribute("data-zp-profile-id", profile.id);
        item.setAttribute("image", profile.avatar || DEFAULT_AVATAR);
        item.setAttribute("tooltiptext", profile.name || profile.canonicalName || "");

        if (profile.isCurrent) {
          item.classList.add("current");
          if (doc.l10n && typeof doc.l10n.setAttributes === "function") {
            doc.l10n.setAttributes(item, "menu-profiles-current", {
              profileName: profile.name || profile.canonicalName || "",
            });
          } else {
            item.setAttribute("label", `${profile.name} (current)`);
          }
        } else {
          item.setAttribute("label", profile.name || profile.canonicalName || "");
        }

        item.addEventListener("command", function (event) {
          try {
            event.stopPropagation();
          } catch (error) {
            // Ignore event quirks.
          }
          if (profile.isCurrent) {
            if (typeof h.showPicker === "function") h.showPicker();
          } else if (typeof h.launchProfile === "function") {
            h.launchProfile(profile);
          }
        });
        popup.appendChild(item);
      }

      appendActions();
    }

    function renderError(error) {
      clearPopup();
      const item = createXULElement(doc, "menuitem");
      item.setAttribute("label", "Couldn't load profiles");
      item.setAttribute("disabled", "true");
      item.setAttribute("tooltiptext", String((error && error.message) || error));
      popup.appendChild(item);
      appendActions();
    }

    async function populate() {
      if (destroyed) return;
      const seq = ++populateSeq;
      const services = ZP.services;
      const core = ZP.core;
      if (!services || !core) return;
      try {
        const raw = await services.profiles.listProfiles();
        const current = raw.find(function (profile) {
          return profile.isCurrent;
        });
        const settings = await services.settings.loadSettings();
        let models = core.profileModel.mergeProfiles(
          raw,
          settings,
          current ? current.id : null
        );
        models = await services.avatars.loadAllAvatars(models);
        if (destroyed || seq !== populateSeq) return;
        renderProfiles(models);
      } catch (error) {
        if (destroyed || seq !== populateSeq) return;
        renderError(error);
      }
    }

    function onPopupShowing(event) {
      try {
        event.stopPropagation();
      } catch (error) {
        // Ignore.
      }
      populate().catch(function (error) {
        console.error("[Zen Profile] Failed to populate Profiles menu:", error);
      });
    }

    popup.addEventListener("popupshowing", onPopupShowing, true);
    unhideMenu();
    populate().catch(function (error) {
      console.error("[Zen Profile] Failed to populate Profiles menu:", error);
    });

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      try {
        popup.removeEventListener("popupshowing", onPopupShowing, true);
      } catch (error) {
        // Already removed.
      }
      if (wrappedToggle) {
        try {
          const gp = win.gProfiles;
          if (gp && originalToggle) gp.toggleProfileMenus = originalToggle;
        } catch (error) {
          // Window is going away.
        }
      }
      try {
        clearPopup();
        for (const node of originalChildren) {
          popup.appendChild(node);
        }
        if (wasHidden) menu.hidden = true;
      } catch (error) {
        // Window is going away.
      }
    }

    return {
      refresh: populate,
      destroy: destroy,
    };
  }

  ns.profileMenu = { create };

  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
