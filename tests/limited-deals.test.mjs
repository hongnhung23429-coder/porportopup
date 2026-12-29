import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "porpor-deals-"));
process.env.DATA_DIR = dir;
const store = await import("../server/store.js");
const limited = await import("../server/limitedDeals.js");

after(() => fs.rmSync(dir, { recursive: true, force: true }));

const found = {
  game: { id: "game", name: "Game" },
  pack: { id: "pack", name: "Pack", price: 5 },
};
function make(extra = {}) {
  return store.mutateDeals((db) => limited.saveDealIn(db, null, {
    gameId: "game", packId: "pack", dealPrice: 4, stockLimit: 1,
    startsAt: new Date(Date.now() - 60000).toISOString(),
    endsAt: new Date(Date.now() + 600000).toISOString(),
    enabled: true, ...extra,
  }, found));
}
function order(id, d) {
  return { id, dealId: d.id, gameId: "game", packId: "pack", qty: 1, total: 4, status: "pending", userId: id, visitorId: id, createdAt: Date.now() };
}
const current = (id) => store.readDeals().deals.find((d) => d.id === id);

test("starts with no deals and reserves at most the configured stock", () => {
  assert.deepEqual(store.readDeals().deals, []);
  const d = make();
  store.createOrder(order("a", d));
  assert.throws(() => store.createOrder(order("b", d)), { code: "deal_sold_out" });
  store.updateOrder("a", { status: "paid", providerPaid: true });
  store.updateOrder("a", { status: "delivered" });
  assert.equal(current(d.id).sold, 1);
  assert.equal(current(d.id).reserved, 0);
});

test("expiration and deletion of pending orders release reservations", () => {
  const d = make();
  store.createOrder(order("c", d));
  store.mutateDeals((db) => { db.orders.find((o) => o.id === "c").dealReservedUntil = Date.now() - 1; });
  assert.equal(current(d.id).reserved, 0);
  assert.equal(store.getOrder("c").status, "expired");
  store.createOrder(order("d", d));
  store.updateOrder("c", { status: "paid", providerPaid: true });
  assert.equal(store.getOrder("c").dealState, "review");
  store.deleteOrder("d");
  assert.equal(current(d.id).reserved, 0);
  assert.equal(current(d.id).sold, 0);
});

test("regular orders remain unchanged and cannot be counted as deals", () => {
  store.createOrder({ id: "regular", status: "pending", total: 5, createdAt: Date.now() });
  store.updateOrder("regular", { status: "paid" });
  assert.equal(store.getOrder("regular").status, "paid");
  assert.equal(store.getOrder("regular").dealState, undefined);
});
