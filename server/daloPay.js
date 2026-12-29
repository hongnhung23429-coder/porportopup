/**
 * Dalo (dalodesk.com) — KHQR via ABA Payment Link.
 * Shown in admin / UI as ABA PayWay (Dalo).
 *
 * POST https://dalodesk.com/v1/payments
 * GET  https://dalodesk.com/v1/payments/:id
 * Webhook: X-KHQR-Signature  t=<unix>,v1=<hex>  HMAC-SHA256 of `${t}.${rawBody}`
 *
 * Env: DALO_API_KEY, DALO_WEBHOOK_SECRET, DALO_BASE_URL
 * Settings: daloApiKey, daloWebhookSecret (Admin)
 */
import crypto from "crypto";
import * as secretsVault from "./secretsVault.js";

const DEFAULT_BASE = "https://dalodesk.com";

function clean(v) {
  return String(v || "")
    .replace(/[\s\u200b\ufeff]+/g, "")
    .replace(/^["'`]+|["'`]+$/g, "");
}

function baseUrl() {
  return clean(process.env.DALO_BASE_URL || DEFAULT_BASE).replace(/\/$/, "") || DEFAULT_BASE;
}

let _getSettings = null;
export function bindSettings(fn) {
  _getSettings = typeof fn === "function" ? fn : null;
}

function settingsBag() {
  try {
    return (_getSettings && _getSettings()) || {};
  } catch {
    return {};
  }
}

/**
 * @param {"settings"|"env"|"auto"} source
 */
export function apiKey(source = "auto") {
  // Priority: Render env → server secrets vault (never Admin UI)
  void source;
  void settingsBag;
  return secretsVault.getSecret("daloApiKey");
}

export function webhookSecret() {
  return secretsVault.getSecret("daloWebhookSecret");
}

export function webhookSecrets() {
  const out = [];
  for (const k of [webhookSecret("settings"), webhookSecret("env")]) {
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

export function isReady(source = "auto") {
  if (!secretsVault.isPaymentEnabled()) return false;
  if (secretsVault.listDaloKeys().length) return true;
  return apiKey(source).length >= 12;
}

async function qrImageFromString(qrString) {
  if (!qrString) return "";
  const s = String(qrString);
  if (s.startsWith("data:image")) return s;
  if (/^https?:\/\//i.test(s)) return s;
  try {
    const url =
      "https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=" +
      encodeURIComponent(s);
    return url;
  } catch {
    return "";
  }
}

/**
 * Create KHQR payment.
 * @returns {{ success, transaction_id, qr_image, qr_string, pay_url, deeplink, open_aba_url, expires_at, gateway, currency, charged_amount, raw, error? }}
 */
export async function createPayment(amount, orderId, description = "", opts = {}) {
  const keySource = opts.keySource === "settings" || opts.keySource === "env" ? opts.keySource : "auto";
  const key = clean(opts.apiKey || "") || apiKey(keySource);
  if (!key) {
    return { success: false, error: "missing_dalo_key", keySource };
  }
  if (!secretsVault.isPaymentEnabled()) {
    return { success: false, error: "payment_disabled", keySource };
  }
  const usd = Math.round(Number(amount) * 100) / 100;
  if (!(usd >= 0.01)) {
    return { success: false, error: "invalid_amount", keySource };
  }
  const body = {
    amount: usd.toFixed(2),
    currency: "USD",
    reference_id: String(orderId || "").slice(0, 255),
    metadata: {
      orderId: String(orderId || ""),
      note: String(description || "").slice(0, 120),
      source: "porpor_topup",
    },
  };
  if (opts.successUrl) body.success_url = opts.successUrl;
  if (opts.expiresIn) body.expires_in = Number(opts.expiresIn);

  let lastErr = "unknown";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const idem = `porpor-${orderId}-${Date.now()}-${attempt}`;
      const r = await fetch(`${baseUrl()}/v1/payments`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Idempotency-Key": idem,
          "User-Agent": "PorporTopup-Dalo/1.0",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Number(process.env.DALO_TIMEOUT || 12) * 1000),
      });
      const text = await r.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        lastErr = `HTTP ${r.status} non-JSON: ${text.slice(0, 180)}`;
        if (attempt < 2) continue;
        return { success: false, error: lastErr, keySource };
      }
      if (data && data.data && typeof data.data === "object") data = data.data;
      if (r.status >= 400) {
        lastErr = data.error || data.message || `HTTP ${r.status}`;
        if (r.status === 409 && attempt < 2) {
          await new Promise((x) => setTimeout(x, 1500));
          continue;
        }
        return { success: false, error: String(lastErr), code: String(data.error || ""), raw: data, keySource };
      }
      const id = data.id || data.payment_id || "";
      const qrString = data.qr_string || data.qrString || "";
      let qrImage =
        data.qr_image_url || data.qr_image || data.qrImage || data.qr_url || "";
      if (!qrImage && qrString) qrImage = await qrImageFromString(qrString);
      const payUrl = data.checkout_url || data.pay_url || "";
      const deep =
        (data.deeplink && (data.deeplink.android || data.deeplink.ios)) ||
        data.deeplink ||
        "";
      if (!id || (!qrString && !qrImage && !payUrl)) {
        return {
          success: false,
          error: "Dalo returned no QR (keys: " + Object.keys(data || {}).slice(0, 12).join(",") + ")",
          raw: data,
          keySource,
        };
      }
      return {
        success: true,
        transaction_id: String(id),
        qr_image: String(qrImage || ""),
        qr_string: String(qrString || ""),
        pay_url: String(payUrl || ""),
        deeplink: String(deep || ""),
        open_aba_url: String(deep || payUrl || ""),
        expires_at: data.expires_at || null,
        gateway: "dalo",
        keySource,
        currency: "USD",
        charged_amount: usd,
        raw: data,
      };
    } catch (e) {
      lastErr = `${e.name || "Error"}: ${e.message}`;
      if (attempt < 2) {
        await new Promise((x) => setTimeout(x, 1000 * attempt));
        continue;
      }
    }
  }
  return { success: false, error: lastErr, keySource };
}

