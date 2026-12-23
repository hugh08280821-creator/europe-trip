// 인터넷이 없어도 앱을 열 수 있게 저장해 둠. VERSION은 build.mjs가 올릴 때마다 새로 붙임
const VERSION = 'we-v523743edc5';
const SHELL = ['./', 'lock.js', 'app.bin', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-512.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'];
const TILES = 'we-tiles', MAX_TILES = 1500, PHOTOS = 'we-photos', MAX_PHOTOS = 200;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // 같은 주소(github.io)를 쓰는 다른 앱의 저장분은 건드리지 않음
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^we-v/.test(k) && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function keep(req, name, max) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    await c.put(req, res.clone());
    const ks = await c.keys();
    if (ks.length > max) await Promise.all(ks.slice(0, Math.ceil(max / 8)).map((k) => c.delete(k)));
  }
  return res;
}
async function fresh(req) {
  const own = new URL(req.url).origin === location.origin, c = await caches.open(VERSION);
  const kept = () => c.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? c.match('./') : null));
  // 신호가 약하면 4초만 기다리고 저장해 둔 것을 먼저 보여 줌
  const net = fetch(own ? new Request(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }) : req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
  net.catch(() => {});
  try { return await Promise.race([net, new Promise((_, no) => { setTimeout(no, 4000); })]); } catch { return (await kept()) || net; }
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.hostname.endsWith('tile.openstreetmap.org')) e.respondWith(keep(e.request, TILES, MAX_TILES));
  // 한 번 본 명소 사진은 인터넷이 없어도 보이게
  else if (/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)) e.respondWith(keep(new Request(u.href, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }), PHOTOS, MAX_PHOTOS));
  else if (u.origin === location.origin || SHELL.includes(u.href)) e.respondWith(fresh(e.request));
  // 공유 기록, 환율, 날씨는 앱이 스스로 저장해 두므로 그대로 보냄
});
