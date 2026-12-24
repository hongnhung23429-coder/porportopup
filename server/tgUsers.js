/** Registry of Telegram users who used the website, so admin can pick resellers from a list. */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "tg-users.json");

function read() {
  try {
    const d = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return d && typeof d === "object" ? d : {};
  } catch {
    return {};
  }
}

const clean = (u) => String(u || "").replace(/^@/, "").toLowerCase().slice(0, 64);

export function record(user) {
  const id = String(user?.id || "");
  if (!/^\d{3,20}$/.test(id)) return;
  const all = read();
  const prev = all[id];
  const username = clean(user.username);
  const name = [user.first_name || user.firstName, user.last_name || user.lastName].filter(Boolean).join(" ").slice(0, 80);
  const photo = /^https:\/\//.test(user.photo_url || "") ? String(user.photo_url).slice(0, 400) : prev?.photo || "";
  const now = Date.now();
  // skip the disk write when nothing changed recently
  if (prev && prev.username === username && prev.photo === photo && now - prev.seenAt < 3_600_000) return;
  all[id] = { username, name: name || prev?.name || "", photo, seenAt: now };
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE + ".tmp", JSON.stringify(all));
    fs.renameSync(FILE + ".tmp", FILE);
  } catch (e) {
    console.warn("[tg-users]", e.message);
  }
}

/** All known users: registry + people found in past orders and wallets. */
export function listKnown(orders = [], wallets = []) {
  const map = new Map();
  for (const [id, u] of Object.entries(read())) map.set(id, { id, ...u });
  for (const o of orders) {
    const id = String(o.tgUserId || "");
    if (!id) continue;
    const u = map.get(id) || { id, username: "", name: "", seenAt: Number(o.createdAt) || 0 };
    if (!u.username) u.username = clean(o.tgUsername);
    map.set(id, u);
  }
  for (const w of wallets) {
    const id = String(w.id);
    if (!map.has(id)) map.set(id, { id, username: "", name: "", seenAt: w.updatedAt || 0 });
  }
  return [...map.values()].sort((a, b) => b.seenAt - a.seenAt);
}
