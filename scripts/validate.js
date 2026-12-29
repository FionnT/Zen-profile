#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const errors = [];

function fail(message) {
  errors.push(message);
}

function readJSON(relativePath) {
  const full = path.join(ROOT, relativePath);
  if (!fs.existsSync(full)) {
    fail(`Missing required file: ${relativePath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (error) {
    fail(`Invalid JSON in ${relativePath}: ${error.message}`);
    return null;
  }
}

const theme = readJSON("theme.json");
const prefs = readJSON("preferences.json");
const pkg = readJSON("package.json");

if (theme) {
  const required = [
    "id",
    "name",
    "description",
    "author",
    "version",
    "createdAt",
    "updatedAt",
    "homepage",
    "readme",
    "style",
    "scripts",
  ];
  for (const key of required) {
    if (!theme[key]) fail(`theme.json is missing required key: ${key}`);
  }
  if (theme.id !== "zen-profile") {
    fail(`theme.json id must remain "zen-profile" (scripts are loaded from this path): ${theme.id}`);
  }
  if (!Array.isArray(theme.fork) || !theme.fork.includes("zen")) {
    fail('theme.json fork must include "zen"');
  }
  if (theme.supportsUnload !== true) {
    fail("theme.json must set supportsUnload: true");
  }

  if (theme.style) {
    for (const [kind, relativePath] of Object.entries(theme.style)) {
      if (!relativePath) {
        fail(`theme.json style.${kind} is empty`);
      } else if (!fs.existsSync(path.join(ROOT, relativePath))) {
        fail(`theme.json style.${kind} references missing file: ${relativePath}`);
      }
    }
  }

  if (theme.preferences) {
    if (!fs.existsSync(path.join(ROOT, theme.preferences))) {
      fail(`theme.json preferences references missing file: ${theme.preferences}`);
    }
  }

  if (theme.scripts) {
    let previousOrder = -Infinity;
    for (const [relativePath, options] of Object.entries(theme.scripts)) {
      const full = path.join(ROOT, relativePath);
      if (!fs.existsSync(full)) {
        fail(`theme.json script references missing file: ${relativePath}`);
      }
      if (!relativePath.endsWith(".uc.js") && !relativePath.endsWith(".uc.mjs") && !relativePath.endsWith(".sys.mjs")) {
        fail(`theme.json script has unsupported extension: ${relativePath}`);
      }
      if (!options || typeof options !== "object") {
        fail(`theme.json script entry must be an object: ${relativePath}`);
        continue;
      }
      if (!Array.isArray(options.include) || !options.include.includes("chrome://browser/content/browser.xhtml")) {
        fail(`theme.json script must include browser.xhtml: ${relativePath}`);
      }
      const order = options.loadOrder ?? 10;
      if (typeof order !== "number" || order < previousOrder) {
        fail(`theme.json loadOrder must be non-decreasing: ${relativePath} (${order})`);
      }
      previousOrder = order;
    }
  }

  if (pkg && pkg.version !== theme.version) {
    fail(`package.json version (${pkg.version}) does not match theme.json version (${theme.version})`);
  }

  const controllerPath = path.join(ROOT, "src/controller.uc.js");
  if (fs.existsSync(controllerPath)) {
    const source = fs.readFileSync(controllerPath, "utf8");
    const match = source.match(/const VERSION = "([^"]+)";/);
    if (!match) {
      fail("src/controller.uc.js is missing the VERSION constant");
    } else if (match[1] !== theme.version) {
      fail(
        `src/controller.uc.js VERSION (${match[1]}) does not match theme.json version (${theme.version})`
      );
    }
  }
}

if (prefs) {
  if (!Array.isArray(prefs)) {
    fail("preferences.json must be an array");
  } else {
    for (const [index, pref] of prefs.entries()) {
      if (!pref || typeof pref !== "object") {
        fail(`preferences.json entry ${index} is not an object`);
        continue;
      }
      if (!["checkbox", "string", "dropdown"].includes(pref.type)) {
        fail(`preferences.json entry ${index} has unsupported type: ${pref.type}`);
      }
      if (typeof pref.property !== "string" || !pref.property.startsWith("sine.zen-profile.")) {
        fail(`preferences.json entry ${index} property must start with "sine.zen-profile.": ${pref.property}`);
      }
      if (typeof pref.label !== "string" || !pref.label) {
        fail(`preferences.json entry ${index} is missing a label`);
      }
      if (pref.type === "dropdown") {
        if (!Array.isArray(pref.options) || pref.options.length === 0) {
          fail(`preferences.json dropdown ${pref.property} must have options`);
        } else if (!pref.options.some((option) => option.value === pref.defaultValue)) {
          fail(`preferences.json dropdown ${pref.property} defaultValue is not one of its options`);
        }
      }
    }
  }
}

for (const asset of ["assets/icon.svg", "assets/store.png"]) {
  if (!fs.existsSync(path.join(ROOT, asset))) {
    fail(`Missing asset: ${asset}`);
  }
}

if (errors.length) {
  console.error("Manifest validation failed:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log("Manifest validation passed.");
