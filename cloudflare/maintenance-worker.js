/**
 * Cloudflare Worker — shows the branded "updating" page instead of Render's plain 502/503 while the
 * server restarts (Render stops the old instance before starting the new one because the service has
 * a persistent disk, so a short outage on every deploy is unavoidable — this only hides it).
 *
 * Setup (Cloudflare dashboard → Workers & Pages → Create → Worker → paste this file → Deploy), then
 * Worker → Settings → Domains & Routes → add routes:  porpor-topup.com/*   and   www.porpor-topup.com/*
 *
 * Only page navigations (GET + Accept: text/html) get the branded page. API/webhook/other requests pass
 * through untouched so payments and callbacks are never altered.
 */
const DOWN = new Set([502, 503, 504, 521, 522, 523, 524, 530]);
const PAGE = `<!doctype html><html lang="km"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><title>PORPOR TOPUP · កំពុងធ្វើបច្ចុប្បន្នភាព</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{min-height:100%}
body{font-family:"Noto Sans Khmer","Khmer Sangam MN","Leelawadee UI",system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;background:radial-gradient(120% 80% at 50% 0%,#2f6bff 0%,#1b3fb8 45%,#0a1b5c 100%);min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;text-align:center}
.card{width:100%;max-width:440px;padding:34px 26px 28px;border-radius:30px;background:linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.32);box-shadow:0 20px 60px rgba(4,10,50,.5),inset 0 1px 0 rgba(255,255,255,.4)}
.logo{width:92px;height:92px;margin:0 auto 18px;border-radius:26px;background:linear-gradient(135deg,#7dd3fc,#2563eb);display:grid;place-items:center;box-shadow:0 10px 26px rgba(0,0,0,.35),inset 0 3px 0 rgba(255,255,255,.45)}
.logo svg{width:50px;height:50px;animation:f 2.4s ease-in-out infinite}
@keyframes f{50%{transform:translateY(-5px) scale(1.05)}}
.brand{font:800 15px/1 system-ui,sans-serif;letter-spacing:.22em;opacity:.9;margin-bottom:18px}
h1{font-size:26px;line-height:1.45;font-weight:800;margin-bottom:8px}
p{font-size:16px;line-height:1.6;opacity:.92}
p.en{font-size:14px;opacity:.75;margin-top:6px;font-family:system-ui,sans-serif}
.bar{height:8px;border-radius:99px;background:rgba(255,255,255,.2);overflow:hidden;margin:24px 6px 10px}
.bar i{display:block;height:100%;width:40%;border-radius:99px;background:linear-gradient(90deg,#7dd3fc,#fff);animation:m 1.5s ease-in-out infinite}
@keyframes m{0%{transform:translateX(-110%)}100%{transform:translateX(290%)}}
small{display:block;font-size:13px;opacity:.7}
button{margin-top:18px;border:0;border-radius:999px;padding:13px 30px;font:700 16px/1 inherit;font-family:inherit;color:#1d4ed8;background:#fff;box-shadow:0 6px 18px rgba(0,0,0,.25);cursor:pointer}
@media (prefers-reduced-motion:reduce){.logo svg,.bar i{animation:none}.bar i{width:100%}}
</style></head><body><main class="card">
<div class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M6 4h12l3 5-9 11L3 9l3-5z"/><path d="M3 9h18M9 4l3 16M15 4l-3 16"/></svg></div>
<div class="brand">PORPOR TOPUP</div>
<h1>កំពុងធ្វើបច្ចុប្បន្នភាព</h1>
<p>សូមរង់ចាំបន្តិច ប្រហែល ១–២ នាទី។ ទំព័រនឹងបើកឡើងវិញដោយស្វ័យប្រវត្តិ។</p>
<p class="en">We are updating. Back in a minute.</p>
<div class="bar"><i></i></div>
<small id="t">កំពុងត្រួតពិនិត្យ…</small>
<button type="button" onclick="location.reload()">ព្យាយាមម្តងទៀត · Retry</button>
</main>
<script>
(function(){var n=0,t=document.getElementById("t");
function ping(){n++;fetch("/api/health?_="+Date.now(),{cache:"no-store"}).then(function(r){return r.json().catch(function(){return null}).then(function(j){if(r.ok&&j&&j.ok){t.textContent="ត្រៀមរួចហើយ…";location.reload();}else throw 0})}).catch(function(){t.textContent="ព្យាយាមលើកទី "+n+" · រង់ចាំ…"})}
setInterval(ping,4000);setTimeout(ping,1500);
})();
</script></body></html>`;

function isPage(req) {
  return req.method === "GET" && (req.headers.get("accept") || "").includes("text/html");
}
function branded() {
  return new Response(PAGE, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "retry-after": "30" },
  });
}
export default {
  async fetch(request) {
    try {
      const res = await fetch(request);
      if (isPage(request) && DOWN.has(res.status)) return branded();
      return res;
    } catch (e) {
      if (isPage(request)) return branded();
      throw e;
    }
  },
};
