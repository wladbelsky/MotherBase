/* Motherbase as an installed app (a browser only; js/main.js appInit registers this, never inside Wallpaper Engine).
   A file asked for with ?v=N never changes under that name: once kept it is served from here (so one start never
   mixes two versions of the scripts). Everything else — the page itself above all — comes from the network first,
   and from the kept copy when there is no connection or none answers within WAIT ms. One copy a file: a new ?v=N
   puts the old one out. The game's progress is not here: it is in localStorage, as ever. */
const CACHE = 'motherbase',
  WAIT = 4000;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
/* keep a response, and drop every other copy of the same file (the same path under another ?query) */
async function keep(c, r, res) {
  await c.put(r, res);
  const u = new URL(r.url);
  for (const k of await c.keys()) {
    const q = new URL(k.url);
    if (q.pathname === u.pathname && q.search !== u.search) await c.delete(k);
  }
}
self.addEventListener('fetch', e => {
  const r = e.request,
    u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    (async () => {
      const c = await caches.open(CACHE),
        hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
      if (hit && /[?&]v=\d+/.test(u.search)) return hit;
      const net = fetch(r).then(res => {
        if (res.ok) e.waitUntil(keep(c, r, res.clone()).catch(() => {}));
        return res;
      });
      if (!hit) return net.catch(() => Response.error());
      net.catch(() => {}); // it may lose the race below and fail later: not an error of anybody's
      return Promise.race([net, new Promise(ok => setTimeout(() => ok(hit), WAIT))]).catch(() => hit);
    })()
  );
});
