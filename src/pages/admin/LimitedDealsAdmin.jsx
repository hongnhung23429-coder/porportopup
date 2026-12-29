import { useEffect, useRef, useState } from "react";
import { PageHead, api, toast, uploadImage } from "./ui";
import { useCatalog } from "../../lib/catalog";
import "./LimitedDealsAdmin.css";

const OFFSET = 7 * 60 * 60 * 1000;
const money = (n) => "$" + Number(n).toFixed(2);
const toLocal = (v) => new Date(new Date(v).getTime() + OFFSET).toISOString().slice(0, 16);
function toIso(v) {
  const d = new Date(v + ":00+07:00");
  if (!v || !Number.isFinite(d.getTime())) throw new Error("Choose a valid start and end time.");
  return d.toISOString();
}
const display = (v) => new Date(v).toLocaleString("en-GB", {
  timeZone: "Asia/Phnom_Penh", day: "2-digit", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const message = (e) => e?.data?.message || e?.message || "Something went wrong.";
function emptyForm() {
  const now = Date.now();
  return {
    id: "", gameId: "", packId: "", title: "", subtitle: "", image: "",
    dealPrice: "", stockLimit: 10, perCustomerLimit: 1, sort: 0, enabled: false,
    startsAt: toLocal(now), endsAt: toLocal(now + 86400000),
  };
}
function stateOf(d) {
  const now = Date.now();
  if (!d.enabled) return ["Disabled", "off"];
  if (now >= Date.parse(d.endsAt)) return ["Ended", "off"];
  if (now < Date.parse(d.startsAt)) return ["Scheduled", "scheduled"];
  if (d.left <= 0) return [d.reserved > 0 ? "Fully reserved" : "Sold out", "off"];
  return ["Live", "live"];
}

export default function LimitedDealsAdmin() {
  const { games, loading: catLoading } = useCatalog();
  const [deals, setDeals] = useState([]);
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const editor = useRef(null);

  useEffect(() => {
    let alive = true;
    api("/api/admin/limited-deals")
      .then((data) => {
        if (!alive) return;
        setDeals(data.deals || []);
        setConfig(data.config);
      })
      .catch((e) => { if (alive) setError(message(e)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (form?.openedAt && editor.current) editor.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [form?.openedAt]);

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setCfg = (key, value) => setConfig((c) => ({ ...c, [key]: value }));
  const game = (games || []).find((g) => String(g.id) === String(form?.gameId));
  const pack = (game?.packs || []).find((item) => String(item.id) === String(form?.packId));
  const existing = form?.id ? deals.find((d) => d.id === form.id) : null;
  const locked = !!existing && (existing.sold > 0 || existing.reserved > 0);

  function open(d) {
    setError("");
    setForm(d ? { ...d, startsAt: toLocal(d.startsAt), endsAt: toLocal(d.endsAt), openedAt: Date.now() }
      : { ...emptyForm(), openedAt: Date.now() });
  }

  async function action(fn, success) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      const data = await api("/api/admin/limited-deals");
      setDeals(data.deals || []);
      if (success) toast(success);
    } catch (e) {
      setError(message(e));
      toast(message(e), "bad");
    } finally {
      setBusy(false);
    }
  }

  function save(e) {
    e.preventDefault();
    action(async () => {
      const keep = (key) => existing && toLocal(existing[key]) === form[key] ? existing[key] : toIso(form[key]);
      const body = {
        gameId: String(form.gameId), packId: String(form.packId),
        title: form.title, subtitle: form.subtitle, image: form.image,
        dealPrice: form.dealPrice === "" ? "" : Number(form.dealPrice),
        stockLimit: Number(form.stockLimit), perCustomerLimit: Number(form.perCustomerLimit),
        sort: Number(form.sort), startsAt: keep("startsAt"), endsAt: keep("endsAt"),
        enabled: !!form.enabled,
      };
      await api(form.id ? "/api/admin/limited-deals/" + encodeURIComponent(form.id) : "/api/admin/limited-deals", {
        method: form.id ? "PUT" : "POST", body: JSON.stringify(body),
      });
      setForm(null);
    }, "Limited Drop deal saved");
  }

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      set("image", await uploadImage(file));
    } catch (err) {
      toast(message(err), "bad");
    } finally {
      setUploading(false);
    }
  }

  const field = (key, label, props = {}, hint = null) => (
    <label>{label}
      <input value={form[key] ?? ""} onChange={(e) => set(key, e.target.value)} {...props} />
      {hint && <small>{hint}</small>}
    </label>
  );

  return (
    <div className="lda">
      <PageHead km="ប្រូម៉ូសិនមានកំណត់" en="Limited Drop — timed deals with limited stock">
        <button type="button" className="ad-btn primary" disabled={busy || loading} onClick={() => open(null)}>+ New deal</button>
      </PageHead>
      {error && <div className="lda-error" role="alert">{error}</div>}
      {loading && <p>Loading…</p>}

      {config && (
        <form className="ad-card lda-card" onSubmit={(e) => {
          e.preventDefault();
          action(async () => {
            const data = await api("/api/admin/limited-deals-settings", {
              method: "PUT",
              body: JSON.stringify({ ...config, reservationMinutes: Number(config.reservationMinutes) }),
            });
            setConfig(data.config);
          }, "Section settings saved");
        }}>
          <div className="lda-head">
            <h3>Homepage section</h3>
            <label className="lda-check"><input type="checkbox" checked={!!config.enabled} onChange={(e) => setCfg("enabled", e.target.checked)} /> Show section</label>
          </div>
          <p className="lda-hint">The section appears only when enabled and at least one deal is live. Turning it off also stops new deal orders.</p>
          <div className="lda-grid">
            <label>Khmer title<input value={config.titleKm} maxLength={100} onChange={(e) => setCfg("titleKm", e.target.value)} /></label>
            <label>English title<input required value={config.title} maxLength={100} onChange={(e) => setCfg("title", e.target.value)} /></label>
            <label className="lda-wide">Description<input value={config.subtitle} maxLength={240} onChange={(e) => setCfg("subtitle", e.target.value)} /></label>
            <label>Payment reservation (minutes)<input type="number" required min="5" max="60" step="1" value={config.reservationMinutes} onChange={(e) => setCfg("reservationMinutes", e.target.value)} /></label>
          </div>
          <div className="lda-actions"><button className="ad-btn" disabled={busy}>Save section settings</button></div>
        </form>
      )}

      {form && (
        <form className="ad-card lda-card lda-editor" ref={editor} onSubmit={save}>
          <div className="lda-head">
            <h3>{form.id ? "Edit deal" : "Create deal"}</h3>
            <label className="lda-check"><input type="checkbox" checked={!!form.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Enable deal</label>
          </div>
          <div className="lda-grid">
            <label>Game / service
              <select required disabled={locked} value={form.gameId} onChange={(e) => setForm((f) => ({ ...f, gameId: e.target.value, packId: "" }))}>
                <option value="">{catLoading ? "Loading…" : "Choose game / service"}</option>
                {form.gameId && !game && <option value={form.gameId}>{(form.gameName || form.gameId) + " (unavailable)"}</option>}
                {(games || []).map((g) => <option key={g.id} value={String(g.id)}>{g.name}{g.open === false ? " (OFF)" : ""}</option>)}
              </select>
            </label>
            <label>Package
              <select required disabled={locked || !game} value={form.packId} onChange={(e) => {
                const selected = (game?.packs || []).find((item) => String(item.id) === e.target.value);
                setForm((f) => ({ ...f, packId: e.target.value, title: f.title || selected?.name || "" }));
              }}>
                <option value="">Choose package</option>
                {form.packId && !pack && <option value={form.packId}>{(form.packName || form.packId) + " (unavailable)"}</option>}
                {(game?.packs || []).map((item) => <option key={item.id} value={String(item.id)}>{item.name} — {money(item.price)}</option>)}
              </select>
            </label>
            {locked && <p className="lda-hint lda-wide">This deal already has orders. Create another deal to change the package.</p>}
            {field("title", "Deal title", { maxLength: 120, placeholder: pack?.name || "Package name" })}
            {field("subtitle", "Subtitle", { maxLength: 200, placeholder: "Optional short description" })}
            {field("dealPrice", "Deal price (USD)", { type: "number", required: true, min: "0.01", step: "0.01" },
              pack ? "Regular price: " + money(pack.price) : null)}
            {field("stockLimit", "Stock limit", { type: "number", required: true, min: Math.max(1, (existing?.sold || 0) + (existing?.reserved || 0)), max: 100000, step: 1 },
              existing ? existing.sold + " sold · " + existing.reserved + " reserved · " + existing.left + " left" : null)}
            {field("startsAt", "Starts at (Cambodia, UTC+7)", { type: "datetime-local", required: true })}
            {field("endsAt", "Ends at (Cambodia, UTC+7)", { type: "datetime-local", required: true })}
            {field("perCustomerLimit", "Limit per customer", { type: "number", required: true, min: 0, max: 10, step: 1 }, "0 = no total limit. Maximum 10 units per order.")}
            {field("sort", "Display order", { type: "number", required: true, min: 0, max: 10000, step: 1 }, "Lower numbers appear first.")}
            <div className="lda-image-field lda-wide">
              <div className="lda-image">
                {(form.image || pack?.image || game?.image) ? <img src={form.image || pack?.image || game?.image} alt="Deal preview" referrerPolicy="no-referrer" /> : <span>Image</span>}
              </div>
              <div className="lda-image-controls">
                {field("image", "Image (optional)", { placeholder: "Leave empty to use the package image" })}
                <div className="lda-inline">
                  <label className="ad-btn lda-upload">{uploading ? "Uploading…" : "Upload image"}
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={uploading || busy} onChange={upload} />
                  </label>
                  {form.image && <button type="button" className="ad-btn" onClick={() => set("image", "")}>Use default image</button>}
                </div>
              </div>
            </div>
          </div>
          <div className="lda-actions">
            <button type="button" className="ad-btn" disabled={busy || uploading} onClick={() => { setForm(null); setError(""); }}>Cancel</button>
            <button type="submit" className="ad-btn primary" disabled={busy || uploading}>{busy ? "Saving…" : "Save deal"}</button>
          </div>
        </form>
      )}

      {!loading && (
        <div className="ad-card lda-card">
          <div className="lda-head">
            <h3>Deals ({deals.length})</h3>
            <button type="button" className="ad-btn" disabled={busy} onClick={() => action(() => Promise.resolve())}>Refresh</button>
          </div>
          {!deals.length ? <p className="lda-empty">No deals yet. Create a deal and enable it to show Limited Drop on the homepage.</p> :
            <div className="lda-list">
              {deals.map((d) => {
                const [label, cls] = stateOf(d);
                const url = "/api/admin/limited-deals/" + encodeURIComponent(d.id);
                return (
                  <div className="lda-row" key={d.id} data-deal-id={d.id}>
                    <div className="lda-row-info">
                      <div className="lda-row-title"><strong>{d.title}</strong><span className={"lda-status " + cls}>{label}</span></div>
                      <small>{d.gameName} · {d.packName}</small>
                      <small>{display(d.startsAt)} → {display(d.endsAt)} (UTC+7)</small>
                      <div className="lda-numbers"><b>{money(d.dealPrice)}</b><span>{d.sold} sold</span><span>{d.reserved} reserved</span><span>{d.left} left</span><span>Limit {d.stockLimit}</span></div>
                    </div>
                    <div className="lda-inline">
                      <button type="button" className="ad-btn" disabled={busy} onClick={() => open(d)}>Edit</button>
                      <button type="button" className="ad-btn" disabled={busy || form?.id === d.id} onClick={() => action(
                        () => api(url, { method: "PATCH", body: JSON.stringify({ enabled: !d.enabled }) }),
                        d.enabled ? "Deal disabled" : "Deal enabled"
                      )}>{d.enabled ? "Disable" : "Enable"}</button>
                      <button type="button" className="ad-btn lda-delete" disabled={busy} onClick={() => {
                        if (!window.confirm("Delete this deal? Existing reserved or paid orders will still be honored.")) return;
                        action(async () => {
                          await api(url, { method: "DELETE" });
                          if (form?.id === d.id) setForm(null);
                        }, "Deal deleted");
                      }}>Delete</button>
                    </div>
                  </div>
                );
              })}
            </div>}
        </div>
      )}
    </div>
  );
}
