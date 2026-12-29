/* v2 game top-up page. Uses the existing storefront API: catalog, verify, coupon/preview, csrf, checkout/create, checkout/:id/status. */
(function () {
  var GO = '<svg class="go-ic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13"/><path d="M13 6l6 6-6 6"/></svg>';
  "use strict";
  var E = window.V2.esc, M = window.V2.money;
  var root = document.getElementById("gameRoot");
  var gameId = ((document.querySelector('meta[name="pp-game"]') || {}).content) || new URLSearchParams(location.search).get("id") || (location.pathname.split("/").filter(Boolean).pop() || "");
  var S = { game: null, pack: null, qty: 1, discount: 0, coupon: "", couponMsg: "", userId: "", zoneId: "", server: "", check: null, checkMsg: "", checkOk: false,
            pay: "khqr", agreed: false, err: "", busy: false, csrf: "", logged: false, balance: 0, checkoutId: "", timer: null };

  function api(path, opts) {
    opts = opts || {};
    return fetch(path, Object.assign({ credentials: "same-origin" }, opts)).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, data: d }; });
    }).catch(function () { return { ok: false, status: 0, data: { error: "network" } }; });
  }
  var hasZone = function () { return !!(S.game && (S.game.hasZone || S.game.needsZone)); };
  var hasServer = function () { return !!(S.game && Array.isArray(S.game.servers) && S.game.servers.length); };
  var MAXQ = 10;
  var dealId = new URLSearchParams(location.search).get("deal") || "";
  var deal = null, dealError = "", dealOffset = 0, dealReservationMinutes = 15;
  function dealNow() { return Date.now() + dealOffset; }
  function dealClosed() {
    if (!dealId) return false;
    return !deal || !!dealError || Date.parse(deal.endsAt) <= dealNow();
  }
  function maxQty() {
    if (!dealId) return MAXQ;
    if (!deal) return 1;
    return Math.max(1, Math.min(MAXQ, deal.left, deal.perCustomerLimit > 0 ? deal.perCustomerLimit : MAXQ));
  }
  function dealRemaining() {
    if (!deal) return "00:00:00";
    var seconds = Math.max(0, Math.ceil((Date.parse(deal.endsAt) - dealNow()) / 1000));
    var days = Math.floor(seconds / 86400);
    function p(n) { return String(n).padStart(2, "0"); }
    return (days ? days + "d " : "") + p(Math.floor(seconds % 86400 / 3600)) + ":" + p(Math.floor(seconds % 3600 / 60)) + ":" + p(seconds % 60);
  }
  function unitPrice() { return dealId ? (deal ? Number(deal.dealPrice) : 0) : (S.pack ? Number(S.pack.price) : 0); }
  var subtotal = function () { return S.pack ? unitPrice() * S.qty : 0; };
  var total = function () { return Math.max(0, subtotal() - (dealId ? 0 : S.discount)); };

  function dealNotice() {
    if (!dealId) return "";
    var regular = '<a href="/game/' + encodeURIComponent(gameId) + '">Buy at regular price instead</a>';
    var msg = dealError || (dealClosed() ? "This deal has ended." : "");
    if (msg) return '<div class="ld-checkout" role="status"><strong>Limited Drop</strong><p>' + E(msg) + '</p>' + regular + '</div>';
    return '<div class="ld-checkout"><strong>⚡ Limited Drop · ' + E(deal.title) + '</strong>' +
      '<p><b>' + M(deal.dealPrice) + '</b> ' + (deal.originalPrice > deal.dealPrice ? '<del>' + M(deal.originalPrice) + '</del> ' : '') +
      '· ' + E(deal.left) + ' left · Ends in <b id="ldDealTimer">' + dealRemaining() + '</b></p>' +
      '<p>Your slot is reserved for ' + E(dealReservationMinutes) + ' minutes after you create the payment.</p>' + regular + '</div>';
  }
  var idLabel = function () { return /robux|roblox/i.test(S.game.id + " " + S.game.name) ? "Roblox username" : /tiktok/i.test(S.game.id + " " + S.game.name) ? "TikTok @username or link" : (S.game.numericId ? "User ID" : "Player ID"); };
  var zoneLabel = function () { return S.game.zoneLabelEn || S.game.zoneLabelKm || "Zone ID"; };

  var ERR = { need_zone: "Please enter the zone ID", need_server: "Please select server", need_username: "Please enter your user ID",
    out_of_stock: "This package is out of stock", pack_unavailable: "This package is not available", maintenance: "Store is under maintenance",
    csrf: "Session expired. Please refresh the page and try again.", rate_limited: "Too many attempts. Please wait a minute and try again.",
    login_required: "Please login with Telegram to continue", catalog_unavailable: "Game catalog is temporarily unavailable. Please try again shortly." };

  function packsHtml() {
    if (dealId) {
      var dp = S.pack;
      if (!dp) return '<p class="empty-msg">This deal is not available.</p>';
      return '<div class="pkg-grid"><div class="pkg-cell active"><button type="button" class="pkg active" data-pack="' + E(dp.id) + '" disabled>' +
        '<div class="pkg-ico">' + ((deal && deal.image) || dp.image ? '<img src="' + E((deal && deal.image) || dp.image) + '" alt="" referrerpolicy="no-referrer">' : '') + '</div>' +
        '<div class="pkg-info"><b>' + E(dp.name) + '</b><span>' + M(unitPrice()) + '</span></div></button>' +
        (maxQty() > 1 ? '<div class="qty" role="group" aria-label="Quantity"><button type="button" class="qty-b" data-qty="-1" aria-label="Decrease"' + (S.qty <= 1 ? " disabled" : "") + '>−</button><output aria-live="polite">' + S.qty + '</output><button type="button" class="qty-b" data-qty="1" aria-label="Increase"' + (S.qty >= maxQty() ? " disabled" : "") + '>+</button></div>' : '') +
        '</div></div>';
    }
    var groups = {}, order = [];
    // Sections like "Passes & Membership / Special Package / Double Diamonds / Diamonds": a supplier category is kept when it is
    // specific; generic or missing ones ("Packages", "Diamond"...) are sorted by what the package name says.
    var GENERIC = /^(|packages?|diamonds?|default|other|others|general|all)$/i;
    var picked = {}; // headings the admin assigned to packs
    function smartCat(p) {
      var own = String(p.section || "").trim();
      if (own) { picked[own] = true; return own; }
      var raw = String(p.category || "").trim();
      if (raw && !GENERIC.test(raw)) return raw;
      var n = String(p.name || "").toLowerCase();
      if (/(first\s*re-?charge|double|\b\d+\s*[x×]\s*2\b|[x×]\s*2\s*dia)/i.test(n) || /^\s*\d+\s*[x×]\s*2/i.test(n)) return "Double Diamonds";
      if (/\+/.test(n) && /(weekly|monthly|pass|elite|epic|twilight|member)/i.test(n)) return "Special Package";
      if (/(weekly|monthly|pass|membership|elite|epic|twilight|subscription|member)/i.test(n)) return "Passes & Membership";
      if (/(dia|diamond|\bUC\b|\bcp\b|coin|gem|credit|robux|star|token)/i.test(n) || /^\s*\d/.test(n)) return "Diamonds";
      return raw || "Packages";
    }
    var RANK = { "passes & membership": 1, "special package": 2, "double diamonds": 3, "diamonds": 4 };
    (S.game.packs || []).forEach(function (p) { var k = smartCat(p); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(p); });
    // Admin-edited headings: lines "Original = Shown title"; listed sections come first, in the listed order.
    var TT = {}, TO = [];
    String(S.game.sectionTitles || "").split(/\n+/).forEach(function (l) {
      var m = /^(.+?)\s*=\s*(.+)$/.exec(l.trim()); if (m) { TT[m[1].trim().toLowerCase()] = m[2].trim(); TO.push(m[1].trim().toLowerCase()); }
    });
    var EMO = { "passes & membership": "🎟️", "special package": "🔥", "double diamonds": "✨", "diamonds": "💎", "robux": "🎮" };
    order = order.map(function (k, i) { return [k, i]; }).sort(function (a, b) {
      var ta = TO.indexOf(String(a[0]).toLowerCase()), tb = TO.indexOf(String(b[0]).toLowerCase());
      if (ta >= 0 || tb >= 0) return ta >= 0 && tb >= 0 ? ta - tb : ta >= 0 ? -1 : 1;
      var ra = RANK[String(a[0]).toLowerCase()] || 0, rb = RANK[String(b[0]).toLowerCase()] || 0;
      if (picked[a[0]] || picked[b[0]]) return picked[a[0]] && picked[b[0]] ? a[1] - b[1] : picked[a[0]] ? -1 : 1;
      return ra && rb ? ra - rb : ra ? -1 : rb ? 1 : a[1] - b[1];
    }).map(function (x) { return x[0]; });
    return order.map(function (k) {
      var lk = String(k).toLowerCase(), title = TT[lk] || (picked[k] ? k : (EMO[lk] ? EMO[lk] + " " : "") + String(k).toUpperCase());
      return '<div class="cat-bar"><h3>' + E(title) + '</h3><span class="dash"></span><span class="cnt">' + groups[k].length + '</span></div><div class="pkg-grid">' +
        groups[k].map(function (p, i) {
          var out = p.inStock === false, sel = S.pack && String(S.pack.id) === String(p.id);
          return '<div class="pkg-cell' + (sel ? " active" : "") + '"><button type="button" class="pkg' + (i % 3 === 1 ? " alt" : "") + (sel ? " active" : "") + '" data-pack="' + E(p.id) + '"' + (out ? " disabled" : "") + '>' +
            (p.tag ? '<span class="ribbon">' + E(String(p.tag).toUpperCase()) + '</span>' : "") +
            '<div class="pkg-ico">' + (p.image ? '<img src="' + E(p.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h12l4 6-10 12L2 9l4-6z"/></svg>') + '</div>' +
            '<div class="pkg-info"><b>' + E(p.name) + '</b><span>' + (out ? "Out of stock" : M(p.price)) + '</span></div></button>' +
            (sel && !out ? '<div class="qty" role="group" aria-label="Quantity"><button type="button" class="qty-b" data-qty="-1" aria-label="Decrease"' + (S.qty <= 1 ? " disabled" : "") + '>−</button><output aria-live="polite">' + S.qty + '</output><button type="button" class="qty-b" data-qty="1" aria-label="Increase"' + (S.qty >= MAXQ ? " disabled" : "") + '>+</button></div>' : "") + '</div>';
        }).join("") + '</div>';
    }).join("") || '<p class="empty-msg">No packages available.</p>';
  }

  function render() {
    var g = S.game;
    if (!g) { root.innerHTML = '<p class="empty-msg">' + E(S.err || "Game not found.") + '</p>'; return; }
    var focus = document.activeElement && document.activeElement.id;
    var mark = E(String(g.name || "?").slice(0, 4).toUpperCase());
    root.innerHTML =
      '<div class="main-grid"><div>' +
      dealNotice() +
      '<div class="hero-banner' + (bannersOf(g).length ? ' has-img' : '') + '">' + bannerImgs(g) + '<div><span class="hero-tag"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-2px;margin-right:4px"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>INSTANT TOP-UP · 24/7</span><h1>' + E(g.name) + '</h1><p>បញ្ចូលលឿនរហ័ស សុវត្ថិភាព និងតម្លៃសមរម្យបំផុតនៅ PORPOR TOPUP</p></div></div>' +
      '<div class="t-card game-head"><div class="game-icon">' + (g.image ? '<img src="' + E(g.image) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:14px" referrerpolicy="no-referrer" onerror="this.remove()">' : mark) + '</div>' +
      '<div><div class="game-title">' + E(g.name) + '</div><div class="badges"><span><svg viewBox="0 0 24 24" width="12" height="12"><path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"/></svg> Secure</span><span><svg viewBox="0 0 24 24" width="12" height="12"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> Fast</span><span><svg viewBox="0 0 24 24" width="12" height="12"><path d="M20 6L9 17l-5-5"/></svg> Trusted</span><span><svg viewBox="0 0 24 24" width="12" height="12"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l2 2"/></svg> Easy</span></div></div></div>' +
      '<div class="t-card"><div class="step-head"><span class="step-num">1</span><h2>Enter Information</h2><span class="step-line"></span></div>' +
      '<div class="id-row" style="' + (hasZone() || hasServer() ? "" : (S.game.noIdCheck ? "grid-template-columns:1fr" : "grid-template-columns:1fr auto")) + '">' +
      '<div class="field"><label>' + E(idLabel()) + '</label><input id="f-user" type="text" inputmode="text" value="' + E(S.userId) + '" placeholder="' + E(idLabel()) + '"></div>' +
      (hasZone() ? '<div class="field"><label>' + E(zoneLabel()) + '</label><input id="f-zone" type="text" value="' + E(S.zoneId) + '" placeholder="' + E(zoneLabel()) + '"></div>' : "") +
      (hasServer() ? '<div class="field"><label>Server</label><select id="f-server" style="width:100%;padding:11px 14px;border-radius:12px;border:1.5px solid #cbd5e1;font:600 14px Lexend,"Kdam Thmor Pro",sans-serif"><option value="">Select server</option>' +
        g.servers.map(function (s) { var v = typeof s === "object" ? (s.id || s.value || s.name) : s, n = typeof s === "object" ? (s.name || s.label || v) : s; return '<option value="' + E(v) + '"' + (String(v) === S.server ? " selected" : "") + '>' + E(n) + '</option>'; }).join("") + '</select></div>' : "") +
      (S.game.noIdCheck ? '' : '<button class="btn-check" id="btnCheck" type="button">Check ID <svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>') + '</div>' +
      savedHtml() + rbxCard() + playerCard() + '<div class="id-msg ' + (S.checkOk ? "ok" : "warn") + '" id="idMsg"><span>ⓘ</span><span>' +
        E(S.checkOk ? ((S.check && S.check.nickname) || S.userId) : (S.checkMsg || "សូមបញ្ចូលព័ត៌មានគណនី រួចចុច Check ID")) + '</span></div>' + notesHtml() + '</div>' +
      '<div class="t-card"><div class="step-head"><span class="step-num">2</span><h2>Select Package</h2><span class="step-line"></span></div>' + packsHtml() + '</div>' +
      '</div>' +
      '<aside class="pay-box"><div class="pay-title">Select Payment</div>' +
      (dealId ? '<p class="ld-coupon-note">Limited Drop price applied. Coupons cannot be combined with this deal.</p><div hidden>' : '') +
      '<label class="coupon-lbl">Coupon Code (Optional)</label><div class="coupon-wrap"><input id="f-coupon" value="' + E(S.coupon) + '" placeholder="PORPOR168"><button type="button" id="btnCoupon">Apply</button></div>' +
      (dealId ? '</div>' : '') +
      (S.couponMsg ? '<p style="font-size:12px;color:#bfdbfe;margin:-8px 0 10px">' + E(S.couponMsg) + '</p>' : "") +
      '<span class="way-lbl">CHOOSE WAY TO PAY</span>' +
      '<div class="pay-opt' + (S.pay === "wallet" ? " on" : "") + '" data-pay="wallet"><div class="pay-logo wallet"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 012-2h12a2 2 0 012 2v2"/><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2v-3"/><path d="M21 9h-5a2 2 0 000 4h5z"/></svg></div><div><b>PorPor Wallet</b><small>' + (S.logged ? "Balance " + M(S.balance) : "Login Telegram · use balance") + '</small></div><span class="arr"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>' +
      '<div class="pay-opt' + (S.pay === "khqr" ? " on" : "") + '" data-pay="khqr"><div class="pay-logos"><img src="/payments/aba-logo.png" alt="ABA"></div><div><b>ABA KHQR</b><small>Scan to pay with any banking app</small></div><span class="arr"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></div>' +
      '<div class="summary"><div><span>ហ្គេម (Game):</span><b>' + E(g.name) + '</b></div>' +
      (S.checkOk && S.check ? '<div><span>អ្នកលេង (Player):</span><b>' + E((S.check.roblox && (S.check.roblox.displayName || S.check.roblox.username)) || S.check.nickname) + '</b></div>' : '') +
      '<div><span>កញ្ចប់ (Package):</span><b>' + (S.pack ? E(S.pack.name) : "មិនទាន់ជ្រើសរើស") + '</b></div>' +
      '<div><span>បញ្ចុះតម្លៃ (Discount):</span><b>-' + M(S.discount) + '</b></div><div class="tot"><span>សរុប (Total):</span><b>' + M(total()) + '</b></div></div>' +
      '<label class="agree"><input type="checkbox" id="f-agree"' + (S.agreed ? " checked" : "") + '><span>I agree to the <a href="/legal/terms" target="_blank" rel="noopener" style="text-decoration:underline">Terms</a> and confirm the account details are correct.</span></label>' +
      (S.err ? '<p class="err" style="color:#fecaca">' + E(S.err) + '</p>' : "") +
      '<button class="btn-order" id="btnOrder" type="button"' + (S.busy || dealClosed() ? " disabled" : "") + '>' + (S.busy ? "Please wait…" : dealClosed() ? "Deal unavailable" : S.pack ? "Pay " + M(total()) + " " + GO : "Select a package " + GO) + '</button>' +
      '<p class="terms">By continuing you agree to our Terms &amp; Privacy.</p>' +
      '<div class="thanks-badge"><img class="tb-logo" src="/html/img/porpor-logo.webp?v=2" alt=""><div class="tb-txt"><b>PORPOR TOPUP</b><span>Thank you for your support! <i class="tb-heart" aria-hidden="true">\u2665</i></span></div></div></aside></div>';
    bind();
    if (focus) { var f = document.getElementById(focus); if (f && f.tagName === "INPUT") { f.focus(); try { var l = f.value.length; f.setSelectionRange(l, l); } catch (e) {} } }
  }

  function csrf() { if (S.csrf) return Promise.resolve(S.csrf); return api("/api/csrf").then(function (r) { S.csrf = (r.data && r.data.csrf) || ""; return S.csrf; }); }

  // Remember accounts topped up on this device (localStorage, per game, last 5). Never sent to the server.
  var SAVED_KEY = "porpor_ids_v1";
  function savedAll() { try { var o = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function savedList() { var l = savedAll()[S.game && S.game.id]; return Array.isArray(l) ? l : []; }
  function saveList(l) { try { var o = savedAll(); o[S.game.id] = l.slice(0, 5); localStorage.setItem(SAVED_KEY, JSON.stringify(o)); } catch (e) {} }
  function rememberAccount() {
    if (!S.game || !S.userId.trim()) return;
    var e = { u: S.userId.trim(), z: S.zoneId.trim(), s: S.server || "", n: (S.check && S.check.nickname && String(S.check.nickname) !== S.userId.trim()) ? String(S.check.nickname) : "", t: Date.now() };
    var l = savedList().filter(function (x) { return !(x.u === e.u && x.z === e.z && x.s === e.s); });
    l.unshift(e); saveList(l);
  }
  function savedHtml() {
    var l = savedList(); if (!l.length) return "";
    return '<div class="saved-ids"><small>ដែលធ្លាប់ Top-up</small>' + l.map(function (x, i) {
      var label = (x.n ? x.n + " · " : "") + x.u + (x.z ? " (" + x.z + ")" : "");
      return '<span class="sv"><button type="button" data-sv="' + i + '">' + E(label) + '</button><button type="button" class="sv-x" data-svx="' + i + '" aria-label="Remove">\u00d7</button></span>';
    }).join("") + '</div>';
  }

  function checkId() {
    var pid = S.userId.trim();
    S.checkOk = false; S.check = null;
    if (!pid) { S.checkMsg = "Enter your " + idLabel(); return render(); }
    if (hasZone() && !S.zoneId.trim()) { S.checkMsg = "Enter " + zoneLabel(); return render(); }
    if (hasServer() && !S.server) { S.checkMsg = "Select server"; return render(); }
    S.checkMsg = "Checking…"; render();
    api("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: S.game.id, playerId: pid, serverId: S.zoneId.trim() || S.server || undefined }) }).then(function (r) {
      var d = r.data || {};
      if (d.valid === true || d.result === "valid" || (d.soft && d.result !== "invalid")) {
        S.checkOk = true; S.check = { nickname: d.nickname || pid, roblox: d.roblox || null, soft: !!(d.soft && d.valid !== true && d.result !== "valid"), region: d.region || "" }; S.checkMsg = "";
      } else {
        S.checkMsg = d.message || (d.result === "invalid" ? "Invalid ID" : r.status === 429 ? "Too many checks — wait a minute" : "Could not verify — check the ID" + (function () { var c = d.error || (d.result && d.result !== "invalid" ? d.result : "") || (r.status ? "HTTP " + r.status : ""); return c ? " (" + String(c).replace(/[<>]/g, "").slice(0, 60) + ")" : ""; })());
      }
      render();
    });
  }

  function bannersOf(g) {
    var list = Array.isArray(g.banners) && g.banners.length ? g.banners : (g.banner ? [g.banner] : []);
    return list.filter(function (u) { return typeof u === "string" && /^(https:\/\/|\/uploads\/|\/icons\/)/.test(u); }).slice(0, 5);
  }
  function bannerImgs(g) {
    var b = bannersOf(g); if (!b.length) return "";
    var cur = (S.bi || 0) % b.length;
    return '<div class="hb-imgs" aria-hidden="true">' + b.map(function (u, i) {
      return '<img class="hb-img' + (i === cur ? " on" : "") + '" src="' + E(u) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">';
    }).join("") + '</div><span class="hb-shade"></span>' +
      (b.length > 1 ? '<div class="hb-dots">' + b.map(function (u, i) { return '<i' + (i === cur ? ' class="on"' : "") + '></i>'; }).join("") + '</div>' : "");
  }
  function notesHtml() {
    var g = S.game, raw = String((g && (g.notesKm || g.notesEn)) || "").trim();
    if (!raw) return "";
    var lines = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 12);
    return '<div class="gm-notes" role="note"><b class="gm-notes-h">សម្គាល់ · Notes</b><ul>' + lines.map(function (l) {
      var warn = /^[•\-\*\s]*(⚠|❗|!)/.test(l);
      var t = l.replace(/^[•\-\*\s]+/, "").replace(/^(⚠️?|❗)\s*/, "");
      return '<li' + (warn ? ' class="warn"' : "") + '>' + E(t) + '</li>';
    }).join("") + '</ul></div>';
  }
  setInterval(function () {
    var g = S.game; if (!g) return; var b = bannersOf(g); if (b.length < 2) return;
    S.bi = ((S.bi || 0) + 1) % b.length;
    document.querySelectorAll(".hb-img").forEach(function (im, i) { im.classList.toggle("on", i === S.bi); });
    document.querySelectorAll(".hb-dots i").forEach(function (d, i) { d.classList.toggle("on", i === S.bi); });
  }, 5000);

  function playerCard() {
    var c = S.check; if (!S.checkOk || !c || c.roblox) return "";
    var g = S.game, mark = E(String(g.name || "?").slice(0, 2).toUpperCase());
    var ico = g.image ? '<img src="' + E(g.image) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : mark;
    var extra = [];
    if (S.zoneId.trim()) extra.push(E(zoneLabel()) + ": " + E(S.zoneId.trim()));
    if (S.server) extra.push("Server: " + E(S.server));
    if (c.region) extra.push(E(c.region));
    var named = c.nickname && String(c.nickname) !== String(S.userId.trim());
    return '<div class="pl-card' + (c.soft ? " soft" : "") + '"><div class="pl-ico">' + ico + '</div><div class="pl-info">' +
      '<small>' + E(g.name) + '</small><b>' + E(named || !c.soft ? c.nickname : S.userId.trim()) + '</b>' +
      '<span>' + E(idLabel()) + ": " + E(S.userId.trim()) + (extra.length ? " · " + extra.join(" · ") : "") + '</span></div>' +
      '<span class="pl-ok">' + (c.soft ? "ID accepted" : "<svg class='ic' viewBox='0 0 24 24' width='14' height='14' fill='none' stroke='currentColor' stroke-width='3' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M5 12.5l4.2 4.2L19 7'/></svg> Verified") + '</span></div>';
  }

  function rbxCard() {
    var r = S.checkOk && S.check && S.check.roblox; if (!r) return "";
    var img = r.avatarUrl && /^https:\/\//.test(r.avatarUrl) ? '<img src="' + E(r.avatarUrl) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : "";
    return '<div class="rbx-card"><div class="rbx-av">' + img + '<i class="ico-check" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg></i></div><div class="rbx-info"><b>' + E(r.displayName || r.username) + (r.username ? ' <span>(@' + E(r.username) + ')</span>' : '') + '</b><small>ID: ' + E(r.userId) + '</small></div><span class="rbx-ok">មានក្នុងហ្គេម</span></div>';
  }

  function applyCoupon() {
    var code = S.coupon.trim();
    if (!code) { S.discount = 0; S.couponMsg = ""; return render(); }
    api("/api/coupon/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, subtotal: subtotal() || 1 }) }).then(function (r) {
      if (!r.data.ok) { S.discount = 0; S.couponMsg = r.data.error === "min" ? "Order is below the minimum for this code" : "កូដបញ្ចុះតម្លៃមិនត្រឹមត្រូវ"; }
      else { S.discount = subtotal() ? Number(r.data.discount) || 0 : 0; S.couponMsg = "បានប្រើកូដ"; }
      render();
    });
  }

  function pay() {
    var g = S.game, pid = S.userId.trim();
    if (S.busy) return;
    S.err = "";
    if (dealId && dealClosed()) S.err = dealError || "This deal has ended.";
    else if (!S.pack) S.err = "Please choose a package";
    else if (pid.length < 3) S.err = "Please enter your " + idLabel();
    else if (hasZone() && !S.zoneId.trim()) S.err = "Please enter " + zoneLabel();
    else if (hasServer() && !S.server) S.err = "Please select server";
    else if (!S.agreed) S.err = "Please agree to the terms before paying";
    else if (S.pay === "wallet" && !S.logged) S.err = "Please login with Telegram to use the wallet";
    if (S.err) return render();
    S.busy = true; render();
    csrf().then(function (token) {
      return api("/api/checkout/create", { method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify(Object.assign(dealId ? { dealId: dealId, expectedDealPrice: deal.dealPrice } : {}, { gameId: g.id, packId: S.pack.id, qty: S.qty, userId: pid, zoneId: S.zoneId.trim(), server: S.server,
          nickname: S.check ? S.check.nickname : "", coupon: S.discount ? S.coupon.trim().toUpperCase() : "",
          payMethod: S.pay === "wallet" ? "wallet" : "khqr",
          idempotencyKey: (dealId ? "deal-" + dealId + "-price-" + deal.dealPrice + "-" + dealAttempt + "-" : "") + g.id + "-" + S.pack.id + "-" + S.qty + "-" + pid + "-" + S.zoneId.trim() + "-" + S.pay + "-" + Math.floor(Date.now() / 120000) })) });
    }).then(function (r) {
      S.busy = false;
      var d = r.data || {};
      if (!r.ok) {
        if (dealId && String(d.error || "").indexOf("deal_") === 0 && d.message) {
          S.err = d.message;
          if (["deal_unavailable","deal_expired","deal_sold_out","deal_price_changed","deal_not_started"].includes(d.error)) dealError = d.message;
          return render();
        }
        var code = d.error || d.detail || "";
        var why = String(d.detail || d.message || "").replace(/[<>]/g, "").slice(0, 160);
        if (ERR[code]) S.err = ERR[code] + (why && why !== code ? " — " + why : "");
        else if (code === "qr_failed") S.err = "Could not create the payment QR." + (why ? " Reason: " + why : " Please try again or contact support.");
        else S.err = (d.message ? String(d.message) : "Checkout failed. Please try again.") + (code ? " (" + code + (why && why !== code ? ": " + why : "") + (r.status ? " / " + r.status : "") + ")" : (r.status ? " (HTTP " + r.status + ")" : ""));
        return render();
      }
      var p = d.payment || {};
      if (p.method === "wallet" || p.paid === true) { var oid = d.orderId || d.id; if (oid) { rememberAccount(); location.href = "/invoice/" + encodeURIComponent(oid); return; } S.err = "Wallet paid"; return render(); }
      if (!p.qrImage && !p.qrString) { S.err = "Payment is not available right now. Please contact support."; return render(); }
      rememberAccount(); render(); showQr(d);
    });
  }

  function showQr(d) {
    try { clearInterval(S.timer); clearInterval(S.cd); } catch (e) {}

    var p = d.payment, m = document.getElementById("qrModal");
    S.checkoutId = (d.order && d.order.id) || "";
    document.getElementById("qrDesc").textContent = S.pack.name + " \u00b7 ID: " + S.userId + (S.zoneId ? " (" + S.zoneId + ")" : "");
    document.getElementById("qrAmount").textContent = Number((d.order && d.order.total) || total()).toFixed(2);
    document.getElementById("qrRef").textContent = S.checkoutId ? "Order " + S.checkoutId : "";
    var box = document.getElementById("qrBox"), save = document.getElementById("qrSave");
    document.querySelector("#qrModal .kq").hidden = false; document.getElementById("qrScanned").hidden = true; box.style.opacity = ""; box.innerHTML = p.qrImage ? '<img class="qr-img" src="' + E(p.qrImage) + '" alt="KHQR">' : '<pre style="white-space:pre-wrap;word-break:break-all;font-size:11px">' + E(p.qrString) + '</pre>';
    if (p.qrImage && /^(data:image\/|https:\/\/)/.test(p.qrImage)) { save.href = p.qrImage; save.hidden = false; } else save.hidden = true;
    var dl = String(p.deeplink || ""), native = /^abamobilebank:\/\//i.test(dl) ? dl : (p.qrString ? "abamobilebank://ababank.com?type=payway&qrcode=" + encodeURIComponent(p.qrString) : "");
    var href = native || p.openAbaUrl || p.deeplink || p.payUrl || "";
    // Auto-open the ABA app (no button): mobile only, once per checkout. The QR + Download QR stay as fallback.
    if (href) {
      var key = "kq_auto_" + S.checkoutId;
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !/^https?:\/\//i.test(href) && !sessionStorage.getItem(key)) {
        try { sessionStorage.setItem(key, "1"); } catch (e) {}
        setTimeout(function () { try { location.href = href; } catch (e) {} }, 700);
      } else if (/^https?:\/\//i.test(href) && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !sessionStorage.getItem(key)) {
        try { sessionStorage.setItem(key, "1"); } catch (e) {}
        setTimeout(function () { try { location.href = href; } catch (e) {} }, 700);
      }
    }
    var st = document.getElementById("qrStatus"), setSt = function (t, cls) { st.className = "kq-status" + (cls ? " " + cls : ""); st.querySelector("span").textContent = t; };
    setSt("Waiting for payment\u2026");
    var oldCancel = document.getElementById("ldCancelDeal");
    if (oldCancel) oldCancel.remove();
    if (dealId && d.order && d.order.dealId) {
      var cancel = document.createElement("button");
      cancel.type = "button";
      cancel.id = "ldCancelDeal";
      cancel.className = "ld-cancel";
      cancel.textContent = "Cancel reservation";
      var cancelId = d.order.id;
      document.getElementById("qrRef").parentNode.appendChild(cancel);
      cancel.onclick = function () {
        if (!window.confirm("Cancel this reservation? Do not cancel if you have already made the payment.")) return;
        cancel.disabled = true;
        csrf().then(function (token) {
          return api("/api/checkout/" + encodeURIComponent(cancelId) + "/cancel-deal", {
            method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token }, body: "{}"
          });
        }).then(function (r) {
          if (!r.ok) {
            cancel.disabled = false;
            setSt((r.data && r.data.message) || "Could not cancel. Please try again.", "bad");
            return;
          }
          dealAttempt++;
          document.getElementById("closeQr").click();
          location.reload();
        });
      };
    }
    m.hidden = false;
    clearInterval(S.timer); clearInterval(S.cd);
    // optional countdown when the gateway supplies an expiry time
    var exp = Number(p.expiresAt) ? (Number(p.expiresAt) < 1e12 ? Number(p.expiresAt) * 1000 : Number(p.expiresAt)) : (p.expiresAt ? Date.parse(p.expiresAt) : 0);
    var tm = document.getElementById("qrTimer"), left = document.getElementById("qrLeft");
    if (exp && exp > Date.now()) {
      tm.hidden = false; tm.classList.remove("exp");
      var tick = function () {
        var s = Math.max(0, Math.round((exp - Date.now()) / 1000));
        left.textContent = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
        if (!s) { clearInterval(S.cd); tm.classList.add("exp"); setSt("QR expired", "bad"); box.style.opacity = ".25"; }
      };
      tick(); S.cd = setInterval(tick, 1000);
    } else tm.hidden = true;
    S.timer = setInterval(function () {
      if (!S.checkoutId) return;
      api("/api/checkout/" + encodeURIComponent(S.checkoutId) + "/status").then(function (r) {
        var o = r.data && r.data.order;
        // Scanned-but-unpaid state: only when the backend reports it (o.scanned / o.qrScanned / status "scanned").
        if (o && (o.scanned || o.qrScanned || o.status === "scanned")) { document.querySelector("#qrModal .kq").hidden = true; document.getElementById("qrScanned").hidden = false; return; }
        if (!o || !o.status) return;
        document.querySelector("#qrModal .kq").hidden = false; document.getElementById("qrScanned").hidden = true;
        var st = String(o.status).toLowerCase();
        if (st === "pending" || st === "scanned") return;
        if (st === "review") {
          clearInterval(S.timer); clearInterval(S.cd);
          setSt("Payment received. Please contact support about this order.", "bad");
          return;
        }
        if (st === "failed" || st === "cancelled" || st === "canceled" || st === "expired") {
          clearInterval(S.timer); clearInterval(S.cd);
          setSt(st === "expired" ? "QR expired" : "Payment failed", "bad");
          return;
        }
        // paid / processing / delivered / completed / done / success
        clearInterval(S.timer); clearInterval(S.cd);
        setSt("Payment received", "ok");
        setTimeout(function () { location.href = "/invoice/" + encodeURIComponent(S.checkoutId); }, 600);
      });
    }, 4000);
  }
  document.getElementById("qrModal").addEventListener("click", function (e) { if (e.target === this) document.getElementById("closeQr").click(); });
  document.getElementById("closeQr").onclick = function () { clearInterval(S.timer); clearInterval(S.cd); document.getElementById("qrModal").hidden = true; };

  function bind() {
    var $ = function (id) { return document.getElementById(id); };
    $("f-user").oninput = function (e) { S.userId = e.target.value; S.checkOk = false; };
    if ($("f-zone")) $("f-zone").oninput = function (e) { S.zoneId = e.target.value; S.checkOk = false; };
    if ($("f-server")) $("f-server").onchange = function (e) { S.server = e.target.value; S.checkOk = false; };
    $("f-coupon").oninput = function (e) { S.coupon = e.target.value; };
    $("f-agree").onchange = function (e) { S.agreed = e.target.checked; S.err = ""; };
    if ($("btnCheck")) $("btnCheck").onclick = checkId;
    Array.prototype.forEach.call(document.querySelectorAll("[data-sv]"), function (b) {
      b.onclick = function () {
        var x = savedList()[Number(b.getAttribute("data-sv"))]; if (!x) return;
        S.userId = x.u; S.zoneId = x.z || ""; S.server = x.s || ""; S.checkOk = false; S.check = null;
        if (S.game.noIdCheck) return render();
        checkId();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-svx]"), function (b) {
      b.onclick = function () { var l = savedList(); l.splice(Number(b.getAttribute("data-svx")), 1); saveList(l); render(); };
    });
    $("btnCoupon").onclick = applyCoupon;
    $("btnOrder").onclick = pay;
    root.querySelectorAll("[data-pack]").forEach(function (b) { b.onclick = function () {
      var np = S.game.packs.filter(function (p) { return String(p.id) === b.dataset.pack; })[0] || null;
      if (dealId) return;
      if (!S.pack || !np || String(S.pack.id) !== String(np.id)) S.qty = 1;
      S.pack = np; S.discount = 0; S.couponMsg = ""; S.err = ""; render(); }; });
    root.querySelectorAll("[data-qty]").forEach(function (b) { b.onclick = function (ev) {
      ev.stopPropagation();
      var n = Math.max(1, Math.min(maxQty(), S.qty + Number(b.dataset.qty)));
      if (n === S.qty) return;
      S.qty = n; S.err = "";
      if (S.coupon.trim()) applyCoupon(); else { S.discount = 0; render(); }
    }; });
    root.querySelectorAll("[data-pay]").forEach(function (b) { b.onclick = function () { S.pay = b.dataset.pay; S.err = ""; render(); }; });
  }

  var dealAttempt = 0;
  var dealRequest = dealId ? api("/api/limited-deals/" + encodeURIComponent(dealId)) : Promise.resolve(null);
  Promise.all([api("/api/catalog"), api("/api/auth/me"), dealRequest]).then(function (res) {
    var cat = res[0], me = res[1].data || {};
    S.logged = !!(me.ok && me.user); S.balance = (me.wallet && me.wallet.balance) || 0;
    var games = (cat.data && cat.data.games) || [];
    S.game = games.filter(function (g) { return String(g.id) === gameId; })[0] || null;
    if (!S.game) S.err = cat.ok ? "Game not found." : "Cannot load games. Please try again.";
    else {
      document.title = S.game.name + " · PORPOR TOPUP";
      var sv = savedList()[0];
      if (sv && !S.userId) { S.userId = sv.u; S.zoneId = sv.z || ""; S.server = sv.s || ""; }
    }
    if (dealId && S.game) {
      var dr = res[2];
      var dd = dr && dr.ok && dr.data && dr.data.deal;
      S.pack = null;
      if (dd && String(dd.gameId) === String(S.game.id)) {
        deal = dd;
        S.pack = (S.game.packs || []).filter(function (p) { return String(p.id) === String(dd.packId); })[0] || null;
        dealOffset = Number(dr.data.serverTime) - Date.now() || 0;
        dealReservationMinutes = Number(dr.data.reservationMinutes) || 15;
        if (!S.pack) dealError = "This package is not available.";
      } else {
        dealError = (dr && dr.data && dr.data.message) || "This deal is no longer available.";
      }
      S.qty = 1;
    }
    render();
    if (S.game && window.V2Guide) window.V2Guide.init(S.game);
    if (dealId && deal) {
      var wasClosed = dealClosed();
      var monitor = setInterval(function () {
        var t = document.getElementById("ldDealTimer");
        if (t) t.textContent = dealRemaining();
        var closed = dealClosed();
        if (closed && !wasClosed) {
          wasClosed = true;
          // Update payment controls without discarding the customer's form input.
          var btn = document.getElementById("btnOrder");
          if (btn && !S.busy) { btn.disabled = true; btn.textContent = "Deal unavailable"; }
        }
      }, 1000);
      window.addEventListener("pagehide", function (e) { if (!e.persisted) clearInterval(monitor); });
    }
  });
})();
