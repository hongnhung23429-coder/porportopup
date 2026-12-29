import crypto from "crypto";
import * as store from "./store.js";
import * as limited from "./limitedDeals.js";

export function registerLimitedDealRoutes(app, { adminAuth, catalog, auditLog, orderOwnedBy }) {
  const handle = (fn) => async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof limited.DealError) {
        return res.status(e.status).json({ error: e.code, message: e.message });
      }
      console.error("[limited-drop]", e?.message || e);
      res.status(500).json({ error: "limited_drop_error", message: "Could not complete the Limited Drop request." });
    }
  };

  async function visible(onlyId = "") {
    const { config, deals } = store.readDeals();
    let candidates = deals.filter((d) => (!onlyId || d.id === onlyId) && !limited.availabilityError({ limitedDrop: config }, d));
    if (!candidates.length) return { config, deals: [] };
    const games = await catalog.publicCatalog();
    // The catalog lookup is asynchronous; use the latest persisted state afterwards.
    const latest = store.readDeals();
    candidates = latest.deals.filter((d) => (!onlyId || d.id === onlyId) && !limited.availabilityError({ limitedDrop: latest.config }, d));
    const out = [];
    for (const d of candidates) {
      const g = games.find((x) => String(x.id) === d.gameId);
      const p = g?.packs?.find((x) => String(x.id) === d.packId);
      if (!g || g.open === false || !p || p.inStock === false) continue;
      out.push(limited.publicDeal(d, g, p));
    }
    out.sort((a, b) => (a.sort || 0) - (b.sort || 0));
    return { config: latest.config, deals: out };
  }

  app.get("/api/limited-deals", handle(async (_req, res) => {
    const data = await visible();
    res.json({ ...data, serverTime: Date.now() });
  }));

  app.get("/api/limited-deals/:id", handle(async (req, res) => {
    const { config, deals } = await visible(req.params.id);
    if (!deals[0]) {
      const { deals: all, config: cfg } = store.readDeals();
      const d = all.find((x) => x.id === req.params.id);
      const code = limited.availabilityError({ limitedDrop: cfg }, d) || "deal_unavailable";
      throw new limited.DealError(code);
    }
    res.json({ deal: deals[0], reservationMinutes: config.reservationMinutes, serverTime: Date.now() });
  }));

  app.get("/api/admin/limited-deals", adminAuth, handle(async (_req, res) => {
    const { config, deals } = store.readDeals();
    res.json({ config, deals: deals.map(limited.adminDeal), serverTime: Date.now() });
  }));

  app.put("/api/admin/limited-deals-settings", adminAuth, handle(async (req, res) => {
    const config = store.mutateDeals((db) => limited.saveConfigIn(db, req.body));
    auditLog("limited_drop_settings", { enabled: config.enabled });
    res.json({ config });
  }));

  async function lookup(body, previous) {
    const gameId = body?.gameId ?? previous?.gameId;
    const packId = body?.packId ?? previous?.packId;
    if (gameId == null || packId == null || gameId === "" || packId === "") {
      throw new limited.DealError("deal_invalid", "Choose a game and a package.", 400);
    }
    const found = await catalog.findPack(String(gameId), String(packId));
    // Return canonical strings matching the requested catalog entry when the supplier
    // resolves to an equivalent package.
    if (found && (String(found.game.id) !== String(gameId) || String(found.pack.id) !== String(packId))) {
      return { ...found, game: { ...found.game, id: String(gameId) }, pack: { ...found.pack, id: String(packId) } };
    }
    return found;
  }

  function cleanInput(body) {
    const allowed = ["gameId", "packId", "title", "subtitle", "image", "dealPrice", "stockLimit", "startsAt", "endsAt", "enabled", "sort", "perCustomerLimit"];
    const out = {};
    if (body && typeof body === "object") {
      for (const k of allowed) if (body[k] !== undefined) out[k] = body[k];
    }
    if (out.gameId !== undefined) out.gameId = String(out.gameId);
    if (out.packId !== undefined) out.packId = String(out.packId);
    return out;
  }

  app.post("/api/admin/limited-deals", adminAuth, handle(async (req, res) => {
    const input = cleanInput(req.body);
    const found = await lookup(input);
    const deal = store.mutateDeals((db) => limited.saveDealIn(db, null, input, found));
    auditLog("limited_drop_create", { dealId: deal.id });
    res.status(201).json({ deal: limited.adminDeal(deal) });
  }));

  app.put("/api/admin/limited-deals/:id", adminAuth, handle(async (req, res) => {
    const previous = store.readDeals().deals.find((d) => d.id === req.params.id);
    if (!previous) throw new limited.DealError("deal_not_found", "Deal not found.", 404);
    const input = cleanInput(req.body);
    const found = await lookup(input, previous);
    const deal = store.mutateDeals((db) => {
      const current = (db.limitedDeals || []).find((d) => d.id === req.params.id);
      if (current && bodyChangedMissing(input, previous, current)) {
        throw new limited.DealError("deal_conflict", "This deal was changed by another request. Reload and try again.");
      }
      return limited.saveDealIn(db, req.params.id, input, found);
    });
    auditLog("limited_drop_update", { dealId: deal.id });
    res.json({ deal: limited.adminDeal(deal) });
  }));

  app.patch("/api/admin/limited-deals/:id", adminAuth, handle(async (req, res) => {
    if (typeof req.body?.enabled !== "boolean") throw new limited.DealError("deal_invalid", "Enabled must be true or false.", 400);
    const previous = store.readDeals().deals.find((d) => d.id === req.params.id);
    if (!previous) throw new limited.DealError("deal_not_found", "Deal not found.", 404);
    let deal;
    if (!req.body.enabled) {
      // Disabling must work even if the supplier product no longer exists.
      deal = store.mutateDeals((db) => {
        const d = (db.limitedDeals || []).find((x) => x.id === req.params.id);
        if (!d) throw new limited.DealError("deal_not_found", "Deal not found.", 404);
        d.enabled = false;
        d.updatedAt = Date.now();
        return d;
      });
    } else {
      const found = await lookup({}, previous);
      if (found?.game?.open === false) throw new limited.DealError("deal_invalid", "This game is currently disabled.", 400);
      deal = store.mutateDeals((db) => limited.saveDealIn(db, req.params.id, { enabled: true }, found));
    }
    auditLog("limited_drop_toggle", { dealId: deal.id, enabled: deal.enabled });
    res.json({ deal: limited.adminDeal(deal) });
  }));

  app.delete("/api/admin/limited-deals/:id", adminAuth, handle(async (req, res) => {
    store.mutateDeals((db) => {
      const list = db.limitedDeals || [];
      const i = list.findIndex((d) => d.id === req.params.id);
      if (i < 0) throw new limited.DealError("deal_not_found", "Deal not found.", 404);
      list.splice(i, 1);
    });
    auditLog("limited_drop_delete", { dealId: req.params.id });
    res.json({ ok: true });
  }));

  // Customer releases their own unpaid Limited Drop reservation.
  app.post("/api/checkout/:id/cancel-deal", handle(async (req, res) => {
    const o = store.getOrder(req.params.id);
    if (!o || !o.dealId || !orderOwnedBy(req, o)) return res.status(404).json({ error: "not_found" });
    if (o.dealState !== "reserved" || o.status !== "pending" || o.providerPaid) {
      return res.status(409).json({ error: "deal_unavailable", message: "This order can no longer be cancelled." });
    }
    store.updateOrder(o.id, { status: "cancelled", note: "Limited Drop reservation cancelled by customer" });
    res.json({ ok: true });
  }));
}

function bodyChangedMissing(input, previous, current) {
  return (input.gameId === undefined && previous.gameId !== current.gameId) ||
    (input.packId === undefined && previous.packId !== current.packId);
}

export function dealCheckoutKey(req, raw) {
  if (!raw) return "";
  const visitor = String(req.cookies?.porpor_vid || "");
  if (!visitor) return "";
  return crypto.createHash("sha256").update(visitor + ":" + raw).digest("hex");
}
