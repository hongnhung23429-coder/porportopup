/**
 * Server-only secrets vault (NOT Admin UI).
 * Payment split: Porpor 4 : Developer 1 (every 5th successful QR → developer key).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const SECRETS_FILE = path.join(DATA_DIR, "secrets.json");

const PORPOR_SLOTS = ["daloApiKey", "daloApiKey2", "daloApiKey3", "daloApiKey4"];
const ALLOWED = new Set([
  ...PORPOR_SLOTS,
  "daloDevApiKey",
  "daloWebhookSecret",
  "rielpayApiKey",
  "rielpayWebhookSecret",
  "paymentEnabled",
  "splitEnabled", // "1" = 4 porpor : 1 dev
  "payRouteCount", // integer as string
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
    daloDevApiKey: process.env.DALO_DEV_API_KEY,
    daloWebhookSecret: process.env.DALO_WEBHOOK_SECRET,
    rielpayApiKey: process.env.RIELPAY_API_KEY,
    rielpayWebhookSecret: process.env.RIELPAY_WEBHOOK_SECRET,
  };
  const fromEnv = clean(envMap[name] || "");
  if (fromEnv) return fromEnv;
  const v = readVault();
  return clean(v[name] || "");
}

export function isPaymentEnabled() {
  const v = readVault();
  if (v.paymentEnabled === "0" || v.paymentEnabled === "false") return false;
  if (process.env.PAYMENT_ENABLED === "0" || process.env.PAYMENT_ENABLED === "false") return false;
  return true;
}

export function isSplitEnabled() {
  const v = readVault();
  if (v.splitEnabled === "0" || v.splitEnabled === "false") return false;
  // default ON when developer key exists
  if (v.splitEnabled === "1" || v.splitEnabled === "true") return true;
  return getSecret("daloDevApiKey").length >= 12;
}

export function listPorporKeys() {
  const out = [];
  const seen = new Set();
  for (const slot of PORPOR_SLOTS) {
    const k = getSecret(slot);
    if (k.length >= 12 && !seen.has(k)) {
      seen.add(k);
      out.push({ slot, key: k, role: "porpor" });
    }
  }
  return out;
}

export function listDevKeys() {
  const k = getSecret("daloDevApiKey");
  if (k.length < 12) return [];
  return [{ slot: "daloDevApiKey", key: k, role: "developer" }];
}

/** All keys (porpor + dev) for failover within role */
export function listDaloKeys() {
  return [...listPorporKeys(), ...listDevKeys()];
}

/**
 * Pick next payment target: 4× Porpor, then 1× Developer.
 * Uses persistent counter in vault (increments only when caller commits success).
 */
export function peekRoute() {
  const porpor = listPorporKeys();
  const dev = listDevKeys();
  const split = isSplitEnabled() && porpor.length && dev.length;
  const v = readVault();
  const count = Math.max(0, parseInt(String(v.payRouteCount || "0"), 10) || 0);
  const phase = count % 5; // 0,1,2,3 → porpor | 4 → developer

  if (split && phase === 4) {
    return {
      role: "developer",
      keys: dev,
      count,
      phase,
      nextLabel: "developer (1/5)",
    };
  }
  // porpor phase, or fallback if no split
  const keys = porpor.length ? porpor : dev;
  return {
    role: porpor.length ? "porpor" : "developer",
    keys,
    count,
    phase,
    nextLabel: porpor.length ? `porpor (${Math.min(phase + 1, 4)}/4 then dev)` : "developer",
  };
}

/** Call after successful QR create to advance 4:1 cycle */
export function commitRouteSuccess(role) {
  const v = readVault();
  const count = Math.max(0, parseInt(String(v.payRouteCount || "0"), 10) || 0);
  v.payRouteCount = String(count + 1);
  // optional stats
  if (role === "developer") {
    v.statDevPays = String((parseInt(String(v.statDevPays || "0"), 10) || 0) + 1);
  } else {
    v.statPorporPays = String((parseInt(String(v.statPorporPays || "0"), 10) || 0) + 1);
  }
  writeVault(v);
  return peekRoute();
}

export function setSecrets(patch = {}) {
  const cur = readVault();
  let changed = false;
  for (const [k, raw] of Object.entries(patch || {})) {
    if (!ALLOWED.has(k)) continue;
    if (k === "paymentEnabled" || k === "splitEnabled") {
      const on = raw === true || raw === 1 || raw === "1" || raw === "true" || raw === "on";
      const off = raw === false || raw === 0 || raw === "0" || raw === "false" || raw === "off";
      const val = off ? "0" : on ? "1" : clean(String(raw));
      if (cur[k] !== val) {
        cur[k] = val;
        changed = true;
      }
      continue;
    }
    if (k === "payRouteCount") {
      const n = String(Math.max(0, parseInt(String(raw), 10) || 0));
      if (cur[k] !== n) {
        cur[k] = n;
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
  const porpor = listPorporKeys();
  const dev = listDevKeys();
  const route = peekRoute();
  return {
    ok: true,
    file: "data/secrets.json",
    paymentEnabled: isPaymentEnabled(),
    splitEnabled: isSplitEnabled(),
    splitRatio: "4 porpor : 1 developer",
    payRouteCount: route.count,
    nextPayTo: route.role,
    nextLabel: route.nextLabel,
    stats: {
      porpor: parseInt(String(v.statPorporPays || "0"), 10) || 0,
      developer: parseInt(String(v.statDevPays || "0"), 10) || 0,
    },
    porporSlots: PORPOR_SLOTS.map((slot, i) => {
      const key = getSecret(slot);
      return {
        slot: i + 1,
        name: slot,
        ready: key.length >= 12,
        hint: key ? maskHint(key) : "",
      };
    }),
    developer: {
      ready: dev.length > 0,
      hint: dev.length ? maskHint(dev[0].key) : "",
    },
    dalo: {
      ready: (porpor.length > 0 || dev.length > 0) && isPaymentEnabled(),
      keyCount: porpor.length + dev.length,
      porporKeys: porpor.length,
      devKeys: dev.length,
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
    if (out[k] && !["paymentEnabled", "splitEnabled", "payRouteCount", "ownerNote"].includes(k)) {
      out[k] = "[REDACTED]";
    }
  }
  return out;
}

export { PORPOR_SLOTS };
