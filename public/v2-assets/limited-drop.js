(function () {
  "use strict";
  var section = document.getElementById("limited-drop");
  if (!section || !window.V2) return;
  var E = window.V2.esc, M = window.V2.money;
  var grid = document.getElementById("limitedDropGrid");
  var dots = document.getElementById("limitedDropDots");
  var deals = [], offset = 0, signature = "", loading = false;

  function now() { return Date.now() + offset; }
  function available(d) {
    var t = now();
    return d.left > 0 && t >= Date.parse(d.startsAt) && t < Date.parse(d.endsAt);
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function parts(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
  }
  var timerIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>';

  function card(d) {
    var claimed = Math.min(100, Math.max(0, Math.round((d.sold + d.reserved) * 100 / d.stockLimit)));
    var save = d.originalPrice > d.dealPrice ? Math.round((1 - d.dealPrice / d.originalPrice) * 100) : 0;
    var url = "/game/" + encodeURIComponent(d.gameId) + "?deal=" + encodeURIComponent(d.id);
    var fallback = E(String(d.gameName || "P").trim().charAt(0).toUpperCase());
    var labels = ["Days", "Hours", "Minutes", "Seconds"];
    return '<article class="ld-card" data-ld="' + E(d.id) + '">' +
      '<div class="ld-card-head"><span>Deal ends in</span><div class="ld-time" role="timer" aria-label="Deal ends in">' +
      labels.map(function (l) { return '<div><b>--</b><small>' + l + '</small></div>'; }).join("") +
      '</div></div><div class="ld-body">' +
      '<div class="ld-product"><div class="ld-image"><span>' + fallback + '</span>' +
      (d.image ? '<img src="' + E(d.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : "") +
      '</div><div class="ld-info"><span class="ld-game" title="' + E(d.gameName) + '">' + E(d.gameName) + '</span><h3 title="' + E(d.title) + '">' + E(d.title) + '</h3>' +
      '<p title="' + E(d.subtitle || d.packName) + '">' + E(d.subtitle || d.packName) + '</p>' +
      '<div class="ld-price"><strong>' + M(d.dealPrice) + '</strong>' +
      (d.originalPrice > d.dealPrice ? '<del>' + M(d.originalPrice) + '</del>' : "") +
      (save > 0 ? '<em>-' + save + '%</em>' : "") + '</div></div></div>' +
      '<div class="ld-stock"><span>Left <b>' + d.left + '</b></span><span>Sold <b>' + d.sold + '</b></span></div>' +
      '<div class="ld-reserved">' + (d.reserved > 0 ? d.reserved + (d.reserved === 1 ? " slot reserved" : " slots reserved") : (d.perCustomerLimit > 0 ? "Max " + d.perCustomerLimit + " per customer" : "Limited-time offer")) + '</div>' +
      '<div class="ld-progress" role="progressbar" aria-label="Deal stock claimed" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + claimed + '"><i style="width:' + claimed + '%"></i></div>' +
      '<div class="ld-limit"><span>Limit ' + d.stockLimit + '</span><span>' + claimed + '% claimed</span></div>' +
      '<a class="ld-grab" href="' + E(url) + '">Grab deal now</a>' +
      '</div></article>';
  }

  function drawDots() {
    var active = 0, min = Infinity;
    Array.prototype.forEach.call(grid.children, function (el, i) {
      var distance = Math.abs(el.offsetLeft - grid.offsetLeft - grid.scrollLeft);
      if (distance < min) { min = distance; active = i; }
    });
    Array.prototype.forEach.call(dots.children, function (b, i) {
      b.classList.toggle("on", i === active);
      b.setAttribute("aria-current", i === active ? "true" : "false");
    });
  }

  function render() {
    var visible = deals.filter(available);
    section.hidden = !visible.length;
    var sig = JSON.stringify(visible);
    if (sig !== signature) {
      var scroll = grid.scrollLeft;
      signature = sig;
      grid.innerHTML = visible.map(card).join("");
      grid.scrollLeft = scroll;
      grid.querySelectorAll(".ld-image img").forEach(function (img) {
        img.onerror = function () { img.remove(); };
        if (img.complete && !img.naturalWidth && img.currentSrc) img.remove();
      });
      dots.innerHTML = visible.length > 1 ? visible.map(function (d, i) {
        return '<button type="button" aria-label="Show deal ' + (i + 1) + '"></button>';
      }).join("") : "";
      Array.prototype.forEach.call(dots.children, function (b, i) {
        b.onclick = function () {
          var el = grid.children[i];
          if (el) grid.scrollTo({ left: el.offsetLeft - grid.offsetLeft, behavior: "smooth" });
        };
      });
      drawDots();
    }
    tickCards();
  }

  function tickCards() {
    grid.querySelectorAll("[data-ld]").forEach(function (el) {
      var d = deals.filter(function (x) { return String(x.id) === el.dataset.ld; })[0];
      if (!d) return;
      var p = parts(Date.parse(d.endsAt) - now());
      el.querySelectorAll(".ld-time b").forEach(function (b, i) { b.textContent = pad(p[i]); });
    });
  }

  function load() {
    if (loading) return;
    loading = true;
    fetch("/api/limited-deals", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("unavailable"); return r.json(); })
      .then(function (data) {
        offset = Number.isFinite(data.serverTime) ? data.serverTime - Date.now() : 0;
        var c = data.config || {};
        document.getElementById("limitedDropTitle").textContent = c.titleKm || c.title || "Limited Drop";
        var sub = document.getElementById("limitedDropSubtitle");
        var kicker = document.getElementById("limitedDropKicker");
        if (kicker) kicker.textContent = c.titleKm && c.title ? c.title : "PORPOR · Limited time";
        sub.textContent = c.subtitle || "";
        sub.hidden = !c.subtitle;
        deals = c.enabled && Array.isArray(data.deals) ? data.deals : [];
        render();
      })
      .catch(function () {
        deals = [];
        render();
      })
      .finally(function () { loading = false; });
  }

  grid.addEventListener("scroll", drawDots, { passive: true });
  grid.addEventListener("click", function (ev) {
    var a = ev.target.closest(".ld-grab");
    if (!a) return;
    var cardEl = a.closest("[data-ld]");
    var d = deals.filter(function (x) { return cardEl && String(x.id) === cardEl.dataset.ld; })[0];
    if (!d || !available(d)) { ev.preventDefault(); render(); }
  });
  setInterval(function () {
    if (deals.some(function (d) { return !available(d); })) {
      deals = deals.filter(available);
      render();
      load();
    } else tickCards();
  }, 1000);
  setInterval(function () { if (!document.hidden) load(); }, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) load(); });
  load();
})();
