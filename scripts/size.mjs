#!/usr/bin/env node
/**
 * Bundle budget check. Measures, never estimates (skills/bundle-budget).
 * Exits non-zero above the hard limit so CI and pre-commit can gate on it.
 *
 *   npm run build && npm run size
 */
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

const LIMIT = 15 * 1024; // hard ceiling, gzipped
const WARN = 12 * 1024;  // "at limit — a new feature must now remove something"

const file = resolve(process.cwd(), "dist/v1.js");

let raw;
try {
  raw = readFileSync(file);
} catch {
  console.error("dist/v1.js not found — run `npm run build` first.");
  process.exit(2);
}

const gz = gzipSync(raw, { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(2) + " KB";
const pct = ((gz / LIMIT) * 100).toFixed(0);

console.log("");
console.log(`  raw      ${kb(statSync(file).size)}`);
console.log(`  gzipped  ${kb(gz)}   (${pct}% of the ${kb(LIMIT)} budget)`);
console.log("");

if (gz > LIMIT) {
  console.error(`  BROKEN — over budget by ${kb(gz - LIMIT)}. Do not commit; cut, don't negotiate.`);
  process.exit(1);
}
if (gz > WARN) {
  console.warn(`  AT LIMIT — any new feature must now remove something first.`);
  process.exit(0);
}
console.log(`  healthy — ${kb(LIMIT - gz)} of headroom.`);
