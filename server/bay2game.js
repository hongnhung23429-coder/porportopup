/**
 * Bay2Game reseller API (3rd top-up supplier)
 * Docs: https://bay2game.xyz/developer_docs  (bay2game.xyz now redirects to bay2game.com)
 * Env (Render only): BAY2GAME_API_KEY  · optional BAY2GAME_URL (overrides the host list below)
 * Hosts: https://api.bay2game.com/api first, the old https://api.bay2game.xyz/api as fallback for read calls.
 *
 * GET /profile?api_key                                → { status, user:{ balance (USD) } }
 * GET /categories?api_key                             → { status, categories:[{ game_code, name, game_fields }] }
 * GET /products?api_key&game_code                     → { status, game, products:[{ product_code, name, sell_price, status }] }
 * GET /create_order?api_key&product_code&game_user_id&game_zone_id&reference
 *                                                     → { status:"SUCCESS", reference, amount, balance_after, ... }
 * GET /check_order?api_key&reference                  → order status (see checkOrder)
 */
import { cred } from "./credentials.js";

const HOSTS = (process.env.BAY2GAME_URL
  ? [process.env.BAY2GAME_URL]
  : ["https://api.bay2game.com/api", "https://api.bay2game.xyz/api"]).map((h) => h.replace(/\/+$/, ""));
let hostIdx = 0; // index of the host that last answered; sticks so create_order uses the host that works

function key() {
  return cred(["BAY2GAME_API_KEY"], "bay2gameApiKey");
}

export function isBay2GameReady() {
  return Boolean(key());
}

function redact(s) {
  const k = key();
  let out = String(s || "");
  if (k) out = out.split(k).join("***");
  return out.replace(/api_key=[^&\s"']+/gi, "api_key=***");
}

async function api(path, params = {}, { timeout = 15000, fallback = true } = {}) {
  if (!isBay2GameReady()) {
    throw Object.assign(new Error("BAY2GAME_API_KEY not set"), { code: "not_configured" });
  }
  const q = new URLSearchParams({ api_key: key() });
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  }
  let r;
  let lastErr;
  // A connection-level failure (DNS / refused / reset) on a read call moves on to the next host.
  // create_order never switches host after a failure: the request may already have reached the supplier.
  const tries = fallback ? HOSTS.length : 1;
  for (let i = 0; i < tries; i++) {
    const idx = (hostIdx + i) % HOSTS.length;
    try {
      r = await fetch(`${HOSTS[idx]}${path}?${q}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(timeout),
      });
      hostIdx = idx;
      lastErr = null;
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr) throw Object.assign(new Error(redact(lastErr.message || "network error")), { code: "network" });
  const data = await r.json().catch(() => ({}));
  const st = String(data.status || "").toUpperCase();
  if (!r.ok || (st && st !== "SUCCESS")) {
    const err = new Error(redact(data.message || data.error || `HTTP ${r.status}`));
    err.status = r.status;
    err.code = data.code || (st ? st.toLowerCase() : undefined);
    err.data = data;
    throw err;
  }
  return data;
}

export async function getProfile() {
  return api("/profile");
}

export async function getBalance() {
  const d = await getProfile();
  const u = d.user || d.data || d;
  const n = Number(u.balance);
  return {
    balance: Number.isFinite(n) ? n : null,
    currency: "USD",
    profile: { username: u.username || null, role: u.role || null, status: u.status || null },
    source: "bay2game /profile",
  };
}

export async function listCategories() {
  const d = await api("/categories");
  return Array.isArray(d.categories) ? d.categories : [];
}

export async function listProducts(gameCode) {
  const d = await api("/products", { game_code: gameCode });
  return Array.isArray(d.products) ? d.products : [];
}

let _cache = { at: 0, games: null };
const TTL = 60_000;

/** All games + products, normalised for the catalog (cached 60s, stale served on error). */
export async function listGamesCached(force = false) {
  const now = Date.now();
  if (!force && _cache.games && now - _cache.at < TTL) return _cache.games;
  try {
    const cats = await listCategories();
    const games = await Promise.all(
      cats.map(async (c) => {
        const code = String(c.game_code || "").trim();
        if (!code) return null;
        const prods = await listProducts(code).catch(() => []);
        const fields = (Array.isArray(c.game_fields) ? c.game_fields : []).map((f) => String(f).toLowerCase());
        const packs = prods
          .filter((p) => String(p.status || "active").toLowerCase() === "active")
          .map((p) => {
            const cost = Number(p.sell_price);
            return {
              id: String(p.product_code || ""),
              name: String(p.name || p.product_code || ""),
              cost,
              price: cost,
              category: "Diamonds",
              inStock: true,
              image: "",
            };
          })
          .filter((p) => p.id && Number.isFinite(p.cost));
        return {
          slug: code,
          id: `b2g_${code}`,
          b2gId: code,
          name: String(c.name || code),
          nameKm: String(c.name || code),
          open: true,
          needsZone:
            fields.some((f) => /zone|server/.test(String(f?.name || f?.key || f || "").toLowerCase())) ||
            /mobile\s*legends|mlbb|magic\s*chess/i.test(String(c.name || code || "")),
          description: String(c.description || ""),
          packs,
          provider: "bay2game",
          image: String(c.image_url || ""),
          mark: String(c.name || code).slice(0, 2).toUpperCase(),
          hue: 25,
        };
      }),
    );
    _cache = { at: now, games: games.filter((g) => g && g.packs.length) };
  } catch (e) {
    if (_cache.games) return _cache.games;
    throw e;
  }
  return _cache.games;
}

export function warmBay2Game() {
  if (isBay2GameReady()) listGamesCached().catch(() => {});
}

export async function placeOrder({ productCode, playerId, serverId, reference }) {
  return api(
    "/create_order",
    {
      product_code: productCode,
      game_user_id: playerId,
      game_zone_id: serverId,
      reference,
    },
    { timeout: 40000, fallback: false },
  );
}

/** Status of an order by our own reference (GET /check_order). */
export async function checkOrder(reference) {
  return api("/check_order", { reference });
}

export function summarizeStatus(status) {
  const s = String(status || "").toLowerCase();
  return {
    done: ["success", "completed", "done"].includes(s),
    failed: ["failed", "error", "cancelled", "canceled", "refunded"].includes(s),
    raw: status,
  };
}
