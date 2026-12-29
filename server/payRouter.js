/**
 * Payment router — Dalo only, up to 4 API keys (rotate on fail).
 */
import * as daloPay from "./daloPay.js";
import * as secretsVault from "./secretsVault.js";

const GATEWAY_TIMEOUT_MS = Math.max(8_000, Number(process.env.PAY_GW_TIMEOUT_MS || 20_000) || 20_000);

const healthBySlot = new Map();

function slotHealth(slot) {
  if (!healthBySlot.has(slot)) healthBySlot.set(slot, { fails: 0, lastErr: "", lastOk: 0 });
  return healthBySlot.get(slot);
}

export function listGateways() {
  if (!secretsVault.isPaymentEnabled()) return [];
  const keys = secretsVault.listDaloKeys();
  return keys.map((k, i) => ({
    id: `dalo:${k.slot}`,
    name: "dalo",
    label: `ABA PayWay Dalo #${i + 1}`,
    src: "vault",
    slot: k.slot,
    key: k.key,
    ready: true,
  }));
}

export function healthSnapshot() {
  return listGateways().map((g) => {
    const h = slotHealth(g.slot);
    return {
      id: g.id,
      name: g.name,
      label: g.label,
      ready: true,
      fails: h.fails,
      lastErr: h.lastErr || "",
      lastOk: h.lastOk || 0,
    };
  });
}

export async function createWithFailover(amount, orderId, description = "", opts = {}) {
  void opts;
  if (!secretsVault.isPaymentEnabled()) {
    return {
      success: false,
      error: "Payment disabled by developer (secret panel)",
      tried: [],
      usedGateway: "",
    };
  }
  const all = listGateways();
  if (!all.length) {
    return {
      success: false,
      error: "No Dalo API key — open secret developer page or set DALO_API_KEY on Render",
      tried: [],
      usedGateway: "",
    };
  }

  // Prefer slots with fewer recent fails
  const ordered = [...all].sort((a, b) => slotHealth(a.slot).fails - slotHealth(b.slot).fails);
  const tried = [];
  let last = null;

  for (const gw of ordered) {
    let qr;
    try {
      qr = await Promise.race([
        daloPay.createPayment(amount, orderId, description, { apiKey: gw.key, keySource: "env" }),
        new Promise((resolve) =>
          setTimeout(() => resolve({ success: false, error: "gateway_timeout" }), GATEWAY_TIMEOUT_MS),
        ),
      ]);
    } catch (e) {
      qr = { success: false, error: String((e && e.message) || e || "exception").slice(0, 160) };
    }
    last = qr;
    const err = (qr && qr.error) || "failed";
    tried.push({ id: gw.id, slot: gw.slot, ok: !!(qr && qr.success), error: qr && qr.success ? "" : err });
    if (qr && qr.success) {
      const h = slotHealth(gw.slot);
      h.fails = 0;
      h.lastOk = Date.now();
      h.lastErr = "";
      return {
        ...qr,
        success: true,
        usedGateway: "dalo",
        usedGatewayId: gw.id,
        keySource: gw.slot,
        tried,
      };
    }
    const h = slotHealth(gw.slot);
    h.fails += 1;
    h.lastErr = String(err).slice(0, 200);
    console.warn("[payRouter] Dalo slot failed → next", gw.slot, err);
  }

  return {
    success: false,
    error: tried.map((t) => `${t.slot}: ${t.error}`).join(" | ").slice(0, 400) || (last && last.error) || "all_dalo_keys_failed",
    code: (last && last.code) || "",
    tried,
    usedGateway: "dalo",
  };
}

export function resetHealth() {
  healthBySlot.clear();
  return { ok: true };
}
