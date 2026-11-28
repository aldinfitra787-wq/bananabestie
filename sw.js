/* ==========================================================================
   BANANA BESTIE — Service Worker
   - Shell aplikasi: stale-while-revalidate (buka instan, versi baru di latar)
   - Foto menu (Drive thumbnail): cache-first, maks 120 gambar
   - Font Google: cache-first
   - Permintaan ke Google Apps Script TIDAK PERNAH di-cache (data selalu dari server/SWR app)
   Naikkan VERSION setiap rilis agar cache lama dibersihkan.
   ========================================================================== */
const VERSION = 'bb-1.3.0';
const SHELL = 'shell-' + VERSION, IMG = 'img-v1', FONT = 'font-v1';
const ASSETS = [
  './', './index.html', './manifest.json',
  './css/app.css?v=1.3.0', './js/config.js?v=1.3.0', './js/icons.js?v=1.3.0', './js/core.js?v=1.3.0', './js/shop.js?v=1.3.0',
  './icons/logo-128.png', './icons/logo-288.webp', './icons/brand-full.jpg', './icons/icon-192.png', './icons/favicon-64.png'
];
const LAZY = ['./css/admin.css?v=1.3.0', './js/admin.js?v=1.3.0', './js/xlsx.js?v=1.3.0'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(ASSETS)).then(() => caches.open(SHELL)).then(c => Promise.all(LAZY.map(u => c.add(u).catch(() => { })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const c = await caches.open(cacheName), keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}
function swr(req, cacheName) {
  return caches.open(cacheName).then(c => c.match(req, { ignoreSearch: false }).then(hit => {
    const net = fetch(req).then(res => { if (res && res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname === 'accounts.google.com' || url.hostname === 'oauth2.googleapis.com') return;  // API & login: selalu jaringan

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') { e.respondWith(caches.open(SHELL).then(c => c.match('./index.html').then(hit => { const net = fetch(req).then(r => { if (r.ok) c.put('./index.html', r.clone()); return r; }).catch(() => hit); return hit || net; }))); return; }
    e.respondWith(swr(req, SHELL));
    return;
  }
  if (url.hostname === 'drive.google.com' && url.pathname === '/thumbnail') {
    e.respondWith(caches.open(IMG).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) { c.put(req, res.clone()); trim(IMG, 120); } return res; }))));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }))));
  }
});
