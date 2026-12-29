/**
 * Dalo payment router — Porpor 4 : Developer 1 split, then failover within role.
 */
import * as daloPay from "./daloPay.js";
import * as secretsVault from "./secretsVault.js";

const GATEWAY_TIMEOUT_MS = Math.max(8_000, Number(process.env.PAY_GW_TIMEOUT_MS || 20_000) || 20_000);

export function listGateways() {
  if (!secretsVault.isPaymentEnabled()) return [];
  return secretsVault.listDaloKeys().map((k) => ({
    id: `dalo:${k.slot}`,
    name: "dalo",
    label: k.role === "developer" ? "Dalo Developer" : `Dalo Porpor (${k.slot})`,
    role: k.role,
    slot: k.slot,
    key: k.key,
    ready: true,
  }));
}

export function healthSnapshot() {
  const route = secretsVault.peekRoute();
  return {
    paymentEnabled: secretsVault.isPaymentEnabled(),
    splitEnabled: secretsVault.isSplitEnabled(),
    nextPayTo: route.role,
    nextLabel: route.nextLabel,
    payRouteCount: route.count,
    gateways: listGateways().map((g) => ({ id: g.id, role: g.role, label: g.label })),
  };
}

async function tryKeys(keys, amount, orderId, description) {
  const tried = [];
  let last = null;
  for (const k of keys) {
    let qr;
    try {
      qr = await Promise.race([
        daloPay.createPayment(amount, orderId, description, { apiKey: k.key, keySource: "env" }),
        new Promise((resolve) =>
          setTimeout(() => resolve({ success: false, error: "gateway_timeout" }), GATEWAY_TIMEOUT_MS),
        ),
      ]);
    } catch (e) {
      qr = { success: false, error: String((e && e.message) || e || "exception").slice(0, 160) };
    }
    last = qr;
    tried.push({
      slot: k.slot,
      role: k.role,
      ok: !!(qr && qr.success),
      error: qr && qr.success ? "" : (qr && qr.error) || "failed",
    });
    if (qr && qr.success) {
      return { qr, tried, keyMeta: k };
    }
    console.warn("[payRouter] key failed", k.role, k.slot, (qr && qr.error) || "");
  }
  return { qr: last, tried, keyMeta: null };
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

  const route = secretsVault.peekRoute();
  if (!route.keys.length) {
    return {
      success: false,
      error: "No Dalo API key — set Porpor and/or Developer key in /__dev/pay-console",
      tried: [],
      usedGateway: "",
    };
  }

  // 1) Try keys for the scheduled role (porpor x4 or developer x1)
  let { qr, tried, keyMeta } = await tryKeys(route.keys, amount, orderId, description);

  // 2) If role failed entirely, fall back to the other role so checkout still works
  if (!(qr && qr.success)) {
    const other =
      route.role === "developer" ? secretsVault.listPorporKeys() : secretsVault.listDevKeys();
    if (other.length) {
      console.warn("[payRouter] role", route.role, "all failed → fallback other role");
      const fb = await tryKeys(other, amount, orderId, description);
      tried = tried.concat(fb.tried);
      if (fb.qr && fb.qr.success) {
        qr = fb.qr;
        keyMeta = fb.keyMeta;
      } else {
        qr = fb.qr || qr;
      }
    }
  }

  if (qr && qr.success && keyMeta) {
    const next = secretsVault.commitRouteSuccess(keyMeta.role);
    console.log(
      "[payRouter] QR ok role=",
      keyMeta.role,
      "slot=",
      keyMeta.slot,
      "next→",
      next.role,
      "count",
      next.count,
    );
    return {
      ...qr,
      success: true,
      usedGateway: "dalo",
      usedGatewayId: `dalo:${keyMeta.slot}`,
      keySource: keyMeta.slot,
      payRole: keyMeta.role,
      tried,
    };
  }

  return {
    success: false,
    error: tried.map((t) => `${t.role}/${t.slot}: ${t.error}`).join(" | ").slice(0, 400) || (qr && qr.error) || "all_dalo_keys_failed",
    code: (qr && qr.code) || "",
    tried,
    usedGateway: "dalo",
  };
}

export function resetHealth() {
  return { ok: true };
}
