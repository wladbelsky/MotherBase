/* Motherbase as an installed app (a browser only; js/main.js appInit registers this, never inside Wallpaper Engine).
   The network first, always — the page's own ?v=N cache-buster keeps working and a new version is there at the next
   start; what was fetched is kept, so the app still opens with no connection. The game's progress is not here: it
   is in localStorage, as ever. */
const CACHE = 'motherbase';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then(m => m || Response.error())));
});
