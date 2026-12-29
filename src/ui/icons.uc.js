(function (root) {
  "use strict";

  const ZP = root.ZenProfile = root.ZenProfile || {};
  const ns = ZP.ui = ZP.ui || {};

  const SVG_NS = "http://www.w3.org/2000/svg";

  // Lucide-style icon definitions. Each entry is a list of SVG child shapes.
  const ICONS = {
    camera: [
      ["path", { d: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" }],
      ["circle", { cx: "12", cy: "13", r: "3" }]
    ],
    pencil: [
      ["path", { d: "M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" }],
      ["path", { d: "m15 5 4 4" }]
    ],
    x: [
      ["path", { d: "M18 6 6 18" }],
      ["path", { d: "m6 6 12 12" }]
    ],
    plus: [
      ["path", { d: "M5 12h14" }],
      ["path", { d: "M12 5v14" }]
    ],
    rotate: [
      ["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" }],
      ["path", { d: "M3 3v5h5" }]
    ],
    alert: [
      ["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" }],
      ["path", { d: "M12 9v4" }],
      ["path", { d: "M12 17h.01" }]
    ],
    settings: [
      ["path", { d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" }],
      ["circle", { cx: "12", cy: "12", r: "3" }]
    ],
    folder: [
      ["path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" }]
    ],
    monitor: [
      ["rect", { width: "20", height: "14", x: "2", y: "3", rx: "2" }],
      ["line", { x1: "8", x2: "16", y1: "21", y2: "21" }],
      ["line", { x1: "12", x2: "12", y1: "17", y2: "21" }]
    ],
    moon: [
      ["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" }]
    ],
    sun: [
      ["circle", { cx: "12", cy: "12", r: "4" }],
      ["path", { d: "M12 2v2" }],
      ["path", { d: "M12 20v2" }],
      ["path", { d: "m4.93 4.93 1.41 1.41" }],
      ["path", { d: "m17.66 17.66 1.41 1.41" }],
      ["path", { d: "M2 12h2" }],
      ["path", { d: "M20 12h2" }],
      ["path", { d: "m6.34 17.66-1.41 1.41" }],
      ["path", { d: "m19.07 4.93-1.41 1.41" }]
    ],
    github: [
      ["path", { d: "M15 22v-4.3a2 2 0 0 0-.6-1.5c2.6-.3 5.3-1.3 5.3-5.8a4.5 4.5 0 0 0-1.2-3.1 4.2 4.2 0 0 0-.1-3.1s-1-.3-3.3 1.2a11.3 11.3 0 0 0-6 0C6.8 3.9 5.8 4.2 5.8 4.2a4.2 4.2 0 0 0-.1 3.1A4.5 4.5 0 0 0 4.5 10.4c0 4.5 2.7 5.5 5.3 5.8a2 2 0 0 0-.6 1.5V22" }],
      ["path", { d: "M9 19c-5 1.5-5-2.5-7-3" }]
    ],
    external: [
      ["path", { d: "M15 3h6v6" }],
      ["path", { d: "M10 14 21 3" }],
      ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }]
    ],
    arrowLeft: [
      ["path", { d: "m12 19-7-7 7-7" }],
      ["path", { d: "M19 12H5" }]
    ],
    check: [
      ["path", { d: "M20 6 9 17l-5-5" }]
    ],
    loader: [
      ["path", { d: "M21 12a9 9 0 1 1-6.219-8.56" }]
    ],
    user: [
      ["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" }],
      ["circle", { cx: "12", cy: "7", r: "4" }]
    ]
  };

  const FALLBACK = [
    ["circle", { cx: "12", cy: "12", r: "9" }]
  ];

  function createSvgElement(doc, tag) {
    if (doc && typeof doc.createElementNS === "function") {
      return doc.createElementNS(SVG_NS, tag);
    }
    return doc.createElement(tag);
  }

  function appendShape(doc, svg, shape) {
    const tag = shape[0];
    const attrs = shape[1] || {};
    const node = createSvgElement(doc, tag);
    for (const key in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, key)) {
        node.setAttribute(key, attrs[key]);
      }
    }
    svg.appendChild(node);
  }

  function svgIcon(doc, name, size) {
    const targetDoc = doc || root.document;
    const numericSize = Number(size);
    const px = isFinite(numericSize) && numericSize > 0 ? numericSize : 16;

    const svg = createSvgElement(targetDoc, "svg");
    svg.setAttribute("xmlns", SVG_NS);
    svg.setAttribute("width", String(px));
    svg.setAttribute("height", String(px));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "zp-icon");

    const shapes = Object.prototype.hasOwnProperty.call(ICONS, name) ? ICONS[name] : FALLBACK;
    for (let i = 0; i < shapes.length; i++) {
      appendShape(targetDoc, svg, shapes[i]);
    }
    return svg;
  }

  const api = {
    svgIcon: svgIcon
  };

  ns.icons = api;
})(typeof window !== "undefined" ? window : globalThis);
