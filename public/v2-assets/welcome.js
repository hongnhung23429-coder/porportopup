/* v2 entrance pop-up. Content comes from /api/settings -> welcomePopup (editable in Admin > Settings > Pop-up).
   Shown when a visitor enters the site: once per session (default), once per day, or on every page load.
   Editing the content in admin changes `rev`, so visitors who closed the old one see the new one. */
(function () {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var inline = function (t) { return esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); };
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>';
  /* lines starting with "•" or "- " become a checklist; other lines are paragraphs */
  var rich = function (t) {
    var out = "", items = [];
    var flush = function () { if (items.length) { out += '<ul class="vw-list">' + items.join("") + "</ul>"; items = []; } };
    String(t).split("\n").forEach(function (ln) {
      var m = /^\s*(?:\u2022|-|\*)\s+(.*)$/.exec(ln);
      if (m) items.push("<li><i>" + CHECK + "</i><span>" + inline(m[1]) + "</span></li>");
      else if (ln.trim()) { flush(); out += "<p>" + inline(ln) + "</p>"; }
    });
    flush();
    return out;
  };
  var KEY = "pp_welcome";
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; };
  var sstore = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; };

  function due(w) {
    var tag = String(w.rev || 0);
    if (w.frequency === "always") return true;
    if (w.frequency === "day") { var t = Number(store(KEY + "_t")); return store(KEY + "_r") !== tag || !t || Date.now() - t > 864e5; }
    return sstore(KEY + "_r") !== tag;
  }
  function mark(w) {
    var tag = String(w.rev || 0);
    if (w.frequency === "day") { store(KEY + "_r", tag); store(KEY + "_t", String(Date.now())); }
    else sstore(KEY + "_r", tag);
  }
  function show(w) {
    var title = w.titleKm || w.titleEn, body = w.bodyKm || w.bodyEn, btn = w.buttonKm || w.buttonEn;
    if (!title && !body && !w.imageUrl) return;
    var d = document.createElement("dialog"); d.id = "v2-welcome"; d.className = "vw"; d.setAttribute("aria-label", title || "Notice");
    var ext = /^https?:/i.test(w.buttonUrl || "") && w.buttonUrl.indexOf(location.host) < 0;
    d.innerHTML = '<div class="vw-card"><button type="button" class="vw-x" aria-label="Close">&times;</button>' +
      (w.imageUrl ? '<div class="vw-img"><img src="' + esc(w.imageUrl) + '" alt="" loading="eager"></div>' : '<div class="vw-hero" aria-hidden="true"><span>\u2728</span></div>') +
      '<div class="vw-body">' + (title ? '<h2 class="vw-title">' + esc(title) + "</h2>" : "") + (body ? '<div class="vw-text">' + rich(body) + "</div>" : "") +
      '</div><div class="vw-actions">' + (btn && w.buttonUrl ? '<a class="vw-btn" href="' + esc(w.buttonUrl) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + esc(btn) + "</a>" : "") +
      '<button type="button" class="vw-close">' + (btn && w.buttonUrl ? "ពេលក្រោយ" : esc(btn || "យល់ព្រម")) + "</button></div></div>";
    document.body.appendChild(d);
    var done = function () { try { d.close(); } catch (e) {} d.remove(); document.documentElement.classList.remove("vw-lock"); };
    d.querySelector(".vw-x").onclick = done; d.querySelector(".vw-close").onclick = done;
    var a = d.querySelector(".vw-btn"); if (a) a.addEventListener("click", done);
    d.addEventListener("click", function (e) { if (e.target === d) done(); });
    d.addEventListener("cancel", function (e) { e.preventDefault(); done(); });
    document.documentElement.classList.add("vw-lock");
    try { d.showModal(); } catch (e) { d.setAttribute("open", ""); }
    mark(w);
  }
  function start() {
    fetch("/api/settings", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (s) {
      var w = s && s.welcomePopup;
      if (!w || !w.enabled || !due(w)) return;
      setTimeout(function () { if (!document.querySelector("dialog[open]")) show(w); }, 700);
    }).catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
