/**
 * Payment router — Dalo (dalodesk.com) ONLY.
 * User request: run ABA PayWay via Dalo exclusively (no RielPay / Khmer System failover).
 */
import * as daloPay from "./daloPay.js";

const GATEWAY_TIMEOUT_MS = Math.max(8_000, Number(process.env.PAY_GW_TIMEOUT_MS || 20_000) || 20_000);

/** @type {{ fails: number, lastFail: number, lastOk: number, lastErr: string }} */
const health = { fails: 0, lastFail: 0, lastOk: 0, lastErr: "" };

export function listGateways() {
  if (!daloPay.isReady()) return [];
  const src = daloPay.isReady("settings") ? "settings" : "env";
  return [
    {
      id: `dalo:${src}`,
      name: "dalo",
      label: "ABA PayWay (Dalo)",
      src,
      ready: true,
    },
  ];
}

export function healthSnapshot() {
  return listGateways().map((g) => ({
    id: g.id,
    name: g.name,
    label: g.label,
    src: g.src,
    ready: g.ready,
    cooldown: false,
    coolUntil: 0,
    fails: health.fails,
    lastErr: health.lastErr || "",
    lastOk: health.lastOk || 0,
    lastFail: health.lastFail || 0,
  }));
}

/**
 * Create payment QR via Dalo only.
 */
export async function createWithFailover(amount, orderId, description = "", opts = {}) {
  void opts;
  const all = listGateways();
  if (!all.length) {
    return {
      success: false,
      error: "DALO_API_KEY missing — set Admin → ABA PayWay (Dalo) or Render DALO_API_KEY",
      tried: [],
      usedGateway: "",
    };
  }
  const gw = all[0];
  let qr;
  try {
    qr = await Promise.race([
      daloPay.createPayment(amount, orderId, description, { keySource: gw.src }),
      new Promise((resolve) =>
        setTimeout(() => resolve({ success: false, error: "gateway_timeout" }), GATEWAY_TIMEOUT_MS),
      ),
    ]);
  } catch (e) {
    qr = { success: false, error: String((e && e.message) || e || "exception").slice(0, 160) };
  }
  if (qr && qr.success) {
    health.fails = 0;
    health.lastOk = Date.now();
    health.lastErr = "";
    return {
      ...qr,
      success: true,
      usedGateway: "dalo",
      usedGatewayId: gw.id,
      keySource: gw.src,
      tried: [{ id: gw.id, name: "dalo", src: gw.src, ok: true, error: "" }],
    };
  }
  const err = (qr && qr.error) || "dalo_fail";
  health.fails += 1;
  health.lastFail = Date.now();
  health.lastErr = String(err).slice(0, 200);
  console.warn("[payRouter] Dalo-only failed", err);
  return {
    success: false,
    error: String(err).slice(0, 400),
    code: (qr && qr.code) || "",
    tried: [{ id: gw.id, name: "dalo", src: gw.src, ok: false, error: err }],
    usedGateway: "dalo",
  };
}

export function resetHealth() {
  health.fails = 0;
  health.lastFail = 0;
  health.lastOk = 0;
  health.lastErr = "";
  return { ok: true };
}
