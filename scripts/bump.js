#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const version = process.argv[2];

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("Usage: node scripts/bump.js <major.minor.patch>");
  process.exit(1);
}

function updateJSON(relativePath, updater) {
  const full = path.join(ROOT, relativePath);
  const data = JSON.parse(fs.readFileSync(full, "utf8"));
  updater(data);
  fs.writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`);
}

const now = new Date().toISOString();

updateJSON("theme.json", (theme) => {
  theme.version = version;
  theme.updatedAt = now;
});
updateJSON("package.json", (pkg) => {
  pkg.version = version;
});

const controllerPath = path.join(ROOT, "src/controller.uc.js");
const controllerSource = fs.readFileSync(controllerPath, "utf8");
const updatedController = controllerSource.replace(
  /const VERSION = "\d+\.\d+\.\d+";/,
  `const VERSION = "${version}";`
);
if (updatedController === controllerSource) {
  console.error("Could not update VERSION in src/controller.uc.js");
  process.exit(1);
}
fs.writeFileSync(controllerPath, updatedController);

console.log(`Bumped to ${version} (${now}).`);
