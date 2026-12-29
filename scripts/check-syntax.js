#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const TARGETS = ["src", "scripts", "test"];

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "legacy") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(?:uc\.)?(?:m?js|cjs)$/.test(entry.name)) files.push(full);
  }
  return files;
}

let failed = false;
for (const target of TARGETS) {
  const dir = path.join(ROOT, target);
  if (!fs.existsSync(dir)) continue;
  for (const file of walk(dir)) {
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (result.status !== 0) {
      failed = true;
      console.error(`Syntax check failed: ${path.relative(ROOT, file)}`);
      console.error(result.stderr || result.stdout);
    }
  }
}

if (failed) process.exit(1);
console.log("Syntax checks passed.");
