import crypto from "crypto";

// All functions here operate synchronously on the JSON database object.
// server/store.js persists the order and the deal counters in one atomic write.
export const DEFAULT_DROP = {
  enabled: true,
  title: "Limited Drop",
  titleKm: "ប្រូម៉ូសិនមានកំណត់",
  subtitle: "Limited time, limited stock. Grab yours before it's gone.",
  reservationMinutes: 15,
};

const PAID = new Set(["paid", "queued", "processing", "delivered", "done", "completed"]);
const RELEASE = new Set(["failed", "cancelled", "canceled", "rejected", "expired"]);
const MESSAGES = {
  deal_unavailable: "This deal is no longer available.",
  deal_not_started: "This deal has not started yet.",
  deal_expired: "This deal has ended.",
  deal_sold_out: "This deal is sold out or the remaining stock is reserved.",
  deal_mismatch: "This deal does not match the selected package.",
  deal_limit: "You have reached the purchase limit for this deal.",
  deal_pending: "You already have a pending order for this deal. Complete that payment or wait for its reservation to expire.",
  deal_price_changed: "The deal price has changed. Please refresh and check the new price.",
  deal_coupon: "Coupon codes cannot be combined with Limited Drop deals.",
  deal_invalid_qty: "Invalid quantity for this deal.",
  deal_invalid: "Invalid deal.",
  deal_out_of_stock: "This package is out of stock.",
};

export class DealError extends Error {
  constructor(code, message, status = 409) {
    super(message || MESSAGES[code] || code);
    this.code = code;
    this.status = status;
  }
}
const bad = (message) => { throw new DealError("deal_invalid", message, 400); };
const hash = (s) => crypto.createHash("sha256").update(String(s)).digest("hex").slice(0, 24);
const round2 = (n) => Math.round(n * 100) / 100;

export function dropConfig(db) {
  return { ...DEFAULT_DROP, ...(db.limitedDrop || {}) };
}
function deals(db) {
  if (!Array.isArray(db.limitedDeals)) db.limitedDeals = [];
  return db.limitedDeals;
}

export function availabilityError(db, d, now = Date.now()) {
  if (!d || !d.enabled || !dropConfig(db).enabled) return "deal_unavailable";
  if (now < Date.parse(d.startsAt)) return "deal_not_started";
  if (now >= Date.parse(d.endsAt)) return "deal_expired";
  if (d.stockLimit - d.sold - d.reserved <= 0) return "deal_sold_out";
  return "";
}

export function expireIn(db, now = Date.now()) {
  let changed = false;
  for (const o of db.orders || []) {
    if (!o?.dealId || o.dealState !== "reserved" || now < Number(o.dealReservedUntil)) continue;
    release(db, o);
    if (o.status === "pending" && !o.providerPaid) {
      o.status = "expired";
      o.note = "Limited Drop reservation expired";
    }
    o.updatedAt = now;
    changed = true;
  }
  return changed;
}

function release(db, o) {
  const d = (db.limitedDeals || []).find((x) => x.id === o.dealId);
  if (o.dealState === "reserved" && d) {
    d.reserved = Math.max(0, d.reserved - o.qty);
    if (d.claims) delete d.claims[o.id];
  }
  o.dealState = "released";
}

function customerKeys(o) {
  const keys = [];
  if (o.visitorId) keys.push(hash("v:" + o.visitorId));
  if (o.tgUserId) keys.push(hash("t:" + o.tgUserId));
  const u = String(o.userId || "").trim().toLowerCase().replace(/^@/, "");
  if (u && u !== "gift") keys.push(hash("p:" + o.gameId + ":" + u + ":" + String(o.zoneId || "").trim().toLowerCase()));
  return keys;
}

function checkCustomer(d, o, ignoreOrder = "") {
  const keys = new Set(customerKeys(o));
  let used = 0;
  for (const [id, c] of Object.entries(d.claims || {})) {
    if (id === ignoreOrder || !c.keys?.some((k) => keys.has(k))) continue;
    used += c.qty;
    if (c.state === "reserved") return "deal_pending";
  }
  if (d.perCustomerLimit > 0 && used + o.qty > d.perCustomerLimit) return "deal_limit";
  return "";
}

export function checkDeal(db, d, expected = {}) {
  const code = availabilityError(db, d);
  if (code) throw new DealError(code);
  if (expected.gameId !== undefined && String(expected.gameId) !== d.gameId) throw new DealError("deal_mismatch", "", 400);
  if (expected.packId !== undefined && String(expected.packId) !== d.packId) throw new DealError("deal_mismatch", "", 400);
  if (expected.qty !== undefined) {
    if (expected.qty > d.stockLimit - d.sold - d.reserved) throw new DealError("deal_sold_out");
    if (d.perCustomerLimit > 0 && expected.qty > d.perCustomerLimit) throw new DealError("deal_limit");
  }
  return d;
}

