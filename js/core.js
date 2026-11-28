/* ==========================================================================
   BANANA BESTIE — core.js
   Utilitas, Store (localStorage berversi), Perf, api() tahan jaringan HP,
   SWR, router SPA hash, header/nav, toast, sheet, tema, PWA.
   ========================================================================== */
'use strict';

const APP_VER = '1.2.0';
const LS = 'bb:v1:';
const GAS_URL = (window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '';
const API_READY = /^https?:\/\/.+\/exec(\?.*)?$/.test(GAS_URL) && !/GANTI_DENGAN/.test(GAS_URL);

/* ---------- Utilitas ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const rpk = n => n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('id-ID') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + 'rb' : String(n);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const hashStr = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const initials = s => String(s || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

const Store = {
  get(k, d) { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    const s = JSON.stringify(v);
    try { localStorage.setItem(LS + k, s); }
    catch (e) {                                    // kuota penuh → buang cache data (bukan keranjang), coba sekali lagi
      Object.keys(localStorage).filter(x => x.indexOf(LS + 'c:') === 0).forEach(x => localStorage.removeItem(x));
      try { localStorage.setItem(LS + k, s); } catch (e2) { }
    }
  },
  del(k) { try { localStorage.removeItem(LS + k); } catch (e) { } }
};

/* ---------- Pengukur performa (Perf.table() di console) ---------- */
const Perf = {
  rows: [],
  add(action, total, server, cached) { this.rows.push({ action, total, server: server == null ? null : server, net: server == null ? null : total - server, cache: cached ? '✓' : '', at: new Date().toLocaleTimeString() }); if (this.rows.length > 200) this.rows.shift(); },
  table() { console.table(this.rows.slice(-30)); },
  summary() {
    const g = {};
    this.rows.forEach(r => { const x = g[r.action] = g[r.action] || { n: 0, total: 0, server: 0 }; x.n++; x.total += r.total; x.server += r.server || 0; });
    console.table(Object.keys(g).map(k => ({ action: k, n: g[k].n, avgTotal: Math.round(g[k].total / g[k].n), avgServer: Math.round(g[k].server / g[k].n) })));
  }
};
window.Perf = Perf;

/* ---------- API: timeout, retry, reqId (idempoten), dedupe ---------- */
const READ_ACTIONS = /^(publicBoot|myOrders|drain|batch|adminBoot|adminPulse|ordersAdmin|menuAdmin|report|reportPdf)$/;
const App = { token: '', me: null, onAuthExpired: null };
window.App = App;
const _inflight = {};
let _writeEpoch = 0;

async function apiOnce(action, data, timeout, reqId) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout), t0 = performance.now();
  try {
    const res = await fetch(GAS_URL, {
      method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },          // hindari CORS preflight
      body: JSON.stringify({ action, token: App.token || '', reqId, data: data || {} })
    });
    const text = await res.text();
    try {
      const j = JSON.parse(text);
      Perf.add(action, Math.round(performance.now() - t0), j.ms, j.data && j.data.cached);
      return j;
    } catch (e) {
      return { success: false, network: true, retryable: res.status >= 500 || res.status === 429 || res.status === 0, message: 'Server membalas tidak terduga (HTTP ' + res.status + ').' };
    }
  } catch (err) {
    return { success: false, network: true, retryable: true, message: err.name === 'AbortError' ? 'Server terlalu lama merespons.' : 'Koneksi terputus. Periksa internetmu.' };
  } finally { clearTimeout(timer); }
}
function waitOnline(ms) {
  return new Promise(r => {
    if (navigator.onLine !== false) return r();
    const done = () => { clearTimeout(t); removeEventListener('online', done); r(); };
    const t = setTimeout(done, ms); addEventListener('online', done);
  });
}
async function apiRun(action, data, opt, isRead) {
  if (!API_READY) return { success: false, message: 'GAS_URL belum diisi di js/config.js' };
  const reqId = isRead ? '' : (opt.reqId || uid());
  const tries = isRead ? 3 : 2;
  let res;
  for (let i = 0; i < tries; i++) {
    if (i) { await sleep(1200 * i); if (navigator.onLine === false) await waitOnline(15000); }
    res = await apiOnce(action, data, opt.timeout || (isRead ? (i ? 40000 : 25000) : 60000), reqId);
    if (res.success || !res.retryable) break;
  }
  if (!res.success && res.data && res.data.code === 'AUTH' && App.token && App.onAuthExpired) App.onAuthExpired();
  if (res.success && res.nq > 0) scheduleDrain();
  return res;
}
/** api(action, data, {reqId, timeout}) — baca identik yang sedang berjalan akan menumpang. */
function api(action, data, opt) {
  opt = opt || {};
  if (!READ_ACTIONS.test(action)) { _writeEpoch++; return apiRun(action, data, opt, false); }
  const k = _writeEpoch + '|' + action + '|' + (App.token || '').slice(-12) + '|' + JSON.stringify(data || {});
  if (_inflight[k]) return _inflight[k];
  const p = apiRun(action, data, opt, true);
  _inflight[k] = p;
  p.then(() => delete _inflight[k], () => delete _inflight[k]);
  return p;
}
/** Antrean notifikasi email: dipicu setelah pesanan dibuat. */
let _drainT = 0, _drainN = 0;
function scheduleDrain() {
  clearTimeout(_drainT); _drainN = 0;
  const run = async () => { const r = await api('drain', {}); if (r.success && r.data && r.data.left > 0 && ++_drainN < 4) _drainT = setTimeout(run, 400); };
  _drainT = setTimeout(run, 400);
}
/** Warmup server (GET no-cors) — maks 1×/4 menit per lingkup. */
function warmUpServer(scope) {
  if (!API_READY) return;
  const k = 'warm_' + scope, last = Number(sessionStorage.getItem(k) || 0);
  if (Date.now() - last < 240000) return;
  sessionStorage.setItem(k, String(Date.now()));
  fetch(GAS_URL + '?w=' + scope + '&t=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).catch(() => { });
}

/* ---------- SWR: tampilkan cache seketika, segarkan di latar ---------- */
async function swr(key, action, data, render, opt) {
  opt = opt || {};
  const fresh = opt.fresh == null ? 60000 : opt.fresh;
  const c = Store.get('c:' + key, null);
  if (c) render(c.data, true);
  if (c && !opt.force && Date.now() - c.t < fresh) return { success: true, data: c.data, cached: true };
  const res = await api(action, data);
  if (res.success) {
    const h = hashStr(JSON.stringify(res.data));
    Store.set('c:' + key, { t: Date.now(), h, data: res.data });
    if (!c || c.h !== h) render(res.data, false);
  } else if (!c && opt.onError) opt.onError(res);
  return res;
}
function cacheSet(key, data) { Store.set('c:' + key, { t: Date.now(), h: hashStr(JSON.stringify(data)), data }); }
function cacheGet(key) { const c = Store.get('c:' + key, null); return c ? c.data : null; }

/* ---------- Toast & sheet ---------- */
function toast(msg, type, action) {
  const box = $('#toasts'); if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast ' + (type || 'info');
  const icn = type === 'ok' ? 'check-circle' : type === 'err' ? 'alert-circle' : 'info';
  el.innerHTML = ic(icn, 'sm') + '<span>' + esc(msg) + '</span>' + (action ? '<button class="t-act">' + esc(action.label) + '</button>' : '');
  if (action) el.querySelector('.t-act').onclick = () => { el.remove(); action.fn(); };
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, action ? 7000 : 3200);
}
function openSheet(html, onMount) {
  const ov = $('#overlay');
  ov.innerHTML = '<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  const close = () => { ov.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  ov.querySelector('.scrim').onclick = close;
  document.addEventListener('keydown', onKey);
  if (onMount) onMount(ov.querySelector('.sheet'), close);
  return close;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e2) { } a.remove(); }
  toast('Disalin: ' + t, 'ok');
}
function btnBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.html = btn.innerHTML; btn.classList.add('is-busy'); btn.innerHTML = '<span class="spin"></span>' + (label ? '<span>' + esc(label) + '</span>' : ''); }
  else { btn.classList.remove('is-busy'); if (btn.dataset.html) btn.innerHTML = btn.dataset.html; }
}

