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

  function createModal(doc, options) {
    const opts = options || {};
    const onClose = typeof opts.onClose === "function" ? opts.onClose : function () {};
    const onCreate = typeof opts.onCreate === "function" ? opts.onCreate : null;

    let loading = false;
    let error = null;
    let destroyed = false;

    const element = createElement(doc, "div");
    element.className = "zp-modal-backdrop";

    const panel = createElement(doc, "div");
    panel.className = "zp-modal-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "new-profile-title");
    element.appendChild(panel);

    // ── Header ──────────────────────────────────────────────────────────────
    const header = createElement(doc, "div");
    header.className = "zp-modal-header";

    const title = createElement(doc, "h2");
    title.className = "zp-modal-title";
    title.id = "new-profile-title";
    title.textContent = "Create New Profile";
    header.appendChild(title);

    const closeBtn = createElement(doc, "button");
    closeBtn.setAttribute("type", "button");
    closeBtn.className = "zp-icon-btn zp-modal-close";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.setAttribute("title", "Close");
    appendIcon(doc, closeBtn, "x", 16);
    header.appendChild(closeBtn);

    panel.appendChild(header);

    // ── Form ────────────────────────────────────────────────────────────────
    const form = createElement(doc, "form");
    form.className = "zp-modal-form";
    form.setAttribute("novalidate", "");
    panel.appendChild(form);

    const nameField = createElement(doc, "div");
    nameField.className = "zp-field";

    const nameLabel = createElement(doc, "label");
    nameLabel.className = "zp-label";
    nameLabel.setAttribute("for", "new-profile-name");
    nameLabel.textContent = "Profile Name";
    nameField.appendChild(nameLabel);

    const input = createElement(doc, "input");
    input.id = "new-profile-name";
    input.className = "zp-input";
    input.setAttribute("type", "text");
    input.setAttribute("placeholder", "e.g. Work, Personal, Dev…");
    input.setAttribute("maxlength", "100");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autofocus", "");
    nameField.appendChild(input);

    const errorEl = createElement(doc, "p");
    errorEl.className = "zp-field-error";
    errorEl.setAttribute("role", "alert");
    errorEl.hidden = true;
    errorEl.textContent = "";
    nameField.appendChild(errorEl);

    form.appendChild(nameField);

    const checkboxRow = createElement(doc, "label");
    checkboxRow.className = "zp-checkbox-row";
    checkboxRow.setAttribute("for", "launch-after");

    const checkbox = createElement(doc, "input");
    checkbox.id = "launch-after";
    checkbox.className = "zp-checkbox";
    checkbox.setAttribute("type", "checkbox");
    checkbox.checked = true;
    checkboxRow.appendChild(checkbox);

    const checkboxLabel = createElement(doc, "span");
    checkboxLabel.textContent = "Launch after creation";
    checkboxRow.appendChild(checkboxLabel);

    form.appendChild(checkboxRow);

    const actions = createElement(doc, "div");
    actions.className = "zp-modal-actions";

    const cancelBtn = createElement(doc, "button");
    cancelBtn.setAttribute("type", "button");
    cancelBtn.className = "zp-btn zp-btn-outline zp-modal-cancel";
    cancelBtn.textContent = "Cancel";
    actions.appendChild(cancelBtn);

    const submitBtn = createElement(doc, "button");
    submitBtn.setAttribute("type", "submit");
    submitBtn.className = "zp-btn zp-btn-primary zp-modal-submit";

    const spinner = createElement(doc, "span");
    spinner.className = "zp-spinner";
    spinner.setAttribute("aria-hidden", "true");
    spinner.hidden = true;
    submitBtn.appendChild(spinner);

    const submitLabel = createElement(doc, "span");
    submitLabel.className = "zp-submit-label";
    submitLabel.textContent = "Create";
    submitBtn.appendChild(submitLabel);

    actions.appendChild(submitBtn);
    form.appendChild(actions);

    // ── State helpers ───────────────────────────────────────────────────────
    function setError(message) {
      error = message || null;
      errorEl.textContent = error || "";
      errorEl.hidden = !error;
    }

    function setLoading(value) {
      loading = Boolean(value);
      input.disabled = loading;
      checkbox.disabled = loading;
      cancelBtn.disabled = loading;
      closeBtn.disabled = loading;
      submitBtn.disabled = loading;
      spinner.hidden = !loading;
      submitLabel.textContent = loading ? "Creating…" : "Create";
      if (loading) {
        panel.setAttribute("aria-busy", "true");
      } else {
        panel.removeAttribute("aria-busy");
      }
    }

    function focus() {
      try {
        input.focus();
        if (typeof input.select === "function") input.select();
      } catch (_) {}
    }

    function requestClose() {
      if (loading || destroyed) return;
      onClose();
    }

    function handleFailure(err) {
      let message;
      if (typeof err === "string") {
        message = err;
      } else if (err && typeof err.message === "string" && err.message) {
        message = err.message;
      } else {
        message = "Failed to create profile.";
      }
      setLoading(false);
      setError(message);
    }

    function handleSubmit(event) {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      if (loading || destroyed) return;

      const trimmed = String(input.value || "").trim();
      if (!trimmed) {
        setError("Profile name cannot be empty.");
        focus();
        return;
      }
      if (trimmed.length > 100) {
        setError("Profile name cannot exceed 100 characters.");
        focus();
        return;
      }

      setError(null);
      setLoading(true);

      let result;
      try {
        result = onCreate ? onCreate(trimmed, checkbox.checked) : undefined;
      } catch (err) {
        handleFailure(err);
        return;
      }

      Promise.resolve(result).then(
        function () {
          // On success the controller closes/removes the modal.
        },
        function (err) {
          handleFailure(err);
        }
      );
    }

    function handleInput() {
      if (error) setError(null);
    }

    function handleKeyDown(event) {
      if (!event) return;
      if (event.key === "Escape") {
        if (typeof event.stopPropagation === "function") event.stopPropagation();
        if (typeof event.preventDefault === "function") event.preventDefault();
        requestClose();
      }
    }

    function handleBackdropClick(event) {
      if (event && event.target === element) {
        requestClose();
      }
    }

    function handleCloseClick() {
      requestClose();
    }

    function handleCancelClick() {
      requestClose();
    }

    input.addEventListener("input", handleInput);
    input.addEventListener("keydown", handleKeyDown);
    form.addEventListener("submit", handleSubmit);
    element.addEventListener("keydown", handleKeyDown);
    element.addEventListener("click", handleBackdropClick);
    closeBtn.addEventListener("click", handleCloseClick);
    cancelBtn.addEventListener("click", handleCancelClick);

    focus();

    function destroy() {
      if (destroyed) return;
      destroyed = true;

      input.removeEventListener("input", handleInput);
      input.removeEventListener("keydown", handleKeyDown);
      form.removeEventListener("submit", handleSubmit);
      element.removeEventListener("keydown", handleKeyDown);
      element.removeEventListener("click", handleBackdropClick);
      closeBtn.removeEventListener("click", handleCloseClick);
      cancelBtn.removeEventListener("click", handleCancelClick);

      if (element.parentNode) {
        element.parentNode.removeChild(element);
      } else if (typeof element.remove === "function") {
        element.remove();
      }
    }

    return {
      element: element,
      focus: focus,
      destroy: destroy
    };
  }

  const api = {
    createModal: createModal
  };

  ns.newProfileModal = api;
})(typeof window !== "undefined" ? window : globalThis);
