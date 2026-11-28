/* ==========================================================================
   BANANA BESTIE — admin.js (dimuat lazy saat membuka #/admin)
   Login Google / darurat · Pesanan Masuk · Menu & Stok · Laporan Harian
   Pola: login mengembalikan bootstrap, SWR per user, optimistic UI + rollback,
   polling adaptif sadar-visibilitas (adminPulse tanpa baca Sheets).
   ========================================================================== */
'use strict';

window.Admin = (() => {
  const A = {
    sess: Store.get('adm', null),            // {token, me}
    orders: null, menu: null, settings: null,
    view: '', mounted: false,
    of: { st: 'Semua', q: '' }, mf: { q: '', kat: '' }, edit: null, sel: '',
    rep: { date: todayStr(), q: '', st: 'Semua', data: null, table: false },
    seen: null, pollT: 0, busy: false
  };
  const STATUS = ['Baru', 'Diproses', 'Selesai', 'Batal'];
  const ST_PILL = { Baru: 'c', Diproses: 'ys', Selesai: 'gs', Batal: 'r' };
  const NEXT = { Baru: ['Diproses', 'Proses'], Diproses: ['Selesai', 'Selesai'] };
  const uk = k => 'adm:' + ((A.sess && A.sess.me && A.sess.me.email) || 'x') + ':' + k;

  /* ---------- Aktivitas & polling adaptif ---------- */
  const Activity = { at: Date.now(), last: 0 };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { Activity.at = Date.now(); }, { passive: true }));
  function startPoll() {
    clearInterval(A.pollT);
    A.pollT = setInterval(async () => {
      if (!A.sess || document.visibilityState !== 'visible' || A.busy) return;
      const idle = Date.now() - Activity.at > 120000;
      if (Date.now() - Activity.last < (idle ? 60000 : 15000) - 500) return;
      Activity.last = Date.now(); A.busy = true;
      try {
        const r = await api('adminPulse', { ver: A.orders && A.orders.ver });
        if (r.success && !r.data.same && r.data.orders) applyOrders(r.data.orders, true);
      } finally { A.busy = false; }
    }, 5000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && A.sess && document.body.classList.contains('is-admin')) Activity.last = 0; });

  /* ---------- Sesi ---------- */
  function setSession(token, me) {
    A.sess = { token, me }; Store.set('adm', A.sess); App.token = token; App.me = me;
  }
  function clearSession(msg) {
    A.sess = null; Store.del('adm'); App.token = ''; App.me = null;
    clearInterval(A.pollT); A.mounted = false; A.orders = A.menu = null;
    if (msg) toast(msg, 'info');
    if (document.body.classList.contains('is-admin')) renderLogin();
  }
  App.onAuthExpired = () => clearSession('Sesi berakhir, silakan masuk lagi.');
  function applyBoot(b, fromLogin) {
    if (!b) return;
    if (b.settings) A.settings = b.settings;
    if (b.menu) { A.menu = b.menu; cacheSet(uk('menu'), b.menu); }
    if (b.orders) applyOrders(b.orders, !fromLogin);
  }

  /* ---------- Route ---------- */
  function route(param) {
    $('#hdr').hidden = true;
    const v = (param || 'pesanan').split('/')[0];
    if (!A.sess || !A.sess.token || (A.sess.me && A.sess.me.exp && A.sess.me.exp < Date.now())) { if (A.sess) clearSession(); renderLogin(); return; }
    App.token = A.sess.token; App.me = A.sess.me;
    if (!A.mounted) mountShell();
    show(['pesanan', 'menu', 'laporan', 'pengaturan'].includes(v) ? v : 'pesanan');
    startPoll();
  }
  function leave() { clearInterval(A.pollT); A.mounted = false; $('#hdr').hidden = false; document.title = 'BANANA BESTIE — Pesan Camilan Pisang Online'; }

  /* ---------- Login ---------- */
  function renderLogin() {
    A.mounted = false;
    warmUpServer('admin');
    const cid = (window.Shop && Shop.state.cat && Shop.state.cat.clientId) || '';
    $('#app').innerHTML = '<div class="login-wrap"><div class="login"><span class="logo"><img src="./icons/logo-288.webp" alt="Logo BANANA BESTIE"></span>'
      + '<h1>Masuk Admin</h1><p class="muted" style="margin-top:4px">BANANA BESTIE · Admin Area</p>'
      + (!API_READY ? '<div class="warn-box">' + ic('alert', 'xs') + ' Isi <code>GAS_URL</code> di <code>js/config.js</code> terlebih dahulu.</div>' : '')
      + '<div class="gbtn" data-gbtn>' + (cid ? '<span class="spin" style="color:var(--text-3)"></span>' : '') + '</div>'
      + '<div data-gnote></div>'
      + '<div class="or">atau</div>'
      + '<details data-dar' + (cid ? '' : ' open') + '><summary>' + ic('lock', 'xs') + 'Akses darurat</summary>'
      + '<form data-dform style="margin-top:12px"><label class="field"><span class="lbl">Username</span><span class="inp">' + ic('user') + '<input name="user" autocomplete="username" value="darurat"></span></label>'
      + '<label class="field"><span class="lbl">Sandi</span><span class="inp">' + ic('lock') + '<input name="pass" type="password" autocomplete="current-password" required></span></label>'
      + '<button class="btn btn-primary btn-block" style="margin-top:16px">' + ic('login', 'sm') + 'Masuk</button></form></details>'
      + '<p style="margin-top:18px"><a href="#/" class="muted tiny">' + ic('arrow-left', 'xs') + ' Kembali ke toko</a></p></div></div>';
    const dform = $('[data-dform]');
    dform.onsubmit = async e => {
      e.preventDefault();
      const btn = $('button', dform), fd = new FormData(dform);
      btnBusy(btn, true, 'Memeriksa…');
      const r = await api('loginDarurat', { user: fd.get('user'), pass: fd.get('pass') });
      btnBusy(btn, false);
      if (!r.success) { toast(r.message, 'err'); return; }
      onLogin(r.data);
    };
    const showCid = id => {
      if (!id) { $('[data-gbtn]').innerHTML = ''; $('[data-gnote]').innerHTML = '<div class="warn-box">' + ic('info', 'xs') + ' Login Google belum diaktifkan (GOOGLE_CLIENT_ID belum diisi di Script Properties). Gunakan akses darurat — lihat panduan Tahap 3.</div>'; $('[data-dar]').open = true; return; }
      loadScript('https://accounts.google.com/gsi/client').then(() => {
        try {
          google.accounts.id.initialize({ client_id: id, callback: async resp => {
            $('[data-gnote]').innerHTML = '<p class="muted tiny" style="margin-top:10px"><span class="spin" style="display:inline-block;vertical-align:middle;width:14px;height:14px"></span> Memverifikasi akun…</p>';
            const r = await api('loginGoogle', { credential: resp.credential });
            $('[data-gnote]').innerHTML = '';
            if (!r.success) { toast(r.message, 'err'); return; }
            onLogin(r.data);
          }, ux_mode: 'popup', auto_select: false });
          const box = $('[data-gbtn]'); box.innerHTML = '';
          google.accounts.id.renderButton(box, { theme: isDark() ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'id', width: 300 });
        } catch (e) { $('[data-gnote]').innerHTML = '<div class="warn-box">Gagal memuat tombol Google: ' + esc(e.message) + '</div>'; }
      }).catch(() => { $('[data-gbtn]').innerHTML = ''; $('[data-gnote]').innerHTML = '<div class="warn-box">Tidak bisa memuat Google Sign-In. Periksa koneksi atau gunakan akses darurat.</div>'; });
    };
    if (cid) showCid(cid);
    else if (API_READY) api('publicBoot', {}).then(r => { if (document.querySelector('[data-gbtn]')) showCid(r.success ? r.data.cat.clientId : ''); });
  }
  function onLogin(d) {
    setSession(d.token, d.me);
    A.seen = null;
    applyBoot(d.boot, true);
    toast('Selamat datang, ' + (d.me.nama || d.me.email) + '!', 'ok');
    A.mounted = false;
    route(location.hash.replace(/^#\/admin\/?/, ''));
  }

  /* ---------- Shell ---------- */
  function mountShell() {
    const me = A.sess.me || {};
    $('#app').innerHTML = '<div class="adm" data-adm>'
      + '<aside class="adm-side" aria-label="Menu admin"><div class="adm-brand"><span class="logo"><img src="./icons/logo-128.png" alt="" width="36" height="36" style="width:36px;height:36px"></span><div><b>BANANA BESTIE</b><small>Admin Area</small></div></div>'
      + '<nav class="adm-nav"><a href="#/admin/pesanan" data-v="pesanan">' + ic('clipboard') + 'Pesanan<span class="count y" data-baru></span></a><a href="#/admin/menu" data-v="menu">' + ic('menu') + 'Menu &amp; Stok</a><a href="#/admin/laporan" data-v="laporan">' + ic('chart') + 'Laporan</a><a href="#/admin/pengaturan" data-v="pengaturan">' + ic('settings') + 'Pengaturan</a>'
      + '<a href="#/" style="margin-top:8px">' + ic('store') + 'Lihat Toko</a></nav><div class="sp"></div>'
      + '<div class="adm-user"><span class="ava">' + (me.foto ? '<img src="' + esc(me.foto) + '" alt="" referrerpolicy="no-referrer">' : esc(initials(me.nama || me.email))) + '</span><div style="min-width:0"><b class="ell">' + esc(me.nama || 'Admin') + '</b><small class="ell" style="display:block">' + esc(me.darurat ? 'Akses darurat' : me.email) + '</small></div></div>'
      + '<button class="out" data-theme-t>' + ic(isDark() ? 'sun' : 'moon') + (isDark() ? 'Mode Terang' : 'Mode Gelap') + '</button>'
      + '<button class="out" data-logout>' + ic('logout') + 'Keluar</button></aside>'
      + '<div class="adm-main"><header class="adm-top"><button class="icon-btn burger" data-burger aria-label="Buka menu">' + ic('hamburger') + '</button>'
      + '<div class="t-brand"><span class="logo"><img src="./icons/logo-128.png" alt="" width="30" height="30" style="width:30px;height:30px"></span><span class="ell">BANANA BESTIE</span></div>'
      + '<a class="icon-btn" href="#/admin/pesanan" aria-label="Pesanan baru" data-bell>' + ic('bell') + '<span class="count y" data-baru></span></a>'
      + '<span class="email">' + esc(me.darurat ? 'Akses darurat' : me.email) + '</span><span class="avatar-btn">' + ic('user') + '</span></header>'
      + '<div class="adm-content"><section class="view" data-view="pesanan" hidden></section><section class="view" data-view="menu" hidden></section><section class="view" data-view="laporan" hidden></section><section class="view" data-view="pengaturan" hidden></section></div></div></div>';
    const root = $('[data-adm]');
    root.addEventListener('click', e => {
      if (e.target.closest('[data-burger]')) { root.classList.toggle('nav-open'); return; }
      if (root.classList.contains('nav-open') && (e.target.closest('.adm-nav a') || !e.target.closest('.adm-side'))) root.classList.remove('nav-open');
      if (e.target.closest('[data-logout]')) logout();
      const t = e.target.closest('[data-theme-t]'); if (t) { setTheme(isDark() ? 'light' : 'dark'); t.innerHTML = ic(isDark() ? 'sun' : 'moon') + (isDark() ? 'Mode Terang' : 'Mode Gelap'); }
    });
    A.mounted = true;
    mountPesanan($('[data-view="pesanan"]'));
    mountMenu($('[data-view="menu"]'));
    mountLaporan($('[data-view="laporan"]'));
    mountSettings($('[data-view="pengaturan"]'));
    // data dari cache perangkat → tampil instan
    if (!A.orders) { const c = cacheGet(uk('orders')); if (c) applyOrders(c, false); }
    if (!A.menu) A.menu = cacheGet(uk('menu'));
    renderPesanan(); renderMenu(); updateBadges();
    // segarkan di latar dalam 1 eksekusi (batch) bila data lama
    const age = k => { const c = Store.get('c:' + uk(k), null); return c ? Date.now() - c.t : Infinity; };
    if (age('orders') > 20000 || age('menu') > 60000) {
      api('batch', { calls: [{ action: 'ordersAdmin' }, { action: 'menuAdmin' }] }).then(r => {
        if (!r.success) { if (!A.orders) toast(r.message, 'err'); return; }
        if (r.data.ordersAdmin.success) applyOrders(r.data.ordersAdmin.data, true);
        if (r.data.menuAdmin.success) { A.menu = r.data.menuAdmin.data; cacheSet(uk('menu'), A.menu); renderMenu(); }
      });
    }
  }
  function show(v) {
    A.view = v;
    $$('.view').forEach(s => { s.hidden = s.dataset.view !== v; });
    $$('.adm-nav a[data-v]').forEach(a => a.classList.toggle('on', a.dataset.v === v));
    if (v === 'laporan') loadReport();
    if (v === 'pengaturan') loadSettings();
    scrollTo(0, 0);
  }
  async function logout() {
    if (!confirm('Keluar dari panel admin?')) return;
    api('logout', {});
    clearSession('Kamu sudah keluar.');
  }

  /* ======================= PESANAN MASUK ======================= */
  function applyOrders(o, notify) {
    if (!o) return;
    const prevSeen = A.seen;
    A.orders = o; cacheSet(uk('orders'), o);
    const baruIds = o.list.filter(x => x.status === 'Baru').map(x => x.id);
    if (prevSeen && notify) {
      const fresh = baruIds.filter(id => !prevSeen.has(id));
      if (fresh.length) { toast(fresh.length + ' pesanan baru masuk! 🍌', 'ok', { label: 'Lihat', fn: () => go('admin/pesanan') }); beep(); A.flash = new Set(fresh); }
    }
    A.seen = new Set(o.list.map(x => x.id));
    updateBadges();
    if (A.mounted) renderPesanan();
  }
  function updateBadges() {
    const n = A.orders ? A.orders.list.filter(x => x.status === 'Baru').length : 0;
    $$('[data-baru]').forEach(e => { e.textContent = n || ''; e.dataset.n = n; });
    document.title = (n ? '(' + n + ') ' : '') + 'Admin · BANANA BESTIE';
  }
  function beep() {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = new C(), o = c.createOscillator(), g = c.createGain();
      o.connect(g); g.connect(c.destination); o.type = 'sine';
      o.frequency.setValueAtTime(880, c.currentTime); o.frequency.setValueAtTime(1320, c.currentTime + .12);
      g.gain.setValueAtTime(.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(.2, c.currentTime + .02); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + .35);
      o.start(); o.stop(c.currentTime + .36);
    } catch (e) { }
  }
  function mountPesanan(el) {
    A.ochk = new Set();
    el.innerHTML = '<div class="v-head"><div><div class="eyebrow">Live Order Queue <span class="pill y" data-aktif></span></div><h1>Pesanan Masuk</h1></div>'
      + '<div class="v-tools"><label class="search">' + ic('search', 'sm') + '<input type="search" placeholder="Cari no. pesanan atau nama..." data-oq aria-label="Cari pesanan"></label><button class="btn btn-white" data-orefresh>' + ic('refresh', 'sm') + 'Perbarui</button></div></div>'
      + '<div class="kpis" data-kpi></div>'
      + '<div class="fchips" data-ochips></div>'
      + '<div class="bulk-bar" data-bulk hidden></div>'
      + '<div class="split" data-osplit><div class="tcard"><div class="tbl-wrap"><table class="tbl cards otbl"><thead><tr><th><label class="ck" title="Pilih semua"><input type="checkbox" data-chkall aria-label="Pilih semua pesanan"></label>No. Pesanan</th><th>Waktu</th><th>Pelanggan</th><th>No. WhatsApp</th><th>Metode</th><th>Bayar</th><th class="num">Total</th><th>Status</th><th></th></tr></thead><tbody data-orows></tbody></table></div></div><aside class="panel" data-opanel hidden></aside></div>';
    $('[data-oq]', el).addEventListener('input', debounce(e => { A.of.q = e.target.value.trim().toLowerCase(); renderPesanan(); }, 200));
    $('[data-orefresh]', el).onclick = async e => {
      const b = e.currentTarget; btnBusy(b, true, 'Memuat…');
      const r = await api('ordersAdmin', { _fresh: true });
      btnBusy(b, false);
      if (r.success) { applyOrders(r.data, true); toast('Data pesanan diperbarui', 'ok'); } else toast(r.message, 'err');
    };
    el.addEventListener('change', e => {
      const c = e.target.closest('[data-chk]'); if (c) { if (c.checked) A.ochk.add(c.dataset.chk); else A.ochk.delete(c.dataset.chk); renderBulk(); return; }
      if (e.target.matches('[data-chkall]')) { const ids = visibleOrders().map(o => o.id); if (e.target.checked) ids.forEach(i => A.ochk.add(i)); else A.ochk.clear(); renderPesanan(); }
    });
    el.addEventListener('click', e => {
      if (e.target.closest('label.ck')) { e.stopPropagation(); return; }
      const c = e.target.closest('[data-ost]'); if (c) { A.of.st = c.dataset.ost; renderPesanan(); return; }
      const n = e.target.closest('[data-next]'); if (n) { e.stopPropagation(); setStatus(n.dataset.id, n.dataset.next); return; }
      const s = e.target.closest('[data-setst]'); if (s) { setStatus(s.dataset.id, s.dataset.setst); return; }
      const p = e.target.closest('[data-paid]'); if (p) { setPaid(p.dataset.id, p.dataset.paid === '1'); return; }
      const dl = e.target.closest('[data-odel]'); if (dl) { e.stopPropagation(); deleteOrders([dl.dataset.odel]); return; }
      if (e.target.closest('[data-bulkdel]')) { deleteOrders(Array.from(A.ochk)); return; }
      if (e.target.closest('[data-bulkclear]')) { A.ochk.clear(); renderPesanan(); return; }
      if (e.target.closest('[data-oclose]')) { A.sel = ''; renderPesanan(); return; }
      if (e.target.closest('a[href^="https://"]')) return;
      const r = e.target.closest('tr[data-oid]'); if (r) { A.sel = A.sel === r.dataset.oid ? '' : r.dataset.oid; renderPesanan(); }
    });
  }
  const iniCls = s => 'c' + (Array.from(String(s)).reduce((a, c) => a + c.charCodeAt(0), 0) % 5);
  const waHref = (wa, text) => 'https://wa.me/' + String(wa || '').replace(/\D/g, '').replace(/^0/, '62') + (text ? '?text=' + encodeURIComponent(text) : '');
  const PAY_PILL = { Tunai: 'gs', Transfer: 'c', QRIS: 'bs' };
  function payCell(o) { return o.bayar ? '<span class="pill ' + (PAY_PILL[o.bayar] || 'n') + '">' + esc(o.bayar) + '</span><div class="tiny ' + (o.statusBayar === 'Lunas' ? '' : 'muted') + '" style="margin-top:3px;font-weight:600;color:' + (o.statusBayar === 'Lunas' ? 'var(--success)' : '') + '">' + esc(o.statusBayar || 'Belum Bayar') + '</div>' : '<span class="muted">—</span>'; }
  function kpiHtml(t, v, s, icn, cls, sCls) { return '<div class="kpi"><div style="min-width:0"><div class="k-t">' + t + '</div><div class="k-v">' + v + '</div><div class="k-s ' + (sCls || '') + '">' + s + '</div></div><span class="k-ic ' + cls + '">' + ic(icn, 'lg') + '</span></div>'; }
  function visibleOrders() {
    if (!A.orders) return [];
    const q = A.of.q;
    return A.orders.list.filter(o => (A.of.st === 'Semua' || o.status === A.of.st) && (!q || (o.id + ' ' + o.nama + ' ' + o.wa).toLowerCase().includes(q)));
  }
  function renderBulk() {
    const el = $('[data-view="pesanan"]'); if (!el) return;
    const ids = A.orders ? new Set(A.orders.list.map(o => o.id)) : new Set();
    Array.from(A.ochk).forEach(i => { if (!ids.has(i)) A.ochk.delete(i); });
    const n = A.ochk.size, bar = $('[data-bulk]', el);
    bar.hidden = !n;
    bar.innerHTML = n ? '<span class="bold">' + ic('check-square', 'sm') + ' ' + n + ' pesanan dipilih</span><button class="btn btn-danger btn-sm" data-bulkdel>' + ic('trash', 'sm') + 'Hapus ' + n + ' Pesanan</button><button class="btn btn-soft btn-sm" data-bulkclear>Batal pilih</button>' : '';
    const all = $('[data-chkall]', el), vis = visibleOrders();
    if (all) { all.checked = vis.length > 0 && vis.every(o => A.ochk.has(o.id)); all.indeterminate = !all.checked && vis.some(o => A.ochk.has(o.id)); }
  }
  function renderPesanan() {
    const el = $('[data-view="pesanan"]'); if (!el) return;
    const O = A.orders;
    if (!O) {
      $('[data-kpi]', el).innerHTML = Array.from({ length: 4 }, () => '<div class="kpi sk" style="height:110px"></div>').join('');
      $('[data-orows]', el).innerHTML = '<tr><td colspan="9"><div class="t-empty"><span class="spin" style="display:inline-block"></span><p>Memuat pesanan…</p></div></td></tr>';
      return;
    }
    const k = O.kpi, list = O.list;
    const aktif = list.filter(o => o.status === 'Baru' || o.status === 'Diproses').length;
    $('[data-aktif]', el).textContent = '● ' + aktif + ' Aktif';
    const d = k.selesaiDelta;
    $('[data-kpi]', el).innerHTML = kpiHtml('Pesanan Baru', k.baru, 'Perlu konfirmasi', 'bell-ring', 'c')
      + kpiHtml('Sedang Diproses', k.diproses, 'Di dapur &amp; kurir', 'pot', 'y')
      + kpiHtml('Selesai Hari Ini', k.selesaiHariIni, d == null ? 'Belum ada data kemarin' : (d >= 0 ? ic('trend-up', 'xs') + '+' : ic('trend-down', 'xs')) + d + '% dari kemarin', 'check-circle', 'o', d == null ? '' : d >= 0 ? 'up' : 'down')
      + kpiHtml('Total Omzet Masuk', rp(k.omzetHariIni), 'Rata-rata ' + rp(k.rata), 'cash', 'p');
    const counts = { Semua: list.length }; STATUS.forEach(s => { counts[s] = list.filter(o => o.status === s).length; });
    const rows = visibleOrders();
    $('[data-ochips]', el).innerHTML = ['Semua'].concat(STATUS).map(s => '<button class="fchip' + (A.of.st === s ? ' on' : '') + '" data-ost="' + s + '">' + s + ' <span class="n">' + counts[s] + '</span></button>').join('') + '<span class="note">Menampilkan ' + rows.length + ' pesanan</span>';
    const flash = A.flash || new Set(); A.flash = null;
    $('[data-orows]', el).innerHTML = rows.length ? rows.map(o => {
      const nx = NEXT[o.status];
      return '<tr class="click' + (A.sel === o.id ? ' sel' : '') + (flash.has(o.id) ? ' new-row' : '') + '" data-oid="' + esc(o.id) + '">'
        + '<td class="id"><label class="ck"><input type="checkbox" data-chk="' + esc(o.id) + '"' + (A.ochk.has(o.id) ? ' checked' : '') + ' aria-label="Pilih ' + esc(o.id) + '"></label>#' + esc(o.id) + '</td>'
        + '<td class="muted" style="white-space:nowrap">' + esc(o.jam || o.waktu.slice(11)) + ' <span class="tiny">' + esc(o.waktu.slice(5, 10).split('-').reverse().join('/')) + '</span></td>'
        + '<td data-c="full"><span class="cust"><span class="ini ' + iniCls(o.nama) + '">' + esc(initials(o.nama)) + '</span><span class="ell">' + esc(o.nama) + '</span></span></td>'
        + '<td data-c="hide"><a href="' + esc(waHref(o.wa)) + '" target="_blank" rel="noopener" class="muted">' + esc(o.wa) + '</a></td>'
        + '<td><span class="mtd">' + ic(o.metode === 'Antar' ? 'bike' : 'store', 'xs') + esc(o.metode) + (o.maps ? ' ' + ic('pin', 'xs') : '') + '</span></td>'
        + '<td>' + payCell(o) + '</td>'
        + '<td class="num bold">' + rp(o.total) + '</td>'
        + '<td><span class="pill st-pill ' + ST_PILL[o.status] + '">' + esc(o.status) + '</span></td>'
        + '<td class="num"><div class="row" style="justify-content:flex-end;gap:4px">' + (nx ? '<button class="next-btn" data-next="' + nx[0] + '" data-id="' + esc(o.id) + '">' + ic(nx[0] === 'Selesai' ? 'check' : 'chef', 'xs') + nx[1] + '</button>' : '')
        + '<button class="icon-btn del-btn" data-odel="' + esc(o.id) + '" aria-label="Hapus pesanan ' + esc(o.id) + '" title="Hapus">' + ic('trash', 'sm') + '</button></div></td></tr>';
    }).join('') : '<tr><td colspan="9"><div class="t-empty">' + ic('inbox', 'xl') + '<p style="margin-top:8px">' + (list.length ? 'Tidak ada pesanan yang cocok dengan filter.' : 'Belum ada pesanan masuk. Pesanan baru akan muncul otomatis di sini.') + '</p></div></td></tr>';
    renderBulk();
    renderOrderPanel(el);
  }
  function renderOrderPanel(el) {
    const panel = $('[data-opanel]', el), split = $('[data-osplit]', el);
    const o = A.sel && A.orders.list.find(x => x.id === A.sel);
    split.classList.toggle('open', !!o); panel.hidden = !o;
    if (!o) return;
    const lunas = o.statusBayar === 'Lunas';
    const ll = (o.lokasi || '').split(',');
    panel.innerHTML = '<div class="panel-h"><div><small>Detail Pesanan</small><h2>#' + esc(o.id) + '</h2></div><button class="icon-btn" data-oclose aria-label="Tutup">' + ic('x') + '</button></div>'
      + '<span class="pill st-pill ' + ST_PILL[o.status] + '">' + esc(o.status) + '</span>'
      + '<dl class="od-kv" style="margin:16px 0">'
      + '<dt>Waktu</dt><dd>' + esc(o.waktu) + '</dd><dt>Pelanggan</dt><dd>' + esc(o.nama) + '</dd>'
      + '<dt>WhatsApp</dt><dd><a href="' + esc(waHref(o.wa)) + '" target="_blank" rel="noopener">' + esc(o.wa) + '</a></dd>'
      + '<dt>Metode</dt><dd>' + esc(o.metode) + '</dd>' + (o.alamat ? '<dt>Alamat</dt><dd>' + esc(o.alamat) + '</dd>' : '')
      + (o.catatan ? '<dt>Catatan</dt><dd style="color:var(--accent)">' + esc(o.catatan) + '</dd>' : '') + '</dl>'
      + (o.maps ? '<div class="loc-box ok" style="margin-bottom:14px">' + (ll.length === 2 ? '<iframe class="loc-map" title="Lokasi pengantaran" loading="lazy" src="https://maps.google.com/maps?q=' + encodeURIComponent(o.lokasi) + '&z=17&output=embed"></iframe>' : '')
        + '<div class="row between" style="margin-top:10px"><span class="tiny muted">' + ic('pin', 'xs') + ' ' + esc(o.lokasi) + ' · ±' + o.akurasi + ' m</span><a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="' + esc(o.maps) + '">' + ic('map', 'xs') + 'Buka Maps</a></div></div>' : '')
      + '<div class="od-items">' + o.items.map(i => '<div class="it"><span><b>' + i.qty + 'x ' + esc(i.nama) + '</b>' + (i.varian ? '<small>' + esc(i.varian) + '</small>' : '') + '</span><b>' + (i.sub ? rp(i.sub) : 'Gratis') + '</b></div>').join('') + '</div>'
      + (o.diskon ? '<div class="sumrow"><span class="muted">Diskon ' + esc(o.promo) + '</span><span class="disc-txt">-' + rp(o.diskon) + '</span></div>' : '')
      + (o.ongkir ? '<div class="sumrow"><span class="muted">Ongkir</span><span>' + rp(o.ongkir) + '</span></div>' : '')
      + '<div class="sumrow total"><b>Total</b><b>' + rp(o.total) + '</b></div>'
      + (o.bayar ? '<div class="set-row" style="margin-top:12px"><span class="s-ic">' + ic(o.bayar === 'Tunai' ? 'cash' : o.bayar === 'QRIS' ? 'qr' : 'bank') + '</span><div class="grow"><b>' + esc(o.bayar) + '</b><small>' + (lunas ? 'Pembayaran sudah diterima' : 'Menunggu pembayaran') + '</small></div>'
        + '<button class="btn btn-sm ' + (lunas ? 'btn-soft' : 'btn-primary') + '" data-paid="' + (lunas ? '0' : '1') + '" data-id="' + esc(o.id) + '">' + (lunas ? 'Batalkan Lunas' : ic('check', 'xs') + 'Tandai Lunas') + '</button></div>' : '')
      + '<p class="muted bold tiny" style="margin:16px 0 8px">Ubah status</p><div class="st-btns">'
      + STATUS.map(s => '<button class="btn ' + (s === 'Batal' ? 'btn-danger' : s === 'Selesai' ? 'btn-primary' : 'btn-soft') + (o.status === s ? ' cur' : '') + '" data-setst="' + s + '" data-id="' + esc(o.id) + '"' + (o.status === s ? ' disabled' : '') + '>' + s + '</button>').join('') + '</div>'
      + '<p class="muted tiny" style="margin-top:8px">Batal mengembalikan stok otomatis.</p>'
      + '<a class="btn btn-wa btn-block" style="margin-top:14px" target="_blank" rel="noopener" href="' + esc(waHref(o.wa, 'Halo ' + o.nama + ', pesanan #' + o.id + ' di BANANA BESTIE ' + (o.status === 'Selesai' ? 'sudah siap! 🍌' : o.status === 'Diproses' ? 'sedang kami siapkan ya.' : 'sudah kami terima.') + ' Total ' + rp(o.total) + (o.bayar && !lunas ? ' (' + o.bayar + ')' : '') + '.')) + '">' + ic('chat', 'sm') + 'Kirim WhatsApp ke Pelanggan</a>'
      + '<button class="btn btn-danger btn-block" style="margin-top:10px" data-odel="' + esc(o.id) + '">' + ic('trash', 'sm') + 'Hapus Pesanan</button>';
  }
  async function setStatus(id, status) {
    const o = A.orders.list.find(x => x.id === id); if (!o || o.status === status) return;
    if (status === 'Batal' && !confirm('Batalkan pesanan #' + id + '? Stok akan dikembalikan.')) return;
    const prev = o.status, k = A.orders.kpi;
    const adj = (s, d) => { if (s === 'Baru') k.baru += d; if (s === 'Diproses') k.diproses += d; };
    o.status = status; adj(prev, -1); adj(status, 1); updateBadges(); renderPesanan();       // instan
    const r = await api('setOrderStatus', { id, status });
    if (!r.success) { o.status = prev; adj(status, -1); adj(prev, 1); updateBadges(); renderPesanan(); toast(r.message || 'Gagal mengubah status', 'err'); return; }
    toast('#' + id + ' → ' + status, 'ok');
    applyStok(r.data.stok);
    markStale();
  }
  function applyStok(st) { if (st && A.menu) { A.menu.items.forEach(m => { if (st[m.id] != null) m.stok = st[m.id]; }); cacheSet(uk('menu'), A.menu); renderMenu(); } }
  function markStale() { A.orders.ver = 'stale-' + Date.now(); cacheSet(uk('orders'), A.orders); Activity.last = Date.now() - 10000; Store.del('c:' + uk('rep:' + A.rep.date)); }
  async function setPaid(id, lunas) {
    const o = A.orders.list.find(x => x.id === id); if (!o) return;
    const prev = o.statusBayar; o.statusBayar = lunas ? 'Lunas' : 'Belum Bayar'; renderPesanan();
    const r = await api('setPaid', { id, lunas });
    if (!r.success) { o.statusBayar = prev; renderPesanan(); toast(r.message, 'err'); return; }
    toast('#' + id + (lunas ? ' ditandai Lunas' : ' ditandai Belum Bayar'), 'ok');
    markStale();
  }
  /** Hapus pesanan (satu atau banyak) — dipakai di Pesanan & Laporan. */
  async function deleteOrders(ids) {
    ids = ids.filter(Boolean); if (!ids.length) return false;
    const aktif = A.orders ? A.orders.list.filter(o => ids.includes(o.id) && (o.status === 'Baru' || o.status === 'Diproses')).length : 0;
    if (!confirm('Hapus ' + (ids.length === 1 ? 'pesanan #' + ids[0] : ids.length + ' pesanan') + ' secara permanen dari Google Sheets?' + (aktif ? '\n\nStok dari ' + aktif + ' pesanan yang masih Baru/Diproses akan dikembalikan.' : '') + '\n\nTindakan ini tidak bisa dibatalkan.')) return false;
    const backup = A.orders ? A.orders.list.slice() : null;
    if (A.orders) { A.orders.list = A.orders.list.filter(o => !ids.includes(o.id)); ids.forEach(i => A.ochk.delete(i)); if (ids.includes(A.sel)) A.sel = ''; updateBadges(); renderPesanan(); }
    const r = await api('deleteOrders', { ids }, { timeout: 90000 });
    if (!r.success) { if (backup) { A.orders.list = backup; updateBadges(); renderPesanan(); } toast(r.message, 'err'); return false; }
    toast(r.data.deleted + ' pesanan dihapus' + (r.data.stok ? ' · stok dikembalikan' : ''), 'ok');
    applyStok(r.data.stok);
    if (A.orders) markStale();
    if (A.rep.data) { A.rep.data.rows = A.rep.data.rows.filter(o => !ids.includes(o.id)); renderRepTable(); Store.del('c:' + uk('rep:' + A.rep.date)); }
    return true;
  }

  /* ======================= MENU & STOK ======================= */
  function mountMenu(el) {
    el.innerHTML = '<div class="v-head"><div><div class="eyebrow" style="color:var(--text-2)">Banana Bestie / Inventaris</div><h1>Kelola Menu &amp; Stok</h1></div><div class="v-tools" data-mkpi></div></div>'
      + '<div class="v-tools" style="margin-bottom:18px"><label class="search" style="flex:1">' + ic('search', 'sm') + '<input type="search" placeholder="Cari nama menu..." data-mq aria-label="Cari menu"></label>'
      + '<span class="inp" style="background:var(--surface);box-shadow:var(--shadow);border-radius:999px;min-height:48px"><select data-mkat aria-label="Kategori" style="padding:10px 4px"></select></span>'
      + '<button class="btn btn-white" data-msync title="Baca ulang dari Google Sheets">' + ic('refresh', 'sm') + '<span>Sinkron</span></button>'
      + '<button class="btn btn-primary" data-madd>' + ic('plus', 'sm') + 'Tambah Menu</button></div>'
      + '<div class="split" data-msplit><div class="tcard"><div class="tbl-wrap"><table class="tbl cards mtbl"><thead><tr><th>Foto</th><th>Nama Menu</th><th>Kategori</th><th>Harga Dasar</th><th>Stok</th><th>Status</th><th></th></tr></thead><tbody data-mrows></tbody></table></div></div><aside class="panel" data-mpanel hidden></aside></div>';
    $('[data-mq]', el).addEventListener('input', debounce(e => { A.mf.q = e.target.value.trim().toLowerCase(); renderMenu(); }, 200));
    $('[data-mkat]', el).onchange = e => { A.mf.kat = e.target.value; renderMenu(); };
    $('[data-madd]', el).onclick = () => openEditor(null);
    $('[data-msync]', el).onclick = async e => {
      const b = e.currentTarget; btnBusy(b, true);
      const r = await api('menuAdmin', { _fresh: true }); btnBusy(b, false);
      if (r.success) { A.menu = r.data; cacheSet(uk('menu'), A.menu); renderMenu(); Store.del('c:boot'); toast('Menu disinkronkan dari Google Sheets', 'ok'); } else toast(r.message, 'err');
    };
    el.addEventListener('click', e => {
      const t = e.target.closest('[data-tgl]'); if (t) { e.stopPropagation(); toggleMenu(t.dataset.tgl); return; }
      const d = e.target.closest('[data-mdel]'); if (d) { e.stopPropagation(); deleteMenu(d.dataset.mdel); return; }
      const r = e.target.closest('tr[data-mid]'); if (r) openEditor(r.dataset.mid);
    });
  }
  function renderMenu() {
    const el = $('[data-view="menu"]'); if (!el || !$('[data-mrows]', el)) return;
    if (!A.menu) { $('[data-mrows]', el).innerHTML = '<tr><td colspan="6"><div class="t-empty"><span class="spin" style="display:inline-block"></span><p>Memuat menu…</p></div></td></tr>'; return; }
    const items = A.menu.items, low = items.filter(m => m.aktif && m.stok <= 5).length;
    $('[data-mkpi]', el).innerHTML = '<div class="kpi" style="padding:12px 16px"><span class="k-ic o" style="width:44px;height:44px;border-radius:50%;margin:0">' + ic('menu', 'sm') + '</span><div><div class="k-t">Total Menu</div><b style="font-size:18px">' + items.length + ' Item</b></div></div>'
      + '<div class="kpi" style="padding:12px 16px"><span class="k-ic r" style="width:44px;height:44px;border-radius:50%;margin:0">' + ic('alert', 'sm') + '</span><div><div class="k-t">Stok Menipis</div><b style="font-size:18px;color:var(--danger)">' + low + ' Item</b></div></div>';
    const sel = $('[data-mkat]', el), kats = A.menu.kategori;
    if (sel.dataset.sig !== kats.join('|')) { sel.dataset.sig = kats.join('|'); sel.innerHTML = '<option value="">Semua Kategori</option>' + kats.map(k => '<option>' + esc(k) + '</option>').join(''); sel.value = A.mf.kat; }
    const q = A.mf.q;
    const rows = items.filter(m => (!A.mf.kat || m.kat === A.mf.kat) && (!q || (m.nama + ' ' + m.id).toLowerCase().includes(q)));
    $('[data-mrows]', el).innerHTML = rows.length ? rows.map(m => '<tr class="click' + (A.edit && A.edit.id === m.id ? ' sel' : '') + '" data-mid="' + esc(m.id) + '">'
      + '<td data-c="hide"><div class="thumb-s">' + photoHtml(m, 120) + '</div></td>'
      + '<td data-c="full"><div class="row"><div class="thumb-s" style="display:none" data-mobile-thumb></div><div><b>' + esc(m.nama) + '</b><div class="muted tiny">' + esc(m.id) + (m.badge ? ' · ' + esc(m.badge) : '') + ' · ' + (m.varian.length ? m.varian.length + ' varian' : 'tanpa varian') + '</div></div></div></td>'
      + '<td><span class="pill bs">' + esc(m.kat) + '</span></td>'
      + '<td class="bold" style="white-space:nowrap">' + rp(m.harga) + '</td>'
      + '<td>' + (m.stok <= 0 ? '<span class="stok-warn">' + ic('alert', 'xs') + '0 · Habis</span>' : m.stok <= 5 ? '<span class="stok-warn">' + ic('alert', 'xs') + m.stok + ' tersisa</span>' : '<b>' + m.stok + '</b>') + '</td>'
      + '<td><button class="tgl' + (m.aktif ? ' on' : '') + '" data-tgl="' + esc(m.id) + '" role="switch" aria-checked="' + m.aktif + '" aria-label="' + (m.aktif ? 'Nonaktifkan ' : 'Aktifkan ') + esc(m.nama) + '"></button></td>'
      + '<td class="num"><button class="icon-btn del-btn" data-mdel="' + esc(m.id) + '" aria-label="Hapus ' + esc(m.nama) + '" title="Hapus menu">' + ic('trash', 'sm') + '</button></td></tr>').join('')
      : '<tr><td colspan="7"><div class="t-empty">' + ic('search', 'xl') + '<p>Menu tidak ditemukan.</p></div></td></tr>';
  }
  async function toggleMenu(id) {
    const m = A.menu.items.find(x => x.id === id); if (!m) return;
    m.aktif = !m.aktif; renderMenu();
    const r = await api('toggleMenu', { id, aktif: m.aktif });
    if (!r.success) { m.aktif = !m.aktif; renderMenu(); toast(r.message, 'err'); return; }
    A.menu = r.data.menu; cacheSet(uk('menu'), A.menu); Store.del('c:boot'); renderMenu();
    toast(m.nama + (m.aktif ? ' diaktifkan' : ' dinonaktifkan'), 'ok');
  }
  async function deleteMenu(id) {
    const m = A.menu.items.find(x => x.id === id); if (!m) return;
    if (!confirm('Hapus menu "' + m.nama + '" beserta ' + m.varian.length + ' variannya?' + (m.foto ? '\nFoto menu di Google Drive juga dipindahkan ke Sampah.' : '') + '\n\nRiwayat pesanan lama tetap aman. Tindakan ini tidak bisa dibatalkan.\n(Tip: gunakan sakelar Status untuk menyembunyikan sementara.)')) return;
    const backup = A.menu.items.slice();
    A.menu.items = A.menu.items.filter(x => x.id !== id);
    if (A.edit && A.edit.id === id) A.edit = null;
    renderEditor(); renderMenu();
    const r = await api('deleteMenu', { id });
    if (!r.success) { A.menu.items = backup; renderMenu(); toast(r.message, 'err'); return; }
    A.menu = r.data.menu; cacheSet(uk('menu'), A.menu); Store.del('c:boot'); renderMenu();
    toast('Menu "' + m.nama + '" dihapus', 'ok');
  }
  function openEditor(id) {
    const m = id ? A.menu.items.find(x => x.id === id) : null;
    A.edit = m ? JSON.parse(JSON.stringify(m)) : { id: '', nama: '', kat: A.menu.kategori[0] || '', harga: '', stok: '', aktif: true, badge: '', desk: '', rating: 4.8, fotoUrl: '', foto: '', varian: [] };
    renderEditor(); renderMenu();
  }
  function renderEditor() {
    const el = $('[data-view="menu"]'), panel = $('[data-mpanel]', el), split = $('[data-msplit]', el);
    const E = A.edit;
    split.classList.toggle('open', !!E); panel.hidden = !E;
    if (!E) return;
    const grupList = Array.from(new Set(A.menu.items.flatMap(m => m.varian.map(v => v.grup)).concat(['Pilih Rasa / Topping', 'Tambahan'])));
    panel.innerHTML = '<div class="panel-h"><div><small>Detail Produk</small><h2>' + (E.id ? 'Edit Menu: ' + esc(E.nama) : 'Tambah Menu Baru') + '</h2></div><button class="icon-btn" data-eclose aria-label="Tutup">' + ic('x') + '</button></div>'
      + '<form data-eform novalidate>'
      + '<label class="field" data-f="nama"><span class="lbl"><span>Nama Menu<span class="req">*</span></span></span><span class="inp"><input name="nama" value="' + esc(E.nama) + '" maxlength="80" required></span><span class="f-err"></span></label>'
      + '<label class="field" data-f="kat"><span class="lbl"><span>Kategori<span class="req">*</span></span></span><span class="inp"><input name="kat" list="katlist" value="' + esc(E.kat) + '" maxlength="40"><datalist id="katlist">' + A.menu.kategori.map(k => '<option value="' + esc(k) + '">').join('') + '</datalist>' + ic('chev-down', 'sm') + '</span><span class="f-err"></span></label>'
      + '<div class="f2" style="margin-top:14px"><label class="field" data-f="harga"><span class="lbl"><span>Harga Dasar (Rp)<span class="req">*</span></span></span><span class="inp"><input name="harga" inputmode="numeric" value="' + esc(E.harga) + '"></span><span class="f-err"></span></label>'
      + '<label class="field" data-f="stok"><span class="lbl"><span>Stok<span class="req">*</span></span></span><span class="inp"><input name="stok" inputmode="numeric" value="' + esc(E.stok) + '"></span><span class="f-err"></span></label></div>'
      + '<div class="f2" style="margin-top:14px"><label class="field"><span class="lbl">Badge</span><span class="inp"><select name="badge">' + ['', 'Bestseller', 'Promo', 'Baru'].map(b => '<option value="' + b + '"' + (E.badge === b ? ' selected' : '') + '>' + (b || 'Tanpa badge') + '</option>').join('') + '</select></span></label>'
      + '<label class="field"><span class="lbl">Rating</span><span class="inp"><input name="rating" inputmode="decimal" value="' + esc(E.rating || '') + '"></span></label></div>'
      + '<label class="field" style="margin-top:14px"><span class="lbl"><span>Deskripsi</span><span class="opt-t">Opsional</span></span><span class="inp"><textarea name="desk" rows="2" maxlength="300">' + esc(E.desk) + '</textarea></span></label>'
      + '<div class="field" style="margin-top:14px"><span class="lbl">Foto Menu</span><label class="drop" data-drop>' + (E.foto ? '<img class="prev" src="https://drive.google.com/thumbnail?id=' + esc(E.foto) + '&sz=w600" alt="" referrerpolicy="no-referrer">' : '<span class="d-ic">' + ic('upload') + '</span>')
      + '<b data-dtxt>' + (E.foto ? 'Ganti foto' : 'Seret &amp; lepas foto di sini') + '</b><div class="muted tiny">atau klik untuk memilih file (PNG, JPG maks. 2MB) — otomatis dikecilkan</div><input type="file" accept="image/png,image/jpeg,image/webp" data-file></label>'
      + '<span class="inp" style="margin-top:8px;min-height:44px">' + ic('image', 'sm') + '<input name="fotoUrl" placeholder="atau tempel link Google Drive" value="' + esc(E.fotoUrl) + '" style="font-size:13px;padding:10px 0"></span></div>'
      + '<div class="row between" style="margin-top:18px"><span class="lbl" style="margin:0">Varian &amp; Topping</span><button type="button" class="link" data-vadd>' + ic('plus', 'xs') + ' Tambah Varian</button></div>'
      + '<div data-vlist style="margin-top:8px"></div><datalist id="gruplist">' + grupList.map(g => '<option value="' + esc(g) + '">').join('') + '</datalist>'
      + '<label class="set-row" style="margin-top:16px;cursor:pointer"><div class="grow"><b>Tampilkan di katalog</b><small>Nonaktif = disembunyikan dari pelanggan</small></div><input type="checkbox" name="aktif" ' + (E.aktif ? 'checked' : '') + ' style="width:22px;height:22px;accent-color:#4CAF50"></label>'
      + '<button class="btn btn-primary btn-lg btn-block" style="margin-top:18px" data-esave>' + ic('check-circle', 'sm') + 'Simpan Perubahan</button>'
      + (E.id ? '<button type="button" class="btn btn-danger btn-block" style="margin-top:10px" data-edel>' + ic('trash', 'sm') + 'Hapus Menu Ini</button>' : '') + '</form>';
    renderVarian(panel);
    const form = $('[data-eform]', panel);
    form.addEventListener('input', e => {
      const n = e.target.name;
      if (n && n in E) E[n] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (n === 'aktif') E.aktif = e.target.checked;
      if (n === 'harga' || n === 'stok') e.target.value = e.target.value.replace(/\D/g, '');
      const vi = e.target.closest('[data-vi]');
      if (vi) { const v = E.varian[+vi.dataset.vi], k = e.target.dataset.k; v[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; }
      if (n === 'fotoUrl') { const mm = e.target.value.match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/); E.foto = mm ? (mm[1] || mm[2]) : ''; }
    });
    form.addEventListener('click', e => {
      if (e.target.closest('[data-vadd]')) { const opt = E.varian.find(v => !v.wajib); E.varian.push({ id: '', nama: '', harga: 0, grup: opt ? opt.grup : 'Pilih Rasa / Topping', wajib: false }); renderVarian(panel); const ins = $$('[data-vi] input[data-k="nama"]', panel); if (ins.length) ins[ins.length - 1].focus(); }
      const d = e.target.closest('[data-vdel]'); if (d) { E.varian.splice(+d.dataset.vdel, 1); renderVarian(panel); }
    });
    form.addEventListener('submit', e => { e.preventDefault(); saveMenu(); });
    const ed = $('[data-edel]', panel); if (ed) ed.onclick = () => deleteMenu(E.id);
    $('[data-eclose]', panel).onclick = () => { A.edit = null; renderEditor(); renderMenu(); };
    const drop = $('[data-drop]', panel), file = $('[data-file]', panel);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
    drop.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) uploadPhoto(e.dataTransfer.files[0]); });
    file.onchange = () => { if (file.files[0]) uploadPhoto(file.files[0]); };
    if (innerWidth >= 1024) panel.scrollTop = 0;
  }
  function renderVarian(panel) {
    const E = A.edit;
    $('[data-vlist]', panel).innerHTML = E.varian.length ? E.varian.map((v, i) => '<div class="vblock" data-vi="' + i + '"><div class="vrow"><span class="inp"><input data-k="nama" value="' + esc(v.nama) + '" placeholder="Nama varian" aria-label="Nama varian" maxlength="60"></span>'
      + '<span class="inp">+<input data-k="harga" inputmode="numeric" value="' + esc(v.harga) + '" aria-label="Tambahan harga"></span>'
      + '<button type="button" class="icon-btn" data-vdel="' + i + '" aria-label="Hapus varian" style="color:var(--danger)">' + ic('trash', 'sm') + '</button>'
      + '<div class="vmeta"><span class="inp" style="min-height:40px"><input data-k="grup" list="gruplist" value="' + esc(v.grup) + '" placeholder="Grup (mis. Level Pedas)" aria-label="Grup varian" style="font-size:13px"></span><label class="chk"><input type="checkbox" data-k="wajib"' + (v.wajib ? ' checked' : '') + '>Wajib pilih 1</label></div></div></div>').join('')
      : '<p class="muted tiny">Belum ada varian. Varian dalam grup yang sama dengan centang "Wajib pilih 1" tampil sebagai pilihan tunggal (mis. Level Pedas); tanpa centang tampil sebagai topping opsional.</p>';
  }
  function resizeImage(file, max) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('File bukan gambar yang valid')); };
      img.src = url;
    });
  }
  async function uploadPhoto(file) {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { toast('Format harus PNG/JPG/WEBP', 'err'); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Foto terlalu besar (maks. 8 MB sebelum dikecilkan)', 'err'); return; }
    const panel = $('[data-mpanel]'), txt = $('[data-dtxt]', panel);
    txt.innerHTML = '<span class="spin" style="display:inline-block;vertical-align:middle"></span> Mengunggah…';
    try {
      const data = await resizeImage(file, 1200);
      const r = await api('uploadPhoto', { name: (A.edit.nama || 'menu').slice(0, 40), mime: 'image/jpeg', b64: data.split(',')[1] }, { timeout: 90000 });
      if (!r.success) throw new Error(r.message);
      A.edit.fotoUrl = r.data.url; A.edit.foto = r.data.id;
      renderEditor();
      toast(r.data.publik ? 'Foto terunggah ke Drive' : 'Foto terunggah, tapi gagal dibagikan publik — atur berbagi folder Drive.', r.data.publik ? 'ok' : 'err');
    } catch (e) { txt.textContent = 'Gagal: ' + e.message; toast(e.message, 'err'); }
  }
  async function saveMenu() {
    const E = A.edit, panel = $('[data-mpanel]'), form = $('[data-eform]', panel);
    const errs = {};
    if (String(E.nama).trim().length < 2) errs.nama = 'Nama menu wajib diisi.';
    if (!String(E.kat).trim()) errs.kat = 'Kategori wajib diisi.';
    if (E.harga === '' || isNaN(+E.harga)) errs.harga = 'Isi harga (angka).';
    if (E.stok === '' || isNaN(+E.stok)) errs.stok = 'Isi stok (angka).';
    $$('.field[data-f]', form).forEach(f => { const m = errs[f.dataset.f]; f.classList.toggle('err', !!m); $('.f-err', f).textContent = m || ''; });
    if (Object.keys(errs).length) { toast('Periksa isian yang ditandai', 'err'); return; }
    const btn = $('[data-esave]', panel); btnBusy(btn, true, 'Menyimpan…');
    const r = await api('saveMenu', { menu: { id: E.id, nama: E.nama, kat: E.kat, harga: +E.harga, stok: +E.stok, aktif: E.aktif, badge: E.badge, desk: E.desk, rating: E.rating, fotoUrl: E.fotoUrl }, varian: E.varian.filter(v => String(v.nama).trim()).map(v => ({ id: v.id, nama: v.nama, harga: +v.harga || 0, grup: v.grup, wajib: !!v.wajib })) });
    btnBusy(btn, false);
    if (!r.success) { if (r.data && r.data.fields) Object.keys(r.data.fields).forEach(k => { const f = $('[data-f="' + k + '"]', form); if (f) { f.classList.add('err'); $('.f-err', f).textContent = r.data.fields[k]; } }); toast(r.message, 'err'); return; }
    A.menu = r.data.menu; cacheSet(uk('menu'), A.menu); Store.del('c:boot');
    toast((E.id ? 'Perubahan disimpan: ' : 'Menu ditambahkan: ') + E.nama, 'ok');
    A.edit = null; renderEditor(); renderMenu();
  }

  /* ======================= LAPORAN ======================= */
  function mountLaporan(el) {
    el.innerHTML = '<div class="v-head"><div><h1>Laporan Penjualan Harian</h1><p>Ringkasan transaksi dan performa penjualan harian</p></div>'
      + '<div class="v-tools"><span class="inp" style="background:var(--surface);border:1px solid var(--border);min-height:48px">' + ic('calendar', 'sm') + '<input type="date" data-rdate aria-label="Tanggal laporan" max="' + todayStr() + '" value="' + A.rep.date + '"></span>'
      + '<button class="btn btn-line" data-xls>' + ic('excel', 'sm') + 'Unduh Excel</button><button class="btn btn-line" data-pdf>' + ic('pdf', 'sm') + 'Unduh PDF</button></div></div>'
      + '<div class="kpis k3" data-rkpi></div>'
      + '<div class="tcard" style="margin-bottom:22px"><div class="tcard-h"><div><h2>Penjualan per Jam</h2><p class="muted tiny" data-rsub></p></div><div class="row"><span class="chart-note" data-rnote>' + (matchMedia('(hover: none)').matches ? 'Ketuk batang grafik untuk detail' : 'Arahkan kursor ke batang grafik untuk detail') + '</span><button class="btn btn-soft btn-sm" data-rtable aria-pressed="false">' + ic('scroll', 'xs') + 'Tabel</button></div></div><div class="chart" data-chart></div></div>'
      + '<div class="tcard"><div class="tcard-h"><div><h2>Daftar Transaksi</h2><p class="muted tiny" data-rtsub></p></div><div class="v-tools"><label class="search" style="min-width:220px">' + ic('search', 'sm') + '<input type="search" placeholder="Cari ID atau pelanggan..." data-rq></label>'
      + '<span class="inp" style="min-height:48px;border:1px solid var(--border);background:var(--surface)"><select data-rst aria-label="Filter status"><option value="Semua">Semua Status</option>' + STATUS.map(s => '<option>' + s + '</option>').join('') + '</select></span>'
      + '<span class="inp" style="min-height:48px;border:1px solid var(--border);background:var(--surface)"><select data-rpay aria-label="Filter pembayaran"><option value="Semua">Semua Metode</option><option>Tunai</option><option>Transfer</option><option>QRIS</option></select></span></div></div>'
      + '<div class="pay-sum" data-rpaysum></div>'
      + '<div class="tbl-wrap"><table class="tbl cards"><thead><tr><th>ID Pesanan</th><th>Waktu</th><th>Pelanggan</th><th>Menu Dipesan</th><th>Metode</th><th>Bayar</th><th class="num">Total</th><th>Status</th><th></th></tr></thead><tbody data-rrows></tbody></table></div></div>';
    $('[data-rdate]', el).onchange = e => { A.rep.date = e.target.value || todayStr(); loadReport(); };
    $('[data-rq]', el).addEventListener('input', debounce(e => { A.rep.q = e.target.value.trim().toLowerCase(); renderRepTable(); }, 200));
    $('[data-rst]', el).onchange = e => { A.rep.st = e.target.value; renderRepTable(); };
    $('[data-rpay]', el).onchange = e => { A.rep.pay = e.target.value; renderRepTable(); };
    el.addEventListener('click', e => { const d = e.target.closest('[data-rdel]'); if (d) deleteOrders([d.dataset.rdel]); });
    $('[data-rtable]', el).onclick = e => { A.rep.table = !A.rep.table; e.currentTarget.setAttribute('aria-pressed', String(A.rep.table)); renderChart(); };
    $('[data-xls]', el).onclick = exportExcel;
    $('[data-pdf]', el).onclick = exportPdf;
  }
  function loadReport() {
    const d = A.rep.date, today = d === todayStr();
    const chart = $('[data-chart]'); if (chart) chart.style.opacity = A.rep.data ? '.55' : '';
    return swr(uk('rep:' + d), 'report', { date: d }, data => { if (A.rep.date === d) { A.rep.data = data; renderReport(); } }, {
      fresh: today ? 30000 : 600000,
      onError: r => { $('[data-chart]').innerHTML = '<div class="t-empty">' + esc(r.message) + ' <button class="btn btn-soft btn-sm" onclick="Admin.loadReport()">Coba lagi</button></div>'; }
    }).then(() => { const c = $('[data-chart]'); if (c) c.style.opacity = ''; });
  }
  function delta(x, label) { return x == null ? '<span class="k-s">Tidak ada data ' + label + '</span>' : '<span class="k-s ' + (x >= 0 ? 'up' : 'down') + '">' + ic(x >= 0 ? 'trend-up' : 'trend-down', 'xs') + (x >= 0 ? '+' : '') + String(x).replace('.', ',') + '% dari ' + label + '</span>'; }
  function renderReport() {
    const R = A.rep.data, el = $('[data-view="laporan"]'); if (!R || !el) return;
    const t = R.ringkas, top = R.top[0];
    $('[data-rkpi]', el).innerHTML = '<div class="kpi"><div style="min-width:0"><div class="k-t">Total Pesanan</div><div class="k-v">' + t.pesanan + '</div>' + delta(t.pesananDelta, 'kemarin') + '</div><span class="k-ic y">' + ic('bag', 'lg') + '</span></div>'
      + '<div class="kpi"><div style="min-width:0"><div class="k-t">Total Omzet</div><div class="k-v">' + rp(t.omzet) + '</div>' + delta(t.omzetDelta, 'kemarin') + '</div><span class="k-ic g">' + ic('wallet', 'lg') + '</span></div>'
      + '<div class="kpi"><div style="min-width:0"><div class="k-t">Menu Terlaris</div><div class="k-v" style="font-size:20px" title="' + esc(top ? top.nama : '') + '">' + esc(top ? top.nama : '—') + '</div><span class="k-s">' + (top ? top.qty + ' porsi terjual' : 'Belum ada penjualan') + '</span></div><span class="k-ic o">' + ic('star', 'lg') + '</span></div>';
    $('[data-rsub]', el).textContent = 'Distribusi omzet dari pukul ' + R.hourly[0].jam + ' hingga ' + R.hourly[R.hourly.length - 1].jam + ' · ' + R.label;
    renderChart(); renderRepTable();
  }
  function renderChart() {
    const R = A.rep.data, box = $('[data-chart]'); if (!R || !box) return;
    const H = R.hourly, max = Math.max(1, ...H.map(h => h.omzet));
    const step = niceStep(max), top = Math.ceil(max / step) * step;
    const peak = H.reduce((a, h, i) => (h.omzet > H[a].omzet ? i : a), 0);
    $('[data-rnote]').hidden = A.rep.table;
    if (A.rep.table) {
      box.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Jam</th><th class="num">Jumlah Pesanan</th><th class="num">Omzet</th></tr></thead><tbody>' + H.map(h => '<tr><td>' + h.jam + '</td><td class="num">' + h.n + '</td><td class="num">' + rp(h.omzet) + '</td></tr>').join('') + '</tbody></table></div>';
      return;
    }
    let grid = '';
    for (let v = step; v <= top; v += step) grid += '<div class="gl" style="bottom:' + (v / top * 100) + '%"><span>' + rpk(v) + '</span></div>';
    box.innerHTML = '<div class="bars" role="img" aria-label="Grafik omzet per jam ' + esc(R.label) + '. Puncak pukul ' + H[peak].jam + ' sebesar ' + rp(H[peak].omzet) + '.">' + grid
      + H.map((h, i) => { const pct = h.omzet / top * 100; return '<div class="bar' + (i === peak && h.omzet ? ' peak' : '') + '" tabindex="0" data-i="' + i + '" style="--h:' + pct + '%" aria-label="' + h.jam + ': ' + rp(h.omzet) + ', ' + h.n + ' pesanan"><i style="height:' + pct + '%"></i>' + (i === peak && h.omzet ? '<span class="peak-l">Puncak · ' + rpk(h.omzet) + '</span>' : '') + '</div>'; }).join('')
      + '</div><div class="xlab">' + H.map(h => '<span>' + h.jam + '</span>').join('') + '</div><div class="tip" hidden></div>';
    const tip = $('.tip', box), bars = $('.bars', box);
    const showTip = b => {
      const h = H[+b.dataset.i], r = b.getBoundingClientRect(), br = box.getBoundingClientRect(), bh = $('i', b).getBoundingClientRect();
      tip.textContent = '';
      const v = document.createElement('b'); v.textContent = rp(h.omzet);
      tip.append(v, document.createTextNode('Pukul ' + h.jam + ' · ' + h.n + ' pesanan'));
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(r.left - br.left + r.width / 2, 80), br.width - 80) + 'px';
      tip.style.top = (bh.top - br.top - 8) + 'px';
    };
    bars.addEventListener('pointerover', e => { const b = e.target.closest('.bar'); if (b) showTip(b); });
    bars.addEventListener('pointerleave', () => { tip.hidden = true; });
    bars.addEventListener('focusin', e => { const b = e.target.closest('.bar'); if (b) showTip(b); });
    bars.addEventListener('focusout', () => { tip.hidden = true; });
  }
  function niceStep(max) { const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
  function repRows() {
    const R = A.rep.data; if (!R) return [];
    const q = A.rep.q;
    const pay = A.rep.pay || 'Semua';
    return R.rows.filter(o => (A.rep.st === 'Semua' || o.status === A.rep.st) && (pay === 'Semua' || o.bayar === pay) && (!q || (o.id + ' ' + o.nama).toLowerCase().includes(q)));
  }
  function renderRepTable() {
    const R = A.rep.data, el = $('[data-view="laporan"]'); if (!R) return;
    const rows = repRows();
    $('[data-rpaysum]', el).innerHTML = (R.perBayar || []).map(b => '<span class="pill ' + (PAY_PILL[b.bayar] || 'n') + '">' + esc(b.bayar) + ' · ' + b.n + ' pesanan · ' + rp(b.omzet) + '</span>').join('');
    $('[data-rtsub]', el).textContent = 'Menampilkan ' + rows.length + ' dari ' + R.rows.length + ' pesanan pada ' + R.label + ' · Selesai ' + R.ringkas.selesai + ' · Batal ' + R.ringkas.batal + ' · Omzet tidak termasuk Batal';
    $('[data-rrows]', el).innerHTML = rows.length ? rows.map(o => '<tr><td class="id b">#' + esc(o.id) + '</td><td class="muted">' + esc(o.jam) + '</td><td class="bold">' + esc(o.nama) + '</td><td data-c="full" class="muted" style="max-width:340px">' + esc(o.menu) + '</td><td><span class="mtd">' + esc(o.metode) + '</span></td><td>' + payCell(o) + '</td><td class="num bold">' + rp(o.total) + '</td><td><span class="pill st-pill ' + ST_PILL[o.status] + '">' + esc(o.status) + '</span></td>'
      + '<td class="num"><button class="icon-btn del-btn" data-rdel="' + esc(o.id) + '" aria-label="Hapus transaksi ' + esc(o.id) + '" title="Hapus">' + ic('trash', 'sm') + '</button></td></tr>').join('')
      : '<tr><td colspan="9"><div class="t-empty">' + ic('inbox', 'xl') + '<p>Belum ada transaksi pada tanggal ini.</p></div></td></tr>';
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  async function exportExcel(e) {
    const R = A.rep.data; if (!R) { toast('Laporan belum dimuat', 'err'); return; }
    const b = e.currentTarget; btnBusy(b, true);
    try {
      await loadScript('./js/xlsx.js?v=' + APP_VER);
      const rows = repRows();
      const sheet1 = [['Laporan Penjualan Harian — ' + R.toko], [R.outlet + ' · ' + R.label], [],
        ['Total Pesanan', R.ringkas.pesanan], ['Total Omzet', R.ringkas.omzet], ['Rata-rata per Pesanan', R.ringkas.rata], ['Selesai', R.ringkas.selesai], ['Batal', R.ringkas.batal], ['Menu Terlaris', R.top[0] ? R.top[0].nama + ' (' + R.top[0].qty + ' porsi)' : '-'], [],
        { h: true, r: ['ID Pesanan', 'Jam', 'Pelanggan', 'No. WhatsApp', 'Menu Dipesan', 'Metode', 'Pembayaran', 'Status Bayar', 'Promo', 'Diskon', 'Total', 'Status'] }]
        .concat(rows.map(o => [o.id, o.jam, o.nama, o.wa, o.menu, o.metode, o.bayar || '', o.statusBayar || '', o.promo || '', o.diskon || 0, o.total, o.status]));
      (R.perBayar || []).forEach((b, i) => sheet1.splice(9 + i, 0, ['Omzet ' + b.bayar, b.omzet]));
      const sheet2 = [{ h: true, r: ['Jam', 'Jumlah Pesanan', 'Omzet'] }].concat(R.hourly.map(h => [h.jam, h.n, h.omzet]));
      const sheet3 = [{ h: true, r: ['Peringkat', 'Menu', 'Porsi Terjual'] }].concat(R.top.map((t, i) => [i + 1, t.nama, t.qty]));
      download(XLSXMini.build([{ name: 'Transaksi', rows: sheet1, widths: [20, 10, 22, 16, 50, 16, 12, 12, 12, 12, 14, 12] }, { name: 'Per Jam', rows: sheet2, widths: [10, 16, 16] }, { name: 'Menu Terlaris', rows: sheet3, widths: [12, 34, 16] }]), 'Laporan-BananaBestie-' + R.date + '.xlsx');
      toast('Excel diunduh', 'ok');
    } catch (err) { toast('Gagal membuat Excel: ' + err.message, 'err'); }
    btnBusy(b, false);
  }
  async function exportPdf(e) {
    const b = e.currentTarget; btnBusy(b, true, 'Membuat PDF…');
    const r = await api('reportPdf', { date: A.rep.date }, { timeout: 60000 });
    btnBusy(b, false);
    if (!r.success) { toast(r.message, 'err'); return; }
    const bin = atob(r.data.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    download(new Blob([u8], { type: 'application/pdf' }), r.data.name);
    toast('PDF diunduh', 'ok');
  }

  /* ======================= PENGATURAN ======================= */
  const SET_GROUPS = [
    ['Profil Toko', 'store', [['Nama_Toko', 'Nama Toko'], ['Nama_Outlet', 'Nama Outlet'], ['Tagline', 'Tagline'], ['Instagram', 'Instagram (tanpa @)'], ['Alamat_Toko', 'Alamat Outlet', 'area'], ['Tentang', 'Tentang Toko', 'area']]],
    ['WhatsApp', 'chat', [['No_WA_Admin', 'No. WA Admin — penerima pesanan', 'tel'], ['No_WA_Toko', 'No. WA Toko — pertanyaan umum', 'tel'], ['WA_Otomatis', 'Setelah pesan, pelanggan langsung diarahkan ke WA admin', 'bool']]],
    ['Operasional', 'clock', [['Terima_Pesanan', 'Toko sedang menerima pesanan', 'bool'], ['Jam_Buka', 'Jam Buka', 'time'], ['Jam_Tutup', 'Jam Tutup', 'time'], ['Zona_Waktu_Label', 'Label Zona Waktu'], ['Estimasi_Menit', 'Estimasi Siap (menit)', 'num'], ['Kategori', 'Urutan Kategori (pisahkan koma)', 'area']]],
    ['Pengantaran', 'bike', [['Ongkir_Antar', 'Ongkir Antar (Rp) — 0 = dikonfirmasi via WA', 'num'], ['Akurasi_Lokasi_Maks', 'Batas akurasi GPS pelanggan (meter)', 'num']]],
    ['Pembayaran', 'wallet', [['Bayar_Tunai', 'Tunai', 'bool'], ['Bayar_Transfer', 'Transfer Bank', 'bool'], ['Bank_Nama', 'Nama Bank'], ['Bank_Rekening', 'Nomor Rekening', 'tel'], ['Bank_Atas_Nama', 'Atas Nama Rekening'], ['Bayar_QRIS', 'QRIS', 'bool'], ['QRIS_Foto', 'Gambar QRIS', 'qris']]],
    ['Notifikasi Email', 'send', [['Email_Notifikasi', 'Kirim email ke admin setiap ada pesanan baru', 'bool'], ['Email_Tujuan', 'Email tujuan (kosong = semua admin, pisahkan koma)']]]
  ];
  function mountSettings(el) {
    A.set = { data: null, draft: {} };
    el.innerHTML = '<div class="v-head"><div><div class="eyebrow" style="color:var(--text-2)">Banana Bestie / Pengaturan</div><h1>Pengaturan</h1><p>Profil toko, WhatsApp, pembayaran, admin, dan promo</p></div>'
      + '<div class="v-tools"><button class="btn btn-white" data-sreload>' + ic('refresh', 'sm') + 'Muat Ulang</button><button class="btn btn-primary" data-ssave>' + ic('save', 'sm') + 'Simpan Pengaturan</button></div></div>'
      + '<div data-sbody><div class="t-empty"><span class="spin" style="display:inline-block"></span><p>Memuat pengaturan…</p></div></div>'
      + '<div class="save-bar" data-sbar hidden><span class="bold">Ada perubahan yang belum disimpan</span><button class="btn btn-soft btn-sm" data-sundo>Batalkan</button><button class="btn btn-primary btn-sm" data-ssave>' + ic('save', 'xs') + 'Simpan</button></div>';
    el.addEventListener('input', e => {
      const k = e.target.dataset.sk; if (!k) return;
      A.set.draft[k] = e.target.value; markDirty(el);
      const f = e.target.closest('.field'); if (f) f.classList.remove('err');
    });
    el.addEventListener('click', e => {
      const t = e.target.closest('button[data-sk]');
      if (t) { const k = t.dataset.sk, cur = sVal(k) === 'TRUE'; A.set.draft[k] = cur ? 'FALSE' : 'TRUE'; t.classList.toggle('on', !cur); t.setAttribute('aria-checked', String(!cur)); markDirty(el); return; }
      if (e.target.closest('[data-ssave]')) { saveSettings(el); return; }
      if (e.target.closest('[data-sundo]')) { A.set.draft = {}; renderSettings(); return; }
      if (e.target.closest('[data-sreload]')) { loadSettings(true); return; }
      if (e.target.closest('[data-qdel]')) { A.set.draft.QRIS_Foto = ''; markDirty(el); renderSettings(true); return; }
      const ad = e.target.closest('[data-adel]'); if (ad) { deleteAdmin(ad.dataset.adel); return; }
      if (e.target.closest('[data-aadd]')) { addAdmin(el); return; }
      const pe = e.target.closest('[data-pedit]'); if (pe) { openPromo(pe.dataset.pedit); return; }
      if (e.target.closest('[data-padd]')) { openPromo(''); return; }
      const pd = e.target.closest('[data-pdel]'); if (pd) { deletePromo(pd.dataset.pdel); return; }
    });
    el.addEventListener('change', e => { if (e.target.matches('[data-qfile]') && e.target.files[0]) uploadQris(e.target.files[0]); });
  }
  function sVal(k) { if (k in A.set.draft) return A.set.draft[k]; const r = A.set.data && A.set.data.settings.find(x => x.k === k); return r ? r.v : ''; }
  function markDirty(el) { const bar = $('[data-sbar]', el); if (bar) bar.hidden = !Object.keys(A.set.draft).length; }
  function loadSettings(force) {
    return swr(uk('settings'), 'settingsAdmin', {}, d => { A.set.data = d; renderSettings(); }, { fresh: 60000, force, onError: r => { $('[data-sbody]').innerHTML = '<div class="t-empty">' + esc(r.message) + '</div>'; } });
  }
  function renderSettings(keepDraft) {
    const el = $('[data-view="pengaturan"]'), D = A.set.data; if (!el || !D) return;
    if (!keepDraft) { /* draft dipertahankan bila ada */ }
    const ket = {}; D.settings.forEach(x => { ket[x.k] = x.ket; });
    const field = ([k, label, type]) => {
      const v = sVal(k);
      if (type === 'bool') return '<div class="set-row" style="margin-top:10px"><div class="grow"><b style="font-size:14px">' + esc(label) + '</b></div><button type="button" class="tgl' + (v === 'TRUE' ? ' on' : '') + '" data-sk="' + k + '" role="switch" aria-checked="' + (v === 'TRUE') + '" aria-label="' + esc(label) + '"></button></div>';
      if (type === 'qris') {
        const id = (String(v).match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/) || []).slice(1).find(Boolean);
        return '<div class="field" data-skf="' + k + '" style="margin-top:14px"><span class="lbl">' + esc(label) + '</span><div class="qris-edit">' + (id ? '<img src="https://drive.google.com/thumbnail?id=' + esc(id) + '&sz=w400" alt="QRIS" referrerpolicy="no-referrer">' : '<div class="ph" style="border-radius:12px">' + ic('qr') + '</div>')
          + '<div class="stack" style="flex:1"><label class="btn btn-soft btn-sm" style="position:relative">' + ic('upload', 'xs') + (id ? 'Ganti Gambar' : 'Unggah Gambar QRIS') + '<input type="file" accept="image/png,image/jpeg,image/webp" data-qfile style="position:absolute;inset:0;opacity:0"></label>'
          + (id ? '<button type="button" class="btn btn-danger btn-sm" data-qdel>' + ic('trash', 'xs') + 'Hapus QRIS</button>' : '') + '<span class="tiny muted" data-qtxt>PNG/JPG dari aplikasi merchant QRIS</span></div></div><span class="f-err"></span></div>';
      }
      const inp = type === 'area' ? '<textarea data-sk="' + k + '" rows="2">' + esc(v) + '</textarea>' : '<input data-sk="' + k + '" value="' + esc(v) + '"' + (type === 'tel' || type === 'num' ? ' inputmode="numeric"' : '') + (type === 'time' ? ' type="time"' : '') + '>';
      return '<label class="field" data-skf="' + k + '" style="margin-top:14px"><span class="lbl"><span>' + esc(label) + '</span></span><span class="inp">' + inp + '</span>' + (ket[k] && type !== 'area' ? '<span class="tiny muted" style="display:block;margin-top:4px">' + esc(ket[k]) + '</span>' : '') + '<span class="f-err"></span></label>';
    };
    const me = A.sess.me || {};
    const TIPE_TXT = p => p.tipe === 'PERSEN' ? p.nilai + '%' + (p.maks ? ' (maks ' + rp(p.maks) + ')' : '') : p.tipe === 'NOMINAL' ? 'Potongan ' + rp(p.nilai) : 'Gratis ' + ((D.menus.find(m => m.id === p.gratisMenu) || {}).nama || p.gratisMenu);
    $('[data-sbody]', el).innerHTML = '<div class="set-grid">' + SET_GROUPS.map(([t, icn, fs]) => '<section class="card card-p"><div class="f-sec-h" style="margin-bottom:4px"><span class="s-ic">' + ic(icn) + '</span><h2>' + t + '</h2></div>' + fs.map(field).join('')
      + (t === 'Pembayaran' ? '<p class="tiny muted" style="margin-top:10px">Transfer hanya tampil bila nomor rekening terisi; QRIS hanya tampil bila gambar QRIS sudah diunggah.</p>' : '') + '</section>').join('')
      + '<section class="card card-p"><div class="f-sec-h" style="margin-bottom:12px"><span class="s-ic">' + ic('user') + '</span><div><h2>Admin</h2><p>Email Google yang boleh masuk panel admin</p></div></div>'
      + D.admins.map(a => '<div class="set-row" style="margin-top:8px"><span class="ini ' + iniCls(a.email) + '">' + esc(initials(a.nama || a.email)) + '</span><div class="grow" style="min-width:0"><b class="ell" style="font-size:14px">' + esc(a.nama || '—') + '</b><small class="ell" style="display:block">' + esc(a.email) + '</small></div>'
        + (a.email === me.email ? '<span class="pill gs">Anda</span>' : '<button class="icon-btn del-btn" data-adel="' + esc(a.email) + '" aria-label="Hapus admin ' + esc(a.email) + '">' + ic('trash', 'sm') + '</button>') + '</div>').join('')
      + '<div class="f2" style="margin-top:14px"><label class="field" data-af="email"><span class="lbl">Email Google</span><span class="inp"><input type="email" data-anew="email" placeholder="nama@gmail.com"></span><span class="f-err"></span></label><label class="field"><span class="lbl">Nama</span><span class="inp"><input data-anew="nama" placeholder="Kasir"></span></label></div>'
      + '<button type="button" class="btn btn-soft btn-block" style="margin-top:12px" data-aadd>' + ic('user-plus', 'sm') + 'Tambah Admin</button></section>'
      + '<section class="card card-p"><div class="row between" style="margin-bottom:12px"><div class="f-sec-h" style="margin:0"><span class="s-ic">' + ic('ticket') + '</span><div><h2>Promo</h2><p>Tampil di halaman Offers & banner beranda</p></div></div><button type="button" class="btn btn-primary btn-sm" data-padd>' + ic('plus', 'xs') + 'Promo</button></div>'
      + (D.promos.length ? D.promos.map(p => '<div class="set-row" style="margin-top:8px;align-items:flex-start"><div class="grow" style="min-width:0"><div class="row" style="gap:6px;flex-wrap:wrap"><span class="pill y">' + esc(p.kode) + '</span>' + (p.aktif ? '<span class="pill gs">Aktif</span>' : '<span class="pill n">Nonaktif</span>') + (p.banner ? '<span class="pill c">Banner</span>' : '') + '</div><b style="font-size:14px;display:block;margin-top:4px">' + esc(p.judul) + '</b><small>' + esc(TIPE_TXT(p)) + (p.min ? ' · min ' + rp(p.min) : '') + (p.jamMulai ? ' · ' + p.jamMulai + '–' + p.jamSelesai : '') + '</small></div>'
        + '<button class="icon-btn" data-pedit="' + esc(p.kode) + '" aria-label="Ubah promo ' + esc(p.kode) + '">' + ic('pencil', 'sm') + '</button><button class="icon-btn del-btn" data-pdel="' + esc(p.kode) + '" aria-label="Hapus promo ' + esc(p.kode) + '">' + ic('trash', 'sm') + '</button></div>').join('') : '<p class="muted">Belum ada promo.</p>')
      + '</section></div>';
    markDirty(el);
  }
  async function saveSettings(el) {
    const keys = Object.keys(A.set.draft);
    if (!keys.length) { toast('Tidak ada perubahan', 'info'); return; }
    const btns = $$('[data-ssave]', el); btns.forEach(b => btnBusy(b, true, 'Menyimpan…'));
    const r = await api('saveSettings', { settings: A.set.draft });
    btns.forEach(b => btnBusy(b, false));
    if (!r.success) {
      if (r.data && r.data.fields) Object.keys(r.data.fields).forEach(k => { const f = $('[data-skf="' + k + '"]', el); if (f) { f.classList.add('err'); const e = $('.f-err', f); if (e) e.textContent = r.data.fields[k]; f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
      toast(r.message + ' ' + (r.data && r.data.fields ? Object.values(r.data.fields)[0] : ''), 'err'); return;
    }
    A.set.data = r.data; A.set.draft = {}; cacheSet(uk('settings'), r.data); Store.del('c:boot');
    renderSettings(); toast('Pengaturan disimpan & langsung berlaku', 'ok');
  }
  async function uploadQris(file) {
    const t = $('[data-qtxt]'); if (t) t.innerHTML = '<span class="spin" style="display:inline-block;vertical-align:middle;width:14px;height:14px"></span> Mengunggah…';
    try {
      const data = await resizeImage(file, 1000);
      const r = await api('uploadPhoto', { name: 'QRIS', mime: 'image/jpeg', b64: data.split(',')[1] }, { timeout: 90000 });
      if (!r.success) throw new Error(r.message);
      A.set.draft.QRIS_Foto = r.data.url; renderSettings(true);
      toast('Gambar QRIS terunggah — klik Simpan Pengaturan', 'ok');
    } catch (e) { if (t) t.textContent = 'Gagal: ' + e.message; toast(e.message, 'err'); }
  }
  async function addAdmin(el) {
    const email = $('[data-anew="email"]', el).value.trim(), nama = $('[data-anew="nama"]', el).value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { const f = $('[data-af="email"]', el); f.classList.add('err'); $('.f-err', f).textContent = 'Email tidak valid.'; return; }
    const b = $('[data-aadd]', el); btnBusy(b, true, 'Menyimpan…');
    const r = await api('saveAdmin', { email, nama });
    btnBusy(b, false);
    if (!r.success) { toast(r.message, 'err'); return; }
    A.set.data = r.data; cacheSet(uk('settings'), r.data); renderSettings(true); toast('Admin ' + email + ' ditambahkan', 'ok');
  }
  async function deleteAdmin(email) {
    if (!confirm('Hapus admin ' + email + '?\nOrang ini langsung dikeluarkan dari panel admin di semua perangkat.')) return;
    const r = await api('deleteAdmin', { email });
    if (!r.success) { toast(r.message, 'err'); return; }
    A.set.data = r.data; cacheSet(uk('settings'), r.data); renderSettings(true); toast('Admin ' + email + ' dihapus', 'ok');
  }
  async function deletePromo(kode) {
    if (!confirm('Hapus promo ' + kode + '? Pelanggan tidak bisa memakainya lagi.')) return;
    const r = await api('deletePromo', { kode });
    if (!r.success) { toast(r.message, 'err'); return; }
    A.set.data = r.data; cacheSet(uk('settings'), r.data); Store.del('c:boot'); renderSettings(true); toast('Promo ' + kode + ' dihapus', 'ok');
  }
  function openPromo(kode) {
    const D = A.set.data, p = kode ? D.promos.find(x => x.kode === kode) : { kode: '', judul: '', desk: '', label: '', tipe: 'PERSEN', nilai: 10, min: 0, maks: 0, jamMulai: '', jamSelesai: '', syaratMenu: '', syaratJumlah: 1, gratisMenu: '', aktif: true, banner: false };
    if (!p) return;
    const opt = (sel, emptyTxt) => '<option value="">' + emptyTxt + '</option>' + D.menus.map(m => '<option value="' + esc(m.id) + '"' + (m.id === sel ? ' selected' : '') + '>' + esc(m.nama) + '</option>').join('');
    const fld = (n, label, val, attrs) => '<label class="field" data-pf="' + n + '" style="margin-top:12px"><span class="lbl">' + label + '</span><span class="inp"><input name="' + n + '" value="' + esc(val == null ? '' : val) + '"' + (attrs || '') + '></span><span class="f-err"></span></label>';
    openSheet('<h3>' + (kode ? 'Ubah Promo ' + esc(kode) : 'Promo Baru') + '</h3><form data-pform novalidate>'
      + '<div class="f2">' + fld('kode', 'Kode Promo', p.kode, ' maxlength="20" style="text-transform:uppercase"') + '<label class="field" data-pf="tipe" style="margin-top:12px"><span class="lbl">Tipe</span><span class="inp"><select name="tipe"><option value="PERSEN"' + (p.tipe === 'PERSEN' ? ' selected' : '') + '>Persen (%)</option><option value="NOMINAL"' + (p.tipe === 'NOMINAL' ? ' selected' : '') + '>Potongan (Rp)</option><option value="GRATIS"' + (p.tipe === 'GRATIS' ? ' selected' : '') + '>Gratis menu</option></select></span></label></div>'
      + fld('judul', 'Judul', p.judul, ' maxlength="80"') + fld('desk', 'Deskripsi singkat', p.desk, ' maxlength="200"')
      + '<div class="f2">' + fld('nilai', 'Nilai (% / Rp)', p.nilai, ' inputmode="numeric"') + fld('maks', 'Maks. diskon (Rp, opsional)', p.maks || '', ' inputmode="numeric"') + '</div>'
      + '<div class="f2">' + fld('min', 'Min. belanja (Rp)', p.min || '', ' inputmode="numeric"') + fld('label', 'Label lingkaran (mis. 20%|OFF)', p.label, ' maxlength="20"') + '</div>'
      + '<div class="f2">' + fld('jamMulai', 'Jam mulai (opsional)', p.jamMulai, ' type="time"') + fld('jamSelesai', 'Jam selesai', p.jamSelesai, ' type="time"') + '</div>'
      + '<div class="f2"><label class="field" data-pf="syaratMenu" style="margin-top:12px"><span class="lbl">Syarat beli menu</span><span class="inp"><select name="syaratMenu">' + opt(p.syaratMenu, 'Tanpa syarat') + '</select></span><span class="f-err"></span></label>' + fld('syaratJumlah', 'Jumlah syarat', p.syaratJumlah || 1, ' inputmode="numeric"') + '</div>'
      + '<label class="field" data-pf="gratisMenu" style="margin-top:12px"><span class="lbl">Menu gratis (khusus tipe Gratis)</span><span class="inp"><select name="gratisMenu">' + opt(p.gratisMenu, '— pilih —') + '</select></span><span class="f-err"></span></label>'
      + '<div class="row" style="gap:16px;margin-top:14px;flex-wrap:wrap"><label class="chk"><input type="checkbox" name="aktif"' + (p.aktif ? ' checked' : '') + '>Aktif</label><label class="chk"><input type="checkbox" name="banner"' + (p.banner ? ' checked' : '') + '>Tampilkan di banner beranda</label></div>'
      + '<button class="btn btn-primary btn-block" style="margin-top:18px" data-psave>' + ic('save', 'sm') + 'Simpan Promo</button>'
      + (kode ? '<button type="button" class="btn btn-danger btn-block" style="margin-top:10px" data-pdel2>' + ic('trash', 'sm') + 'Hapus Promo</button>' : '') + '</form>', (sh, close) => {
        const form = $('[data-pform]', sh);
        const d2 = $('[data-pdel2]', sh); if (d2) d2.onclick = () => { close(); deletePromo(kode); };
        form.onsubmit = async e => {
          e.preventDefault();
          const fd = new FormData(form), o = {};
          fd.forEach((v, k) => { o[k] = v; });
          o.kode = String(o.kode || '').toUpperCase(); o.aktif = !!form.aktif.checked; o.banner = !!form.banner.checked;
          const b = $('[data-psave]', sh); btnBusy(b, true, 'Menyimpan…');
          const r = await api('savePromo', { orig: kode, promo: o });
          btnBusy(b, false);
          if (!r.success) { if (r.data && r.data.fields) Object.keys(r.data.fields).forEach(k => { const f = $('[data-pf="' + k + '"]', sh); if (f) { f.classList.add('err'); $('.f-err', f).textContent = r.data.fields[k]; } }); toast(r.message, 'err'); return; }
          A.set.data = r.data; cacheSet(uk('settings'), r.data); Store.del('c:boot'); renderSettings(true); close(); toast('Promo ' + o.kode + ' disimpan', 'ok');
        };
      });
  }

  return { route, leave, loadReport, state: A };
})();
