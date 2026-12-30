/* v2 invoice: /invoice/:orderId or /invoice?code=… ; data from /api/orders/track?q= */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var E = window.V2.esc, M = window.V2.money;
  var code = ((location.pathname.match(/\/invoice\/([^/?#]+)/) || [])[1] || new URLSearchParams(location.search).get("code") || "").trim();
  try { code = decodeURIComponent(code); } catch (e) {}

  var METHOD = { khqr: "ABA KHQR", wallet: "PorPor Wallet", wallet_topup: "ABA KHQR (Wallet top-up)", aba: "ABA", bakong: "Bakong KHQR" };
  var STATUS = { delivered: ["Delivered", "ok"], completed: ["Completed", "ok"], paid: ["Paid", "ok"], processing: ["Processing", "wait"], pending: ["Awaiting payment", "wait"], failed: ["Failed", "bad"], refunded: ["Refunded", "bad"], expired: ["Expired", "bad"], cancelled: ["Cancelled", "bad"] };
  var fmt = function (t) { return t ? new Date(t).toLocaleString("en-GB", { timeZone: "Asia/Phnom_Penh", hour12: true, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", " ·") : "—"; };

  function support() {
    var a = document.querySelector('footer a[href*="t.me/"]:not([data-telegram-channel])');
    return { url: (a && a.href) || "https://t.me/kairozen_support", name: a ? (a.textContent || "").trim() : "" };
  }
  var I = {
    hash: '<svg viewBox="0 0 24 24"><path d="M9 3L7 21M17 3l-2 18M4 8.5h17M3 15.5h17"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    card: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h4"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M12 3l9 5v8l-9 5-9-5V8l9-5zM3 8l9 5 9-5M12 13v8"/></svg>',
    gem: '<svg viewBox="0 0 24 24"><path d="M6 4h12l3 5-9 11L3 9l3-5zM3 9h18M9 4l3 16M15 4l-3 16"/></svg>',
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
    srv: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/><path d="M8 7h.01M8 17h.01"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.4"/></svg>',
    crown: '<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/></svg>',
    dl: '<svg viewBox="0 0 24 24"><path d="M12 3v12m-5-4l5 5 5-5M5 20h14"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5.5 9.5V21h13V9.5M10 21v-6h4v6"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
    tg: '<svg viewBox="0 0 24 24"><path d="M21 4L3 11l5.5 2L10 19l3-4 4.5 3.5L21 4zM8.5 13L17 7.5"/></svg>'
  };
  function show(o) {
    var st = STATUS[String(o.status || "").toLowerCase()] || [String(o.status || "—"), "wait"];
    var qty = Number(o.qty) || 1, total = Number(o.total) || 0, disc = Number(o.discount) || 0, sub = total + disc;
    var ICON = { ok: '<path d="M5 12.5l4.2 4.2L19 7"/>', wait: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', bad: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>' };
    var HEAD = { ok: ["Payment ", "Successful", "Your order has been completed successfully!"], wait: ["Awaiting ", "Payment", "We will update this invoice as soon as payment is confirmed."], bad: ["Payment ", "Not Completed", "Please contact support with your Order ID."] };
    var h = HEAD[st[1]];
    var mk = String(o.method || "").toLowerCase(), isKh = mk === "khqr" || mk === "wallet_topup" || mk === "aba" || mk === "bakong";
    var methodHtml = isKh ? 'ABA KHQR <span class="iv-pm"><img src="/payments/aba-logo.png" alt="ABA"></span>' : E(METHOD[mk] || o.method || "—");
    var sp = support();
    var row = function (ic, k, v, raw, extra) { return v ? '<div class="iv-row"><i>' + I[ic] + "</i><span>" + k + "</span><b>" + (raw ? v : E(v)) + (extra || "") + "</b></div>" : ""; };
    var ids = '<div class="iv-ids"><div>' + I.user + "<span>Player ID</span><b>" + E(o.userId || "—") + "</b></div>" + (o.zoneId || o.server ? "<em></em><div>" + I.srv + "<span>Server ID</span><b>" + E(o.zoneId || o.server) + "</b></div>" : "") + "</div>";
    $("iv-paper").innerHTML =
      '<div class="iv-top"><div class="iv-brand"><img src="/html/img/porpor-logo.webp?v=2" alt=""><div><b>PORPOR<br><span>TOPUP</span></b><small>Game Top-up Store</small></div></div><div class="iv-art" aria-hidden="true"></div></div>' +
      '<div class="iv-hero ' + st[1] + '"><span class="iv-chip">⚡ Fast &amp; Secure</span><div class="iv-ic"><svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">' + ICON[st[1]] + "</svg></div>" +
      "<h2>" + h[0] + "<em>" + h[1] + "</em></h2><p>" + h[2] + "</p></div>" +
      '<div class="iv-card"><div class="iv-sec"><span class="iv-tab">' + I.doc + 'Invoice Details</span><span class="iv-st ' + st[1] + '">' + I.gem.slice(0, 0) + E(st[0]) + "</span></div>" +
      '<div class="iv-rows">' + row("hash", "Order ID", o.id, false, ' <button type="button" class="iv-cp" id="iv-cp" aria-label="Copy Order ID">' + I.copy + "</button>") + row("cal", "Date &amp; Time", fmt(o.createdAt)) + (o.paidAt ? row("cal", "Paid at", fmt(o.paidAt)) : "") + row("card", "Payment Method", methodHtml, true) + "</div>" +
      '<div class="iv-sec"><span class="iv-tab">' + I.box + "Purchased Item</span></div>" +
      '<div class="iv-item"><div class="iv-tile">' + I.gem + '</div><div class="iv-it"><b>' + E(o.gameName || "Top-up") + "</b><span>" + I.gem + E(o.packName || "Top-up") + "</span><span>" + I.box + "Qty: " + qty + '</span></div><strong>' + M(sub) + "</strong></div>" + ids +
      (o.nickname ? '<p class="iv-nick">Account name: <b>' + E(o.nickname) + "</b></p>" : "") + "</div>" +
      '<div class="iv-sum"><div><i>' + I.cart + "</i><span>Subtotal</span><b>" + M(sub) + '</b></div><div><i>' + I.tag + "</i><span>Discount</span><b>" + (disc > 0 ? "−" : "") + M(disc) + '</b></div><div class="tot"><i>' + I.crown + "</i><span>Total Paid</span><strong>" + M(total) + "</strong></div></div>" +
      (o.note ? '<div class="iv-note">' + E(o.note) + "</div>" : "") +
      '<div class="iv-btns"><button type="button" class="pri" id="iv-print">' + I.dl + 'Download Invoice</button><a href="/" id="iv-home">' + I.home + 'Back to Store</a></div>' +
      '<div class="iv-foot"><div>♥ Thank you for shopping at <b>PORPOR TOPUP</b>!</div><div>If you need help, please contact our Telegram Support <a href="' + E(sp.url) + '" target="_blank" rel="noopener">' + I.tg + E(sp.name || "Telegram") + "</a></div></div>";
    $("iv-wrap").hidden = false; $("iv-find").hidden = true; $("iv-msg").hidden = true;
    document.title = "Invoice " + o.id + " · PORPOR TOPUP";
    $("iv-track").href = "/html/v2/orders.html?order=" + encodeURIComponent(o.id);
    $("iv-print").onclick = function () { window.print(); };
    $("iv-cp").onclick = function () {
      var b = this, done = function () { b.classList.add("ok"); setTimeout(function () { b.classList.remove("ok"); }, 1400); };
      try { navigator.clipboard.writeText(o.id).then(done, function () {}); } catch (e) {}
    };
  }
  function fail(t) { $("iv-msg").textContent = t; $("iv-msg").hidden = false; $("iv-find").hidden = false; $("iv-wrap").hidden = true; }

  function load(c) {
    $("iv-msg").hidden = true;
    fetch("/api/orders/track?q=" + encodeURIComponent(c), { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json(); }).then(function (a) {
      var o = Array.isArray(a) ? a[0] : null;
      if (!o) return fail("រកមិនឃើញបញ្ជាទិញ · No order found for “" + c + "”.");
      show(o);
    }).catch(function () { fail("Could not load. Please try again."); });
  }

  $("iv-find").addEventListener("submit", function (e) { e.preventDefault(); var v = $("iv-in").value.trim(); if (!v) return; history.replaceState(null, "", "/invoice/" + encodeURIComponent(v)); load(v); });
  if (code) load(code); else $("iv-find").hidden = false;
})();
