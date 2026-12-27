/**
 * ABA payment auto-failover router.
 * Tries Dalo → RielPay (env) → RielPay (settings) → Khmer System ABA.
 * Skips gateways that recently failed (auto cooldown) and prefers the last success.
 */
import * as daloPay from "./daloPay.js";
import * as rielPay from "./rielPay.js";
import * as khmerSystemPay from "./khmerSystemPay.js";

const COOLDOWN_MS = Math.max(30_000, Number(process.env.PAY_GW_COOLDOWN_MS || 120_000) || 120_000);
const FAIL_THRESHOLD = Math.max(1, Number(process.env.PAY_GW_FAIL_THRESHOLD || 2) || 2);
const GATEWAY_TIMEOUT_MS = Math.max(8_000, Number(process.env.PAY_GW_TIMEOUT_MS || 15_000) || 15_000);

/** @type {Map<string, { fails: number, lastFail: number, lastOk: number, lastErr: string, coolUntil: number }>} */
const health = new Map();

function row(id) {
  if (!health.has(id)) {
    health.set(id, { fails: 0, lastFail: 0, lastOk: 0, lastErr: "", coolUntil: 0 });
  }
  return health.get(id);
}

function markOk(id) {
  const h = row(id);
  h.fails = 0;
  h.lastOk = Date.now();
  h.lastErr = "";
  h.coolUntil = 0;
}

function markFail(id, err) {
  const h = row(id);
  h.fails += 1;
  h.lastFail = Date.now();
  h.lastErr = String(err || "failed").slice(0, 200);
  if (h.fails >= FAIL_THRESHOLD) {
    h.coolUntil = Date.now() + COOLDOWN_MS;
  }
}

function inCooldown(id) {
  const h = row(id);
  if (h.coolUntil && Date.now() < h.coolUntil) return true;
  if (h.coolUntil && Date.now() >= h.coolUntil) {
    h.coolUntil = 0;
    h.fails = 0;
  }
  return false;
}

/**
 * Build ordered list of ready ABA gateways (healthy first).
 */
export function listGateways() {
  const list = [];
  if (daloPay.isReady()) {
    const src = daloPay.isReady("settings") ? "settings" : "env";
    list.push({
      id: `dalo:${src}`,
      name: "dalo",
      label: "ABA PayWay (Dalo)",
      src,
      ready: true,
    });
  }
  if (rielPay.isReady("env")) {
    list.push({
      id: "rielpay:env",
      name: "rielpay",
      label: "ABA PayWay (RielPay env)",
      src: "env",
      ready: true,
    });
  }
  if (rielPay.isReady("settings")) {
    list.push({
      id: "rielpay:settings",
      name: "rielpay",
      label: "ABA PayWay (RielPay settings)",
      src: "settings",
      ready: true,
    });
  }
  if (khmerSystemPay.isPaymentReady()) {
    list.push({
      id: "khmer:aba",
      name: "khmer_system",
      label: "ABA PayWay (Khmer System)",
      src: "env",
      ready: true,
    });
  }

  const now = Date.now();
  list.sort((a, b) => {
    const ha = row(a.id);
    const hb = row(b.id);
    const ca = ha.coolUntil > now ? 1 : 0;
    const cb = hb.coolUntil > now ? 1 : 0;
    if (ca !== cb) return ca - cb; // not cooling first
    // prefer most recent success
    if (ha.lastOk !== hb.lastOk) return hb.lastOk - ha.lastOk;
    return ha.fails - hb.fails;
  });
  return list;
}

export function healthSnapshot() {
  return listGateways().map((g) => {
    const h = row(g.id);
    return {
      id: g.id,
      name: g.name,
      label: g.label,
      src: g.src,
      ready: g.ready,
      cooldown: inCooldown(g.id),
      coolUntil: h.coolUntil || 0,
      fails: h.fails,
      lastErr: h.lastErr || "",
      lastOk: h.lastOk || 0,
      lastFail: h.lastFail || 0,
    };
  });
}

async function runGateway(gw, amount, orderId, description, username) {
  if (gw.name === "dalo") {
    return daloPay.createPayment(amount, orderId, description, { keySource: gw.src });
  }
  if (gw.name === "rielpay") {
    return rielPay.createPayment(amount, orderId, description, { keySource: gw.src });
  }
  if (gw.name === "khmer_system") {
    const raw = await khmerSystemPay.createQr(amount, orderId, username || `o${orderId}`);
    if (raw && (raw.success || raw.ok) && (raw.transaction_id || raw.payment_id)) {
      return {
        success: true,
        transaction_id: String(raw.transaction_id || raw.payment_id),
        qr_image: raw.qr_image || "",
        qr_string: raw.qr_string || "",
        pay_url: raw.pay_url || "",
        deeplink: raw.deeplink || "",
        open_aba_url: raw.open_aba_url || raw.deeplink || "",
        expires_at: raw.expires_at || null,
        gateway: "khmer_system",
        currency: "USD",
        charged_amount: amount,
        raw,
      };
    }
    return {
      success: false,
      error: (raw && raw.error) || "khmer_system_fail",
      code: "",
      raw,
    };
  }
  return { success: false, error: "unknown_gateway" };
}

/**
 * Create payment QR with auto failover across ABA gateways.
 * @returns {{ success, transaction_id?, qr_image?, qr_string?, ..., usedGateway, tried, error? }}
 */
export async function createWithFailover(amount, orderId, description = "", opts = {}) {
  const username = opts.username || `u${orderId}`;
  const all = listGateways();
  if (!all.length) {
    return {
      success: false,
      error: "No ABA payment gateway configured (Dalo / RielPay / Khmer System)",
      tried: [],
    };
  }

  // Prefer not-in-cooldown; if all cooling, still try all (emergency)
  let order = all.filter((g) => !inCooldown(g.id));
  if (!order.length) order = all.slice();

  // Optional preferred gateway id
  if (opts.prefer) {
    order.sort((a, b) => (a.id === opts.prefer ? -1 : b.id === opts.prefer ? 1 : 0));
  }

  const tried = [];
  let last = null;

  for (const gw of order) {
    let qr;
    try {
      qr = await Promise.race([
        runGateway(gw, amount, orderId, description, username),
        new Promise((resolve) =>
          setTimeout(() => resolve({ success: false, error: "gateway_timeout" }), GATEWAY_TIMEOUT_MS),
        ),
      ]);
    } catch (e) {
      qr = { success: false, error: String((e && e.message) || e || "exception").slice(0, 160) };
    }
    last = qr;
    const err = (qr && qr.error) || "failed";
    tried.push({ id: gw.id, name: gw.name, src: gw.src, ok: !!(qr && qr.success), error: qr && qr.success ? "" : err });
    if (qr && qr.success) {
      markOk(gw.id);
      return {
        ...qr,
        success: true,
        usedGateway: gw.name,
        usedGatewayId: gw.id,
        keySource: gw.src,
        tried,
      };
    }
    markFail(gw.id, err);
    console.warn("[payRouter] gateway failed → next", gw.id, err);
  }

  return {
    success: false,
    error: tried.map((t) => `${t.id}: ${t.error}`).join(" | ").slice(0, 400) || (last && last.error) || "all_gateways_failed",
    code: (last && last.code) || "",
    tried,
    usedGateway: "",
  };
}

/** Force clear cooldowns (admin). */
export function resetHealth() {
  health.clear();
  return { ok: true };
}