export function reserveIn(db, order) {
  const d = deals(db).find((x) => x.id === order.dealId);
  checkDeal(db, d, { gameId: order.gameId, packId: order.packId, qty: order.qty });
  if (round2(d.dealPrice * order.qty) !== order.total) throw new DealError("deal_price_changed");
  const c = checkCustomer(d, order);
  if (c) throw new DealError(c);
  order.dealState = "reserved";
  order.dealReservedUntil = Date.now() + dropConfig(db).reservationMinutes * 60_000;
  d.reserved += order.qty;
  d.claims = d.claims || {};
  d.claims[order.id] = { qty: order.qty, state: "reserved", keys: customerKeys(order) };
}

/** Keep inventory consistent with every existing order update path. */
export function transitionIn(db, prev, next) {
  if (!prev.dealId) return;
  const d = (db.limitedDeals || []).find((x) => x.id === prev.dealId);
  const status = String(next.status || "").toLowerCase();
  const paid = PAID.has(status) || (next.developerCollected && !prev.developerCollected);

  // Preserve inventory bookkeeping regardless of unrelated patches.
  next.dealId = prev.dealId;
  next.dealState = prev.dealState;

  if (prev.dealState === "sold") return;
  if (prev.dealState === "review") {
    // Admin may close a reviewed payment as refunded/cancelled. Fulfillment remains blocked.
    return;
  }

  if (paid) {
    if (prev.dealState === "reserved" && Date.now() < Number(prev.dealReservedUntil)) {
      if (d) {
        d.reserved = Math.max(0, d.reserved - prev.qty);
        d.sold += prev.qty;
        if (d.claims?.[prev.id]) d.claims[prev.id].state = "sold";
      }
      next.dealState = "sold";
      return;
    }

    // The reservation may have timed out before a provider confirmation arrived.
    if (prev.dealState === "reserved") release(db, next);
    const customer = d ? checkCustomer(d, prev, prev.id) : "";
    if (d && d.stockLimit - d.sold - d.reserved >= prev.qty && !customer) {
      d.sold += prev.qty;
      d.claims = d.claims || {};
      d.claims[prev.id] = { qty: prev.qty, state: "sold", keys: customerKeys(prev) };
      next.dealState = "sold";
      return;
    }

    next.dealState = "review";
    next.status = "paid";
    next.providerPaid = true;
    next.needsManual = true;
    next.note = "Limited Drop: payment received after the reservation ended and no deal stock is available. Refund the customer or contact them.";
    return;
  }

  if (prev.dealState === "reserved" && RELEASE.has(status) && !next.providerPaid) {
    release(db, next);
  }
}

export function deletingIn(db, order) {
  if (order?.dealId && order.dealState === "reserved") release(db, order);
}

export function publicDeal(d, game, pack) {
  const original = Number(pack?.price) > 0 ? Number(pack.price) : Number(d.originalPrice);
  const claimed = d.sold + d.reserved;
  return {
    id: d.id,
    gameId: d.gameId,
    packId: d.packId,
    title: d.title || pack?.name || d.packName,
    subtitle: d.subtitle || "",
    gameName: game?.name || d.gameName,
    packName: pack?.name || d.packName,
    image: d.image || pack?.image || game?.image || "",
    dealPrice: d.dealPrice,
    originalPrice: original,
    stockLimit: d.stockLimit,
    sold: d.sold,
    reserved: d.reserved,
    left: Math.max(0, d.stockLimit - claimed),
    startsAt: d.startsAt,
    endsAt: d.endsAt,
    perCustomerLimit: d.perCustomerLimit,
    sort: d.sort || 0,
  };
}

export function adminDeal(d) {
  const { claims, ...rest } = d;
  return { ...rest, left: Math.max(0, d.stockLimit - d.sold - d.reserved) };
}

function text(v, max, label, required = false) {
  if (v == null) v = "";
  if (typeof v !== "string") bad(label + " must be text.");
  const s = v.trim();
  if (required && !s) bad(label + " is required.");
  if (s.length > max) bad(label + " is too long.");
  return s;
}
function integer(v, min, max, label) {
  if (v === "" || v == null || typeof v === "boolean") bad(label + " is invalid.");
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(label + " must be a whole number from " + min + " to " + max + ".");
  return n;
}
function date(v, label) {
  if (typeof v !== "string" || !/(Z|[+-]\d{2}:\d{2})$/i.test(v) || !Number.isFinite(Date.parse(v))) {
    bad(label + " must be a valid date with a time zone.");
  }
  return new Date(v).toISOString();
}

