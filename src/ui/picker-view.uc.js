(function (root) {
  "use strict";

  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.ui = ZP.ui || {};

  const XHTML_NS = "http://www.w3.org/1999/xhtml";

  function createElement(doc, tag) {
    if (doc && typeof doc.createElementNS === "function") {
      return doc.createElementNS(XHTML_NS, tag);
    }
    return doc.createElement(tag);
  }

  function appendIcon(doc, parent, name, size) {
    const Z = root.ZenProfile;
    const icons = Z && Z.ui && Z.ui.icons;
    if (icons && typeof icons.svgIcon === "function") {
      const svg = icons.svgIcon(doc, name, size);
      if (svg) parent.appendChild(svg);
    }
  }

  function clearContainer(container) {
    if (!container) return;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
  }

  function matchesCurrent(profile, currentProfileId) {
    if (!profile || currentProfileId === null || currentProfileId === undefined || currentProfileId === "") {
      return false;
    }
    return (
      String(profile.id) === String(currentProfileId) ||
      String(profile.name) === String(currentProfileId)
    );
  }

  function render(doc, container, state, handlers) {
    if (!container) return { destroy: function () {} };

    const s = state || {};
    const h = handlers || {};
    const profiles = Array.isArray(s.profiles) ? s.profiles : [];
    const loading = Boolean(s.loading);
    const error = s.error;
    const currentProfileId = s.currentProfileId;

    let destroyed = false;

    clearContainer(container);

    const view = createElement(doc, "div");
    view.className = "zp-view zp-picker-view";

    // ── Header ──────────────────────────────────────────────────────────────
    const header = createElement(doc, "header");
    header.className = "zp-picker-header";

    const settingsBtn = createElement(doc, "button");
    settingsBtn.setAttribute("type", "button");
    settingsBtn.id = "zp-open-settings";
    settingsBtn.className = "zp-icon-btn zp-settings-btn";
    settingsBtn.setAttribute("title", "Settings");
    settingsBtn.setAttribute("aria-label", "Settings");
    appendIcon(doc, settingsBtn, "settings", 18);
    settingsBtn.addEventListener("click", function () {
      if (typeof h.onOpenSettings === "function") h.onOpenSettings();
    });
    header.appendChild(settingsBtn);

    const titleRow = createElement(doc, "div");
    titleRow.className = "zp-header-title-row";

    const logo = createElement(doc, "div");
    logo.className = "zp-logo";
    logo.setAttribute("aria-hidden", "true");
    appendIcon(doc, logo, "user", 20);
    titleRow.appendChild(logo);

    const title = createElement(doc, "h1");
    title.className = "zp-title";
    title.textContent = "Zen Profile";
    titleRow.appendChild(title);
    header.appendChild(titleRow);

    const subtitle = createElement(doc, "p");
    subtitle.className = "zp-subtitle";
    subtitle.textContent = "Select the Zen Browser profile you want to open.";
    header.appendChild(subtitle);

    view.appendChild(header);

    // ── Continue with current profile ───────────────────────────────────────
    let currentProfile = null;
    for (let i = 0; i < profiles.length; i++) {
      if (matchesCurrent(profiles[i], currentProfileId)) {
        currentProfile = profiles[i];
        break;
      }
    }
    if (currentProfile) {
      const continueRow = createElement(doc, "div");
      continueRow.className = "zp-continue-row";

      const continueBtn = createElement(doc, "button");
      continueBtn.setAttribute("type", "button");
      continueBtn.id = "zp-continue-btn";
      continueBtn.className = "zp-btn zp-btn-primary zp-continue-btn";
      appendIcon(doc, continueBtn, "check", 15);
      const continueLabel = createElement(doc, "span");
      continueLabel.textContent = "Continue with " + (currentProfile.name != null ? currentProfile.name : "");
      continueBtn.appendChild(continueLabel);
      continueBtn.addEventListener("click", function () {
        if (typeof h.onContinue === "function") h.onContinue();
      });
      continueRow.appendChild(continueBtn);
      view.appendChild(continueRow);
    }

    // ── Main content ────────────────────────────────────────────────────────
    const main = createElement(doc, "main");
    main.className = "zp-picker-main";
    view.appendChild(main);

    if (loading) {
      const loadingState = createElement(doc, "div");
      loadingState.className = "zp-state zp-loading-state";
      const spinner = createElement(doc, "span");
      spinner.className = "zp-spinner";
      spinner.setAttribute("aria-hidden", "true");
      const loadingText = createElement(doc, "span");
      loadingText.textContent = "Loading profiles...";
      loadingState.appendChild(spinner);
      loadingState.appendChild(loadingText);
      main.appendChild(loadingState);
    } else if (error) {
      let message = "";
      if (typeof error === "string") {
        message = error;
      } else if (error && typeof error.message === "string") {
        message = error.message;
      } else {
        message = String(error);
      }
      if (!message) message = "An unexpected error occurred.";

      const errorState = createElement(doc, "div");
      errorState.className = "zp-state zp-state-card zp-error-state";

      const errorIcon = createElement(doc, "div");
      errorIcon.className = "zp-state-icon zp-error-icon";
      appendIcon(doc, errorIcon, "alert", 28);
      errorState.appendChild(errorIcon);

      const errorTitle = createElement(doc, "h3");
      errorTitle.className = "zp-state-title";
      errorTitle.textContent = "Couldn't Load Profiles";
      errorState.appendChild(errorTitle);

      const errorDesc = createElement(doc, "p");
      errorDesc.className = "zp-state-desc zp-error-message";
      errorDesc.textContent = message;
      errorState.appendChild(errorDesc);

      const retryBtn = createElement(doc, "button");
      retryBtn.setAttribute("type", "button");
      retryBtn.id = "zp-retry-btn";
      retryBtn.className = "zp-btn zp-btn-outline zp-retry-btn";
      appendIcon(doc, retryBtn, "rotate", 14);
      const retryLabel = createElement(doc, "span");
      retryLabel.textContent = "Try Again";
      retryBtn.appendChild(retryLabel);
      retryBtn.addEventListener("click", function () {
        if (typeof h.onRetry === "function") h.onRetry();
      });
      errorState.appendChild(retryBtn);

      main.appendChild(errorState);
    } else if (profiles.length === 0) {
      const emptyState = createElement(doc, "div");
      emptyState.className = "zp-state zp-empty-state";

      const emptyIcon = createElement(doc, "div");
      emptyIcon.className = "zp-state-icon";
      appendIcon(doc, emptyIcon, "folder", 28);
      emptyState.appendChild(emptyIcon);

      const emptyTitle = createElement(doc, "h3");
      emptyTitle.className = "zp-state-title";
      emptyTitle.textContent = "No profiles yet";
      emptyState.appendChild(emptyTitle);

      const emptyDesc = createElement(doc, "p");
      emptyDesc.className = "zp-state-desc";
      emptyDesc.textContent = "Create your first Zen Browser profile to get started.";
      emptyState.appendChild(emptyDesc);

      const createBtn = createElement(doc, "button");
      createBtn.setAttribute("type", "button");
      createBtn.id = "zp-create-profile";
      createBtn.className = "zp-btn zp-btn-primary zp-empty-create-btn";
      appendIcon(doc, createBtn, "plus", 14);
      const createLabel = createElement(doc, "span");
      createLabel.textContent = "Create Profile";
      createBtn.appendChild(createLabel);
      createBtn.addEventListener("click", function () {
        if (typeof h.onNewProfile === "function") h.onNewProfile();
      });
      emptyState.appendChild(createBtn);

      main.appendChild(emptyState);
    } else {
      const grid = createElement(doc, "div");
      grid.className = "zp-profile-grid";

      const Z = root.ZenProfile;
      const cardApi = Z && Z.ui && Z.ui.profileCard;

      for (let i = 0; i < profiles.length; i++) {
        const profile = profiles[i];
        if (!profile) continue;

        const isCurrent = Boolean(profile.isCurrent) || matchesCurrent(profile, currentProfileId);
        const viewProfile = isCurrent && !profile.isCurrent
          ? Object.assign({}, profile, { isCurrent: true })
          : profile;

        const cardHandlers = {
          onClick: function () {
            if (typeof h.onLaunch === "function") h.onLaunch(profile);
          },
          onAvatarClick: function () {
            if (typeof h.onAvatarClick === "function") h.onAvatarClick(profile);
          },
          onAvatarRemove: function () {
            if (typeof h.onAvatarRemove === "function") h.onAvatarRemove(profile);
          },
          onRename: function (_cardProfile, newName) {
            if (typeof h.onRename === "function") h.onRename(profile, newName);
          }
        };

        let card = null;
        if (cardApi && typeof cardApi.createProfileCard === "function") {
          card = cardApi.createProfileCard(doc, viewProfile, cardHandlers);
        } else {
          card = createElement(doc, "button");
          card.setAttribute("type", "button");
          card.className = "zp-profile-card zp-profile-card-fallback";
          card.textContent = profile.name != null ? String(profile.name) : "";
          card.addEventListener("click", cardHandlers.onClick);
        }
        if (card) grid.appendChild(card);
      }

      // ── New Profile card ──────────────────────────────────────────────────
      const newCard = createElement(doc, "button");
      newCard.setAttribute("type", "button");
      newCard.id = "zp-new-profile-card";
      newCard.className = "zp-new-profile-card";
      newCard.setAttribute("title", "New Profile");
      newCard.setAttribute("aria-label", "New Profile");

      const newIcon = createElement(doc, "span");
      newIcon.className = "zp-new-profile-icon";
      appendIcon(doc, newIcon, "plus", 22);
      newCard.appendChild(newIcon);

      const newLabel = createElement(doc, "span");
      newLabel.className = "zp-new-profile-label";
      newLabel.textContent = "New Profile";
      newCard.appendChild(newLabel);

      newCard.addEventListener("click", function () {
        if (typeof h.onNewProfile === "function") h.onNewProfile();
      });
      grid.appendChild(newCard);

      main.appendChild(grid);
    }

    // ── Footer hint ─────────────────────────────────────────────────────────
    const footer = createElement(doc, "footer");
    footer.className = "zp-picker-footer";
    const hint = createElement(doc, "span");
    hint.textContent = "Esc closes · Ctrl/Cmd+N new profile · Ctrl/Cmd+, settings";
    footer.appendChild(hint);
    view.appendChild(footer);

    container.appendChild(view);

    return {
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (view.parentNode) view.parentNode.removeChild(view);
      }
    };
  }

  const api = {
    render: render
  };

  ns.pickerView = api;
})(typeof window !== "undefined" ? window : globalThis);
