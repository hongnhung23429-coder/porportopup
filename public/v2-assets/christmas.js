/* PORPOR Christmas: snowfall canvas, Santa hat, garland, footer snow, snow toggle. Loaded by the loader at the end of v2.js. */
(function () {
  "use strict";
  var root = document.documentElement, body = document.body;
  if (!body || window.__xmas) return;
  window.__xmas = true;
  var KEY = "xmas_snow";
  var load = function () { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } };
  var save = function (v) { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {} };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var link = document.createElement("link");
  link.rel = "stylesheet"; link.href = "/v2-assets/christmas.css?v=20261225a";
  document.head.appendChild(link);
  body.classList.add("xm");

  // Santa hat on the header logo mark
  var logo = document.querySelector("header .logo");
  if (logo) {
    var hat = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    hat.setAttribute("class", "xm-hat"); hat.setAttribute("viewBox", "0 0 32 30"); hat.setAttribute("aria-hidden", "true");
    hat.innerHTML = '<path d="M5 24 Q4 8 18 5 Q22 4 24 8 Q28 16 28 24Z" fill="#e11d48"/><path d="M5 24 Q4 8 18 5" fill="none" stroke="#fb3b64" stroke-width="2" stroke-linecap="round" opacity=".6"/><rect x="3" y="21" width="27" height="7" rx="3.5" fill="#fff"/><circle cx="24.5" cy="6.5" r="4" fill="#fff"/>';
    logo.appendChild(hat);
    // Put the hat on the character's head (head sits right of centre, near the top of the logo image).
    var mark = logo.querySelector(".mark");
    var place = function () {
      if (!mark || !mark.offsetWidth) return;
      var w = Math.round(mark.offsetWidth * 0.46), h = Math.round(w * 0.94);
      hat.style.cssText = "width:" + w + "px;height:" + h + "px;left:" + Math.round(mark.offsetLeft + mark.offsetWidth * 0.60 - w / 2) + "px;top:" + Math.round(mark.offsetTop + mark.offsetHeight * 0.20 - h * 0.92) + "px";
    };
    place(); if (mark) { mark.addEventListener("load", place); } addEventListener("resize", place); addEventListener("load", place);
  }
  // Festive bar (countdown) right under the sticky header, in normal flow; garland hangs from its bottom edge
  var header = document.querySelector("header");
  var H7 = 252e5, now0 = Date.now(), Y = new Date(now0 + H7).getUTCFullYear();
  if (now0 >= Date.UTC(Y, 11, 26) - H7) Y++;           // forced preview after the season: count to next year
  var XMAS = Date.UTC(Y, 11, 25) - H7, END = Date.UTC(Y, 11, 26) - H7;   // Cambodia midnight
  var bar = document.createElement("div"); bar.className = "xm-bar"; bar.setAttribute("role", "timer");
  var cols = ["#ef4444", "#facc15", "#38bdf8", "#22c55e", "#f472b6"], bulbs = "";
  for (var i = 0; i < 16; i++) bulbs += '<i' + (i % 4 === 2 ? ' class="b"' : "") + ' style="--c:' + cols[i % cols.length] + ";--d:" + ((i * 0.37) % 2.4).toFixed(2) + 's"></i>';
  bar.innerHTML = '<div class="xm-in"><svg class="xm-tree" viewBox="0 0 32 38" aria-hidden="true"><path d="M16 3l8 10h-4l7 9h-6l7 9H4l7-9H5l7-9H8z" fill="#16a34a"/><path d="M16 3l8 10h-4l7 9h-6l7 9H16z" fill="#15803d"/><rect x="14" y="31" width="4" height="5" rx="1" fill="#92400e"/><path d="M16 0l1.3 2.6 2.9.4-2.1 2 .5 2.9L16 6.5l-2.6 1.4.5-2.9-2.1-2 2.9-.4z" fill="#fde047"/><circle cx="12" cy="17" r="1.4" fill="#ef4444" class="xm-l"/><circle cx="19" cy="22" r="1.4" fill="#38bdf8" class="xm-l"/><circle cx="11" cy="27" r="1.4" fill="#fde047" class="xm-l"/><circle cx="21" cy="29" r="1.4" fill="#f472b6" class="xm-l"/></svg>' +
    '<span class="xm-star" aria-hidden="true"></span><b class="xm-ttl">Merry Christmas</b><span class="xm-star" aria-hidden="true"></span><div class="xm-cd" aria-live="off"></div></div><div class="xm-garland" aria-hidden="true"></div>';
  if (header && header.parentNode) header.parentNode.insertBefore(bar, header.nextSibling);
  var gl = bar.querySelector(".xm-garland");
  function drawGarland() {
    var W = bar.clientWidth || innerWidth, n = Math.max(4, Math.round(W / 120)), seg = W / n, sag = 13, d = "M0 2", h = "";
    for (var a = 0; a < n; a++) {
      var x0 = a * seg; d += " Q" + (x0 + seg / 2).toFixed(1) + " " + (2 + 2 * sag) + " " + (x0 + seg).toFixed(1) + " 2";
      [0.22, 0.5, 0.78].forEach(function (t, k) {
        var x = x0 + seg * t, y = 2 + 4 * sag * t * (1 - t), bau = k === 1 && a % 2 === 0, c = cols[(a * 3 + k) % cols.length];
        h += '<i class="' + (bau ? "b" : "") + '" style="left:' + x.toFixed(1) + "px;top:" + (y - (bau ? 1 : 0)).toFixed(1) + "px;--c:" + c + ";--d:" + (((a * 3 + k) * 0.37) % 2.4).toFixed(2) + 's"></i>';
      });
    }
    gl.innerHTML = '<svg width="' + W + '" height="34" viewBox="0 0 ' + W + ' 34" aria-hidden="true"><path d="' + d + '" fill="none" stroke="#14532d" stroke-width="3.2" stroke-linecap="round"/><path d="' + d + '" fill="none" stroke="#4ade80" stroke-width="1.2" stroke-dasharray="1.5 4" stroke-linecap="round"/></svg>' + h;
  }
  drawGarland(); addEventListener("resize", drawGarland);
  var cd = bar.querySelector(".xm-cd"), ttl = bar.querySelector(".xm-ttl");
  function two(n) { return n < 10 ? "0" + n : "" + n; }
  var timer = 0;
  function cdTick() {
    var t = Date.now();
    if (t >= END && !forced) { destroy(); return; }
    var d = XMAS - t;
    if (d <= 0) { cd.innerHTML = '<span class="xm-done">Today is Christmas!</span>'; ttl.textContent = "Merry Christmas"; return; }
    var s = Math.floor(d / 1000), dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
    cd.innerHTML = [[dd, "Days"], [hh, "Hours"], [mm, "Min"], [ss, "Sec"]].map(function (x) { return '<span class="xm-u"><b>' + two(x[0]) + "</b><small>" + x[1] + "</small></span>"; }).join("");
  }
  var forced = /[?&]xmas=1/.test(location.search);   // only an explicit ?xmas=1 preview survives the end date
  function destroy() {
    clearInterval(timer); cancelAnimationFrame(raf);
    [bar, cv, tg, link].forEach(function (e) { if (e && e.parentNode) e.parentNode.removeChild(e); });
    [".xm-hat", ".xm-hill", ".xm-scene", ".xm-side", ".xm-shoot", ".xm-toast", ".xm-gift", ".xm-santa", ".xm-tog", ".xm-hang", "#xmas-style"].forEach(function (q) {
      Array.prototype.forEach.call(document.querySelectorAll(q), function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
    });
    body.classList.remove("xm"); window.__xmas = false;
    try { localStorage.removeItem("xmas_force"); localStorage.removeItem("xmas_snow"); localStorage.removeItem("xmas_sound"); localStorage.removeItem("xmas_greet"); } catch (e) {}
  }
  var cv0 = 0;
  // Snow drift on top of the footer
  var foot = document.querySelector("footer.foot");
  if (foot) { var h = document.createElement("div"); h.className = "xm-hill"; h.setAttribute("aria-hidden", "true"); foot.appendChild(h);
    var sc = document.createElement("div"); sc.className = "xm-scene"; sc.setAttribute("aria-hidden", "true");
    var tree = function (x, k, sz) { return '<g transform="translate(' + x + ' ' + (60 - sz) + ') scale(' + k + ')"><path d="M20 0l12 16h-6l10 13h-8l11 15H1l11-15H4l10-13H8z" fill="#15803d"/><path d="M20 0l12 16h-6l10 13h-8l11 15H20z" fill="#166534"/><rect x="17" y="43" width="6" height="8" fill="#78350f"/><circle cx="14" cy="22" r="2" fill="#ef4444"/><circle cx="26" cy="30" r="2" fill="#fde047"/><circle cx="13" cy="37" r="2" fill="#38bdf8"/><path d="M20-4l1.5 3 3.3.5-2.4 2.3.6 3.3L20 3.5 17 5.1l.6-3.3-2.4-2.3 3.3-.5z" fill="#fde047"/></g>'; };
    var gift = function (x, w, c1, c2) { return '<g transform="translate(' + x + ' 0)"><rect x="0" y="' + (60 - w) + '" width="' + w + '" height="' + w + '" rx="3" fill="' + c1 + '"/><rect x="' + (w / 2 - 2) + '" y="' + (60 - w) + '" width="4" height="' + w + '" fill="' + c2 + '"/><rect x="0" y="' + (60 - w / 2 - 2) + '" width="' + w + '" height="4" fill="' + c2 + '"/><path d="M' + (w / 2) + " " + (60 - w) + " q-9 -9 -10 -2 q4 4 10 2 q6 2 10 -2 q-1 -7 -10 2z" + '" fill="' + c2 + '"/></g>'; };
    sc.innerHTML = '<svg viewBox="0 0 150 60" preserveAspectRatio="xMinYMax meet">' + tree(2, 1, 52) + gift(46, 18, "#dc2626", "#fde047") + tree(70, 0.75, 38) + gift(112, 22, "#2563eb", "#f8fafc") + gift(130, 14, "#9333ea", "#fde047") + "</svg>";
    foot.appendChild(sc);
    var sl = document.createElement("div"); sl.className = "xm-scene l"; sl.setAttribute("aria-hidden", "true");
    sl.innerHTML = '<svg viewBox="0 0 150 60" preserveAspectRatio="xMinYMax meet">' + tree(4, 0.8, 41) + tree(44, 1.1, 56) + gift(92, 16, "#f59e0b", "#dc2626") + tree(112, 0.7, 36) + "</svg>";
    foot.appendChild(sl); }

  // Snowfall (one canvas; paused when hidden, off when reduced-motion or toggled off)
  var cv = document.createElement("canvas"); cv.className = "xm-snow"; cv.setAttribute("aria-hidden", "true");
  var ctx = cv.getContext && cv.getContext("2d"), flakes = [], raf = 0, W = 0, H = 0, on = load() && !reduce;
  // Pre-rendered flake sprites: crystal (6 arms with side branches), soft round (glow) and tiny dot. Drawn once, blitted every frame.
  var sprites = [];
  function sprite(kind, px) {
    var c = document.createElement("canvas"), n = Math.ceil(px * 2 + 8); c.width = c.height = n;
    var g = c.getContext("2d"), m = n / 2;
    if (kind === 0) {                                   // crystal
      g.translate(m, m); g.lineCap = "round"; g.strokeStyle = "#fff"; g.shadowColor = "rgba(190,225,255,.95)"; g.shadowBlur = px * 0.5;
      g.lineWidth = Math.max(1, px * 0.13);
      for (var k = 0; k < 6; k++) {
        g.save(); g.rotate(k * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -px);
        g.moveTo(0, -px * 0.45); g.lineTo(px * 0.28, -px * 0.7); g.moveTo(0, -px * 0.45); g.lineTo(-px * 0.28, -px * 0.7);
        g.moveTo(0, -px * 0.72); g.lineTo(px * 0.16, -px * 0.88); g.moveTo(0, -px * 0.72); g.lineTo(-px * 0.16, -px * 0.88);
        g.stroke(); g.restore();
      }
      g.beginPath(); g.arc(0, 0, px * 0.12, 0, 6.3); g.fillStyle = "#fff"; g.fill();
    } else if (kind === 1) {                            // soft round, slightly blue-white
      var r = g.createRadialGradient(m, m, 0, m, m, px);
      r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.45, "rgba(235,245,255,.85)"); r.addColorStop(1, "rgba(220,238,255,0)");
      g.fillStyle = r; g.beginPath(); g.arc(m, m, px, 0, 6.3); g.fill();
    } else {                                            // bokeh (big blurred, near the camera)
      var q = g.createRadialGradient(m, m, px * 0.2, m, m, px);
      q.addColorStop(0, "rgba(255,255,255,.55)"); q.addColorStop(0.8, "rgba(230,242,255,.3)"); q.addColorStop(1, "rgba(220,238,255,0)");
      g.fillStyle = q; g.beginPath(); g.arc(m, m, px, 0, 6.3); g.fill();
    }
    return c;
  }
  function buildSprites() {
    sprites = [sprite(0, 11), sprite(1, 6), sprite(2, 15)];
  }
  var wind = 0, windT = 0, tPrev = 0, clockS = 0;
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr;
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!sprites.length) buildSprites();
    var n = Math.min(W < 600 ? 40 : 90, Math.round(W / 15));
    while (flakes.length < n) flakes.push(mk(true));
    flakes.length = n;
  }
  // Three depth layers: far (small, slow, faint) / mid / near (big, fast, soft). Each flake has its own sway, spin and twinkle.
  function mk(any) {
    var z = Math.random(), L = z < 0.5 ? 0 : z < 0.85 ? 1 : 2;           // 0 far, 1 mid, 2 near
    var size = L === 0 ? 3 + Math.random() * 3 : L === 1 ? 6 + Math.random() * 5 : 11 + Math.random() * 8;
    var kind = L === 2 ? 2 : (Math.random() < 0.38 ? 0 : 1);
    if (L === 0 && kind === 0) kind = 1;
    if (kind === 0) size = 8 + Math.random() * 6;
    return { x: Math.random() * (W + 80) - 40, y: any ? Math.random() * H : -size - Math.random() * 40, z: L, sz: size, kind: kind,
      v: L === 0 ? 0.25 + Math.random() * 0.3 : L === 1 ? 0.6 + Math.random() * 0.6 : 1.2 + Math.random() * 0.9,
      sw: 0.6 + Math.random() * 1.4, sp: Math.random() * 6.28, sf: 0.6 + Math.random() * 1.2,
      rot: Math.random() * 6.28, rv: (Math.random() - 0.5) * (kind === 0 ? 1.6 : 0.4),
      a: L === 0 ? 0.35 + Math.random() * 0.25 : L === 1 ? 0.6 + Math.random() * 0.3 : 0.5 + Math.random() * 0.3,
      tw: Math.random() * 6.28 };
  }
  function tick(ts) {
    var dt = tPrev ? Math.min(0.05, (ts - tPrev) / 1000) : 0.016; tPrev = ts; clockS += dt;
    // Gentle wind that drifts and gusts now and then
    windT += dt; wind += (Math.sin(windT * 0.35) * 0.6 + Math.sin(windT * 0.9 + 1.3) * 0.35 - wind) * Math.min(1, dt * 0.8);
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], k = dt * 60, dz = f.z === 0 ? 0.5 : f.z === 1 ? 1 : 1.7;
      f.sp += dt * f.sf; f.rot += f.rv * dt; f.y += f.v * k;
      f.x += (Math.sin(f.sp) * f.sw * 0.35 + wind * dz * 0.9) * k;
      if (f.y > H + f.sz * 2 || f.x < -60 || f.x > W + 60) { var nf = mk(false); if (f.x < -60) nf.x = W + 20; else if (f.x > W + 60) nf.x = -20; flakes[i] = f = nf; }
      var fade = Math.min(1, f.y / 60 + 0.2), tw = f.kind === 0 ? 0.8 + 0.2 * Math.sin(clockS * 2.4 + f.tw) : 1;
      ctx.globalAlpha = f.a * fade * tw;
      var d = f.sz * 2, img = sprites[f.kind];
      if (f.kind === 0) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(img, -d / 2, -d / 2, d, d); ctx.restore(); }
      else ctx.drawImage(img, f.x - d / 2, f.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  }
  function run(v) {
    cancelAnimationFrame(raf); raf = 0;
    if (ctx) ctx.clearRect(0, 0, W, H);
    tPrev = 0; if (v && ctx && !document.hidden) raf = requestAnimationFrame(tick);
  }
  if (ctx) {
    body.appendChild(cv); size(); run(on);
    addEventListener("resize", size);
    document.addEventListener("visibilitychange", function () { run(on); });
  }
  // Toggle button
  var t = document.createElement("button"); t.type = "button"; t.className = "xm-tog"; t.setAttribute("aria-label", "Snow on or off");
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 2 3-2M9 20l3-2 3 2"/></svg>';
  t.setAttribute("aria-pressed", String(on));
  t.addEventListener("click", function () { on = !on; save(on); t.setAttribute("aria-pressed", String(on)); run(on); });
  /* snow toggle button removed on request (kept in code, not shown) */
  var tg = t;
  cdTick(); timer = setInterval(cdTick, 1000);


  // ---- Extra touches: hanging ornaments on the bar + a once-a-day greeting toast ----
  ["l", "r"].forEach(function (side) {
    var o = document.createElement("i"); o.className = "xm-hang " + side; o.setAttribute("aria-hidden", "true"); bar.appendChild(o);
  });
  var today = new Date(Date.now() + 252e5).toISOString().slice(0, 10), seen = "";
  try { seen = localStorage.getItem("xmas_greet") || ""; } catch (e) {}
  if (seen !== today) {
    var tt = document.createElement("div"); tt.className = "xm-toast"; tt.setAttribute("role", "status");
    tt.innerHTML = '<svg viewBox="0 0 32 38" aria-hidden="true"><path d="M16 3l8 10h-4l7 9h-6l7 9H4l7-9H5l7-9H8z" fill="#16a34a"/><rect x="14" y="31" width="4" height="5" rx="1" fill="#92400e"/><circle cx="16" cy="3" r="2.6" fill="#fde047"/></svg><div><b>រីករាយបុណ្យណូអែល</b><span>Merry Christmas from PORPOR TOPUP</span></div>';
    var hideT = function () { tt.classList.remove("show"); setTimeout(function () { if (tt.parentNode) tt.parentNode.removeChild(tt); }, 400); };
    tt.addEventListener("click", hideT);
    setTimeout(function () { body.appendChild(tt); requestAnimationFrame(function () { tt.classList.add("show"); }); try { localStorage.setItem("xmas_greet", today); } catch (e) {} setTimeout(hideT, 7000); }, 1500);
  }


  // ---- More design: side light strands (wide screens), shooting star ----
  ["l", "r"].forEach(function (side) {
    var st = document.createElement("div"); st.className = "xm-side " + side; st.setAttribute("aria-hidden", "true");
    var h = "";
    for (var i = 0; i < 22; i++) h += '<i style="--c:' + cols[(i + (side === "r" ? 2 : 0)) % cols.length] + ";--d:" + ((i * 0.31) % 2.4).toFixed(2) + 's"></i>';
    st.innerHTML = h; body.appendChild(st);
  });
  var ss = document.createElement("div"); ss.className = "xm-shoot"; ss.setAttribute("aria-hidden", "true"); body.appendChild(ss);

  // ---- Santa sleigh flying across (deer legs gallop) + optional synthesized sleigh-bell sound ----
  if (!reduce) {
    var legs = [[14, 46, -6, 16, "a"], [20, 46, -2, 16, "b"], [40, 46, 4, 16, "a"], [52, 46, 8, 14, "b"]];
    // Reindeer: shaded body, white chest tuft, branched antlers, eye highlight, red harness + gold bell, hooves (legs gallop).
    var deer = function (tx, ty, nose, dl) {
      var lg = legs.map(function (l) {
        var d = "M" + l[0] + " " + l[1] + "l" + l[2] + " " + l[3];
        return '<path class="xm-lg ' + l[4] + '" style="animation-delay:' + dl + 's" d="' + d + '" stroke="#6f3517" stroke-width="3.6" stroke-linecap="round" fill="none"/>' +
          '<path class="xm-lg ' + l[4] + '" style="animation-delay:' + dl + 's" d="' + d + '" stroke="#2b1a10" stroke-width="4" fill="none" stroke-dasharray="0 11 8"/>';
      }).join("");
      return '<g transform="translate(' + (tx + 40) + " " + (ty + 40) + ')"><g class="xm-dg" style="animation-delay:' + dl + 's">' + lg +
        '<circle cx="2" cy="31" r="4.2" fill="#fff"/>' +
        '<path d="M3 36Q2 26 14 24H40Q52 24 52 34Q52 46 40 46H14Q4 46 3 36Z" fill="url(#xmDr)"/>' +
        '<path d="M10 44Q26 49 44 44Q40 48 26 48Q14 48 10 44Z" fill="#f1d5ad"/>' +
        '<path d="M44 28Q54 22 58 12L68 16Q62 30 52 38Z" fill="url(#xmDr)"/>' +
        '<path d="M50 34Q56 28 58 22Q60 32 54 40Z" fill="#f6e7cf"/>' +
        '<path d="M44 26Q40 38 36 46" stroke="#dc2626" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M52 30Q56 36 54 40" stroke="#dc2626" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<circle cx="53" cy="39" r="2.6" fill="#fbbf24" stroke="#b45309" stroke-width=".8"/><circle cx="52.3" cy="38.3" r=".8" fill="#fff"/>' +
        '<path d="M64 6Q62-4 56-8M62 0Q57-2 55-6M66 6Q70-4 76-6M70-1Q74-2 76-8" stroke="#e8d3a9" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M58 10Q66 4 74 10Q78 14 74 20Q70 24 64 22Q58 20 58 10Z" fill="url(#xmDr)"/>' +
        '<path d="M62 8Q56 2 54 8Q58 12 62 11Z" fill="#8c4a20"/>' +
        '<ellipse cx="74" cy="17" rx="5" ry="4" fill="#c98a56"/>' +
        '<circle cx="68" cy="12" r="1.9" fill="#111"/><circle cx="68.6" cy="11.4" r=".6" fill="#fff"/>' +
        (nose ? '<circle cx="78" cy="16" r="3.6" fill="#ef4444" class="xm-nose"/><circle cx="77" cy="15" r="1" fill="#fecaca"/>' : '<circle cx="78" cy="16" r="2.4" fill="#2b1a10"/>') +
        "</g></g>";
    };
    // Sleigh + Santa (faces right): fur-trimmed coat, belt, beard, rosy cheeks, waving mitten on the reins, sack of gifts.
    var sleigh = '<g class="xm-sw"><g transform="translate(14 58)">' +
      '<path d="M-4 58Q-10 62-2 64H118Q140 64 144 46" fill="none" stroke="#fbbf24" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M24 46V58M64 46V58M104 46V58" stroke="#fbbf24" stroke-width="3"/>' +
      '<path d="M6 36Q-2 10 20 2Q40 6 38 36Z" fill="#a16207"/><path d="M14 6Q20 0 28 6" stroke="#fde68a" stroke-width="2" fill="none"/>' +
      '<rect x="10" y="-9" width="11" height="10" rx="1.5" fill="#2563eb"/><rect x="14.5" y="-9" width="2" height="10" fill="#fde047"/>' +
      '<rect x="23" y="-13" width="10" height="10" rx="1.5" fill="#16a34a"/><rect x="27" y="-13" width="2" height="10" fill="#fde047"/>' +
      '<path d="M0 14Q2 44 20 46H112Q132 46 136 24Q118 32 96 30H24Q6 26 0 14Z" fill="url(#xmSl)"/>' +
      '<path d="M0 14Q-6 6 2 0" stroke="#fbbf24" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
      '<path d="M4 20Q6 40 20 42H112" stroke="#fde68a" stroke-width="2" fill="none"/>' +
      '<path d="M54 34Q52 10 76 6Q100 10 98 34Z" fill="#dc2626"/><path d="M75 8V34" stroke="#fff" stroke-width="5"/>' +
      '<path d="M54 33H98" stroke="#fff" stroke-width="4"/>' +
      '<rect x="54" y="21" width="44" height="5" fill="#1f2937"/><rect x="70" y="19.5" width="10" height="8" rx="1.5" fill="#fbbf24"/><rect x="73" y="22" width="4" height="3" fill="#1f2937"/>' +
      '<g class="xm-arm"><path d="M92 14Q108 12 118 22" stroke="#b91c1c" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M92 13Q108 11 118 20" stroke="#ef4444" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="120" cy="23" r="5" fill="#fff"/><circle cx="121.5" cy="21.5" r="1.4" fill="#e5e7eb"/></g>' +
      '<g class="xm-lan"><path d="M139 22V32" stroke="#92400e" stroke-width="1.6"/><rect x="135.5" y="32" width="7" height="9" rx="2" fill="#fde047" stroke="#b45309" stroke-width="1"/><circle cx="139" cy="36.5" r="9" fill="#fde047" opacity=".25"/></g>' +
      '<circle cx="76" cy="-5" r="11" fill="#fcd9b6"/><circle cx="69" cy="-1" r="2.6" fill="#fb7185" opacity=".55"/><circle cx="83" cy="-1" r="2.6" fill="#fb7185" opacity=".55"/>' +
      '<path d="M66 -2Q76 20 86 -2Q88 8 80 12Q76 14 72 12Q64 8 66 -2Z" fill="#fff"/>' +
      '<path d="M69 0Q76 5 83 0Q80 4 76 4Q72 4 69 0Z" fill="#f3f4f6"/>' +
      '<circle cx="72" cy="-7" r="1.4" fill="#111"/><circle cx="80" cy="-7" r="1.4" fill="#111"/><circle cx="76" cy="-3" r="2" fill="#f2a58e"/>' +
      '<path d="M88 -10Q84 -30 64 -22Q56 -18 60 -4Q72 -16 88 -10Z" fill="#dc2626"/>' +
      '<g class="xm-tail"><path d="M64 -22Q46 -20 48 -4" stroke="#dc2626" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M62 -24Q46 -24 46 -10" stroke="#f87171" stroke-width="2" stroke-linecap="round" fill="none" opacity=".7"/>' +
      '<circle cx="47" cy="-2" r="5.5" fill="#fff"/></g><rect x="61" y="-13" width="28" height="6" rx="3" fill="#fff"/>' +
      '<g class="xm-scarf"><path d="M66 6Q52 10 44 4Q40 2 36 6" stroke="#16a34a" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M66 6Q56 14 42 12Q36 12 32 16" stroke="#dc2626" stroke-width="4" stroke-linecap="round" fill="none"/></g>' +
      '</g></g>';
    var fly = document.createElement("div"); fly.className = "xm-santa"; fly.setAttribute("aria-hidden", "true");
    fly.innerHTML = '<div class="xm-bob"><svg viewBox="0 0 460 150" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="xmSl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ef4444"/><stop offset="1" stop-color="#991b1b"/></linearGradient><linearGradient id="xmDr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b45f2a"/><stop offset="1" stop-color="#7c3f1d"/></linearGradient></defs>' +
      '<g class="xm-st"><path d="M-70 62H-6M-56 84H8M-84 104H-2M-40 122H20" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".55"/></g><g class="xm-rn"><path d="M132 82Q230 96 330 96M140 114L330 104" stroke="#fbbf24" stroke-width="1.5" fill="none"/></g>' + deer(170, 30, false, 0) + deer(235, 18, false, -.17) + deer(300, 6, true, -.08) + sleigh + "</svg></div>";
    body.appendChild(fly);
    // Fly in a smooth loop around the screen; eased turning/tilt; drops parachute gifts as it goes.
    var pos = { x: -9999, y: 0, dir: 1, sx: 1, tilt: 0, ready: 0 }, F = { mode: "cruise", init: 0, dir: 1, x: 0, base: 130, amp: 30, ph: 0, f: 1, xt: 0, x0: 0, a: 0, y0: 0, up: 1, xs: 0 }, last = 0, sraf = 0, nextDrop = 2.5, nextSp = 0, clock = 0, gifts = [];
    var GC = [["#dc2626", "#fde047"], ["#2563eb", "#f8fafc"], ["#16a34a", "#fde047"], ["#9333ea", "#fde047"], ["#f59e0b", "#dc2626"]];
    // Parachute gift: scalloped striped canopy with highlight, strings, boxed gift with lid, ribbon, bow and a sparkle.
    var giftSvg = function (c) {
      var strings = [[3, 22, 14, 44], [12, 22, 16, 44], [22, 22, 22, 44], [32, 22, 28, 44], [41, 22, 30, 44]].map(function (q) {
        return '<path d="M' + q[0] + " " + q[1] + "L" + q[2] + " " + q[3] + '" stroke="#f1f5f9" stroke-width=".9" opacity=".85" fill="none"/>';
      }).join("");
      return '<svg viewBox="0 0 44 62" aria-hidden="true"><g class="xm-cp">' +
        '<path d="M3 22Q22-6 41 22Q36 25.5 32 22Q27 25.5 22 22Q17 25.5 12 22Q8 25.5 3 22Z" fill="' + c[0] + '"/>' +
        '<path d="M22 5.5Q15.5 10 14 22Q18 24 22 22Q26 24 30 22Q28.5 10 22 5.5Z" fill="' + c[1] + '" opacity=".55"/>' +
        '<path d="M3 22Q22-6 41 22" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1"/>' +
        '<path d="M8 15Q12 7 19 4" stroke="#fff" stroke-width="1.7" opacity=".65" fill="none" stroke-linecap="round"/></g><g class="xm-bx">' +
        strings +
        '<rect x="14" y="46" width="16" height="13" rx="2.2" fill="' + c[0] + '"/><rect x="25" y="46" width="5" height="13" rx="1.5" fill="#000" opacity=".13"/>' +
        '<rect x="12" y="43" width="20" height="5" rx="1.8" fill="' + c[0] + '" stroke="rgba(0,0,0,.2)" stroke-width=".7"/>' +
        '<rect x="20.7" y="43" width="2.8" height="16" fill="' + c[1] + '"/><rect x="14" y="51" width="16" height="2.4" fill="' + c[1] + '"/>' +
        '<ellipse cx="17.6" cy="41.2" rx="4.2" ry="2.8" transform="rotate(-18 17.6 41.2)" fill="none" stroke="' + c[1] + '" stroke-width="1.9"/>' +
        '<ellipse cx="26.4" cy="41.2" rx="4.2" ry="2.8" transform="rotate(18 26.4 41.2)" fill="none" stroke="' + c[1] + '" stroke-width="1.9"/>' +
        '<circle cx="22.1" cy="42.2" r="2" fill="' + c[1] + '"/>' +
        '<path d="M39 33l1.1 2.9 2.9 1.1-2.9 1.1L39 41l-1.1-2.9-2.9-1.1 2.9-1.1z" fill="#fff" opacity=".9" class="xm-spark"/></g></svg>';
    };
    // Confetti burst where a gift lands
    var CF = ["#ef4444", "#fde047", "#22c55e", "#3b82f6", "#f472b6", "#fff"];
    var burst = function (x, y) {
      for (var n = 0; n < 12; n++) {
        var p = document.createElement("i"), a = (n / 12) * Math.PI * 2 + Math.random() * 0.5, d = 26 + Math.random() * 34;
        p.className = "xm-cf"; p.setAttribute("aria-hidden", "true");
        p.style.cssText = "left:" + x.toFixed(0) + "px;top:" + y.toFixed(0) + "px;background:" + CF[n % CF.length] + ";--dx:" + (Math.cos(a) * d).toFixed(0) + "px;--dy:" + (Math.sin(a) * d * 0.7 - 24).toFixed(0) + "px;--r:" + Math.round(Math.random() * 540 - 270) + "deg";
        p.addEventListener("animationend", function () { if (this.parentNode) this.parentNode.removeChild(this); });
        body.appendChild(p);
      }
    };
    var dropGift = function () {
      if (gifts.length >= 4) return;
      var c = GC[Math.floor(Math.random() * GC.length)], el = document.createElement("div");
      el.className = "xm-gift"; el.setAttribute("aria-hidden", "true");
      el.innerHTML = giftSvg(c);
      body.appendChild(el);
      var sw = fly.offsetWidth;
      gifts.push({ el: el, x: pos.x + sw * (pos.dir > 0 ? 0.32 : 0.68) - 16, y: pos.y + sw * 0.2, vx: -pos.dir * 26, vy: 20, ph: Math.random() * 6, age: 0 });
    };
    var flyStep = function (ts) {
      sraf = requestAnimationFrame(flyStep);
      if (document.hidden) { last = 0; return; }
      var dt = last ? Math.min(0.04, (ts - last) / 1000) : 0; last = ts; clock += dt;
      var w = innerWidth, h = innerHeight, sw = fly.offsetWidth, sh = sw * 0.33;
      // Realistic flight: long cruise on a gently rolling path, then a wide banked U-turn on screen (the sleigh swings round a
      // semicircle, rolls into the bank, grows a little as it comes "closer", and shows its front/back as it flips), then cruises back.
      var R = Math.min(w < 600 ? 64 : 110, h * 0.16), v = Math.max(80, w / 11), M = 8, x, y, sxT, pitch = 0, sc = 1;
      var newT = function () { F.xt = F.dir > 0 ? w - sw - R - M : R + M; F.x0 = F.x; F.amp = 16 + Math.random() * 28; F.ph = Math.random() * 6.283; F.f = 0.8 + Math.random() * 0.7; };
      if (!F.init) { F.init = 1; F.dir = 1; F.x = -sw * 1.1; F.base = 110 + Math.random() * 50; newT(); }
      if (F.mode === "cruise") {
        F.x += F.dir * v * dt * (1 + 0.06 * Math.sin(clock * 1.3));
        var u = Math.max(0, Math.min(1, (F.x - F.x0) / ((F.xt - F.x0) || 1)));
        var yy = F.base + F.amp * Math.sin(F.ph + u * F.f * 6.283) * Math.sin(Math.PI * u) + 5 * Math.sin(clock * 2.1);
        x = F.x; y = yy; sxT = F.dir;
        pitch = Math.max(-14, Math.min(14, (y - pos.y) / (Math.abs(x - pos.x) + 0.6) * 57.3 * 1.6));
        if (!pos.ready) pitch = 0;
        if (u >= 1) { F.mode = "turn"; F.a = 0; F.y0 = F.base; F.up = (F.y0 + 2 * R > h * 0.5 && F.y0 - 2 * R > 90) ? -1 : 1; F.xs = F.xt; }
      } else {
        F.a += (v / R) * dt * (0.9 + 0.2 * Math.sin(F.a));
        var A = Math.min(Math.PI, F.a), c = F.dir * Math.cos(A);
        x = F.xs + F.dir * R * Math.sin(A); y = F.y0 + F.up * R * (1 - Math.cos(A)) + 5 * Math.sin(clock * 2.1);
        sxT = (c >= 0 ? 1 : -1) * (0.58 + 0.42 * Math.pow(Math.abs(c), 0.7));
        pitch = F.up * 16 * Math.sin(A); sc = 1 + 0.16 * Math.sin(A);
        if (F.a >= Math.PI) { F.mode = "cruise"; F.dir = -F.dir; F.base = F.y0 + F.up * 2 * R; F.x = F.xs; newT(); }
      }
      pos.x = x; pos.y = y; pos.ready = 1;
      var tn = F.mode === "turn"; if (tn !== !!F.tn) { F.tn = tn; fly.classList.toggle("xm-turning", tn); }
      pos.sx += (sxT - pos.sx) * Math.min(1, dt * 14);
      pos.dir = pos.sx >= 0 ? 1 : -1;
      pos.tilt += (pitch - pos.tilt) * Math.min(1, dt * 4);     // slow bank = weight
      fly.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) scale(" + sc.toFixed(3) + ") scaleX(" + pos.sx.toFixed(3) + ") rotate(" + pos.tilt.toFixed(2) + "deg)";
      // Magic-dust sparkles shed from the sleigh tail; they hang in the air and fade (so the flight leaves a real trail)
      if (clock > nextSp && Math.abs(pos.sx) > 0.7 && x > -sw * 0.5 && x < w) {
        nextSp = clock + 0.07;
        var sp = document.createElement("i"); sp.className = "xm-sp"; sp.setAttribute("aria-hidden", "true");
        var spx = x + sw * (pos.dir > 0 ? 0.1 : 0.9) + (Math.random() * 10 - 5), spy = y + sw * 0.3 + (Math.random() * 14 - 4), spz = 3 + Math.random() * 4;
        sp.style.cssText = "left:" + spx.toFixed(0) + "px;top:" + spy.toFixed(0) + "px;width:" + spz.toFixed(1) + "px;height:" + spz.toFixed(1) + "px;--dx:" + (Math.random() * 16 - 8).toFixed(0) + "px";
        sp.addEventListener("animationend", function () { if (this.parentNode) this.parentNode.removeChild(this); });
        body.appendChild(sp);
      }
      if (clock > nextDrop && Math.abs(pos.sx) > 0.7 && x > 0 && x < w - sw) { dropGift(); nextDrop = clock + 2.8 + Math.random() * 2.2; }
      for (var i = gifts.length - 1; i >= 0; i--) {
        var g = gifts[i]; g.age += dt; g.vy = Math.min(95, g.vy + 60 * dt); g.vx *= (1 - 0.8 * dt);
        g.x += (g.vx + Math.sin(g.age * 2.2 + g.ph) * 22) * dt; g.y += g.vy * dt;
        var fade = Math.max(0, Math.min(1, (h - 8 - g.y) / 70));
        g.el.style.transform = "translate3d(" + g.x.toFixed(1) + "px," + g.y.toFixed(1) + "px,0) rotate(" + (Math.sin(g.age * 2.2 + g.ph) * 9).toFixed(1) + "deg)";
        g.el.style.opacity = fade;
        if (!g.burst && g.y > h - 84) { g.burst = 1; burst(g.x + 20, g.y + 48); }
        if (g.y > h - 10) { if (g.el.parentNode) g.el.parentNode.removeChild(g.el); gifts.splice(i, 1); }
      }
    };
    fly.style.animation = "none"; fly.style.top = "0"; fly.style.transform = "translate(-300px,0)";
    sraf = requestAnimationFrame(flyStep);

    // Sound: synthesized sleigh bells (Web Audio, no audio files). Off by default; browsers need a tap to allow sound.
    var SK = "xmas_sound", ac = null, wantSound = false, bellTimer = 0, pass0 = 0;
    try { wantSound = localStorage.getItem(SK) === "1"; } catch (e) {}
    var ensureAC = function () {
      try { if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); } if (ac && ac.state === "suspended") ac.resume(); } catch (e) {}
      return ac;
    };
    var bell = function (f, pan, vol) {
      if (!ac || ac.state !== "running") return;
      var t = ac.currentTime, g = ac.createGain(), out = g;
      if (ac.createStereoPanner) { var pn = ac.createStereoPanner(); pn.pan.value = pan; g.connect(pn); pn.connect(ac.destination); } else g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      [1, 2.76, 5.4].forEach(function (m, i) {
        var o = ac.createOscillator(), og = ac.createGain(); o.type = "sine"; o.frequency.value = f * m; og.gain.value = [1, .45, .2][i];
        o.connect(og); og.connect(g); o.start(t); o.stop(t + 0.95);
      });
    };
    var NOTES = [1568, 1760, 1976, 2349, 2637, 3136];
    bellTimer = setInterval(function () {
      if (!wantSound || document.hidden) return;
      var pan = Math.max(-1, Math.min(1, (pos.x + fly.offsetWidth / 2) / innerWidth * 2 - 1)), n = 1 + (Math.random() < .35 ? 1 : 0);
      for (var i = 0; i < n; i++) setTimeout(function () { bell(NOTES[Math.floor(Math.random() * NOTES.length)], pan, .045); }, i * 70);
    }, 210);
    var sb = document.createElement("button"); sb.type = "button"; sb.className = "xm-tog xm-snd"; sb.setAttribute("aria-label", "Sleigh bell sound on or off");
    sb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17h12l-1.5-2V10a4.5 4.5 0 00-9 0v5zM10 20a2 2 0 004 0M12 3v2"/><path class="xm-x" d="M3 3l18 18"/></svg>';
    var syncSb = function () { sb.setAttribute("aria-pressed", String(wantSound)); };
    syncSb();
    sb.addEventListener("click", function () {
      wantSound = !wantSound; try { localStorage.setItem(SK, wantSound ? "1" : "0"); } catch (e) {}
      syncSb(); if (wantSound) { ensureAC(); bell(2349, 0, .06); setTimeout(function () { bell(3136, 0, .05); }, 120); }
    });
    // A saved "on" choice still needs one tap/click on the page before the browser lets audio start.
    var unlock = function () { if (wantSound) ensureAC(); };
    document.addEventListener("pointerdown", unlock, { passive: true });
    /* sound toggle button removed on request (sound stays off) */
    var oldDestroy = destroy;
    destroy = function () { clearInterval(bellTimer); cancelAnimationFrame(sraf); gifts.forEach(function (g) { if (g.el.parentNode) g.el.parentNode.removeChild(g.el); }); [fly, sb].forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); }); oldDestroy(); };
  }
  // ---- Christmas Day only (25 Dec): greeting card on the home page, fireworks, confetti on package taps ----
  if (forced || Date.now() >= XMAS) (function () {
    body.classList.add("xm-day");
    var made = [], fwTimer = 0, FC = ["#fde047", "#f87171", "#4ade80", "#60a5fa", "#f472b6", "#fff"];
    var spark = function (x, y, n, r) {
      if (reduce || document.hidden) return;
      for (var i = 0; i < n; i++) {
        var p = document.createElement("i"), a = i / n * Math.PI * 2, d = r * (0.6 + Math.random() * 0.5);
        p.className = "xm-fw"; p.setAttribute("aria-hidden", "true");
        p.style.cssText = "left:" + x + "px;top:" + y + "px;--c:" + FC[(i + Math.floor(x)) % FC.length] + ";--dx:" + (Math.cos(a) * d).toFixed(0) + "px;--dy:" + (Math.sin(a) * d).toFixed(0) + "px";
        p.addEventListener("animationend", function () { if (this.parentNode) this.parentNode.removeChild(this); });
        body.appendChild(p);
      }
    };
    var firework = function () { spark(Math.round(innerWidth * (0.15 + Math.random() * 0.7)), Math.round(innerHeight * (0.15 + Math.random() * 0.3)), 16, 80); };
    var games = document.getElementById("games");
    if (games && games.parentNode) {
      var card = document.createElement("section"); card.className = "xm-day-card";
      card.innerHTML = '<svg viewBox="0 0 90 100" aria-hidden="true"><path d="M45 12l22 26H56l20 24H62l21 26H7l21-26H14l20-24H23z" fill="#22c55e"/><path d="M45 12l22 26H56l20 24H62l21 26H45z" fill="#16a34a"/><rect x="39" y="88" width="12" height="11" rx="2" fill="#92400e"/><path d="M45 0l4 8 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#fde047"/><g class="xm-l"><circle cx="36" cy="42" r="4" fill="#ef4444"/><circle cx="55" cy="55" r="4" fill="#60a5fa"/><circle cx="30" cy="70" r="4" fill="#fde047"/><circle cx="62" cy="78" r="4" fill="#f472b6"/></g></svg>' +
        '<div><small>25 December</small><h2>រីករាយថ្ងៃបុណ្យណូអែល</h2><p>PORPOR TOPUP សូមជូនពរអតិថិជនទាំងអស់ សុខភាពល្អ សំណាងល្អ និងលេងហ្គេមសប្បាយៗ</p><button type="button">🎁 បើកកាដូពរជ័យ</button><output aria-live="polite"></output></div>';
      games.parentNode.insertBefore(card, games); made.push(card);
      var wishes = ["សូមឲ្យអ្នកឡើង Rank លឿនដូចចិត្ត 🏆", "សូមឲ្យសំណាងពេញមួយឆ្នាំ ✨", "សូមឲ្យក្រុមអ្នក Booyah គ្រប់ប្រកួត 🔥", "សូមឲ្យសុខភាពល្អ និងសប្បាយចិត្ត ❤️", "សូមឲ្យការងារ និងការសិក្សាជោគជ័យ 🌟"], last = -1;
      var out = card.querySelector("output");
      card.querySelector("button").addEventListener("click", function () {
        var k; do { k = Math.floor(Math.random() * wishes.length); } while (k === last); last = k;
        out.textContent = wishes[k];
        var b = this.getBoundingClientRect(); spark(Math.round(b.left + b.width / 2), Math.round(b.top), 18, 90);
      });
    }
    var onTap = function (e) {
      if (e.target.closest && e.target.closest(".pkg,.btn-order,.pay-opt")) spark(Math.round(e.clientX), Math.round(e.clientY), 10, 42);
    };
    document.addEventListener("click", onTap, true);
    if (!reduce) { var n = 0; fwTimer = setInterval(function () { if (++n > 3) { clearInterval(fwTimer); return; } firework(); }, 900); }
    var prev = destroy;
    destroy = function () {
      clearInterval(fwTimer); document.removeEventListener("click", onTap, true); body.classList.remove("xm-day");
      made.concat(Array.prototype.slice.call(document.querySelectorAll(".xm-fw"))).forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
      prev();
    };
  })();
})();
