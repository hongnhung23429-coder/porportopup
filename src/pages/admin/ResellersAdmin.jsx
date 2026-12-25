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
      <div className="rs-doclink">
        <code>{window.location.origin}/reseller-api</code>
        <button type="button" className="ad-btn soft" onClick={() => { try { navigator.clipboard.writeText(`${window.location.origin}/reseller-api`); toast("Copy រួចរាល់"); } catch (e) {} }}>Copy link</button>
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
  const [gq, setGq] = useState("");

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

  function setPrice(key, val) {
    setPrices((m) => {
      const next = { ...m };
      if (val === "" || val == null) delete next[key];
      else next[key] = val;
      return next;
    });
    setDirty(true);
  }
  // one click: discount every pack of a game by a percentage (null = clear the game)
  function bulk(g, pct) {
    setPrices((m) => {
      const next = { ...m };
      for (const p of g.packs) {
        const key = `${g.id}:${p.id}`;
        if (pct == null) delete next[key];
        else next[key] = String(Math.round(p.price * (1 - pct / 100) * 100) / 100);
      }
      return next;
    });
    setDirty(true);
  }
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
            <section className="ad-card rs-pr">
              <div className="rs-pr-top">
                <span className="rs-pr-ic">$</span>
                <div className="rs-pr-hint">
                  <b>តម្លៃ Reseller</b>
                  <small>ជ្រើស game → ដាក់តម្លៃ ឬចុច % បញ្ចុះ។ ទទេ = ប្រើតម្លៃធម្មតា។</small>
                </div>
                <span className="rs-pr-cnt"><b>{priced}</b> pack</span>
              </div>
              <input className="rs-search" value={gq} onChange={(e) => setGq(e.target.value)} placeholder="ស្វែងរក game…" />
              <div className="rs-games">
                {data.games.filter((g) => !gq.trim() || g.name.toLowerCase().includes(gq.trim().toLowerCase())).map((g) => {
                  const n = g.packs.filter((p) => Number(prices[`${g.id}:${p.id}`]) > 0).length;
                  return (
                    <button key={g.id} type="button" className={g.id === gameId ? "rs-game on" : "rs-game"} onClick={() => setGameId(g.id)}>
                      <span>{g.name}</span>
                      {n ? <i>{n}/{g.packs.length}</i> : <em>{g.packs.length}</em>}
                    </button>
                  );
                })}
              </div>
              {game ? (
                <>
                  <div className="rs-bulk">
                    <span>⚡ បញ្ចុះទាំង game</span>
                    {[5, 10, 15, 20].map((d) => (
                      <button key={d} type="button" onClick={() => bulk(game, d)}>−{d}%</button>
                    ))}
                    <button type="button" className="clr" onClick={() => bulk(game, null)}>សម្អាត</button>
                  </div>
                  {game.packs.map((p) => {
                    const key = `${game.id}:${p.id}`;
                    const v = prices[key] ?? "";
                    const n = Number(v);
                    const set = v !== "" && n > 0;
                    const off = set && p.price > 0 ? Math.round((1 - n / p.price) * 100) : 0;
                    const high = set && n > p.price;
                    const loss = set && p.cost > 0 && n < p.cost;
                    return (
                      <div key={key} className={`rs-prow${set ? " set" : ""}${high || loss ? " bad" : ""}`}>
                        <span className="rs-who">
                          <b>{p.name}</b>
                          <small>ធម្មតា {usd(p.price)}{p.cost > 0 ? ` · ដើម ${usd(p.cost)}` : ""}</small>
                          {high ? <small className="rs-warn">ថ្លៃជាងតម្លៃធម្មតា</small> : null}
                          {loss ? <small className="rs-warn">ទាបជាងតម្លៃដើម (ខាត)</small> : null}
                        </span>
                        <span className="rs-prc">
                          <span className="rs-cur">
                            <i>$</i>
                            <input type="number" min="0" step="0.01" inputMode="decimal" placeholder={String(p.price)} value={v} onChange={(e) => setPrice(key, e.target.value)} />
                            {set ? <button type="button" className="x" aria-label="សម្អាត" onClick={() => setPrice(key, "")}>×</button> : null}
                          </span>
                          <span className="rs-q">
                            {[5, 10, 15].map((d) => (
                              <button key={d} type="button" onClick={() => setPrice(key, String(Math.round(p.price * (1 - d / 100) * 100) / 100))}>−{d}%</button>
                            ))}
                          </span>
                        </span>
                        {set && off > 0 ? <span className="rs-off">−{off}%</span> : null}
                      </div>
                    );
                  })}
                </>
              ) : null}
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
