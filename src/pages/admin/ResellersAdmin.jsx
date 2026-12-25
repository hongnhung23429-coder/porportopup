import { useCallback, useEffect, useMemo, useState } from "react";
import { AIcon, PageHead, api, toast, usd } from "./ui";
import "./Resellers.css";

const clean = (u) => String(u || "").trim().replace(/^@/, "").toLowerCase();
const match = (r, u) => (r.telegramId ? String(r.telegramId) === u.id : !!r.username && clean(r.username) === u.username);

/** Profile photo from Telegram, falling back to the public userpic, then the first letter. */
function Avatar({ u }) {
  const sources = [u.photo, u.username && `https://t.me/i/userpic/320/${u.username}.jpg`].filter(Boolean);
  const [i, setI] = useState(0);
  return (
    <span className="rs-av">
      {(u.name || u.username || "?").slice(0, 1).toUpperCase()}
      {sources[i] ? <img src={sources[i]} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setI(i + 1)} /> : null}
    </span>
  );
}

const keyOf = (keys, r) => keys.find((k) => (r.telegramId && String(r.telegramId) === k.tgId) || (k.username && k.username === clean(r.username)));
const when = (t) => (t ? new Date(t).toLocaleString() : "—");

/** API tab: one card per reseller with the state of their API key (the key itself is never stored in plain text). */
function ApiTab({ picked, keys, reload }) {
  const act = async (id, what, body) => {
    try {
      await api(`/api/admin/reseller-api/${encodeURIComponent(id)}/${what}`, { method: "POST", body: JSON.stringify(body || {}) });
      toast("រក្សាទុករួចរាល់");
      reload();
    } catch (e) {
      toast(e.message || "Failed", "bad");
    }
  };
  const orphan = keys.filter((k) => !picked.some((r) => keyOf([k], r)));
  const cards = [...picked.map((r) => ({ r, k: keyOf(keys, r) })), ...orphan.map((k) => ({ r: null, k }))];
  return (
    <section className="ad-card">
      <div className="rs-apihead">
        <span className="rs-apiic">{"</>"}</span>
        <div>
          <b>Reseller API</b>
          <small>Reseller ចូលទំព័រ <code>/reseller-api</code> ដើម្បីបង្កើត key ដោយខ្លួនឯង។ នៅទីនេះអ្នកអាចបិទ ឬលុប key។</small>
        </div>
      </div>
      {!cards.length ? <p className="ad-muted">រើស reseller នៅផ្ទាំង «អ្នកប្រើ» ជាមុនសិន។</p> : null}
      {cards.map(({ r, k }) => {
        const uname = r ? clean(r.username) : k.username;
        const state = !k ? "none" : k.disabled ? "off" : "on";
        return (
          <div key={(k && k.tgId) || uname} className={`rs-api ${state}`}>
            <div className="rs-api-top">
              <b>@{uname || (k && k.tgId)}</b>
              <span className={`rs-badge ${state}`}>{state === "none" ? "គ្មាន key" : state === "off" ? "បិទ" : "Active"}</span>
              {!r ? <span className="rs-badge off">មិនមែន reseller ទៀត</span> : null}
            </div>
            {k ? (
              <>
                <div className="rs-api-meta">
                  <code>{k.prefix}••••••••</code>
                  <span>បង្កើត {when(k.createdAt)}</span>
                  <span>ប្រើចុងក្រោយ {when(k.lastUsedAt)}</span>
                  <span><b>{k.calls}</b> calls</span>
                </div>
                <div className="rs-api-btns">
                  <button type="button" className="ad-btn soft" onClick={() => act(k.tgId, "disable", { disabled: !k.disabled })}>{k.disabled ? "បើក API វិញ" : "បិទ API"}</button>
                  <button type="button" className="ad-btn soft" onClick={() => { if (window.confirm("លុប key? Reseller ត្រូវបង្កើតថ្មី។")) act(k.tgId, "revoke"); }}>លុប key</button>
                </div>
              </>
            ) : (
              <small className="rs-api-none">Reseller នេះមិនទាន់បានបង្កើត API key ទេ។</small>
            )}
          </div>
        );
      })}
    </section>
  );
}