/* ---------- Gambar menu ---------- */
const KAT_IC = [[/nugget|pisang|keju|banana/i, 'banana'], [/burger|sandwich/i, 'burger'], [/ayam|chicken/i, 'ayam'], [/salad/i, 'salad'], [/kopi|coffee/i, 'coffee'], [/minum|drink|es |jus|smoothie/i, 'minuman'], [/dessert|es krim|manis/i, 'dessert']];
function katIcon(k) { if (!k) return 'grid'; for (const [re, n] of KAT_IC) if (re.test(k)) return n; return 'banana'; }
function phHtml(kat) { return '<div class="ph">' + ic(katIcon(kat)) + '</div>'; }
function photoHtml(item, w) {
  if (!item || !item.foto) return phHtml(item && item.kat);
  return '<img class="photo" data-loading src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(item.foto) + '&sz=w' + (w || 400) + '" alt="' + esc(item.nama) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-kat="' + esc(item.kat) + '">';
}
document.addEventListener('load', e => { const t = e.target; if (t.tagName === 'IMG' && t.classList.contains('photo')) t.removeAttribute('data-loading'); }, true);
document.addEventListener('error', e => { const t = e.target; if (t.tagName === 'IMG' && t.classList.contains('photo')) { const d = document.createElement('div'); d.innerHTML = phHtml(t.dataset.kat); t.replaceWith(d.firstChild); } }, true);

