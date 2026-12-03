/* Motherbase as an installed app (a browser only; js/main.js appInit registers this, never inside Wallpaper Engine).
   The network first — the page's own ?v=N cache-buster keeps working and a new version is there at the next start;
   what was fetched is kept, so the app still opens with no connection, and on a connection that does not answer
   within WAIT ms the kept copy is used. One copy a file: a new ?v=N puts the old one out. The game's progress is
   not here: it is in localStorage, as ever. */
const CACHE = 'motherbase', WAIT = 4000;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
/* keep a response, and drop every other copy of the same file (the same path under another ?query) */
async function keep(c, r, res) {
  await c.put(r, res); const u = new URL(r.url);
  for (const k of await c.keys()) { const q = new URL(k.url); if (q.pathname === u.pathname && q.search !== u.search) await c.delete(k); }
}
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
    const net = fetch(r).then(res => { if (res.ok) e.waitUntil(keep(c, r, res.clone()).catch(() => {})); return res; });
    if (!hit) return net.catch(() => Response.error());
    return Promise.race([net, new Promise(ok => setTimeout(() => ok(hit), WAIT))]).catch(() => hit);
  })());
});
