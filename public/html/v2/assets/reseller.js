/* Reseller page: API section (visible to listed resellers after Telegram login). */
(function () {
  "use strict";
  var root = document.getElementById("rx-api");
  if (!root) return;
  var E = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var BASE = location.origin;
  var csrf = "";
  function api(path, opt) { opt = opt || {}; opt.credentials = "same-origin"; return fetch(path, opt).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); }); }
  function getCsrf() { if (csrf) return Promise.resolve(csrf); return api("/api/csrf").then(function (j) { csrf = j.csrf || ""; return csrf; }); }
  function post(path) { return getCsrf().then(function (t) { return api(path, { method: "POST", headers: { "X-CSRF-Token": t, "Content-Type": "application/json" }, body: "{}" }); }); }
  function fmt(ts) { return ts ? new Date(ts).toLocaleString() : "—"; }
  function copy(text, btn) {
    var done = function () { var o = btn.textContent; btn.textContent = "✓ Copied"; setTimeout(function () { btn.textContent = o; }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallback(); }); else fallback();
    function fallback() { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); done(); } catch (e) {} t.remove(); }
  }
  var KEY_PH = "YOUR_API_KEY";
  function docs(key) {
    var k = key || KEY_PH;
    var H = '-H "Authorization: Bearer ' + k + '"';
    return [
      { t: "GET /api/v1/balance", d: "Wallet balance (USD). Orders are paid from this balance.", c: 'curl ' + BASE + '/api/v1/balance ' + H, r: '{ "ok": true, "username": "shop", "balance": 25.4, "currency": "USD" }' },
      { t: "GET /api/v1/products", d: "Games and packs with YOUR reseller price. Optional ?gameId=…", c: 'curl "' + BASE + '/api/v1/products?gameId=mlbb" ' + H, r: '{ "ok": true, "games": [ { "gameId": "mlbb", "name": "Mobile Legends", "needsZone": true,\n  "packs": [ { "packId": "86", "name": "86 Diamonds", "price": 1.2, "retailPrice": 1.35, "resellerPrice": true } ] } ] }' },
      { t: "POST /api/v1/orders", d: "Create an order (paid from wallet). Send a unique ref to make retries safe.", c: 'curl -X POST ' + BASE + '/api/v1/orders ' + H + ' \\\n  -H "Content-Type: application/json" \\\n  -d \'{"gameId":"mlbb","packId":"86","userId":"12345678","zoneId":"1234","qty":1,"ref":"my-order-001"}\'', r: '{ "ok": true, "order": { "orderId": "AB12CD", "ref": "my-order-001", "status": "paid", "total": 1.2 }, "balance": 24.2 }' },
      { t: "GET /api/v1/orders/{orderId}", d: "Order status: pending · paid · processing · delivered · completed · failed.", c: 'curl ' + BASE + '/api/v1/orders/AB12CD ' + H, r: '{ "ok": true, "order": { "orderId": "AB12CD", "status": "completed" } }' },
      { t: "GET /api/v1/orders?limit=20", d: "Your latest API orders.", c: 'curl "' + BASE + '/api/v1/orders?limit=20" ' + H, r: '{ "ok": true, "orders": [ … ] }' }
    ];
  }
  function docsHtml(key) {
    return docs(key).map(function (x, i) {
      return '<details class="ra-ep"' + (i === 2 ? " open" : "") + '><summary><code>' + E(x.t) + '</code><span>' + E(x.d) + '</span></summary><div class="ra-code"><button type="button" class="ra-cp" data-c="' + E(x.c) + '">Copy</button><pre>' + E(x.c) + '</pre></div><div class="ra-resp">Response</div><pre class="ra-pre">' + E(x.r) + '</pre></details>';
    }).join("");
  }
  var ERR = '<table class="ra-tb"><tr><th>HTTP</th><th>error</th><th>Meaning</th></tr>' +
    '<tr><td>401</td><td>invalid_api_key</td><td>Missing or wrong key</td></tr>' +
    '<tr><td>403</td><td>api_disabled / not_a_reseller</td><td>API blocked by admin, or you are no longer a reseller</td></tr>' +
    '<tr><td>402</td><td>insufficient_wallet</td><td>Top up your wallet balance</td></tr>' +
    '<tr><td>400</td><td>pack_unavailable / invalid / need_zone …</td><td>Wrong game, pack or missing fields</td></tr>' +
    '<tr><td>429</td><td>rate_limited</td><td>Max 60 requests per minute per key</td></tr></table>';

  function shell(inner) {
    root.innerHTML = '<div class="ra"><div class="ra-head"><span class="ra-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 9l-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/></svg></span><div><h2>Reseller API</h2><p>ភ្ជាប់ bot ឬ website របស់អ្នកដើម្បីកុម្ម៉ង់ដោយស្វ័យប្រវត្តិ · Order automatically from your own bot or site</p></div></div>' + inner + "</div>";
  }
  function locked(msg, btn) { shell('<div class="ra-lock"><p>' + msg + "</p>" + (btn || "") + "</div>"); }

  function render(st, freshKey) {
    if (!st.loggedIn) return locked("ចូលគណនីតាម Telegram ដើម្បីមើល API · Sign in with Telegram to see the API.", '<a class="ra-btn" href="/login?next=' + encodeURIComponent(location.pathname) + '">Sign in</a>');
    if (!st.isReseller) return locked("គណនី" + (st.username ? " @" + E(st.username) : "") + " មិនទាន់ជា Reseller ទេ។ សូមទាក់ទងយើងដើម្បីបើក API · Your account is not a reseller yet. Contact us to enable the API.", '<a class="ra-btn" href="https://t.me/PORPORROBUX" target="_blank" rel="noopener">Contact on Telegram</a>');
    var k = st.key, key = freshKey || "";
    var keyBox;
    if (k && k.disabled) keyBox = '<div class="ra-warn">API របស់អ្នកត្រូវបានបិទដោយ admin · Your API access was disabled by the admin.</div>';
    else keyBox =
      '<div class="ra-key">' +
      (key ? '<div class="ra-new">🔑 <b>Copy your key now — it will not be shown again.</b></div><div class="ra-keyrow"><code id="ra-keytxt">' + E(key) + '</code><button type="button" class="ra-btn sm" id="ra-copykey">Copy</button></div>'
        : k ? '<div class="ra-keyrow"><code>' + E(k.prefix) + '••••••••••••••••••••••••••••••••</code></div><div class="ra-meta">Created ' + E(fmt(k.createdAt)) + " · Last used " + E(fmt(k.lastUsedAt)) + " · " + E(k.calls) + " calls</div>"
        : '<p class="ra-none">មិនទាន់មាន API key · No API key yet.</p>') +
      '<div class="ra-actions"><button type="button" class="ra-btn" id="ra-gen">' + (k ? "Regenerate key" : "Create API key") + "</button>" + (k ? '<button type="button" class="ra-btn ghost" id="ra-rev">Revoke</button>' : "") + "</div>" +
      (k ? '<p class="ra-sm">Regenerating makes the old key stop working immediately.</p>' : "") + "</div>";
    shell(
      '<div class="ra-grid"><div class="ra-card"><span>Wallet balance</span><b>$' + E(Number(st.balance || 0).toFixed(2)) + '</b><small>Orders via API are paid from this balance. Top up from your account on the website.</small></div>' +
      '<div class="ra-card"><span>Base URL</span><b class="ra-url">' + E(BASE) + '</b><button type="button" class="ra-cp" data-c="' + E(BASE) + '">Copy</button></div></div>' +
      keyBox + '<h3 class="ra-h">Endpoints</h3>' + docsHtml(key) + '<h3 class="ra-h">Errors</h3>' + ERR +
      '<p class="ra-sm">⚠️ Keep your key secret — never put it in a public page or app. If it leaks, press Regenerate.</p>');
    var g = document.getElementById("ra-gen"), rv = document.getElementById("ra-rev"), ck = document.getElementById("ra-copykey");
    if (g) g.onclick = function () {
      if (k && !confirm("Regenerate? The old key will stop working.")) return;
      g.disabled = true;
      post("/api/reseller/api/key").then(function (j) {
        if (j.ok) return load(j.apiKey);
        g.disabled = false; alert(j.error === "api_disabled" ? "API is disabled by admin" : "Failed: " + (j.error || j._status));
      });
    };
    if (rv) rv.onclick = function () { if (!confirm("Revoke the API key?")) return; post("/api/reseller/api/revoke").then(function () { load(); }); };
    if (ck) ck.onclick = function () { copy(key, ck); };
  }
  root.addEventListener("click", function (e) { var b = e.target.closest(".ra-cp"); if (b) copy(b.getAttribute("data-c") || "", b); });
  function load(freshKey) { return api("/api/reseller/api").then(function (st) { render(st, freshKey); }).catch(function () { locked("Could not load. Please refresh."); }); }
  root.innerHTML = '<div class="ra"><p class="ra-sm">Loading…</p></div>';
  load();
})();
