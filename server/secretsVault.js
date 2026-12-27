/**
 * Server-only secrets vault (NOT Admin Settings).
 * - Stored at DATA_DIR/secrets.json (Render disk)
 * - Never returned by /api/admin/settings
 * - Never included in Telegram backups without redaction
 * - Prefer process.env when set (Render Environment wins)
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const SECRETS_FILE = path.join(DATA_DIR, "secrets.json");

const ALLOWED = new Set([
  "daloApiKey",
  "daloWebhookSecret",
  "rielpayApiKey",
  "rielpayWebhookSecret",
]);

function clean(v) {
  return String(v || "")
    .replace(/[\s\u200b\ufeff]+/g, "")
    .replace(/^["'`]+|["'`]+$/g, "");
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function readVault() {
  try {
    ensureDir();
    if (!fs.existsSync(SECRETS_FILE)) return {};
    const j = JSON.parse(fs.readFileSync(SECRETS_FILE, "utf8"));
    return j && typeof j === "object" ? j : {};
  } catch {
    return {};
  }
}

function writeVault(obj) {
  ensureDir();
  const tmp = SECRETS_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, SECRETS_FILE);
  try {
    fs.chmodSync(SECRETS_FILE, 0o600);
  } catch (_) {}
}

/** Get one secret: env overrides vault */
export function getSecret(name) {
  const envMap = {
    daloApiKey: process.env.DALO_API_KEY,
    daloWebhookSecret: process.env.DALO_WEBHOOK_SECRET,
    rielpayApiKey: process.env.RIELPAY_API_KEY,
    rielpayWebhookSecret: process.env.RIELPAY_WEBHOOK_SECRET,
  };
  const fromEnv = clean(envMap[name] || "");
  if (fromEnv) return fromEnv;
  const v = readVault();
  return clean(v[name] || "");
}

/** Set secrets (only allowlisted keys). Empty string deletes. */
export function setSecrets(patch = {}) {
  const cur = readVault();
  let changed = false;
  for (const [k, raw] of Object.entries(patch || {})) {
    if (!ALLOWED.has(k)) continue;
    const val = clean(raw);
    if (!val) {
      if (k in cur) {
        delete cur[k];
        changed = true;
      }
      continue;
    }
    if (cur[k] !== val) {
      cur[k] = val;
      changed = true;
    }
  }
  if (changed) writeVault(cur);
  return status();
}

/** Public status only — never returns actual key values */
export function status() {
  const v = readVault();
  return {
    ok: true,
    file: "data/secrets.json",
    dalo: {
      fromEnv: clean(process.env.DALO_API_KEY || "").length >= 12,
      fromVault: clean(v.daloApiKey || "").length >= 12,
      ready: getSecret("daloApiKey").length >= 12,
    },
    rielpay: {
      fromEnv: clean(process.env.RIELPAY_API_KEY || "").length >= 12,
      fromVault: clean(v.rielpayApiKey || "").length >= 12,
      ready: getSecret("rielpayApiKey").length >= 12,
    },
  };
}

/** Constant-time master key check */
export function masterOk(headerVal) {
  const expected = clean(process.env.PORPOR_MASTER_SECRET || "");
  if (expected.length < 16) return false;
  const got = clean(headerVal || "");
  if (!got || got.length !== expected.length) {
    // still compare to avoid easy timing when lengths differ
    try {
      crypto.timingSafeEqual(Buffer.from(got.padEnd(expected.length)), Buffer.from(expected));
    } catch (_) {}
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
  } catch {
    return false;
  }
}

/** Scrub secrets.json from backup exports if someone copies whole data/ */
export function redactVaultClone(obj) {
  if (!obj || typeof obj !== "object") return obj;
  const out = { ...obj };
  for (const k of ALLOWED) {
    if (out[k]) out[k] = "[REDACTED]";
  }
  return out;
}