/* ---------- Tema ---------- */
function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  Store.set('theme', t);
  const m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#1E150D' : '#FFF8E7');
}
function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

/* ---------- Lazy loader ---------- */
const _loaded = {};
function loadScript(src) { return _loaded[src] || (_loaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.defer = true; s.onload = ok; s.onerror = () => { delete _loaded[src]; no(new Error('Gagal memuat ' + src)); }; document.head.appendChild(s); })); }
function loadCss(href) { return _loaded[href] || (_loaded[href] = new Promise(ok => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = ok; l.onerror = ok; document.head.appendChild(l); })); }

/* ---------- Router SPA (halaman dibuat sekali, disembunyikan/ditampilkan) ---------- */
const Pages = {};
const Router = { cur: null, scroll: {}, hooks: [] };
function page(name, def) { Pages[name] = Object.assign({ tab: false, keep: true }, def); }
function go(path) { const h = '#/' + String(path || '').replace(/^#?\/?/, ''); if (location.hash === h) route(); else location.hash = h; }
function back(fallback) { if (history.length > 1 && Router.prevInternal) history.back(); else go(fallback || ''); }
async function route() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/');
  const name = parts[0] || 'home';
  const param = parts.slice(1).map(decodeURIComponent).join('/');
  if (Router.cur) Router.scroll[Router.cur] = scrollY;
  Router.prevInternal = !!Router.cur;
  if (name === 'admin') {
    document.body.classList.add('is-admin');
    $('#bnav').hidden = true; $('#cta').innerHTML = '';
    document.body.classList.remove('has-bnav', 'has-cta');
    try {
      await Promise.all([loadCss('./css/admin.css?v=' + APP_VER), loadScript('./js/admin.js?v=' + APP_VER)]);
      window.Admin.route(param);
    } catch (e) { $('#app').innerHTML = '<div class="wrap empty"><h3>Gagal memuat panel admin</h3><p>' + esc(e.message) + '</p><button class="btn btn-primary" onclick="location.reload()">Muat ulang</button></div>'; }
    Router.cur = 'admin';
    return;
  }
  if (document.body.classList.contains('is-admin')) { document.body.classList.remove('is-admin'); $('#app').innerHTML = ''; if (window.Admin && Admin.leave) Admin.leave(); }
  const def = Pages[name] || Pages.home;
  const key = Pages[name] ? name : 'home';
  const app = $('#app');
  let el = app.querySelector(':scope > .page[data-page="' + key + '"]');
  if (!el) { el = document.createElement('section'); el.className = 'page'; el.dataset.page = key; el.innerHTML = def.template ? def.template() : ''; app.appendChild(el); if (def.mount) def.mount(el); }
  $$(':scope > .page', app).forEach(p => { p.hidden = p !== el; });
  renderHeader(def, param);
  $('#bnav').hidden = !def.tab;
  document.body.classList.toggle('has-bnav', !!def.tab);
  $('#cta').innerHTML = '';
  document.body.classList.remove('has-cta');
  $$('#bnav a').forEach(a => a.classList.toggle('on', a.dataset.tab === (def.navKey || key)));
  $$('.topnav a').forEach(a => a.classList.toggle('on', a.dataset.tab === (def.navKey || key)));
  const prev = Router.cur;
  Router.cur = key;
  if (def.show) def.show(el, param, prev);
  const y = def.tab && Router.scroll[key] && prev !== key ? Router.scroll[key] : 0;
  requestAnimationFrame(() => scrollTo(0, y));
  Router.hooks.forEach(fn => fn(key));
}
function setCta(html) { $('#cta').innerHTML = html ? '<div class="cta-bar"><div class="cta-in">' + html + '</div></div>' : ''; document.body.classList.toggle('has-cta', !!html); return $('#cta'); }

/* ---------- Header ---------- */
function renderHeader(def, param) {
  const h = $('#hdr');
  const conf = def.header ? def.header(param) : 'main';
  if (conf === 'main') {
    const s = (window.Shop && Shop.settings()) || {};
    h.innerHTML = '<div class="wrap hdr-in">'
      + '<a class="brand" href="#/" aria-label="Beranda"><span class="logo"><img src="./icons/logo-128.png" alt="" width="34" height="34"></span><span class="brand-txt"><div class="brand-hi">Hi, Bestie!</div><div class="brand-name">' + esc((s.Nama_Toko || 'BANANA BESTIE') + ' · ' + (def.title || 'Home')) + '</div></span></a>'
      + '<nav class="topnav" aria-label="Navigasi"><a href="#/" data-tab="home">' + ic('home', 'sm') + 'Home</a><a href="#/menu" data-tab="menu">' + ic('menu', 'sm') + 'Menu</a><a href="#/pesanan" data-tab="pesanan">' + ic('receipt', 'sm') + 'Pesanan</a><a href="#/profile" data-tab="profile">' + ic('user', 'sm') + 'Profile</a></nav>'
      + '<div class="hdr-act"><a class="icon-btn" href="#/pesanan" aria-label="Pesanan saya">' + ic('bell') + '<span class="count y" data-bell-count></span></a>'
      + '<a class="icon-btn" href="#/cart" aria-label="Keranjang">' + ic('cart') + '<span class="count b" data-cart-count></span></a>'
      + '<a class="avatar-btn" href="#/profile" aria-label="Profil">' + ic('user') + '</a></div></div>';
  } else {
    h.innerHTML = '<div class="wrap hdr-in"><button class="icon-btn back-btn" aria-label="Kembali" data-back>' + ic('arrow-left') + '</button>'
      + '<span class="logo" style="width:38px;height:38px"><img src="./icons/logo-128.png" alt="" width="30" height="30" style="width:30px;height:30px"></span>'
      + '<div class="hdr-title grow">' + esc(conf.title) + '</div>'
      + '<a class="avatar-btn" href="#/profile" aria-label="Profil">' + ic('user') + '</a></div>';
    h.querySelector('[data-back]').onclick = () => back(conf.back);
  }
  if (window.Shop && Shop.refreshBadges) Shop.refreshBadges();
}

/* ---------- PWA: service worker, install, offline ---------- */
let _installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); _installEvt = e; document.dispatchEvent(new Event('bb:installable')); });
function canInstall() { return !!_installEvt; }
async function doInstall() { if (!_installEvt) return; _installEvt.prompt(); await _installEvt.userChoice; _installEvt = null; document.dispatchEvent(new Event('bb:installable')); }
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baru tersedia', 'info', { label: 'Muat ulang', fn: () => location.reload() });
        });
      });
    }).catch(() => { });
  });
}
function syncOnline() { $('#offline').hidden = navigator.onLine !== false; }
addEventListener('online', syncOnline); addEventListener('offline', syncOnline);

/* ---------- Boot ---------- */
function bootIcons() {
  const map = { home: 'home', menu: 'menu', cart: 'cart', pesanan: 'receipt', profile: 'user' };
  $$('#bnav a').forEach(a => { const s = a.querySelector('svg.ic'); if (s) s.outerHTML = ic(map[a.dataset.tab]); });
}
document.addEventListener('DOMContentLoaded', () => {
  bootIcons(); syncOnline();
  if (!API_READY && !/^#\/admin/.test(location.hash)) {
    $('#app').innerHTML = '<div class="wrap"><div class="card card-p cfg-warn stack"><div class="empty" style="padding:10px 0"><div class="em-ic">' + ic('settings', 'xl') + '</div><h3>Satu langkah lagi!</h3><p>Isi <code>GAS_URL</code> di berkas <code>js/config.js</code> dengan URL Web App Apps Script (berakhiran <code>/exec</code>), lalu push ulang ke GitHub.</p></div></div></div>';
    $('#hdr').innerHTML = '<div class="wrap hdr-in"><span class="logo"><img src="./icons/logo-128.png" alt="" width="34" height="34"></span><div class="hdr-title">BANANA BESTIE</div></div>';
    return;
  }
  addEventListener('hashchange', route);
  route();
});
