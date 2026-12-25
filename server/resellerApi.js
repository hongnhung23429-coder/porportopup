/**
 * Reseller API keys.
 * - One key per reseller (bound to the reseller's Telegram id). Only a SHA-256 hash is stored; the key is shown once.
 * - File: DATA_DIR/reseller-api.json   { keys: { [tgId]: { hash, prefix, username, createdAt, lastUsedAt, calls, disabled } } }
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "reseller-api.json");

function readAll() {
  try {
    if (!fs.existsSync(FILE)) return { keys: {} };
    const d = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return d && typeof d === "object" && d.keys && typeof d.keys === "object" ? d : { keys: {} };
  } catch {
    return { keys: {} };
  }
}
function writeAll(d) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(d));
  fs.renameSync(tmp, FILE);
}
const sha = (k) => crypto.createHash("sha256").update(String(k)).digest("hex");

/** Create (or replace) the key of a reseller. Returns the plaintext key — it cannot be read again. */
export function generateKey(tgId, username) {
  const id = String(tgId || "").trim();
  if (!id) throw new Error("no_id");
  const all = readAll();
  const key = "pp_live_" + crypto.randomBytes(24).toString("hex");
  const prev = all.keys[id] || {};
  all.keys[id] = {
    hash: sha(key),
    prefix: key.slice(0, 15),
    username: String(username || "").replace(/^@/, "").toLowerCase().slice(0, 64),
    createdAt: Date.now(),
    lastUsedAt: 0,
    calls: 0,
    disabled: !!prev.disabled, // an admin block survives regenerating
  };
  writeAll(all);
  return key;
}

export function revokeKey(tgId) {
  const all = readAll();
  const id = String(tgId || "");
  if (!all.keys[id]) return false;
  delete all.keys[id];
  writeAll(all);
  return true;
}

export function setDisabled(tgId, disabled) {
  const all = readAll();
  const id = String(tgId || "");
  if (!all.keys[id]) return false;
  all.keys[id].disabled = !!disabled;
  writeAll(all);
  return true;
}

/** Public info about a reseller's key (never the key itself). */
export function keyInfo(tgId) {
  const k = readAll().keys[String(tgId || "")];
  if (!k) return null;
  return { prefix: k.prefix, username: k.username, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt || 0, calls: k.calls || 0, disabled: !!k.disabled };
}

export function listKeys() {
  const all = readAll();
  return Object.entries(all.keys).map(([tgId, k]) => ({
    tgId, prefix: k.prefix, username: k.username, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt || 0, calls: k.calls || 0, disabled: !!k.disabled,
  }));
}

/** Find the owner of a presented key (constant-time compare on the hash). */
export function findByKey(key) {
  const k = String(key || "").trim();
  if (!/^pp_live_[0-9a-f]{48}$/.test(k)) return null;
  const h = Buffer.from(sha(k), "hex");
  const all = readAll();
  for (const [tgId, row] of Object.entries(all.keys)) {
    const rh = Buffer.from(String(row.hash || ""), "hex");
    if (rh.length === h.length && crypto.timingSafeEqual(rh, h)) return { tgId, ...row };
  }
  return null;
}

let lastTouch = 0;
export function touch(tgId) {
  const now = Date.now();
  if (now - lastTouch < 5000) return; // avoid a disk write per request
  lastTouch = now;
  const all = readAll();
  const row = all.keys[String(tgId)];
  if (!row) return;
  row.lastUsedAt = now;
  row.calls = (row.calls || 0) + 1;
  writeAll(all);
}
