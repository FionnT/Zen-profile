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

  function createOverlay(win) {
    const targetWin = win || root;
    const doc = targetWin.document || root.document;

    const previousFocus = doc && doc.activeElement ? doc.activeElement : null;
    let destroyed = false;
    let observer = null;

    const overlay = createElement(doc, "div");
    overlay.id = "zen-profile-overlay";
    overlay.className = "zp-overlay";
    overlay.setAttribute("tabindex", "-1");
    overlay.style.position = "fixed";
    overlay.style.zIndex = "2147483647";
    overlay.style.top = "0px";
    overlay.style.left = "0px";

    const content = createElement(doc, "div");
    content.className = "zp-overlay-content";
    overlay.appendChild(content);

    const mountParent = (doc && doc.documentElement) || (doc && doc.body);
    if (mountParent) {
      mountParent.appendChild(overlay);
    }

    function getBrowser() {
      if (!doc || typeof doc.getElementById !== "function") return null;
      return doc.getElementById("browser");
    }

    function updatePosition() {
      if (destroyed) return;
      let rect = null;
      const browser = getBrowser();
      if (browser && typeof browser.getBoundingClientRect === "function") {
        try {
          rect = browser.getBoundingClientRect();
        } catch (_) {
          rect = null;
        }
      }

      if (rect && rect.width > 0 && rect.height > 0) {
        overlay.style.top = (Number(rect.top) || 0) + "px";
        overlay.style.left = (Number(rect.left) || 0) + "px";
        overlay.style.width = rect.width + "px";
        overlay.style.height = rect.height + "px";
      } else {
        const docEl = doc && doc.documentElement;
        const viewportWidth = targetWin.innerWidth || (docEl && docEl.clientWidth) || 0;
        const viewportHeight = targetWin.innerHeight || (docEl && docEl.clientHeight) || 0;
        overlay.style.top = "0px";
        overlay.style.left = "0px";
        overlay.style.width = viewportWidth + "px";
        overlay.style.height = viewportHeight + "px";
      }
    }

    function setTheme(theme) {
      if (destroyed) return;
      const value = theme === "dark" ? "dark" : "light";
      if (overlay.dataset) {
        overlay.dataset.theme = value;
      }
      overlay.setAttribute("data-theme", value);
    }

    function handleResize() {
      updatePosition();
    }

    updatePosition();
    setTheme("light");

    if (targetWin && typeof targetWin.addEventListener === "function") {
      targetWin.addEventListener("resize", handleResize);
    }

    const ResizeObserverCtor = (targetWin && targetWin.ResizeObserver) || root.ResizeObserver;
    if (typeof ResizeObserverCtor === "function") {
      try {
        observer = new ResizeObserverCtor(function () {
          updatePosition();
        });
        const browser = getBrowser();
        if (browser) {
          observer.observe(browser);
        } else if (doc && doc.documentElement) {
          observer.observe(doc.documentElement);
        }
      } catch (_) {
        observer = null;
      }
    }

    try {
      overlay.focus({ preventScroll: true });
    } catch (_) {
      try {
        overlay.focus();
      } catch (_ignored) {}
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;

      if (observer && typeof observer.disconnect === "function") {
        try {
          observer.disconnect();
        } catch (_) {}
      }
      observer = null;

      if (targetWin && typeof targetWin.removeEventListener === "function") {
        targetWin.removeEventListener("resize", handleResize);
      }

      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      } else if (typeof overlay.remove === "function") {
        overlay.remove();
      }

      if (
        previousFocus &&
        typeof previousFocus.focus === "function" &&
        (previousFocus.isConnected === undefined || previousFocus.isConnected)
      ) {
        try {
          previousFocus.focus();
        } catch (_) {}
      }
    }

    function isDestroyed() {
      return destroyed;
    }

    return {
      root: overlay,
      content: content,
      setTheme: setTheme,
      destroy: destroy,
      isDestroyed: isDestroyed
    };
  }

  const api = {
    createOverlay: createOverlay
  };

  ns.overlay = api;
})(typeof window !== "undefined" ? window : globalThis);