export function saveDealIn(db, id, input, found) {
  const list = deals(db);
  const prev = id ? list.find((d) => d.id === id) : null;
  if (id && !prev) throw new DealError("deal_not_found", "Deal not found.", 404);
  if (!input || typeof input !== "object" || Array.isArray(input)) bad("Invalid deal.");
  const x = { ...(prev || {
    title: "", subtitle: "", image: "", enabled: false, sort: 0, perCustomerLimit: 1,
  }), ...input };

  const gameId = String(x.gameId || "");
  const packId = String(x.packId || "");
  if (!found || String(found.game.id) !== gameId || String(found.pack.id) !== packId) {
    bad("Selected game or package was not found.");
  }
  const changedProduct = prev && (prev.gameId !== gameId || prev.packId !== packId);
  if (changedProduct && (prev.sold > 0 || prev.reserved > 0 || Object.keys(prev.claims || {}).length > 0)) {
    throw new DealError("deal_product_locked", "This deal already has orders. Create a new deal to use a different package.");
  }

  const price = Number(x.dealPrice);
  if (x.dealPrice === "" || x.dealPrice == null || typeof x.dealPrice === "boolean" || !Number.isFinite(price) || price < 0.01 || price > 100000 || Math.abs(round2(price) - price) > 1e-8) {
    bad("Deal price must be at least $0.01 with up to 2 decimal places.");
  }
  const original = Number(found.pack.price);
  const priceChanged = !prev || changedProduct || price !== prev.dealPrice || (x.enabled === true && !prev.enabled);
  if (priceChanged && !(price < original)) bad("Deal price must be lower than the regular package price.");

  const stockLimit = integer(x.stockLimit, 1, 100000, "Stock limit");
  if (prev && stockLimit < prev.sold + prev.reserved) {
    throw new DealError("deal_stock_limit", "Stock limit cannot be lower than sold + reserved units (" + (prev.sold + prev.reserved) + ").");
  }
  const startsAt = date(x.startsAt, "Start time");
  const endsAt = date(x.endsAt, "End time");
  if (Date.parse(endsAt) <= Date.parse(startsAt)) bad("End time must be after start time.");
  if (typeof x.enabled !== "boolean") bad("Enabled must be true or false.");
  const image = text(x.image, 1000, "Image");
  if (image && !(/^\/uploads\/[\w.-]{1,120}$/.test(image) || /^\/(icons|images|html\/img)\/[\w.-]{1,120}$/.test(image) || /^https:\/\/[^\s"'<>]+$/.test(image))) {
    bad("Image must be an uploaded image or an HTTPS URL.");
  }
  if (!prev && list.length >= 200) bad("Maximum of 200 deals reached. Delete an old deal first.");

  const now = Date.now();
  const d = {
    ...(prev || {}),
    id: prev?.id || "ld-" + crypto.randomBytes(8).toString("hex"),
    gameId, packId,
    gameName: String(found.game.name || gameId),
    packName: String(found.pack.name || packId),
    title: text(x.title, 120, "Title") || String(found.pack.name || packId),
    subtitle: text(x.subtitle, 200, "Subtitle"),
    image,
    dealPrice: round2(price),
    originalPrice: original,
    stockLimit,
    sold: prev?.sold || 0,
    reserved: prev?.reserved || 0,
    claims: prev?.claims || {},
    perCustomerLimit: integer(x.perCustomerLimit, 0, 10, "Per-customer limit"),
    startsAt, endsAt,
    enabled: x.enabled,
    sort: integer(x.sort, 0, 10000, "Sort order"),
    createdAt: prev?.createdAt || now,
    updatedAt: now,
  };
  if (prev) list[list.indexOf(prev)] = d;
  else list.push(d);
  return d;
}

export function saveConfigIn(db, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) bad("Invalid section settings.");
  const x = { ...dropConfig(db), ...input };
  if (typeof x.enabled !== "boolean") bad("Enabled must be true or false.");
  db.limitedDrop = {
    enabled: x.enabled,
    title: text(x.title, 100, "English title", true),
    titleKm: text(x.titleKm, 100, "Khmer title"),
    subtitle: text(x.subtitle, 240, "Subtitle"),
    reservationMinutes: integer(x.reservationMinutes, 5, 60, "Reservation minutes"),
  };
  return db.limitedDrop;
}
