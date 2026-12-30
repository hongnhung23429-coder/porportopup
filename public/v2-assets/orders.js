/* Track your orders — search by Order ID, show status steps, auto-refresh while the order is still moving. */
(function () {
  var V = window.V2 || {};
  var E = V.esc || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var M = V.money || function (n) { return "$" + Number(n || 0).toFixed(2); };
  var res = document.getElementById("trk-result"), inp = document.getElementById("trk-in"), btn = document.getElementById("trk-go");
  var timer = null, tries = 0, current = "";

  function stage(st) {           // -> {step: 0..3, kind: wait|ok|bad, label}
    st = String(st || "").toLowerCase();
    if (/^(delivered|done|completed|success)$/.test(st)) return { step: 3, kind: "ok", label: "Completed" };
    if (/^(failed|error|invalid|cancel(l)?ed|refunded)$/.test(st)) return { step: 2, kind: "bad", label: st === "refunded" ? "Refunded" : "Failed" };
    if (st === "processing") return { step: 2, kind: "wait", label: "Processing" };
    if (/^(paid|queued)$/.test(st)) return { step: 2, kind: "wait", label: st === "queued" ? "Queued" : "Paid" };
    return { step: 1, kind: "wait", label: "Awaiting payment" };
  }
  function msg(html, cls) { res.innerHTML = '<div class="trk-msg ' + (cls || "") + '">' + html + "</div>"; }
  function when(t) {
    if (!t) return "";
    var d = new Date(t); if (isNaN(d)) return "";
    return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function support() {
    var a = document.querySelector('footer a[href*="t.me/"]:not([data-telegram-channel])');
    return (a && a.href) || "https://t.me/kairozen_support";
  }
  function cell(k, v, cls) { return v ? '<div class="' + (cls || "") + '"><span>' + k + "</span><b>" + E(v) + "</b></div>" : ""; }

  function render(o) {
    var s = stage(o.status), bad = s.kind === "bad";
    var steps = [["1", "ទូទាត់"], ["2", "កំពុងដំណើរការ"], ["3", "បានបញ្ចប់"]];
    var lis = steps.map(function (x, i) {
      var n = i + 1, cls = n < s.step ? "done" : n === s.step ? (s.step === 3 ? "done" : "now") : "";
      var icon = cls === "done" ? "✓" : bad && n === s.step ? "!" : x[0];
      return '<li class="' + cls + '"><i>' + icon + "</i>" + x[1] + "</li>";
    }).join("");
    var note = o.note ? '<div class="trk-note">' + E(o.note) + "</div>" : "";
    if (!note && o.needsManual && !bad) note = '<div class="trk-note">ការបញ្ជាទិញរបស់អ្នកកំពុងត្រូវបានត្រួតពិនិត្យដោយក្រុមការងារ។ សូមរង់ចាំបន្តិច ឬទាក់ទងជំនួយ។</div>';
    var player = o.userId ? o.userId + (o.zoneId ? " (" + o.zoneId + ")" : "") : "";
    res.innerHTML = '<div class="trk-card"><div class="trk-head"><div class="trk-game"><b>' + E(o.gameName || "Order") + "</b><span>" + E(o.packName || "") + (o.qty > 1 ? " × " + E(o.qty) : "") + '</span></div><span class="trk-badge ' + s.kind + '">' + s.label + "</span></div>" +
      '<ol class="trk-steps' + (bad ? " fail" : "") + '">' + lis + "</ol>" + note +
      '<div class="trk-grid">' + cell("Order ID", o.id) + cell("Date", when(o.createdAt)) + cell("Player ID", player) + cell("Nickname", o.nickname) + cell("Method", o.method) + cell("Total", M(o.total), "tot") + "</div>" +
      '<div class="trk-act"><a class="pri" href="/invoice/' + encodeURIComponent(o.id) + '">View invoice</a><button type="button" id="trk-copy">Copy Order ID</button><a href="' + E(support()) + '" target="_blank" rel="noopener">Contact support</a></div></div>' +
      (s.kind === "wait" ? '<p class="trk-live">កំពុងធ្វើបច្ចុប្បន្នភាពស្វ័យប្រវត្តិ…</p>' : "");
    var c = document.getElementById("trk-copy");
    if (c) c.onclick = function () {
      var done = function () { c.textContent = "Copied ✓"; setTimeout(function () { c.textContent = "Copy Order ID"; }, 1600); };
      try { navigator.clipboard.writeText(o.id).then(done, function () {}); } catch (e) {}
    };
    return s.kind === "wait";
  }

  function go(v, quiet) {
    v = String(v || "").trim();
    clearTimeout(timer);
    if (!v) { msg("សូមបញ្ចូល Order ID ដើម្បីស្វែងរក។"); return; }
    if (!quiet) { current = v; tries = 0; msg("កំពុងស្វែងរក…"); btn.disabled = true; }
    fetch("/api/orders/track?q=" + encodeURIComponent(v), { credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (a) {
        btn.disabled = false;
        var o = Array.isArray(a) ? a[0] : null;
        if (!o) { msg("រកមិនឃើញ Order “" + E(v) + "” ទេ។<br>សូមពិនិត្យ Order ID ម្តងទៀត។", "err"); return; }
        var moving = render(o);
        if (moving && v === current && ++tries < 18) timer = setTimeout(function () { go(v, true); }, 10000);
      })
      .catch(function () { btn.disabled = false; if (!quiet) msg("មិនអាចទាញទិន្នន័យបានទេ។ សូមព្យាយាមម្តងទៀត។", "err"); });
  }
  document.getElementById("trk-form").onsubmit = function (e) { e.preventDefault(); go(inp.value); };

  /* My order history — only orders made in this browser or on this Telegram login */
  var mine = document.getElementById("trk-mine");
  function loadMine() {
    if (!mine) return;
    fetch("/api/orders/mine", { credentials: "same-origin", cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      var l = (j && j.orders) || [];
      if (!l.length) { mine.innerHTML = '<p class="trk-mine-empty">' + (j && j.loggedIn ? "មិនទាន់មាន Order ទេ។" : "ចូល Telegram ដើម្បីមើល Order ទាំងអស់របស់អ្នកពីគ្រប់ឧបករណ៍។") + "</p>"; return; }
      mine.innerHTML = '<h3 class="trk-mine-h">ប្រវត្តិ Order របស់ខ្ញុំ <small>MY ORDERS</small></h3>' + l.map(function (o) {
        var s = stage(o.status);
        return '<button type="button" class="trk-mi" data-id="' + E(o.id) + '"><span class="g"><b>' + E(o.gameName || "Order") + "</b><small>" + E(o.packName || "") + (o.qty > 1 ? " × " + E(o.qty) : "") + " · " + E(when(o.createdAt)) + '</small></span><span class="r"><b>' + E(M(o.total)) + '</b><i class="' + s.kind + '">' + E(s.label) + "</i></span></button>";
      }).join("");
    }).catch(function () {});
  }
  if (mine) mine.addEventListener("click", function (e) {
    var b = e.target.closest(".trk-mi"); if (!b) return;
    var id = b.getAttribute("data-id"); inp.value = id; go(id);
    try { res.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (x) {}
  });
  loadMine();
  var pre = new URLSearchParams(location.search).get("order");
  if (pre) { inp.value = pre; go(pre); }
})();
