/**
 * Prints a scrypt hash for a dashboard password, to paste into ADMIN_PASSWORD_HASH.
 *
 *   node scripts/hash-password.mjs "your-password"
 *
 * The password is an argument, never read from a file, and the hash is the only
 * thing printed — the plaintext never touches disk. Output format matches
 * api/_admin.ts verifyPassword():  scrypt$N$r$p$saltHex$hashHex
 *
 * scrypt (not bcrypt): zero dependencies — Node ships it — and memory-hard, so it
 * resists GPU cracking better. This repo is public; every dependency avoided is
 * one less thing to trust.
 */

import { scryptSync, randomBytes } from "node:crypto";

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

const password = process.argv[2];
if (!password) {
  console.error('Usage: node scripts/hash-password.mjs "your-password"');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P });
console.log(`scrypt$${N}$${R}$${P}$${salt.toString("hex")}$${hash.toString("hex")}`);