/**
 * @returns {{ paid: boolean, status: string, amount?: number, raw?: object }}
 */
export async function checkPayment(paymentId, opts = {}) {
  // Collect every Dalo key that might own this payment (Porpor + Developer slots).
  // Without this, a QR created with the developer key is never seen as paid when we only query the Porpor key.
  const keys = [];
  const push = (k) => {
    const c = clean(k || "");
    if (c.length >= 12 && !keys.includes(c)) keys.push(c);
  };
  push(opts.apiKey);
  // explicit slot name e.g. daloDevApiKey / daloApiKey
  if (opts.keySource && !["settings", "env", "auto"].includes(String(opts.keySource))) {
    push(secretsVault.getSecret(String(opts.keySource)));
  }
  for (const row of secretsVault.listDaloKeys()) push(row.key);
  push(apiKey("env"));
  push(apiKey("auto"));
  if (!keys.length || !paymentId) return { paid: false, status: "no_key" };

  let last = { paid: false, status: "unknown" };
  for (const key of keys) {
    try {
      const r = await fetch(`${baseUrl()}/v1/payments/${encodeURIComponent(paymentId)}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
          "User-Agent": "PorporTopup-Dalo/1.0",
        },
        signal: AbortSignal.timeout(20000),
      });
      const text = await r.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        last = { paid: false, status: `http_${r.status}`, raw: { text: text.slice(0, 200) } };
        continue;
      }
      if (data && data.data && typeof data.data === "object") data = data.data;
      const status = String(data.status || "").toLowerCase();
      const paid = status === "paid";
      let amount;
      try {
        amount = data.amount != null ? Number(data.amount) : undefined;
      } catch {
        amount = undefined;
      }
      last = { paid, status, amount, raw: data };
      if (paid) return last;
    } catch (e) {
      last = { paid: false, status: "error", error: e.message };
    }
  }
  return last;
}

/** Verify X-KHQR-Signature: t=<unix>,v1=<hex> over `${t}.${rawBody}` */
export function verifyWebhookSignature(rawBody, signatureHeader) {
  const secrets = webhookSecrets();
  if (!secrets.length) return { ok: false, error: "no_webhook_secret" };
  const m = /^t=(\d+),v1=([a-f0-9]{64})$/i.exec(String(signatureHeader || "").trim());
  if (!m) return { ok: false, error: "bad_header" };
  const t = Number(m[1]);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > 300) {
    return { ok: false, error: "timestamp" };
  }
  const raw = typeof rawBody === "string" ? rawBody : Buffer.from(rawBody || "").toString("utf8");
  const payload = `${t}.${raw}`;
  for (const secret of secrets) {
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    try {
      const a = Buffer.from(expected, "hex");
      const b = Buffer.from(m[2], "hex");
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return { ok: true };
    } catch {
      /* continue */
    }
  }
  return { ok: false, error: "bad_signature" };
}

export async function diagnose() {
  const out = {
    readySettings: isReady("settings"),
    readyEnv: isReady("env"),
    base: baseUrl(),
    hasWebhookSecret: webhookSecrets().length > 0,
  };
  if (isReady("settings")) {
    out.testSettings = await createPayment(0.05, `diag-dalo-s-${Date.now()}`, "Dalo settings test", {
      keySource: "settings",
    });
  }
  if (isReady("env")) {
    out.testEnv = await createPayment(0.05, `diag-dalo-e-${Date.now()}`, "Dalo env test", {
      keySource: "env",
    });
  }
  return out;
}
