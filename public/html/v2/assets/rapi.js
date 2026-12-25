/* Reseller API page: key management + interactive documentation. */
(function () {
  "use strict";
  var main = document.getElementById("rp-main"), nav = document.getElementById("rp-nav");
  if (!main) return;
  var BASE = location.origin, KEY_PH = "YOUR_API_KEY", csrf = "", lang = "curl";
  try { lang = localStorage.getItem("rp_lang") || "curl"; } catch (e) {}
  var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  document.getElementById("rp-base").textContent = BASE;

  function api(path, opt) { opt = opt || {}; opt.credentials = "same-origin"; return fetch(path, opt).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }); }
  function getCsrf() { return csrf ? Promise.resolve(csrf) : api("/api/csrf").then(function (j) { csrf = j.csrf || ""; return csrf; }); }
  function post(p) { return getCsrf().then(function (t) { return api(p, { method: "POST", headers: { "X-CSRF-Token": t, "Content-Type": "application/json" }, body: "{}" }); }); }
  function fmt(ts) { return ts ? new Date(ts).toLocaleString() : "—"; }
  function copy(text, btn) {
    var ok = function () { var o = btn.getAttribute("data-l") || btn.textContent; btn.setAttribute("data-l", o); btn.textContent = "✓ Copied"; setTimeout(function () { btn.textContent = o; }, 1300); };
    var fb = function () { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); ok(); } catch (e) {} t.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fb); else fb();
  }
  function hl(json) {
    return E(json).replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="t-k">$1</span>$2').replace(/:\s*(&quot;[^&]*?&quot;)/g, ': <span class="t-s">$1</span>').replace(/\b(-?\d+\.?\d*|true|false|null)\b(?![^<]*>)/g, '<span class="t-n">$1</span>');
  }

  /* ── endpoint spec ── */
  var EPS = [
    { id: "balance", m: "get", p: "/api/v1/balance", t: "Get balance", d: "Returns your wallet balance in USD. Every API order is paid from this balance.", params: [],
      res: { ok: true, username: "myshop", balance: 25.4, currency: "USD" } },
    { id: "products", m: "get", p: "/api/v1/products", t: "List products", d: "All open games with their packs. Prices are YOUR reseller prices; <code>retailPrice</code> is the public price.",
      params: [{ n: "gameId", t: "string", r: 0, d: "Return only this game." }],
      q: "gameId=mlbb",
      res: { ok: true, currency: "USD", games: [{ gameId: "mlbb", name: "Mobile Legends", needsUserId: true, needsZone: true, servers: [], deliveryType: "topup", packs: [{ packId: "86", name: "86 Diamonds", price: 1.2, retailPrice: 1.35, resellerPrice: true }] }] } },
    { id: "create", m: "post", p: "/api/v1/orders", t: "Create order", d: "Creates an order and pays it from your wallet. Send a unique <code>ref</code> so a retry never creates a duplicate.",
      params: [
        { n: "gameId", t: "string", r: 1, d: "From /products." }, { n: "packId", t: "string", r: 1, d: "From /products." },
        { n: "userId", t: "string", r: 1, d: "Player ID / username / link (depends on the game)." },
        { n: "zoneId", t: "string", r: 0, d: "Required when <code>needsZone</code> is true." },
        { n: "server", t: "string", r: 0, d: "Required when the game lists <code>servers</code>." },
        { n: "qty", t: "integer", r: 0, d: "1–10, default 1." },
        { n: "ref", t: "string", r: 0, d: "Your own unique reference (max 64). Same ref → same order returned (<code>duplicate: true</code>)." }],
      body: { gameId: "mlbb", packId: "86", userId: "12345678", zoneId: "1234", qty: 1, ref: "my-order-001" },
      res: { ok: true, order: { orderId: "AB12CD", ref: "my-order-001", status: "paid", gameId: "mlbb", packId: "86", qty: 1, total: 1.2 }, balance: 24.2 } },
    { id: "order", m: "get", p: "/api/v1/orders/{orderId}", t: "Get order", d: "Status of one of your API orders. Poll every few seconds until it is <code>completed</code> or <code>failed</code>.", params: [{ n: "orderId", t: "path", r: 1, d: "The id returned by Create order." }],
      pathEx: "/api/v1/orders/AB12CD", res: { ok: true, order: { orderId: "AB12CD", ref: "my-order-001", status: "completed", total: 1.2 } } },
    { id: "orders", m: "get", p: "/api/v1/orders", t: "List orders", d: "Your latest API orders, newest first.", params: [{ n: "limit", t: "integer", r: 0, d: "1–100, default 20." }], q: "limit=20",
      res: { ok: true, orders: [{ orderId: "AB12CD", status: "completed", total: 1.2 }] } }
  ];
  var STATUS = [["pending", "Created, waiting"], ["paid", "Paid from wallet, being delivered"], ["processing", "Supplier is delivering"], ["completed", "Delivered ✔"], ["failed", "Failed — contact support"]];
  var ERR = [["401", "invalid_api_key", "Missing or wrong key."], ["403", "api_disabled", "Your API access was disabled by the admin."], ["403", "not_a_reseller", "Account is no longer a reseller."], ["402", "insufficient_wallet", "Top up your wallet balance."], ["400", "pack_unavailable", "Unknown / closed game or pack."], ["400", "invalid · need_zone · need_server", "Missing or wrong fields."], ["404", "not_found", "Order does not exist (or is not yours)."], ["429", "rate_limited", "Over 60 requests per minute."]];

  var LANGS = [["curl", "cURL"], ["python", "Python"], ["node", "Node.js"], ["php", "PHP"]];
  function sample(ep, l, key) {
    var k = key || KEY_PH, url = BASE + (ep.pathEx || ep.p) + (ep.q ? "?" + ep.q : ""), M = ep.m.toUpperCase(), body = ep.body ? JSON.stringify(ep.body, null, 2) : "";
    if (l === "curl") {
      return "curl" + (M === "POST" ? " -X POST" : "") + ' "' + url + '" \\\n  -H "Authorization: Bearer ' + k + '"' + (body ? ' \\\n  -H "Content-Type: application/json" \\\n  -d \'' + JSON.stringify(ep.body) + "'" : "");
    }
    if (l === "python") {
      return "import requests\n\nr = requests." + ep.m + '(\n    "' + url + '",\n    headers={"Authorization": "Bearer ' + k + '"},' + (body ? "\n    json=" + body.replace(/\n/g, "\n    ").replace(/\btrue\b/g, "True") + "," : "") + "\n)\nprint(r.json())";
    }
    if (l === "node") {
      return "const res = await fetch(\"" + url + "\", {\n  method: \"" + M + "\",\n  headers: {\n    \"Authorization\": \"Bearer " + k + "\"" + (body ? ",\n    \"Content-Type\": \"application/json\"" : "") + "\n  }" + (body ? ",\n  body: JSON.stringify(" + body.replace(/\n/g, "\n  ") + ")" : "") + "\n});\nconsole.log(await res.json());";
    }
    var arr = ep.body ? "[\n" + Object.keys(ep.body).map(function (n) { var v = ep.body[n]; return "    '" + n + "' => " + (typeof v === "number" ? v : "'" + v + "'"); }).join(",\n") + "\n  ]" : "";
    return "<?php\n$ch = curl_init('" + url + "');\ncurl_setopt_array($ch, [\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_CUSTOMREQUEST => '" + M + "',\n  CURLOPT_HTTPHEADER => ['Authorization: Bearer " + k + "'" + (body ? ", 'Content-Type: application/json'" : "") + "]," + (body ? "\n  CURLOPT_POSTFIELDS => json_encode(" + arr + ")," : "") + "\n]);\necho curl_exec($ch);";
  }

  var curKey = "";
  function codeBlock(ep) {
    return '<div class="rp-code" data-ep="' + ep.id + '"><div class="rp-tabs">' + LANGS.map(function (x) { return '<button type="button" data-l="' + x[0] + '" class="' + (x[0] === lang ? "on" : "") + '">' + x[1] + "</button>"; }).join("") + '<span class="sp"></span><button type="button" class="rp-cp" data-copy>Copy</button></div><pre>' + E(sample(ep, lang, curKey)) + "</pre></div>";
  }
  function epCard(ep) {
    return '<section class="rp-card" id="' + ep.id + '"><div class="rp-ep-h"><span class="rp-m ' + ep.m + '">' + ep.m.toUpperCase() + '</span><span class="rp-path">' + E(ep.p) + "</span></div><h2>" + E(ep.t) + '</h2><p class="rp-lead">' + ep.d + "</p>" +
      (ep.params.length ? '<div class="rp-h3">' + (ep.m === "post" ? "Body parameters" : "Parameters") + '</div><table class="rp-tb"><tr><th>Name</th><th>Type</th><th>Description</th></tr>' + ep.params.map(function (p) { return "<tr><td><code>" + p.n + "</code>" + (p.r ? '<span class="rp-req">required</span>' : '<span class="rp-opt">optional</span>') + "</td><td>" + p.t + "</td><td>" + p.d + "</td></tr>"; }).join("") + "</table>" : "") +
      '<div class="rp-h3">Request</div>' + codeBlock(ep) +
      '<div class="rp-h3">Response</div><div class="rp-code rp-res"><div class="rp-tabs"><span><span class="ok">●</span>200 OK</span><span class="sp"></span><button type="button" class="rp-cp" data-copyres="' + ep.id + '">Copy</button></div><pre>' + hl(JSON.stringify(ep.res, null, 2)) + "</pre></div></section>";
  }

  function keyCard(st, fresh) {
    var k = st.key;
    var stats = '<div class="rp-grid"><div class="rp-stat"><span>Wallet balance</span><b>$' + E(Number(st.balance || 0).toFixed(2)) + "</b><small>API orders are paid from this balance — top up from your account.</small></div>" +
      '<div class="rp-stat"><span>Account</span><b style="font-size:20px">@' + E(st.username || "reseller") + "</b><small>" + (k ? (k.disabled ? "API disabled by admin" : "API key active") : "No API key yet") + "</small></div></div>";
    var box;
    if (k && k.disabled) box = '<div class="rp-warn">API របស់អ្នកត្រូវបានបិទដោយ admin · Your API access was disabled by the admin.</div>';
    else box = '<div class="rp-keybox"><div class="lbl"><span>API KEY</span><span>' + (k ? "Created " + E(fmt(k.createdAt)) : "") + "</span></div>" +
      (fresh ? '<div class="rp-new">🔑 <b>Copy your key now — it is shown only once.</b> Store it somewhere safe (server env / secret manager).</div><div class="rp-keyrow"><code>' + E(fresh) + '</code><button type="button" class="rp-btn" id="rp-copykey">Copy</button></div>'
        : k ? '<div class="rp-keyrow"><code>' + E(k.prefix) + "••••••••••••••••••••••••••••••••</code></div><div class=\"rp-meta\">Last used " + E(fmt(k.lastUsedAt)) + " · " + E(k.calls) + " calls</div>"
          : '<div class="rp-meta">Create a key to start. It is bound to your Telegram account.</div>') +
      '<div class="rp-btns"><button type="button" class="rp-btn" id="rp-gen">' + (k ? "Regenerate key" : "Create API key") + "</button>" + (k ? '<button type="button" class="rp-btn ghost" id="rp-rev">Revoke</button>' : "") + "</div>" +
      (k ? '<div class="rp-meta">Regenerating makes the old key stop working immediately.</div>' : "") + "</div>";
    return '<section class="rp-card" id="key"><h2>Your API key</h2><p class="rp-lead">Keep it secret — never put it in a public web page or mobile app. If it leaks, regenerate it.</p>' + stats + box + "</section>";
  }
  function docsHtml() {
    return '<section class="rp-card" id="start"><h2>Quick start</h2><p class="rp-lead">Four steps from zero to your first automatic order.</p><ol class="rp-steps"><li><b>Create a key</b>Press “Create API key” above and copy it.</li><li><b>Top up wallet</b>Orders are paid from your wallet balance.</li><li><b>Read products</b><code>GET /api/v1/products</code> gives game &amp; pack ids with your prices.</li><li><b>Create order</b><code>POST /api/v1/orders</code>, then poll the order status.</li></ol></section>' +
      '<section class="rp-card" id="auth"><h2>Authentication</h2><p class="rp-lead">Send your key on every request in the <code>Authorization</code> header (or <code>X-API-Key</code>). All requests must use HTTPS and JSON.</p><div class="rp-code"><pre>Authorization: Bearer ' + E(curKey || KEY_PH) + '</pre></div><div class="rp-note"><b>Rate limit:</b> 60 requests / minute / key. Exceeding it returns <code>429 rate_limited</code>.</div></section>' +
      EPS.map(epCard).join("") +
      '<section class="rp-card" id="flow"><h2>Order lifecycle</h2><p class="rp-lead">What happens after you call <code>POST /api/v1/orders</code>.</p><div class="rp-flow"><span class="a">Create order</span><i>→</i><span class="b">paid</span><i>→</i><span class="c">processing</span><i>→</i><span class="d">completed</span></div><p class="rp-muted" style="margin-top:10px">If something goes wrong the status becomes <code>failed</code>. Poll <code>GET /api/v1/orders/{orderId}</code> every 3–5 seconds, for at most a few minutes.</p></section>' +
      '<section class="rp-card" id="tips"><h2>Best practices</h2><ul class="rp-tips"><li><b>Always send <code>ref</code></b>A unique reference per order makes retries safe — the same ref never creates a second order.</li><li><b>Keep the key on your server</b>Never put it in a web page, app or public repo. Regenerate it if it leaks.</li><li><b>Check balance first</b>Call <code>/balance</code> before large batches to avoid <code>insufficient_wallet</code>.</li><li><b>Respect the limit</b>60 requests / minute. Cache <code>/products</code> for a few minutes.</li></ul></section>' +
      '<section class="rp-card" id="status"><h2>Order status</h2><p class="rp-lead">The <code>status</code> field of an order.</p><table class="rp-tb"><tr><th>Status</th><th>Meaning</th></tr>' + STATUS.map(function (s) { return "<tr><td><code>" + s[0] + "</code></td><td>" + s[1] + "</td></tr>"; }).join("") + "</table></section>" +
      '<section class="rp-card" id="errors"><h2>Errors</h2><p class="rp-lead">Failures return <code>{ "ok": false, "error": "code", "detail": "…" }</code> with a matching HTTP status.</p><table class="rp-tb"><tr><th>HTTP</th><th>error</th><th>Meaning</th></tr>' + ERR.map(function (e) { return "<tr><td><code>" + e[0] + "</code></td><td><code>" + e[1] + "</code></td><td>" + e[2] + "</td></tr>"; }).join("") + "</table></section>";
  }
  function buildNav(withKey) {
    var items = (withKey ? [["key", "API key"]] : []).concat([["start", "Quick start"], ["auth", "Authentication"]]);
    nav.innerHTML = items.map(function (i) { return '<a href="#' + i[0] + '">' + i[1] + "</a>"; }).join("") +
      EPS.map(function (e) { return '<a class="sub" href="#' + e.id + '"><b class="rp-m ' + e.m + '">' + e.m.toUpperCase() + "</b>" + e.t + "</a>"; }).join("") +
      '<a href="#flow">Lifecycle</a><a href="#status">Order status</a><a href="#tips">Best practices</a><a href="#errors">Errors</a>';
  }

  function render(st, fresh) {
    if (fresh) curKey = fresh;
    if (!st.loggedIn) { buildNav(false); main.innerHTML = '<section class="rp-card"><div class="rp-lock"><h2>Sign in required</h2><p>ចូលគណនីតាម Telegram ដើម្បីមើល API · Sign in with Telegram to see your API key and documentation.</p><a class="rp-btn" href="/login">Sign in</a></div></section>'; return; }
    if (!st.isReseller) { buildNav(false); main.innerHTML = '<section class="rp-card"><div class="rp-lock"><h2>Reseller account needed</h2><p>គណនី' + (st.username ? " @" + E(st.username) : "") + ' មិនទាន់ជា Reseller ទេ។ សូមទាក់ទងយើងដើម្បីបើក API។<br>Your account is not a reseller yet. Contact us to enable the API.</p><a class="rp-btn" href="https://t.me/porportopup?text=%E1%9E%9F%E1%9E%BD%E1%9E%9F%E1%9F%92%E1%9E%8F%E1%9E%B8%20Admin%2C%20I%20would%20like%20to%20apply%20as%20a%20Reseller." target="_blank" rel="noopener">Contact on Telegram</a></div></section>'; return; }
    buildNav(true);
    main.innerHTML = keyCard(st, fresh) + docsHtml();
    var g = document.getElementById("rp-gen"), rv = document.getElementById("rp-rev"), ck = document.getElementById("rp-copykey");
    if (g) g.onclick = function () {
      if (st.key && !confirm("Regenerate? The old key will stop working.")) return;
      g.disabled = true;
      post("/api/reseller/api/key").then(function (j) { if (j.ok) return load(j.apiKey); g.disabled = false; alert(j.error === "api_disabled" ? "API is disabled by admin" : "Failed: " + (j.error || j._status)); });
    };
    if (rv) rv.onclick = function () { if (confirm("Revoke the API key?")) post("/api/reseller/api/revoke").then(function () { curKey = ""; load(); }); };
    if (ck) ck.onclick = function () { copy(fresh, ck); };
  }
  main.addEventListener("click", function (e) {
    var lb = e.target.closest(".rp-tabs button[data-l]");
    if (lb) { lang = lb.getAttribute("data-l"); try { localStorage.setItem("rp_lang", lang); } catch (x) {} main.querySelectorAll(".rp-code[data-ep]").forEach(function (box) { var ep = EPS.filter(function (z) { return z.id === box.getAttribute("data-ep"); })[0]; box.querySelector("pre").textContent = sample(ep, lang, curKey); box.querySelectorAll(".rp-tabs button[data-l]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-l") === lang); }); }); return; }
    var cb = e.target.closest("[data-copy]");
    if (cb) { copy(cb.closest(".rp-code").querySelector("pre").textContent, cb); return; }
    var rb = e.target.closest("[data-copyres]");
    if (rb) { var ep2 = EPS.filter(function (z) { return z.id === rb.getAttribute("data-copyres"); })[0]; copy(JSON.stringify(ep2.res, null, 2), rb); }
  });
  document.getElementById("rp-base-cp").onclick = function () { copy(BASE, this); };
  nav.addEventListener("click", function (e) { var a = e.target.closest("a[href^='#']"); if (!a) return; e.preventDefault(); var t = document.getElementById(a.getAttribute("href").slice(1)); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) nav.querySelectorAll("a").forEach(function (a) { a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id); }); }); }, { rootMargin: "-20% 0px -70% 0px" });
    setInterval(function () { main.querySelectorAll("section[id]").forEach(function (s) { if (!s._o) { s._o = 1; io.observe(s); } }); }, 800);
  }
  function load(fresh) { return api("/api/reseller/api").then(function (st) { render(st, fresh); }).catch(function () { main.innerHTML = '<section class="rp-card"><p class="rp-muted">Could not load. Please refresh.</p></section>'; }); }
  load();
})();
