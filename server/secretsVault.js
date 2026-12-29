/**
 * Server-only secrets vault (NOT Admin UI).
 * DATA_DIR/secrets.json — never returned by /api/admin/settings
 * Supports up to 4 Dalo API keys + payment on/off.
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const SECRETS_FILE = path.join(DATA_DIR, "secrets.json");

const KEY_SLOTS = ["daloApiKey", "daloApiKey2", "daloApiKey3", "daloApiKey4"];
const ALLOWED = new Set([
  ...KEY_SLOTS,
  "daloWebhookSecret",
  "rielpayApiKey",
  "rielpayWebhookSecret",
  "paymentEnabled", // "1" | "0"
  "ownerNote",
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

export function getSecret(name) {
  const envMap = {
    daloApiKey: process.env.DALO_API_KEY,
    daloApiKey2: process.env.DALO_API_KEY_2,
    daloApiKey3: process.env.DALO_API_KEY_3,
    daloApiKey4: process.env.DALO_API_KEY_4,
    daloWebhookSecret: process.env.DALO_WEBHOOK_SECRET,
    rielpayApiKey: process.env.RIELPAY_API_KEY,
    rielpayWebhookSecret: process.env.RIELPAY_WEBHOOK_SECRET,
  };
  const fromEnv = clean(envMap[name] || "");
  if (fromEnv) return fromEnv;
  const v = readVault();
  return clean(v[name] || "");
}

/** Payment gateway on/off. Default ON when any key exists. */
export function isPaymentEnabled() {
  const v = readVault();
  if (v.paymentEnabled === "0" || v.paymentEnabled === "false") return false;
  if (process.env.PAYMENT_ENABLED === "0" || process.env.PAYMENT_ENABLED === "false") return false;
  return true;
}

/** All Dalo keys that are set (env first per slot, else vault), deduped. */
export function listDaloKeys() {
  const out = [];
  const seen = new Set();
  for (const slot of KEY_SLOTS) {
    const k = getSecret(slot);
    if (k.length >= 12 && !seen.has(k)) {
      seen.add(k);
      out.push({ slot, key: k });
    }
  }
  return out;
}

export function setSecrets(patch = {}) {
  const cur = readVault();
  let changed = false;
  for (const [k, raw] of Object.entries(patch || {})) {
    if (!ALLOWED.has(k)) continue;
    if (k === "paymentEnabled") {
      const on = raw === true || raw === 1 || raw === "1" || raw === "true" || raw === "on";
      const off = raw === false || raw === 0 || raw === "0" || raw === "false" || raw === "off";
      const val = off ? "0" : on ? "1" : clean(raw);
      if (cur[k] !== val) {
        cur[k] = val;
        changed = true;
      }
      continue;
    }
    if (k === "ownerNote") {
      const val = String(raw || "").slice(0, 200);
      if (cur[k] !== val) {
        cur[k] = val;
        changed = true;
      }
      continue;
    }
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

function maskHint(k) {
  if (!k || k.length < 12) return "";
  return k.slice(0, 8) + "…" + k.slice(-4);
}

export function status() {
  const v = readVault();
  const keys = listDaloKeys();
  return {
    ok: true,
    file: "data/secrets.json",
    paymentEnabled: isPaymentEnabled(),
    daloSlots: KEY_SLOTS.map((slot, i) => {
      const fromEnv = !!clean(
        process.env[`DALO_API_KEY${i === 0 ? "" : "_" + (i + 1)}`] ||
          (i === 0 ? process.env.DALO_API_KEY : process.env[`DALO_API_KEY_${i + 1}`]) ||
          "",
      );
      const fromVault = clean(v[slot] || "").length >= 12;
      const key = getSecret(slot);
      return {
        slot: i + 1,
        name: slot,
        ready: key.length >= 12,
        fromEnv,
        fromVault,
        hint: key ? maskHint(key) : "",
      };
    }),
    dalo: {
      ready: keys.length > 0 && isPaymentEnabled(),
      keyCount: keys.length,
      fromEnv: clean(process.env.DALO_API_KEY || "").length >= 12,
      fromVault: clean(v.daloApiKey || "").length >= 12,
    },
    rielpay: {
      fromEnv: clean(process.env.RIELPAY_API_KEY || "").length >= 12,
      fromVault: clean(v.rielpayApiKey || "").length >= 12,
      ready: getSecret("rielpayApiKey").length >= 12,
    },
    masterConfigured: clean(process.env.PORPOR_MASTER_SECRET || "").length >= 16,
  };
}

export function masterOk(headerVal) {
  const expected = clean(process.env.PORPOR_MASTER_SECRET || "");
  if (expected.length < 16) return false;
  const got = clean(headerVal || "");
  if (!got || got.length !== expected.length) {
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

export function redactVaultClone(obj) {
  if (!obj || typeof obj !== "object") return obj;
  const out = { ...obj };
  for (const k of ALLOWED) {
    if (out[k] && k !== "paymentEnabled" && k !== "ownerNote") out[k] = "[REDACTED]";
  }
  return out;
}

export { KEY_SLOTS };