export default function ResellersAdmin() {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState([]); // resellers
  const [prices, setPrices] = useState({}); // "gameId:packId" -> string
  const [tab, setTab] = useState("users");
  const [q, setQ] = useState("");
  const [only, setOnly] = useState(false); // show resellers only
  const [name, setName] = useState("");
  const [gameId, setGameId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [keys, setKeys] = useState([]);

  const loadKeys = useCallback(async () => {
    try {
      const d = await api("/api/admin/reseller-api");
      setKeys(Array.isArray(d.keys) ? d.keys : []);
    } catch {
      setKeys([]);
    }
  }, []);

  const load = useCallback(async () => {
    setErr("");
    try {
      const d = await api("/api/admin/resellers");
      const map = { ...d.prices };
      const legacy = new Set();
      for (const g of d.games) {
        for (const p of g.packs) {
          const key = `${g.id}:${p.id}`;
          if (map[key] == null && d.prices[p.id] != null) {
            map[key] = d.prices[p.id];
            legacy.add(p.id);
          }
        }
      }
      legacy.forEach((k) => delete map[k]);
      setData(d);
      setPicked(d.resellers);
      setPrices(map);
      setGameId((x) => x || d.games[0]?.id || "");
      setDirty(false);
    } catch {
      setErr("ផ្ទុកមិនបាន");
    }
  }, []);

  useEffect(() => { load(); loadKeys(); }, [load, loadKeys]);

  // every known user, plus resellers added by username who have not logged in yet
  const rows = useMemo(() => {
    if (!data) return [];
    const list = data.users.map((u) => ({ ...u, r: picked.find((r) => match(r, u)) }));
    const extra = picked
      .filter((r) => !data.users.some((u) => match(r, u)))
      .map((r) => ({ id: r.telegramId ? String(r.telegramId) : "", username: clean(r.username), name: "", r }));
    const s = clean(q);
    return [...extra, ...list]
      .filter((u) => !only || u.r)
      .filter((u) => !s || u.username.includes(s) || u.id.includes(s) || (u.name || "").toLowerCase().includes(s))
      .sort((a, b) => Number(!!b.r) - Number(!!a.r));
  }, [data, picked, q, only]);

  function toggle(u) {
    setPicked((list) =>
      u.r
        ? list.filter((r) => r !== u.r)
        : [...list, { username: u.username, telegramId: Number(u.id) || null, active: true }],
    );
    setDirty(true);
  }

  function addByName(e) {
    e.preventDefault();
    const username = clean(name);
    if (!/^[a-z0-9_]{4,32}$/.test(username)) return toast("Username មិនត្រឹមត្រូវ", "bad");
    const u = data.users.find((x) => x.username === username);
    if (!picked.some((r) => clean(r.username) === username)) {
      setPicked((l) => [...l, { username, telegramId: u ? Number(u.id) : null, active: true }]);
      setDirty(true);
    }
    setName("");
  }

  async function save() {
    if (picked.length > 200) return toast("Reseller បានច្រើនបំផុត 200 នាក់", "bad");
    setBusy(true);
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ resellers: picked, resellerPrices: prices }),
      });
      toast("បានរក្សាទុក");
      await load();
    } catch {
      toast("រក្សាទុកមិនបាន", "bad");
    } finally {
      setBusy(false);
    }
  }

  const game = data?.games.find((g) => g.id === gameId);
  const priced = Object.values(prices).filter((v) => Number(v) > 0).length;

  return (
    <div className="rs">
      <PageHead km="Resellers" en="Pick resellers by username and set one fixed price per pack">
        <button type="button" className="ad-btn soft" onClick={load}><AIcon name="refresh" size={15} /> ផ្ទុកឡើងវិញ</button>
      </PageHead>
      {err ? <p className="ad-error">{err}</p> : null}
      {!data ? (err ? null : <div className="ad-spin big" />) : (
        <>
          <div className="rs-stats">
            <div><b>{picked.filter((r) => r.active !== false).length}</b><span>Resellers</span></div>
            <div><b>{keys.filter((k) => !k.disabled).length}</b><span>API keys</span></div>
            <div><b>{keys.reduce((n, k) => n + (k.calls || 0), 0)}</b><span>API calls</span></div>
          </div>
          <div className="rs-tabs">
            <button type="button" className={tab === "users" ? "on" : ""} onClick={() => setTab("users")}>អ្នកប្រើ <b>{picked.length}</b></button>
            <button type="button" className={tab === "api" ? "on" : ""} onClick={() => setTab("api")}>API <b>{keys.length}</b></button>
            <button type="button" className={tab === "prices" ? "on" : ""} onClick={() => setTab("prices")}>តម្លៃ <b>{priced}</b></button>
          </div>

          {tab === "users" ? (
            <section className="ad-card">
              <form className="rs-add" onSubmit={addByName}>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="បន្ថែមតាម @username" />
                <button type="submit" className="ad-btn primary">+ បន្ថែម</button>
              </form>
              <input className="rs-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ស្វែងរកឈ្មោះ, username ឬ ID…" />
              <div className="rs-chips">
                <button type="button" className={only ? "" : "on"} onClick={() => setOnly(false)}>ទាំងអស់</button>
                <button type="button" className={only ? "on" : ""} onClick={() => setOnly(true)}>★ Reseller ({picked.length})</button>
              </div>
              {rows.map((u) => (
                <div key={u.id || u.username} className={u.r ? "rs-user on" : "rs-user"}>
                  <Avatar u={u} />
                  <span className="rs-who">
                    <b>{u.name || (u.username ? `@${u.username}` : "(គ្មានឈ្មោះ)")}</b>
                    {u.username ? <a href={`https://t.me/${u.username}`} target="_blank" rel="noopener noreferrer">@{u.username}</a> : null}
                    <small>{u.id ? `ID ${u.id}` : "មិនទាន់ Login"}{u.r && keyOf(keys, u.r) ? (keyOf(keys, u.r).disabled ? " · API បិទ" : " · API ✓") : ""}</small>
                  </span>
                  <button type="button" className={u.r ? "rs-pick on" : "rs-pick"} onClick={() => toggle(u)} aria-label={u.r ? "ដកចេញពី reseller" : "រើសជា reseller"}>
                    {u.r ? "✓ Reseller" : "+ រើស"}
                  </button>
                </div>
              ))}
              {!rows.length ? <p className="ad-muted">មិនមានអ្នកប្រើ</p> : null}
            </section>
          ) : tab === "api" ? (
            <ApiTab picked={picked} keys={keys} reload={loadKeys} />
          ) : (
            <section className="ad-card">
              <p className="ad-muted">បញ្ចូលតម្លៃលក់ឲ្យ reseller ជាដុល្លារ។ ទុកទទេ = តម្លៃធម្មតា។</p>
              <select className="rs-search" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                {data.games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              {game?.packs.map((p) => {
                const key = `${game.id}:${p.id}`;
                const v = prices[key] ?? "";
                const high = v !== "" && Number(v) > p.price;
                return (
                  <label key={key} className="rs-price">
                    <span className="rs-who">
                      <b>{p.name}</b>
                      <small>ធម្មតា {usd(p.price)}</small>
                      {high ? <small className="rs-warn">ថ្លៃជាងតម្លៃធម្មតា</small> : null}
                    </span>
                    <input
                      type="number" min="0" step="0.01" inputMode="decimal" placeholder="$" value={v}
                      onChange={(e) => {
                        const next = { ...prices };
                        if (e.target.value === "") delete next[key];
                        else next[key] = e.target.value;
                        setPrices(next);
                        setDirty(true);
                      }}
                    />
                  </label>
                );
              })}
            </section>
          )}

          <div className="ad-savebar">
            <span className={dirty ? "wait" : "ok"}>{dirty ? "មានការផ្លាស់ប្តូរមិនទាន់រក្សាទុក" : "គ្មានការផ្លាស់ប្តូរ"}</span>
            <button type="button" className="ad-btn primary" disabled={!dirty || busy} onClick={save}>{busy ? "…" : "រក្សាទុក"}</button>
          </div>
        </>
      )}
    </div>
  );
}
