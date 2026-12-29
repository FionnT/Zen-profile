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

  function render(doc, container, state, handlers) {
    if (!container) return { destroy: function () {} };

    const s = state || {};
    const h = handlers || {};
    const theme = s.theme || "system";
    const settingsDir = s.settingsDir || "…";
    const version = s.version || "unknown";
    const platform = s.platform || "unknown";

    let destroyed = false;

    clearContainer(container);

    const view = createElement(doc, "div");
    view.className = "zp-view zp-settings-view";

    // ── Page header ─────────────────────────────────────────────────────────
    const header = createElement(doc, "div");
    header.className = "zp-settings-header";

    const backBtn = createElement(doc, "button");
    backBtn.setAttribute("type", "button");
    backBtn.id = "zp-settings-back";
    backBtn.className = "zp-back-btn";
    backBtn.setAttribute("title", "Back");
    backBtn.setAttribute("aria-label", "Back");
    appendIcon(doc, backBtn, "arrowLeft", 14);
    const backLabel = createElement(doc, "span");
    backLabel.textContent = "Back";
    backBtn.appendChild(backLabel);
    backBtn.addEventListener("click", function () {
      if (typeof h.onBack === "function") h.onBack();
    });
    header.appendChild(backBtn);

    const title = createElement(doc, "h1");
    title.className = "zp-settings-title";
    title.textContent = "Settings";
    header.appendChild(title);

    view.appendChild(header);

    const sections = createElement(doc, "div");
    sections.className = "zp-settings-sections";
    view.appendChild(sections);

    function createSection(sectionTitle) {
      const section = createElement(doc, "section");
      section.className = "zp-settings-section";

      const sectionHeader = createElement(doc, "div");
      sectionHeader.className = "zp-settings-section-header";
      const heading = createElement(doc, "h2");
      heading.className = "zp-settings-section-title";
      heading.textContent = sectionTitle;
      sectionHeader.appendChild(heading);
      section.appendChild(sectionHeader);

      const body = createElement(doc, "div");
      body.className = "zp-settings-section-body";
      section.appendChild(body);

      sections.appendChild(section);
      return body;
    }

    function createRow(labelText, descriptionText) {
      const row = createElement(doc, "div");
      row.className = "zp-settings-row";

      const textWrap = createElement(doc, "div");
      textWrap.className = "zp-settings-row-text";

      const label = createElement(doc, "p");
      label.className = "zp-settings-row-label";
      label.textContent = labelText;
      textWrap.appendChild(label);

      if (descriptionText !== undefined && descriptionText !== null && descriptionText !== "") {
        const description = createElement(doc, "p");
        description.className = "zp-settings-row-desc";
        description.textContent = String(descriptionText);
        if (labelText === "Settings Location") {
          description.setAttribute("title", String(descriptionText));
          description.classList.add("zp-settings-path");
        }
        textWrap.appendChild(description);
      }

      row.appendChild(textWrap);

      const control = createElement(doc, "div");
      control.className = "zp-settings-control";
      row.appendChild(control);

      return { row: row, control: control };
    }

    function createOutlineButton(id, iconName, labelText, onClick) {
      const btn = createElement(doc, "button");
      btn.setAttribute("type", "button");
      btn.id = id;
      btn.className = "zp-btn zp-btn-outline";
      appendIcon(doc, btn, iconName, 13);
      const label = createElement(doc, "span");
      label.textContent = labelText;
      btn.appendChild(label);
      btn.addEventListener("click", onClick);
      return btn;
    }

    // ── Appearance ──────────────────────────────────────────────────────────
    const appearanceBody = createSection("Appearance");
    const themeRow = createRow("Theme", "Choose the application color scheme.");

    const segmented = createElement(doc, "div");
    segmented.className = "zp-segmented";
    segmented.setAttribute("role", "group");
    segmented.setAttribute("aria-label", "Theme");

    const themeOptions = [
      { value: "system", label: "System", icon: "monitor" },
      { value: "dark", label: "Dark", icon: "moon" },
      { value: "light", label: "Light", icon: "sun" }
    ];

    themeOptions.forEach(function (option) {
      const btn = createElement(doc, "button");
      btn.setAttribute("type", "button");
      btn.id = "zp-theme-" + option.value;
      const isActive = theme === option.value;
      btn.className = "zp-segment" + (isActive ? " active is-active" : "");
      btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      appendIcon(doc, btn, option.icon, 13);
      const label = createElement(doc, "span");
      label.textContent = option.label;
      btn.appendChild(label);
      btn.addEventListener("click", function () {
        if (typeof h.onThemeChange === "function") h.onThemeChange(option.value);
      });
      segmented.appendChild(btn);
    });

    themeRow.control.appendChild(segmented);
    appearanceBody.appendChild(themeRow.row);

    // ── Storage ─────────────────────────────────────────────────────────────
    const storageBody = createSection("Storage");
    const storageRow = createRow("Settings Location", settingsDir);

    const openFolderBtn = createOutlineButton("zp-open-folder", "folder", "Open Folder", function () {
      if (typeof h.onOpenFolder === "function") h.onOpenFolder();
    });
    storageRow.control.appendChild(openFolderBtn);
    storageBody.appendChild(storageRow.row);

    // ── About ───────────────────────────────────────────────────────────────
    const aboutBody = createSection("About");

    const identity = createElement(doc, "div");
    identity.className = "zp-about-identity";

    const aboutName = createElement(doc, "p");
    aboutName.className = "zp-about-name";
    aboutName.textContent = "Zen Profile";
    identity.appendChild(aboutName);

    const aboutVersion = createElement(doc, "p");
    aboutVersion.className = "zp-about-version";
    aboutVersion.textContent = "Version " + version;
    identity.appendChild(aboutVersion);

    const aboutPlatform = createElement(doc, "p");
    aboutPlatform.className = "zp-about-platform";
    aboutPlatform.textContent = "Platform: " + platform;
    identity.appendChild(aboutPlatform);

    const aboutNote = createElement(doc, "p");
    aboutNote.className = "zp-about-note";
    aboutNote.textContent =
      "The profile picker appears on startup and can be reopened anytime with Alt+Shift+P.";
    identity.appendChild(aboutNote);

    aboutBody.appendChild(identity);

    const aboutActions = createElement(doc, "div");
    aboutActions.className = "zp-about-actions";

    const githubBtn = createOutlineButton("zp-btn-github", "github", "GitHub", function () {
      if (typeof h.onOpenUrl === "function") {
        h.onOpenUrl("https://github.com/FionnT/Zen-profile");
      }
    });
    aboutActions.appendChild(githubBtn);

    const reportBtn = createOutlineButton("zp-btn-report-issue", "external", "Report an Issue", function () {
      if (typeof h.onOpenUrl === "function") {
        h.onOpenUrl("https://github.com/FionnT/Zen-profile/issues/new");
      }
    });
    aboutActions.appendChild(reportBtn);

    aboutBody.appendChild(aboutActions);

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

  ns.settingsView = api;
})(typeof window !== "undefined" ? window : globalThis);
