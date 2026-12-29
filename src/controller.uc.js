/*
 * Zen Profile — controller.
 *
 * Wires the UI views to the profile/settings/avatar/launcher services.
 * One controller lives per browser window; the overlay can be dismissed and
 * reopened with Alt+Shift+P without recreating the controller.
 */
(function (root) {
  "use strict";

  const ZP = root.ZenProfile = root.ZenProfile || {};
  const VERSION = "1.1.0";

  function errorMessage(error) {
    if (typeof error === "string") return error;
    if (error && typeof error.message === "string") return error.message;
    return String(error);
  }

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = String(target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return target.isContentEditable === true;
  }

  function create(win) {
    const doc = win.document;
    const platform = ZP.platform;
    const core = ZP.core;
    const services = ZP.services;
    const ui = ZP.ui;

    let destroyed = false;
    let overlay = null;
    let modal = null;
    let view = "picker";
    let profiles = [];
    let loading = false;
    let error = null;
    let currentProfileId = null;
    let themePref = "system";
    let settingsDir = "";
    let platformName = "unknown";
    let showingPromise = null;
    let profileMenu = null;

    const mediaQuery = typeof win.matchMedia === "function"
      ? win.matchMedia("(prefers-color-scheme: dark)")
      : null;

    function prefersDark() {
      return Boolean(mediaQuery && mediaQuery.matches);
    }

    function resolvedTheme() {
      return core.theme.resolveTheme(themePref, prefersDark());
    }

    function applyTheme() {
      if (overlay && !overlay.isDestroyed()) {
        overlay.setTheme(resolvedTheme());
      }
    }

    function reportError(message) {
      console.error("[Zen Profile]", message);
      try {
        platform.Services.prompt.alert(win, "Zen Profile", String(message));
      } catch {
        // Prompt may be unavailable in some windows; the console log remains.
      }
    }

    function render() {
      if (!overlay || overlay.isDestroyed()) return;
      if (view === "settings") {
        ui.settingsView.render(
          doc,
          overlay.content,
          {
            theme: themePref,
            settingsDir: settingsDir,
            version: VERSION,
            platform: platformName,
          },
          {
            onThemeChange: handleThemeChange,
            onOpenFolder: handleOpenFolder,
            onBack: handleBack,
            onOpenUrl: handleOpenUrl,
          }
        );
        return;
      }

      ui.pickerView.render(
        doc,
        overlay.content,
        {
          profiles: profiles,
          loading: loading,
          error: error,
          currentProfileId: currentProfileId,
          version: VERSION,
        },
        {
          onLaunch: handleLaunch,
          onNewProfile: openNewProfileModal,
          onAvatarClick: handleAvatarClick,
          onAvatarRemove: handleAvatarRemove,
          onRename: handleRename,
          onContinue: dismiss,
          onRetry: refreshProfiles,
          onOpenSettings: openSettings,
        }
      );
    }

    async function refreshProfiles() {
      if (!overlay || overlay.isDestroyed()) return;
      loading = true;
      error = null;
      render();
      try {
        const raw = await services.profiles.listProfiles();
        const current = raw.find((profile) => profile.isCurrent) || null;
        currentProfileId = current ? current.id : null;
        const settings = await services.settings.loadSettings();
        let models = core.profileModel.mergeProfiles(raw, settings, currentProfileId);
        models = await services.avatars.loadAllAvatars(models);
        profiles = models;
      } catch (err) {
        error = errorMessage(err);
        profiles = [];
        currentProfileId = null;
      } finally {
        loading = false;
      }
      render();
    }

    function closeModal() {
      if (!modal) return;
      try {
        modal.destroy();
      } catch {
        // Already gone.
      }
      modal = null;
    }

    function openNewProfileModal() {
      if (!overlay || overlay.isDestroyed() || modal) return;
      modal = ui.newProfileModal.createModal(doc, {
        onClose: closeModal,
        onCreate: async (name, launchAfter) => {
          try {
            const created = await services.profiles.createProfile(name);
            await refreshProfiles();
            closeModal();
            if (launchAfter) {
              const model =
                profiles.find((profile) => profile.id === created.id) || created;
              await launchProfile(model);
            }
          } catch (err) {
            throw errorMessage(err);
          }
        },
      });
      overlay.root.appendChild(modal.element);
      try {
        modal.focus();
      } catch {
        // Focus is best-effort.
      }
    }

    async function handleLaunch(profile) {
      if (!profile) return;
      if (profile.isCurrent || profile.id === currentProfileId) {
        dismiss();
        return;
      }
      await launchProfile(profile);
    }

    async function launchProfile(profile) {
      try {
        await services.launcher.launchProfile(profile);
        const closeAfter = platform.getPref(
          "sine.zen-profile.close-window-after-launch",
          true
        );
        if (closeAfter) {
          try {
            win.close();
          } catch {
            dismiss();
          }
        } else {
          dismiss();
        }
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function handleAvatarClick(profile) {
      if (!profile) return;
      try {
        const filename = await services.avatars.selectAndSaveAvatar(win, profile.id);
        if (!filename) return;
        const dataUrl = await services.avatars.loadAvatarDataUrl(filename);
        profiles = profiles.map((item) =>
          item.id === profile.id ? Object.assign({}, item, { avatar: dataUrl }) : item
        );
        render();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function handleAvatarRemove(profile) {
      if (!profile) return;
      try {
        await services.avatars.removeAvatar(profile.id);
        profiles = profiles.map((item) =>
          item.id === profile.id ? Object.assign({}, item, { avatar: null }) : item
        );
        render();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function handleRename(profile, newName) {
      if (!profile) return;
      try {
        await services.settings.renameProfile(profile.id, newName);
        const trimmed = String(newName || "").trim();
        profiles = profiles.map((item) => {
          if (item.id !== profile.id) return item;
          const displayName = trimmed ? trimmed : null;
          return Object.assign({}, item, {
            displayName: displayName,
            name: displayName || item.canonicalName,
          });
        });
        render();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function openSettings() {
      if (!overlay || overlay.isDestroyed()) return;
      closeModal();
      view = "settings";
      try {
        settingsDir = await services.settings.getSettingsDir();
      } catch {
        settingsDir = "";
      }
      render();
    }

    function handleBack() {
      view = "picker";
      render();
    }

    function handleThemeChange(theme) {
      themePref = core.theme.normalizeTheme(theme);
      platform.setPref("sine.zen-profile.theme", themePref);
      applyTheme();
      render();
    }

    async function handleOpenFolder() {
      try {
        await services.settings.openSettingsFolder();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    function handleOpenUrl(url) {
      try {
        platform.openUrl(win, url);
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function showNewProfile() {
      try {
        await show();
        openNewProfileModal();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function showSettings() {
      try {
        await show();
        await openSettings();
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    async function launchProfileFromMenu(profile) {
      if (!profile) return;
      try {
        await services.launcher.launchProfile(profile);
      } catch (err) {
        reportError(errorMessage(err));
      }
    }

    function dismiss() {
      closeModal();
      if (overlay) {
        try {
          overlay.destroy();
        } catch {
          // Already destroyed.
        }
        overlay = null;
      }
      view = "picker";
      try {
        if (win.gURLBar && typeof win.gURLBar.focus === "function") {
          win.gURLBar.focus();
        }
      } catch {
        // Focus restoration is best-effort.
      }
    }

    async function show() {
      if (destroyed) return;
      if (overlay) return;
      if (showingPromise) return showingPromise;

      showingPromise = (async () => {
        try {
          themePref = await services.settings.ensureThemeMigrated();
        } catch {
          themePref = core.theme.normalizeTheme(
            platform.getPref("sine.zen-profile.theme", "system")
          );
        }
        platformName = platform.getOS();
        try {
          settingsDir = await services.settings.getSettingsDir();
        } catch {
          settingsDir = "";
        }

        overlay = ui.overlay.createOverlay(win);
        overlay.setTheme(resolvedTheme());
        view = "picker";
        loading = true;
        error = null;
        profiles = [];
        render();
        await refreshProfiles();
      })().finally(() => {
        showingPromise = null;
      });

      return showingPromise;
    }

    function handleKeydown(event) {
      const key = String(event.key || "").toLowerCase();
      const code = String(event.code || "");
      const mod = event.ctrlKey || event.metaKey;
      const isP = code === "KeyP" || key === "p";
      const isN = code === "KeyN" || key === "n";
      const isComma = code === "Comma" || key === ",";

      // Reopen/toggle the picker without restarting Zen. Use event.code so
      // macOS Option+Shift+P (which produces "Π") still works.
      if (event.altKey && event.shiftKey && !mod && isP) {
        event.preventDefault();
        event.stopPropagation();
        if (overlay) dismiss();
        else show().catch((err) => reportError(errorMessage(err)));
        return;
      }

      if (!overlay) return;

      // Let inputs (inline rename, modal fields) handle their own keys first.
      if (isEditableTarget(event.target)) return;

      if (mod && !event.altKey && isN) {
        if (view === "picker" && !modal) {
          event.preventDefault();
          event.stopPropagation();
          openNewProfileModal();
        }
        return;
      }

      if (mod && !event.altKey && isComma) {
        if (view !== "settings") {
          event.preventDefault();
          event.stopPropagation();
          openSettings();
        }
        return;
      }

      if (key === "escape") {
        if (modal) {
          event.preventDefault();
          event.stopPropagation();
          closeModal();
        } else if (view === "settings") {
          event.preventDefault();
          event.stopPropagation();
          view = "picker";
          render();
        } else {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
      }
    }

    function handleMediaChange() {
      if (themePref !== "system") return;
      applyTheme();
    }

    const prefObservers = [];
    try {
      prefObservers.push(
        platform.observePref("sine.zen-profile.theme", () => {
          themePref = core.theme.normalizeTheme(
            platform.getPref("sine.zen-profile.theme", "system")
          );
          applyTheme();
          if (overlay && view === "settings") render();
        })
      );
    } catch {
      // Pref observers are optional.
    }

    try {
      if (ui && ui.profileMenu && typeof ui.profileMenu.create === "function") {
        profileMenu = ui.profileMenu.create(win, {
          showPicker: function () {
            show().catch(function (err) {
              reportError(errorMessage(err));
            });
          },
          showNewProfile: showNewProfile,
          showSettings: showSettings,
          launchProfile: launchProfileFromMenu,
        });
      }
    } catch (err) {
      console.error("[Zen Profile] Failed to create Profiles menu:", err);
    }

    win.addEventListener("keydown", handleKeydown, true);
    if (mediaQuery) {
      if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", handleMediaChange);
      } else if (typeof mediaQuery.addListener === "function") {
        mediaQuery.addListener(handleMediaChange);
      }
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      closeModal();
      dismiss();
      if (profileMenu) {
        try {
          profileMenu.destroy();
        } catch {
          // Already gone.
        }
        profileMenu = null;
      }
      win.removeEventListener("keydown", handleKeydown, true);
      if (mediaQuery) {
        if (typeof mediaQuery.removeEventListener === "function") {
          mediaQuery.removeEventListener("change", handleMediaChange);
        } else if (typeof mediaQuery.removeListener === "function") {
          mediaQuery.removeListener(handleMediaChange);
        }
      }
      for (const unsubscribe of prefObservers) {
        try {
          if (typeof unsubscribe === "function") unsubscribe();
        } catch {
          // Already removed.
        }
      }
      prefObservers.length = 0;
    }

    return {
      show,
      showNewProfile,
      showSettings,
      dismiss,
      destroy,
      isOpen: () => Boolean(overlay),
      getView: () => view,
      refreshProfileMenu: () => (profileMenu ? profileMenu.refresh() : Promise.resolve()),
    };
  }

  ZP.controller = { create };

  if (typeof module !== "undefined" && module.exports) module.exports = { create };
})(typeof window !== "undefined" ? window : globalThis);
