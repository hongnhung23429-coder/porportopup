/**
 * Dalo / dalodesk.com ABA PayWay client.
 * Keys from Render env or secrets vault only (never Admin UI).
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

export function apiKey(source = "auto") {
  void source;
  return secretsVault.getSecret("daloApiKey");
}

export function webhookSecret() {
  return secretsVault.getSecret("daloWebhookSecret");
}

export function webhookSecrets() {
  const out = [];
  const k = webhookSecret();
  if (k) out.push(k);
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
    return (
      "https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=" +
      encodeURIComponent(s)
    );
  } catch {
    return "";
  }
}

export async function createPayment(amount, orderId, description = "", opts = {}) {
  const keySource = opts.keySource === "settings" || opts.keySource === "env" ? opts.keySource : "auto";
  const key = clean(opts.apiKey || "") || apiKey(keySource);
  if (!key) return { success: false, error: "missing_dalo_key", keySource };
  if (!secretsVault.isPaymentEnabled()) return { success: false, error: "payment_disabled", keySource };

  const usd = Math.round(Number(amount) * 100) / 100;
  if (!(usd >= 0.01)) return { success: false, error: "invalid_amount", keySource };

  const body = {
    amount: usd,
    currency: "USD",
    reference_id: String(orderId),
    description: String(description || `Order ${orderId}`).slice(0, 200),
  };

  let lastErr = "dalo_fail";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const r = await fetch(`${baseUrl()}/v1/payments`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": "PorporTopup-Dalo/1.0",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(Number(process.env.DALO_TIMEOUT || 15) * 1000),
      });
      const text = await r.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        lastErr = `HTTP ${r.status} non-json`;
        continue;
      }
      if (data && data.data && typeof data.data === "object") data = data.data;
      if (r.status >= 400) {
        lastErr = data.error || data.message || `HTTP ${r.status}`;
        return {
          success: false,
          error: String(lastErr),
          code: String(data.error || data.code || ""),
          raw: data,
          keySource,
        };
      }
      const id = data.id || data.payment_id || "";
      const qrString = data.qr_string || data.qrString || "";
      let qrImage = data.qr_image_url || data.qr_image || data.qrImage || data.qr_url || "";
      if (!qrImage && qrString) qrImage = await qrImageFromString(qrString);
      const payUrl = data.checkout_url || data.pay_url || "";
      const deep =
        (data.deeplink && (data.deeplink.android || data.deeplink.ios)) || data.deeplink || "";
      if (!id || (!qrString && !qrImage && !payUrl)) {
        return {
          success: false,
          error: "Dalo returned no QR",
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
      if (attempt < 2) await new Promise((x) => setTimeout(x, 800 * attempt));
    }
  }
  return { success: false, error: lastErr, keySource };
}

export async function checkPayment(paymentId, opts = {}) {
  const keys = [];
  const push = (k) => {
    const c = clean(k || "");
    if (c.length >= 12 && !keys.includes(c)) keys.push(c);
  };
  push(opts.apiKey);
  if (opts.keySource && !["settings", "env", "auto"].includes(String(opts.keySource))) {
    push(secretsVault.getSecret(String(opts.keySource)));
  }
  for (const row of secretsVault.listDaloKeys()) push(row.key);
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
        last = { paid: false, status: `http_${r.status}` };
        continue;
      }
      if (data && data.data && typeof data.data === "object") data = data.data;
      const status = String(data.status || "").toLowerCase();
      const paid = status === "paid";
      const amount = data.amount != null ? Number(data.amount) : undefined;
      last = { paid, status, amount, raw: data };
      if (paid) return last;
    } catch (e) {
      last = { paid: false, status: "error", error: e.message };
    }
  }
  return last;
}

export function verifyWebhookSignature(rawBody, signatureHeader) {
  const secrets = webhookSecrets();
  if (!secrets.length) return { ok: false, error: "no_webhook_secret" };
  const hdr = String(signatureHeader || "");
  // Accept t=...,v1=... or plain hex
  let ts = "";
  let sig = hdr;
  const m = hdr.match(/t=(\d+)[,.]?\s*v1=([a-fA-F0-9]+)/);
  if (m) {
    ts = m[1];
    sig = m[2];
  }
  const payload = ts ? `${ts}.${rawBody}` : String(rawBody || "");
  for (const secret of secrets) {
    const expect = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    try {
      if (sig.length === expect.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) {
        return { ok: true };
      }
    } catch (_) {}
  }
  return { ok: false, error: "bad_signature" };
}

export async function diagnose() {
  return {
    ready: isReady(),
    keyCount: secretsVault.listDaloKeys().length,
    paymentEnabled: secretsVault.isPaymentEnabled(),
    base: baseUrl(),
  };
}
