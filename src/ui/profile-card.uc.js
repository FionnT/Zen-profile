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

  function createProfileCard(doc, profile, handlers) {
    const h = handlers || {};
    const p = profile || {};
    const initialName = p.name != null ? String(p.name) : "";
    const avatar = typeof p.avatar === "string" && p.avatar ? p.avatar : null;
    const isCurrent = Boolean(p.isCurrent || p.is_current);
    const isDefault = Boolean(p.isDefault || p.is_default);

    let currentName = initialName;
    let editing = false;
    let input = null;

    const card = createElement(doc, "div");
    card.className = "zp-profile-card";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", "Open " + (initialName || "profile"));
    if (isCurrent) card.classList.add("is-current");
    if (isDefault) card.classList.add("is-default");

    if (isCurrent || isDefault) {
      const badges = createElement(doc, "div");
      badges.className = "zp-profile-badges";
      if (isCurrent) {
        const currentBadge = createElement(doc, "span");
        currentBadge.className = "zp-badge zp-badge-current";
        currentBadge.textContent = "Current";
        badges.appendChild(currentBadge);
      }
      if (isDefault) {
        const defaultBadge = createElement(doc, "span");
        defaultBadge.className = "zp-badge zp-badge-default";
        defaultBadge.textContent = "Default";
        badges.appendChild(defaultBadge);
      }
      card.appendChild(badges);
    }

    const body = createElement(doc, "div");
    body.className = "zp-card-body";
    card.appendChild(body);

    // ── Avatar ──────────────────────────────────────────────────────────────
    const avatarWrap = createElement(doc, "div");
    avatarWrap.className = "zp-avatar-wrap";

    const avatarEl = createElement(doc, "div");
    avatarEl.className = "zp-avatar";
    let fallbackEl = null;
    let avatarImg = null;

    if (avatar) {
      avatarImg = createElement(doc, "img");
      avatarImg.className = "zp-avatar-img";
      avatarImg.setAttribute("src", avatar);
      avatarImg.setAttribute("alt", initialName);
      avatarImg.setAttribute("draggable", "false");
      avatarEl.appendChild(avatarImg);
    } else {
      fallbackEl = createElement(doc, "span");
      fallbackEl.className = "zp-avatar-fallback";
      fallbackEl.textContent = initialName.charAt(0).toUpperCase();
      avatarEl.appendChild(fallbackEl);
    }
    avatarWrap.appendChild(avatarEl);

    const avatarOverlay = createElement(doc, "div");
    avatarOverlay.className = "zp-avatar-overlay";

    const cameraBtn = createElement(doc, "button");
    cameraBtn.setAttribute("type", "button");
    cameraBtn.className = "zp-avatar-btn zp-avatar-btn-camera";
    cameraBtn.setAttribute("title", "Change avatar");
    cameraBtn.setAttribute("aria-label", "Change avatar");
    appendIcon(doc, cameraBtn, "camera", 13);
    cameraBtn.addEventListener("click", function (event) {
      if (event) event.stopPropagation();
      if (typeof h.onAvatarClick === "function") h.onAvatarClick(profile);
    });
    avatarOverlay.appendChild(cameraBtn);

    if (avatar) {
      const removeBtn = createElement(doc, "button");
      removeBtn.setAttribute("type", "button");
      removeBtn.className = "zp-avatar-btn zp-avatar-btn-remove";
      removeBtn.setAttribute("title", "Remove avatar");
      removeBtn.setAttribute("aria-label", "Remove avatar");
      appendIcon(doc, removeBtn, "x", 12);
      removeBtn.addEventListener("click", function (event) {
        if (event) event.stopPropagation();
        if (typeof h.onAvatarRemove === "function") h.onAvatarRemove(profile);
      });
      avatarOverlay.appendChild(removeBtn);
    }

    avatarWrap.appendChild(avatarOverlay);
    body.appendChild(avatarWrap);

    // ── Name row (inline-editable) ──────────────────────────────────────────
    const nameRow = createElement(doc, "div");
    nameRow.className = "zp-name-row";

    const nameEl = createElement(doc, "h2");
    nameEl.className = "zp-profile-name";
    nameEl.textContent = initialName;
    nameEl.setAttribute("title", initialName);
    nameRow.appendChild(nameEl);

    const renameBtn = createElement(doc, "button");
    renameBtn.setAttribute("type", "button");
    renameBtn.className = "zp-rename-btn";
    renameBtn.setAttribute("title", "Rename profile");
    renameBtn.setAttribute("aria-label", "Rename profile");
    appendIcon(doc, renameBtn, "pencil", 11);
    renameBtn.addEventListener("click", startEditing);
    nameRow.appendChild(renameBtn);

    body.appendChild(nameRow);

    function finishEditing() {
      editing = false;
      card.classList.remove("is-editing");
      if (input) {
        if (input.parentNode) input.parentNode.removeChild(input);
        input = null;
      }
      if (nameRow.parentNode !== body) {
        body.appendChild(nameRow);
      }
    }

    function commitRename() {
      if (!editing) return;
      const raw = input ? input.value : "";
      const trimmed = String(raw).trim();
      finishEditing();

      if (trimmed && trimmed !== currentName) {
        currentName = trimmed;
        nameEl.textContent = trimmed;
        nameEl.setAttribute("title", trimmed);
        card.setAttribute("aria-label", "Open " + trimmed);
        if (avatarImg) avatarImg.setAttribute("alt", trimmed);
        if (fallbackEl) fallbackEl.textContent = trimmed.charAt(0).toUpperCase();
        if (typeof h.onRename === "function") h.onRename(profile, trimmed);
      }
    }

    function cancelEditing() {
      if (!editing) return;
      finishEditing();
    }

    function startEditing(event) {
      if (event) {
        event.stopPropagation();
        if (typeof event.preventDefault === "function") event.preventDefault();
      }
      if (editing) return;
      editing = true;
      card.classList.add("is-editing");

      if (nameRow.parentNode) nameRow.parentNode.removeChild(nameRow);

      input = createElement(doc, "input");
      input.setAttribute("type", "text");
      input.className = "zp-rename-input";
      input.value = currentName;
      input.setAttribute("maxlength", "100");
      input.setAttribute("aria-label", "Profile name");

      input.addEventListener("click", function (ev) {
        if (ev) ev.stopPropagation();
      });
      input.addEventListener("keydown", function (ev) {
        if (ev) ev.stopPropagation();
        if (ev.key === "Enter") {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          commitRename();
        } else if (ev.key === "Escape") {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          cancelEditing();
        }
      });
      input.addEventListener("blur", function () {
        commitRename();
      });

      body.appendChild(input);
      try {
        input.focus();
        if (typeof input.select === "function") input.select();
      } catch (_) {}
    }

    // ── Card activation ─────────────────────────────────────────────────────
    card.addEventListener("click", function () {
      if (editing) return;
      if (typeof h.onClick === "function") h.onClick(profile);
    });

    card.addEventListener("keydown", function (event) {
      if (editing) return;
      if (event.target !== card) return;
      if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof h.onClick === "function") h.onClick(profile);
      }
    });

    return card;
  }

  const api = {
    createProfileCard: createProfileCard
  };

  ns.profileCard = api;
})(typeof window !== "undefined" ? window : globalThis);
