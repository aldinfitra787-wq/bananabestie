/* ==========================================================================
   BANANA BESTIE — shop.js (halaman pelanggan, tanpa login)
   Beranda · Menu · Detail & Varian · Keranjang · Checkout · Konfirmasi ·
   Pesanan Saya · Offers · Profile
   ========================================================================== */
'use strict';

const Shop = (() => {
  const S = {
    cat: null, stok: {}, open: true, byId: {},
    cart: Store.get('cart', []),            // [{k, id, qty, v:[idVarian]}]
    fav: Store.get('fav', []),
    orders: Store.get('orders', []),        // pesanan milik perangkat ini
    promo: Store.get('promo', ''),
    form: Store.get('form', { nama: '', wa: '', metode: 'Ambil di Tempat', alamat: '', catatan: '' }),
    loadErr: null
  };
  const ACTIVE = ['Baru', 'Diproses'];

  /* ---------------- Data ---------------- */
  function applyBoot(d) {
    if (!d || !d.cat) return;
    S.cat = d.cat; S.stok = d.stok || {}; S.open = d.open !== false; S.loadErr = null;
    S.byId = {}; d.cat.items.forEach(i => { S.byId[i.id] = i; });
    if (S.promo && !d.cat.promo.find(p => p.kode === S.promo)) { S.promo = ''; Store.del('promo'); }
    refreshVisible();
  }
  let _loading = null;
  function loadCatalog(force) {
    if (_loading && !force) return _loading;
    _loading = swr('boot', 'publicBoot', {}, d => applyBoot(d), {
      fresh: 60000, force,
      onError: r => { S.loadErr = r.message || 'Gagal memuat menu.'; refreshVisible(); }
    }).finally(() => { setTimeout(() => { _loading = null; }, 0); });
    return _loading;
  }
  function mergeStok(st) {
    if (!st) return;
    Object.assign(S.stok, st);
    const c = Store.get('c:boot', null);
    if (c && c.data) { Object.assign(c.data.stok, st); Store.set('c:boot', c); }
  }
  function settings() { return (S.cat && S.cat.settings) || {}; }
  function stokOf(id) { return Number(S.stok[id] || 0); }
  function refreshVisible() {
    const def = Pages[Router.cur];
    if (def && def.refresh) def.refresh();
    refreshBadges();
  }

  /* ---------------- Keranjang ---------------- */
  const lineKey = (id, v) => id + '|' + v.slice().sort().join(',');
  function saveCart() { Store.set('cart', S.cart); S.checkoutReq = ''; refreshBadges(); }
  const cartCount = () => S.cart.reduce((s, l) => s + l.qty, 0);
  const qtyInCart = (id, exceptKey) => S.cart.filter(l => l.id === id && l.k !== exceptKey).reduce((s, l) => s + l.qty, 0);
  function groupsOf(item) {
    const g = [], m = {};
    (item.varian || []).forEach(v => { if (!m[v.grup]) { m[v.grup] = { nama: v.grup, wajib: false, opts: [] }; g.push(m[v.grup]); } m[v.grup].opts.push(v); if (v.wajib) m[v.grup].wajib = true; });
    return g;
  }
  function lineInfo(l) {
    const item = S.byId[l.id];
    if (!item) return { l, item: null, vars: [], unit: 0, sub: 0, bad: 'Menu sudah tidak tersedia' };
    const vars = l.v.map(id => item.varian.find(v => v.id === id));
    let bad = '';
    if (vars.some(v => !v)) bad = 'Pilihan varian berubah, pilih ulang';
    const ok = vars.filter(Boolean);
    groupsOf(item).forEach(g => { if (g.wajib && ok.filter(v => v.grup === g.nama).length !== 1) bad = bad || 'Pilih ' + g.nama; });
    const unit = item.harga + ok.reduce((s, v) => s + v.harga, 0);
    const st = stokOf(l.id);
    if (!bad && st <= 0) bad = 'Stok habis';
    else if (!bad && qtyInCart(l.id) > st) bad = 'Stok tersisa ' + st;
    return { l, item, vars: ok, unit, sub: unit * l.qty, bad };
  }
  function addToCart(id, v, qty, silent) {
    const item = S.byId[id]; if (!item) return false;
    const st = stokOf(id), have = qtyInCart(id);
    if (have + qty > st) { toast(st - have > 0 ? 'Stok ' + item.nama + ' tersisa ' + (st - have) + ' lagi' : item.nama + ' sudah habis / maksimal di keranjang', 'err'); return false; }
    const k = lineKey(id, v), ex = S.cart.find(l => l.k === k);
    if (ex) ex.qty = Math.min(99, ex.qty + qty); else S.cart.push({ k, id, qty, v: v.slice() });
    saveCart();
    const fab = $('.bnav .order-fab'); if (fab) { fab.classList.remove('bump'); void fab.offsetWidth; fab.classList.add('bump'); }
    if (!silent) toast(item.nama + ' masuk keranjang', 'ok', { label: 'Lihat', fn: () => go('cart') });
    return true;
  }
  function setQty(k, q) {
    const l = S.cart.find(x => x.k === k); if (!l) return;
    if (q <= 0) { S.cart = S.cart.filter(x => x.k !== k); saveCart(); return; }
    const st = stokOf(l.id), other = qtyInCart(l.id, k);
    if (q + other > st) { toast('Stok tersisa ' + Math.max(0, st - other), 'err'); q = Math.max(1, st - other); }
    l.qty = Math.min(99, q); saveCart();
  }
  function cartTotals() {
    const lines = S.cart.map(lineInfo);
    const subtotal = lines.reduce((s, x) => s + x.sub, 0);
    let diskon = 0, promoMsg = '', promoOk = false, free = null;
    const p = S.promo && S.cat ? S.cat.promo.find(x => x.kode === S.promo) : null;
    if (p) { const r = evalPromo(p, lines, subtotal); promoOk = r.ok; promoMsg = r.msg || ''; diskon = r.diskon || 0; free = r.free || null; }
    return { lines, subtotal, diskon, total: Math.max(0, subtotal - diskon), promo: p, promoOk, promoMsg, free, bad: lines.some(x => x.bad) };
  }
  /** Estimasi promo (aturan sama dengan server; server tetap penentu akhir). */
  function evalPromo(p, lines, subtotal) {
    if (subtotal < p.min) return { ok: false, msg: 'Belanja ' + rp(p.min - subtotal) + ' lagi untuk pakai promo ini' };
    if (p.jamMulai && p.jamSelesai) {
      const d = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      if (hm < p.jamMulai || hm >= p.jamSelesai) return { ok: false, msg: 'Berlaku pukul ' + p.jamMulai + '–' + p.jamSelesai };
    }
    if (p.syaratMenu) {
      const have = lines.filter(x => x.l.id === p.syaratMenu).reduce((s, x) => s + x.l.qty, 0);
      if (have < p.syaratJumlah) { const m = S.byId[p.syaratMenu]; return { ok: false, msg: 'Tambah ' + (p.syaratJumlah - have) + ' ' + (m ? m.nama : 'menu syarat') + ' lagi' }; }
    }
    if (p.tipe === 'PERSEN') { let d = Math.round(subtotal * Math.min(100, p.nilai) / 100); if (p.maks > 0) d = Math.min(d, p.maks); return { ok: true, diskon: d }; }
    if (p.tipe === 'NOMINAL') return { ok: true, diskon: Math.min(p.nilai, subtotal) };
    if (p.tipe === 'GRATIS') { const m = S.byId[p.gratisMenu]; if (!m || stokOf(m.id) - qtyInCart(m.id) < 1) return { ok: false, msg: 'Menu gratis sedang habis' }; return { ok: true, diskon: 0, free: m }; }
    return { ok: false, msg: 'Promo tidak dikenal' };
  }

  /* ---------------- Badge header & nav ---------------- */
  function activeOrders() { return S.orders.filter(o => ACTIVE.includes(o.status) && Date.now() - (o.ts || 0) < 864e5 * 2); }
  function refreshBadges() {
    const n = cartCount();
    $$('[data-cart-count]').forEach(e => { e.textContent = n > 99 ? '99+' : (n || ''); e.dataset.n = n; });
    const b = activeOrders().length;
    $$('[data-bell-count]').forEach(e => { e.textContent = b || ''; e.dataset.n = b; });
  }
  async function syncOrders(force) {
    const list = S.orders.filter(o => o.akses && (ACTIVE.includes(o.status) || force)).slice(0, 20);
    if (!list.length) return;
    const r = await api('myOrders', { list: list.map(o => ({ id: o.id, akses: o.akses })) });
    if (!r.success) return;
    let changed = false;
    r.data.forEach(x => {
      const o = S.orders.find(y => y.id === x.id); if (!o) return;
      if (x.status && o.status !== x.status) { o.status = x.status; changed = true; if (x.status === 'Selesai') toast('Pesanan ' + o.id + ' sudah siap! 🍌', 'ok'); }
      if (x.statusBayar && o.statusBayar !== x.statusBayar) { o.statusBayar = x.statusBayar; changed = true; }
    });
    if (changed) { Store.set('orders', S.orders); refreshBadges(); const def = Pages[Router.cur]; if (def && def.refreshOrders) def.refreshOrders(); }
  }

  /* ---------------- Komponen ---------------- */
  const BADGE_CLS = { Bestseller: 'y', Promo: 'b', Baru: 'g' };
  function cardHtml(it) {
    const st = stokOf(it.id), out = st <= 0, fav = S.fav.includes(it.id);
    const badge = out ? '<span class="pill d badge">Habis</span>' : it.badge ? '<span class="pill ' + (BADGE_CLS[it.badge] || 'y') + ' badge">' + esc(it.badge) + '</span>' : '';
    return '<article class="mcard' + (out ? ' out' : '') + '" data-id="' + esc(it.id) + '">'
      + '<div class="thumb">' + photoHtml(it, 400) + badge
      + '<button class="fav' + (fav ? ' on' : '') + '" data-fav="' + esc(it.id) + '" aria-label="Favorit ' + esc(it.nama) + '" aria-pressed="' + fav + '">' + ic('heart') + '</button></div>'
      + '<div class="mbody"><h3 class="mname">' + esc(it.nama) + '</h3>'
      + '<div class="rating">' + ic('star') + (it.rating ? it.rating.toFixed(1) : 'Baru') + (st > 0 && st <= 5 ? ' · <span class="stock-low">Sisa ' + st + '</span>' : '') + '</div>'
      + '<div class="mfoot"><span class="price">' + rp(it.harga) + '</span><button class="add" data-add="' + esc(it.id) + '" aria-label="Tambah ' + esc(it.nama) + '"' + (out ? ' disabled' : '') + '>' + ic('plus') + '</button></div></div></article>';
  }
  function skeletonGrid(n) {
    let h = '';
    for (let i = 0; i < n; i++) h += '<div class="mcard"><div class="thumb sk" style="border-radius:0"></div><div class="mbody"><div class="sk" style="height:16px;width:85%"></div><div class="sk" style="height:12px;width:40%;margin-top:6px"></div><div class="mfoot"><div class="sk" style="height:18px;width:50%"></div><div class="sk" style="width:44px;height:44px;border-radius:50%"></div></div></div></div>';
    return h;
  }
  function errorHtml(msg) {
    return '<div class="empty" style="grid-column:1/-1"><div class="em-ic">' + ic('offline', 'xl') + '</div><h3>Menu belum bisa dimuat</h3><p>' + esc(msg) + '</p><button class="btn btn-primary" data-retry>' + ic('refresh', 'sm') + 'Coba lagi</button></div>';
  }
  function labelParts(lbl, p) {
    const s = String(lbl || '').split('|');
    if (s[0]) return [s[0], s[1] || ''];
    if (p.tipe === 'PERSEN') return [p.nilai + '%', 'OFF'];
    if (p.tipe === 'GRATIS') return ['FREE', 'BONUS'];
    return [rpk(p.nilai), 'OFF'];
  }
  function discHtml(p, cls) {
    const [a, b] = labelParts(p.label, p);
    const color = p.tipe === 'GRATIS' ? ' g' : '';
    return '<div class="disc' + color + (cls ? ' ' + cls : '') + '"><div><b>' + esc(a) + '</b><small>' + esc(b) + '</small></div></div>';
  }
  /** Tombol "+" cepat: menu dengan varian → buka detail; tanpa varian → langsung masuk keranjang. */
  function quickAdd(id) {
    const it = S.byId[id]; if (!it) return;
    if ((it.varian || []).length) { go('item/' + id); return; }
    addToCart(id, [], 1);
    refreshVisible();
  }
  function toggleFav(id, btn) {
    const i = S.fav.indexOf(id);
    if (i >= 0) S.fav.splice(i, 1); else S.fav.push(id);
    Store.set('fav', S.fav);
    if (btn) { btn.classList.toggle('on', i < 0); btn.setAttribute('aria-pressed', String(i < 0)); }
  }
  function bindGrid(root) {
    root.addEventListener('click', e => {
      const f = e.target.closest('[data-fav]'); if (f) { e.stopPropagation(); toggleFav(f.dataset.fav, f); return; }
      const a = e.target.closest('[data-add]'); if (a) { e.stopPropagation(); quickAdd(a.dataset.add); return; }
      const r = e.target.closest('[data-retry]'); if (r) { loadCatalog(true); return; }
      const c = e.target.closest('.mcard[data-id]'); if (c) go('item/' + c.dataset.id);
    });
  }

  /* ---------------- Katalog (Home & Menu) ---------------- */
  const SORTS = [['pop', 'Paling populer'], ['rating', 'Rating tertinggi'], ['murah', 'Harga termurah'], ['mahal', 'Harga termahal'], ['nama', 'Nama A–Z']];
  function sortItems(arr, s) {
    const a = arr.slice();
    const pop = it => (it.badge === 'Bestseller' ? 100 : it.badge === 'Promo' ? 40 : it.badge === 'Baru' ? 30 : 0) + (it.rating || 0) * 10 + (stokOf(it.id) > 0 ? 50 : 0);
    if (s === 'pop') a.sort((x, y) => pop(y) - pop(x));
    if (s === 'rating') a.sort((x, y) => (y.rating || 0) - (x.rating || 0));
    if (s === 'murah') a.sort((x, y) => x.harga - y.harga);
    if (s === 'mahal') a.sort((x, y) => y.harga - x.harga);
    if (s === 'nama') a.sort((x, y) => x.nama.localeCompare(y.nama));
    return a;
  }
  function catalogPage(name, opt) {
    const st = { q: '', kat: 'all', sort: 'pop', avail: false };
    page(name, {
      tab: true, title: opt.title,
      template: () => '<div class="wrap">'
        + (opt.home ? '' : '<div class="sec-h" style="margin-top:18px"><h2>Semua Menu</h2><span class="muted tiny" data-count></span></div>')
        + '<div class="search" style="margin-top:' + (opt.home ? '14px' : '0') + '">' + ic('search') + '<input type="search" placeholder="Cari menu pisang favoritmu..." aria-label="Cari menu" data-q><button class="icon-btn" data-filter aria-label="Filter & urutkan">' + ic('sliders', 'sm') + '</button></div>'
        + (opt.home ? '<div data-banner></div><div data-notice></div>' : '<div data-notice></div>')
        + '<div class="chips" data-chips role="tablist" aria-label="Kategori"></div>'
        + (opt.home ? '<div class="sec"><div class="sec-h"><h2 data-title>Pilihan Populer</h2><a class="link" href="#/menu">View All</a></div><div class="grid" data-grid></div><div data-strip></div><div class="grid" data-grid2></div></div>'
          : '<div class="sec"><div class="grid" data-grid></div></div>')
        + '</div>',
      mount(el) {
        bindGrid(el);
        const q = $('[data-q]', el);
        q.addEventListener('input', debounce(() => { st.q = q.value.trim(); render(el); }, 220));
        $('[data-filter]', el).onclick = () => openFilter(st, () => render(el));
        $('[data-chips]', el).addEventListener('click', e => { const c = e.target.closest('[data-kat]'); if (!c) return; st.kat = c.dataset.kat; render(el); });
        if (opt.home) {
          $('[data-strip]', el).addEventListener('click', e => { if (e.target.closest('[data-goto-offers]')) go('offers'); });
        }
      },
      show(el, param) {
        if (param && !opt.home) { st.kat = decodeURIComponent(param); }
        render(el);
        loadCatalog();
        syncOrders();
      },
      refresh() { const el = $('.page[data-page="' + name + '"]'); if (el && !el.hidden) render(el); }
    });
    function render(el) {
      const grid = $('[data-grid]', el), grid2 = $('[data-grid2]', el);
      $('[data-filter]', el).classList.toggle('on', st.sort !== 'pop' || st.avail);
      if (!S.cat) {
        grid.innerHTML = S.loadErr ? errorHtml(S.loadErr) : skeletonGrid(opt.home ? 4 : 6);
        if (grid2) grid2.innerHTML = '';
        if (opt.home) $('[data-banner]', el).innerHTML = '<div class="carousel"><div class="banner sk" style="background:var(--surface-2);box-shadow:none"></div></div>';
        $('[data-chips]', el).innerHTML = Array.from({ length: 5 }, () => '<div class="chip"><div class="chip-ic sk"></div><span class="sk" style="width:44px;height:10px"></span></div>').join('');
        return;
      }
      // kategori
      const kats = ['all'].concat(S.cat.kategori.filter(k => S.cat.items.some(i => i.kat === k)));
      if (st.kat !== 'all' && !kats.includes(st.kat)) st.kat = 'all';
      $('[data-chips]', el).innerHTML = kats.map(k => '<button class="chip' + (st.kat === k ? ' on' : '') + '" data-kat="' + esc(k) + '" role="tab" aria-selected="' + (st.kat === k) + '"><span class="chip-ic">' + ic(k === 'all' ? 'grid' : katIcon(k)) + '</span><span>' + esc(k === 'all' ? 'All' : k) + '</span></button>').join('');
      // notice toko
      const s = settings();
      $('[data-notice]', el).innerHTML = !s.Terima_Pesanan
        ? '<div class="notice warn" style="margin-top:16px"><span class="n-ic">' + ic('store') + '</span><div><b>Toko sedang tutup sementara</b><span class="muted tiny">Menu tetap bisa dilihat, pemesanan dibuka kembali segera.</span></div></div>'
        : !S.open ? '<div class="notice" style="margin-top:16px"><span class="n-ic">' + ic('clock') + '</span><div><b>Di luar jam operasional</b><span class="muted tiny">Buka ' + esc(s.Jam_Buka + '–' + s.Jam_Tutup + ' ' + (s.Zona_Waktu_Label || '')) + '. Pesananmu diproses saat toko buka.</span></div></div>' : '';
      if (opt.home) renderBanner(el);
      // filter
      const q = st.q.toLowerCase();
      let list = S.cat.items.filter(i => (st.kat === 'all' || i.kat === st.kat) && (!q || (i.nama + ' ' + i.kat + ' ' + i.desk).toLowerCase().includes(q)) && (!st.avail || stokOf(i.id) > 0));
      list = sortItems(list, st.sort);
      const cnt = $('[data-count]', el); if (cnt) cnt.textContent = list.length + ' menu';
      const ttl = $('[data-title]', el); if (ttl) ttl.textContent = q ? 'Hasil pencarian' : st.kat !== 'all' ? st.kat : 'Pilihan Populer';
      if (!list.length) {
        grid.innerHTML = '<div class="empty" style="grid-column:1/-1"><div class="em-ic">' + ic('search', 'xl') + '</div><h3>Menu tidak ditemukan</h3><p>Coba kata kunci atau kategori lain ya, Bestie.</p></div>';
        if (grid2) { grid2.innerHTML = ''; $('[data-strip]', el).innerHTML = ''; }
        return;
      }
      if (opt.home) {
        const first = list.slice(0, 4), rest = list.slice(4, q || st.kat !== 'all' ? 40 : 8);
        grid.innerHTML = first.map(cardHtml).join('');
        const p = S.cat.promo.find(x => !x.banner) || S.cat.promo[0];
        $('[data-strip]', el).innerHTML = p && !q ? '<div class="promo-strip" data-goto-offers>' + discHtml(p) + '<div class="grow"><b style="font-size:16px">' + esc(p.judul) + '</b><div class="muted tiny" style="margin-top:2px">' + esc(p.desk) + '</div></div>' + ic('chev-right') + '</div>' : '';
        grid2.innerHTML = rest.map(cardHtml).join('');
      } else grid.innerHTML = list.map(cardHtml).join('');
    }
  }
  let _carT = 0;
  function renderBanner(el) {
    const box = $('[data-banner]', el);
    const list = S.cat.promo.filter(p => p.banner);
    const items = list.length ? list : [{ judul: 'Fresh Banana, Every Day', desk: 'Camilan pisang dibuat fresh setiap ada pesanan.', kode: '' }];
    const sig = items.map(p => p.kode + p.judul).join('|');
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const cls = ['', 'alt', 'alt2'];
    box.innerHTML = '<div class="carousel"><div class="car-track" data-track>' + items.map((p, i) =>
      '<div class="banner ' + cls[i % 3] + '"><div class="banner-txt"><span class="pill">Special Bestie Deal</span><h3>' + esc(p.judul) + '</h3><p>' + esc(p.desk) + '</p><button class="btn" data-order>Pesan Sekarang</button></div>'
      + '<div class="banner-art"><img src="./icons/logo-288.webp" alt="" width="92" height="92"></div></div>').join('') + '</div>'
      + (items.length > 1 ? '<div class="dots">' + items.map((_, i) => '<button aria-label="Banner ' + (i + 1) + '"' + (i ? '' : ' class="on"') + ' data-dot="' + i + '"></button>').join('') + '</div>' : '') + '</div>';
    const track = $('[data-track]', box);
    const dots = $$('[data-dot]', box);
    const cur = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    track.addEventListener('scroll', debounce(() => { const i = cur(); dots.forEach((d, j) => d.classList.toggle('on', i === j)); }, 60), { passive: true });
    dots.forEach(d => d.onclick = () => track.scrollTo({ left: track.clientWidth * +d.dataset.dot, behavior: 'smooth' }));
    box.addEventListener('click', e => { if (e.target.closest('[data-order]')) go('menu'); });
    clearInterval(_carT);
    if (items.length > 1) {
      let pause = 0;
      track.addEventListener('pointerdown', () => { pause = Date.now(); }, { passive: true });
      _carT = setInterval(() => {
        if (document.hidden || Date.now() - pause < 8000 || !track.isConnected || track.offsetParent === null) return;
        const n = (cur() + 1) % items.length;
        track.scrollTo({ left: track.clientWidth * n, behavior: 'smooth' });
      }, 5000);
    }
  }
  function openFilter(st, done) {
    openSheet('<h3>Urutkan & Filter</h3><div class="sort-list">' + SORTS.map(([k, l]) => '<button data-sort="' + k + '" class="' + (st.sort === k ? 'on' : '') + '">' + l + (st.sort === k ? ic('check', 'sm') : '') + '</button>').join('') + '</div>'
      + '<div class="divider"></div><div class="set-row" data-avail style="cursor:pointer"><div class="grow"><b>Hanya yang tersedia</b><small>Sembunyikan menu yang habis</small></div><span class="switch' + (st.avail ? ' on' : '') + '"></span></div>'
      + '<button class="btn btn-primary btn-block" style="margin-top:18px" data-ok>Terapkan</button>', (sh, close) => {
        sh.addEventListener('click', e => {
          const s = e.target.closest('[data-sort]');
          if (s) { st.sort = s.dataset.sort; $$('[data-sort]', sh).forEach(b => { b.classList.toggle('on', b === s); b.innerHTML = SORTS.find(x => x[0] === b.dataset.sort)[1] + (b === s ? ic('check', 'sm') : ''); }); }
          if (e.target.closest('[data-avail]')) { st.avail = !st.avail; $('.switch', sh).classList.toggle('on', st.avail); }
          if (e.target.closest('[data-ok]')) { close(); done(); }
        });
      });
  }
  catalogPage('home', { home: true, title: 'Home' });
  catalogPage('menu', { home: false, title: 'Menu' });

  /* ---------------- Detail menu & varian ---------------- */
  const D = { id: '', sel: {}, qty: 1 };
  page('item', {
    header: () => ({ title: 'Menu Detail & Variants', back: 'menu' }),
    navKey: 'menu',
    template: () => '<div class="wrap narrow" data-body style="max-width:1000px"></div>',
    mount(el) {
      el.addEventListener('click', e => {
        const o = e.target.closest('[data-opt]');
        if (o) {
          e.preventDefault();
          const it = S.byId[D.id], v = it.varian.find(x => x.id === o.dataset.opt), g = groupsOf(it).find(x => x.nama === v.grup);
          if (g.wajib) { g.opts.forEach(x => delete D.sel[x.id]); D.sel[v.id] = true; }
          else if (D.sel[v.id]) delete D.sel[v.id]; else D.sel[v.id] = true;
          renderDetail(el, true); return;
        }
        const f = e.target.closest('[data-fav]'); if (f) { toggleFav(f.dataset.fav, f); return; }
        const r = e.target.closest('[data-retry]'); if (r) loadCatalog(true);
      });
    },
    show(el, id) {
      if (D.id !== id) { D.id = id; D.sel = {}; D.qty = 1; D.init = false; }
      renderDetail(el);
      loadCatalog();
    },
    refresh() { const el = $('.page[data-page="item"]'); if (el && !el.hidden) renderDetail(el, true); }
  });
  function renderDetail(el, keepScroll) {
    const body = $('[data-body]', el), it = S.byId[D.id];
    if (!S.cat) { body.innerHTML = S.loadErr ? errorHtml(S.loadErr) : '<div class="card dt-hero" style="margin-top:14px"><div class="dt-img sk"></div><div class="sk" style="height:26px;width:70%;margin-top:16px"></div><div class="sk" style="height:14px;width:90%;margin-top:10px"></div></div>'; setCta(''); return; }
    if (!it) { body.innerHTML = '<div class="empty"><div class="em-ic">' + ic('alert', 'xl') + '</div><h3>Menu tidak ditemukan</h3><p>Mungkin sudah tidak tersedia.</p><a class="btn btn-primary" href="#/menu">Lihat Menu</a></div>'; setCta(''); return; }
    const groups = groupsOf(it);
    if (!D.init) { groups.forEach(g => { if (g.wajib && g.opts[0]) D.sel[g.opts[0].id] = true; }); D.init = true; }
    const st = stokOf(it.id), max = Math.max(0, st - qtyInCart(it.id));
    if (D.qty > max) D.qty = Math.max(1, max);
    const vids = Object.keys(D.sel).filter(k => it.varian.find(v => v.id === k));
    const unit = it.harga + it.varian.filter(v => D.sel[v.id]).reduce((s, v) => s + v.harga, 0);
    const fav = S.fav.includes(it.id);
    body.innerHTML = '<div class="dt-wrap" style="margin-top:14px"><div class="dt-side"><div class="card dt-hero"><div class="dt-img">' + photoHtml(it, 800)
      + '<span class="pill y badge">' + ic(katIcon(it.kat), 'xs') + esc(it.kat) + '</span>'
      + '<button class="fav' + (fav ? ' on' : '') + '" data-fav="' + esc(it.id) + '" aria-label="Favorit" aria-pressed="' + fav + '">' + ic('heart') + '</button></div>'
      + '<div class="dt-info"><div class="dt-title"><h1>' + esc(it.nama) + '</h1><span class="pill bs" style="background:var(--surface-2);color:var(--text)">' + ic('star', 'xs') + (it.rating ? it.rating.toFixed(1) : 'Baru') + '</span></div>'
      + (it.desk ? '<p class="dt-desc">' + esc(it.desk) + '</p>' : '')
      + '<div class="dt-price"><b>' + rp(it.harga) + '</b><span class="muted tiny bold">Harga dasar</span>' + (st <= 0 ? '<span class="pill r">Habis</span>' : st <= 5 ? '<span class="pill r">Sisa ' + st + ' porsi</span>' : '') + '</div></div></div></div>'
      + '<div class="dt-main">' + groups.map(g => {
        const radio = g.wajib, two = radio && g.opts.length <= 4;
        return '<div class="card grp" style="margin-top:14px"><div class="grp-h"><h3>' + esc(g.nama) + '</h3><span class="pill ' + (g.wajib ? 'y' : 'n') + '">' + (g.wajib ? 'Wajib' : 'Opsional') + '</span></div><div class="' + (two ? 'opts-2' : '') + '" role="' + (radio ? 'radiogroup' : 'group') + '" aria-label="' + esc(g.nama) + '">'
          + g.opts.map(v => '<label class="opt' + (radio ? ' radio' : '') + (D.sel[v.id] ? ' sel' : '') + '" data-opt="' + esc(v.id) + '"><input type="' + (radio ? 'radio' : 'checkbox') + '"' + (D.sel[v.id] ? ' checked' : '') + ' name="g-' + esc(g.nama) + '"><span class="box">' + (radio ? '' : ic('check')) + '</span><span class="o-name">' + esc(v.nama) + '</span>' + (v.harga ? '<span class="o-price">+ ' + rp(v.harga) + '</span>' : '') + '</label>').join('')
          + '</div></div>';
      }).join('')
      + '<div class="card qty-card" style="margin-top:14px"><div><b style="font-size:16px">Jumlah Pesanan</b><div class="muted tiny">' + (max > 0 ? 'Atur porsi favoritmu' : 'Stok sudah habis / maksimal di keranjang') + '</div></div>'
      + '<div class="stepper lg"><button data-dq="-1" aria-label="Kurangi"' + (D.qty <= 1 ? ' disabled' : '') + '>' + ic('minus') + '</button><output aria-live="polite">' + D.qty + '</output><button class="plus" data-dq="1" aria-label="Tambah"' + (D.qty >= max ? ' disabled' : '') + '>' + ic('plus') + '</button></div></div>'
      + '</div></div>';
    $$('[data-dq]', body).forEach(b => b.onclick = () => { D.qty = Math.max(1, Math.min(max, D.qty + Number(b.dataset.dq))); renderDetail(el, true); });
    const disabled = max <= 0 || !settings().Terima_Pesanan;
    const cta = setCta('<div class="cta-sum"><span class="muted">Subtotal pesanan</span><b>Total: ' + rp(unit * D.qty) + '</b></div><button class="btn btn-primary btn-lg btn-block" data-addcart' + (disabled ? ' disabled' : '') + '>' + ic('bag', 'sm') + (st <= 0 ? 'Stok Habis' : 'Tambah ke Keranjang') + '</button>');
    $('[data-addcart]', cta).onclick = () => { if (addToCart(it.id, vids, D.qty)) { D.qty = 1; renderDetail(el, true); } };
    if (!keepScroll) scrollTo(0, 0);
  }

  /* ---------------- Keranjang ---------------- */
  page('cart', {
    header: () => ({ title: 'Cart', back: '' }), navKey: 'cart',
    template: () => '<div class="wrap narrow" data-body></div>',
    mount(el) {
      el.addEventListener('click', e => {
        const q = e.target.closest('[data-q]'); if (q) { const l = S.cart.find(x => x.k === q.dataset.k); if (l) { setQty(l.k, l.qty + Number(q.dataset.q)); renderCart(el); } return; }
        const d = e.target.closest('[data-del]'); if (d) { const l = S.cart.find(x => x.k === d.dataset.del); setQty(d.dataset.del, 0); renderCart(el); if (l) toast('Item dihapus', 'info', { label: 'Urungkan', fn: () => { S.cart.push(l); saveCart(); renderCart(el); } }); return; }
        if (e.target.closest('[data-unpromo]')) { S.promo = ''; Store.del('promo'); renderCart(el); return; }
        const it = e.target.closest('[data-item]'); if (it) go('item/' + it.dataset.item);
      });
    },
    show(el) { renderCart(el); loadCatalog(); },
    refresh() { const el = $('.page[data-page="cart"]'); if (el && !el.hidden) renderCart(el); }
  });
  function renderCart(el) {
    const body = $('[data-body]', el);
    if (!S.cart.length) {
      body.innerHTML = '<div class="empty" style="padding-top:60px"><div class="em-ic">' + ic('cart', 'xl') + '</div><h3>Keranjang masih kosong</h3><p>Yuk pilih camilan pisang favoritmu, Bestie!</p><a class="btn btn-primary" href="#/menu">' + ic('menu', 'sm') + 'Lihat Menu</a></div>';
      setCta(''); return;
    }
    if (!S.cat) { body.innerHTML = '<div class="card" style="margin-top:14px;height:130px"><div class="sk" style="height:100%"></div></div>'; setCta(''); return; }
    const T = cartTotals(), s = settings();
    body.innerHTML = '<div class="notice" style="margin-top:14px;background:var(--surface-2)"><span class="n-ic">' + ic('flame') + '</span><div><b>Pesanan dibuat fresh saat dipesan!</b><span class="muted">Estimasi siap dalam ' + Math.max(5, s.Estimasi_Menit - 5) + '–' + s.Estimasi_Menit + ' menit, Bestie.</span></div></div>'
      + T.lines.map(x => {
        const it = x.item;
        return '<div class="card cline' + (x.bad ? ' bad' : '') + '" style="margin-top:14px"><div class="c-img" data-item="' + esc(x.l.id) + '">' + (it ? photoHtml(it, 200) : phHtml('')) + '</div><div class="grow">'
          + '<div class="row" style="align-items:flex-start"><h3 class="grow">' + esc(it ? it.nama : 'Menu tidak tersedia') + '</h3><button class="icon-btn del" data-del="' + esc(x.l.k) + '" aria-label="Hapus">' + ic('trash') + '</button></div>'
          + (x.vars.length ? '<div class="c-var">' + esc(x.vars.map(v => v.nama).join(', ')) + '</div>' : '')
          + (x.bad ? '<div class="c-warn">' + ic('alert', 'xs') + esc(x.bad) + '</div>' : '')
          + '<div class="c-foot"><span class="c-price">' + rp(x.sub) + '</span><div class="stepper"><button data-q="-1" data-k="' + esc(x.l.k) + '" aria-label="Kurangi">' + ic('minus', 'sm') + '</button><output>' + x.l.qty + '</output><button class="plus" data-q="1" data-k="' + esc(x.l.k) + '" aria-label="Tambah"' + (it && qtyInCart(it.id) >= stokOf(it.id) ? ' disabled' : '') + '>' + ic('plus', 'sm') + '</button></div></div></div></div>';
      }).join('')
      + '<div class="card promo-sel" style="margin-top:14px"><span class="p-ic">' + ic('ticket') + '</span><div class="grow">'
      + (T.promo ? '<b>' + esc(T.promo.judul) + '</b><div class="tiny ' + (T.promoOk ? '' : 'muted') + '" style="color:' + (T.promoOk ? 'var(--success)' : '') + '">' + (T.promoOk ? (T.diskon ? 'Hemat ' + rp(T.diskon) : 'Bonus ' + esc(T.free ? T.free.nama : '')) : esc(T.promoMsg)) + '</div>' : '<b>Pakai promo</b><div class="muted tiny">Lihat voucher Bestie yang tersedia</div>')
      + '</div>' + (T.promo ? '<button class="btn btn-soft btn-sm" data-unpromo>Hapus</button>' : '<a class="btn btn-soft btn-sm" href="#/offers">Pilih</a>') + '</div>'
      + '<div class="card card-p" style="margin-top:14px"><div class="sumrow"><span class="muted">Subtotal</span><b>' + rp(T.subtotal) + '</b></div>'
      + (T.promoOk && T.diskon ? '<div class="sumrow"><span class="muted">Diskon ' + esc(T.promo.kode) + '</span><span class="disc-txt">-' + rp(T.diskon) + '</span></div>' : '')
      + (T.promoOk && T.free ? '<div class="sumrow"><span class="muted">Bonus</span><span class="disc-txt">1x ' + esc(T.free.nama) + '</span></div>' : '')
      + '<div class="divider" style="margin:8px 0"></div><div class="sumrow total"><b style="font-size:16px">Total</b><b>' + rp(T.total) + '</b></div></div>';
    const cta = setCta('<button class="btn btn-primary btn-lg btn-block" data-go' + (T.bad || !s.Terima_Pesanan ? ' disabled' : '') + '>' + (T.bad ? 'Perbaiki item yang ditandai' : !s.Terima_Pesanan ? 'Toko sedang tutup' : 'Lanjut ke Checkout') + ic('arrow-right', 'sm') + '</button>');
    $('[data-go]', cta).onclick = () => go('checkout');
  }

  /* ---------------- Checkout ---------------- */
  page('checkout', {
    header: () => ({ title: 'Checkout', back: 'cart' }), navKey: 'cart',
    template: () => '<div class="wrap narrow" data-body></div>',
    show(el) {
      if (!S.cart.length) { go('cart'); return; }
      renderCheckout(el); loadCatalog();
    },
    refresh() { const el = $('.page[data-page="checkout"]'); if (el && !el.hidden) updateCheckoutSummary(el); }
  });
  function fieldHtml(name, label, icn, ph, opt) {
    opt = opt || {};
    const v = S.form[name] || '';
    const input = opt.area ? '<textarea name="' + name + '" rows="2" placeholder="' + esc(ph) + '" maxlength="300">' + esc(v) + '</textarea>'
      : '<input name="' + name + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '"' + (opt.attrs || '') + '>';
    return '<label class="field" data-f="' + name + '"><span class="lbl"><span>' + label + (opt.req ? '<span class="req">*</span>' : '') + '</span>' + (opt.req ? '' : '<span class="opt-t">Opsional</span>') + '</span><span class="inp">' + (icn ? ic(icn) : '') + input + '</span><span class="f-err"></span></label>';
  }
  function renderCheckout(el) {
    const body = $('[data-body]', el), s = settings();
    S.checkoutReq = S.checkoutReq || uid();
    const methods = s.Metode_Bayar && s.Metode_Bayar.length ? s.Metode_Bayar : ['Tunai'];
    if (!methods.includes(S.form.bayar)) S.form.bayar = methods[0];
    const PAY_IC = { Tunai: 'cash', Transfer: 'bank', QRIS: 'qr' };
    body.innerHTML = '<form novalidate data-form>'
      + '<div class="card card-p" style="margin-top:14px"><div class="f-sec-h"><span class="s-ic">' + ic('smile') + '</span><div><h2>Data Pemesan</h2><p>Biar pesananmu nggak ketuker, Bestie!</p></div></div>'
      + fieldHtml('nama', 'Nama', 'user', 'Contoh: Nadia Bestie', { req: true, attrs: ' autocomplete="name" maxlength="60"' })
      + fieldHtml('wa', 'Nomor WhatsApp', 'chat', '081234567890', { req: true, attrs: ' inputmode="numeric" autocomplete="tel" maxlength="15" pattern="[0-9]*"' })
      + fieldHtml('catatan', 'Catatan', '', 'Contoh: Tidak pakai kacang, saus dipisah', { area: true }) + '</div>'
      + '<div class="card card-p" style="margin-top:14px"><div class="f-sec-h"><span class="s-ic b">' + ic('bag') + '</span><div><h2>Metode Pengambilan</h2></div></div>'
      + '<div class="seg" role="radiogroup" aria-label="Metode pengambilan"><button type="button" data-m="Ambil di Tempat" role="radio">' + ic('store', 'sm') + 'Ambil di Tempat</button><button type="button" data-m="Antar" role="radio">' + ic('bike', 'sm') + 'Antar</button></div>'
      + '<div data-mnote></div><div data-alamat></div></div>'
      + '<div class="card card-p" style="margin-top:14px" data-f="bayar"><div class="f-sec-h"><span class="s-ic">' + ic('wallet') + '</span><div><h2>Metode Pembayaran</h2><p>Pilih cara bayar paling nyaman</p></div></div>'
      + '<div class="pay-opts" role="radiogroup" aria-label="Metode pembayaran" style="grid-template-columns:repeat(' + methods.length + ',minmax(0,1fr))">' + methods.map(m => '<button type="button" class="pay-opt" data-pay="' + m + '" role="radio">' + ic(PAY_IC[m], 'lg') + '<span>' + m + '</span></button>').join('') + '</div>'
      + '<span class="f-err"></span><div data-paynote></div></div>'
      + '<div class="card card-p" style="margin-top:14px"><div class="f-sec-h"><span class="s-ic">' + ic('receipt') + '</span><div class="grow"><h2>Ringkasan Pesanan</h2></div><span class="pill n" data-nitem></span></div><div data-lines></div>'
      + '<div data-sum style="margin-top:14px"></div></div>'
      + '<p class="muted tiny" style="text-align:center;margin:16px 8px 0">Harga & stok dicek ulang oleh sistem saat pesanan dikirim.' + (s.WA_Otomatis ? ' Setelah pesan, kamu akan diarahkan ke WhatsApp admin untuk konfirmasi.' : '') + '</p>'
      + '</form>';
    const form = $('[data-form]', body);
    const setM = m => {
      S.form.metode = m; Store.set('form', S.form);
      $$('[data-m]', form).forEach(b => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-checked', String(b.dataset.m === m)); });
      $('[data-mnote]', form).innerHTML = '<div class="info-box">' + ic('clock') + '<span>' + (m === 'Antar' ? 'Pesanan diantar setelah siap (±' + s.Estimasi_Menit + ' menit + perjalanan).' + (s.Ongkir_Antar ? ' Ongkir ' + rp(s.Ongkir_Antar) + '.' : ' Ongkir dikonfirmasi admin via WhatsApp.') : 'Siap diambil dalam ~' + s.Estimasi_Menit + ' menit di ' + esc(s.Nama_Outlet || s.Nama_Toko) + (s.Alamat_Toko ? ', ' + esc(s.Alamat_Toko) : '') + '.') + '</span></div>';
      $('[data-alamat]', form).innerHTML = m === 'Antar' ? '<div style="margin-top:14px">'
        + '<div class="field" data-f="lokasi"><span class="lbl"><span>Lokasi Pengantaran<span class="req">*</span></span><span class="opt-t">GPS akurat</span></span><div data-locbox></div><span class="f-err"></span></div>'
        + '<div style="margin-top:14px">' + fieldHtml('alamat', 'Alamat & Patokan', 'pin', 'Nama jalan, nomor rumah, warna pagar, patokan', { req: true, area: true }) + '</div></div>' : '';
      if (m === 'Antar') renderLoc(form);
      updateCheckoutSummary(el);
    };
    const setPay = p => {
      S.form.bayar = p; Store.set('form', S.form);
      $$('[data-pay]', form).forEach(b => { b.classList.toggle('on', b.dataset.pay === p); b.setAttribute('aria-checked', String(b.dataset.pay === p)); });
      $('[data-paynote]', form).innerHTML = payInfoHtml(p, null);
      setFieldErr(form, 'bayar', '');
      updateCheckoutSummary(el);
    };
    $$('[data-m]', form).forEach(b => b.onclick = () => setM(b.dataset.m));
    $$('[data-pay]', form).forEach(b => b.onclick = () => setPay(b.dataset.pay));
    setM(S.form.metode === 'Antar' ? 'Antar' : 'Ambil di Tempat');
    setPay(S.form.bayar);
    form.addEventListener('click', e => {
      if (e.target.closest('[data-getloc]')) { e.preventDefault(); startGeo(form); }
      const c = e.target.closest('[data-copy]'); if (c) { e.preventDefault(); copyText(c.dataset.copy); }
    });
    form.addEventListener('input', e => {
      const n = e.target.name; if (!n) return;
      if (n === 'wa') { const c = e.target.value.replace(/\D/g, ''); if (c !== e.target.value) e.target.value = c; }
      S.form[n] = e.target.value; Store.set('form', S.form);
      const f = e.target.closest('.field'); if (f && f.classList.contains('err')) validate(form, n);
    });
    form.addEventListener('focusout', e => { if (e.target.name && e.target.value) validate(form, e.target.name); });
    form.addEventListener('submit', e => { e.preventDefault(); submitOrder(el); });
  }

  /* ----- Info pembayaran (checkout & konfirmasi) ----- */
  function payInfoHtml(p, total) {
    const s = settings();
    const tot = total ? ' <b>' + rp(total) + '</b>' : '';
    if (p === 'Transfer') return '<div class="pay-box">' + '<div class="row between"><div><small class="muted bold">Transfer ke ' + esc(s.Bank_Nama || 'Bank') + '</small><div class="rek">' + esc(s.Bank_Rekening || '-') + '</div><small class="muted">a.n. ' + esc(s.Bank_Atas_Nama || '-') + '</small></div>'
      + '<button type="button" class="btn btn-soft btn-sm" data-copy="' + esc(String(s.Bank_Rekening || '').replace(/\D/g, '')) + '">' + ic('copy', 'xs') + 'Salin</button></div>'
      + '<p class="tiny muted" style="margin-top:10px">' + ic('info', 'xs') + ' Transfer' + tot + ' lalu kirim bukti transfer ke WhatsApp admin.</p></div>';
    if (p === 'QRIS') return '<div class="pay-box" style="text-align:center">' + (s.QRIS_Id ? '<img class="qris" src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(s.QRIS_Id) + '&sz=w600" alt="Kode QRIS ' + esc(s.Nama_Toko) + '" loading="lazy" referrerpolicy="no-referrer">' : '')
      + '<p class="tiny muted" style="margin-top:8px">Scan QRIS dengan m-banking / e-wallet' + (tot ? ', bayar' + tot : '') + ', lalu kirim bukti ke WhatsApp admin.</p>'
      + (s.QRIS_Id ? '<a class="btn btn-soft btn-sm" style="margin-top:8px" target="_blank" rel="noopener" href="https://drive.google.com/uc?export=download&id=' + encodeURIComponent(s.QRIS_Id) + '">' + ic('download', 'xs') + 'Simpan gambar QRIS</a>' : '') + '</div>';
    return '<div class="info-box">' + ic('cash') + '<span>Bayar tunai' + tot + ' saat ' + (S.form.metode === 'Antar' ? 'pesanan tiba' : 'mengambil pesanan di outlet') + '.</span></div>';
  }

  /* ----- Lokasi GPS (wajib untuk Antar) ----- */
  const Geo = { watch: null, timer: 0, busy: false, err: '' };
  function locFresh() { const l = S.loc || Store.get('loc', null); if (l && Date.now() - l.t < 30 * 60000) { S.loc = l; return l; } return null; }
  function mapEmbed(l) { return 'https://maps.google.com/maps?q=' + l.lat + ',' + l.lng + '&z=17&output=embed'; }
  function mapLink(l) { return 'https://www.google.com/maps?q=' + l.lat + ',' + l.lng; }
  function renderLoc(form) {
    const box = $('[data-locbox]', form); if (!box) return;
    const s = settings(), max = s.Akurasi_Lokasi_Maks || 100, l = locFresh();
    if (Geo.busy) {
      box.innerHTML = '<div class="loc-box"><div class="row"><span class="spin"></span><div><b>Mencari lokasi akurat…</b><div class="tiny muted">' + (l ? 'Akurasi saat ini ±' + l.acc + ' m (target ±' + max + ' m)' : 'Izinkan akses lokasi bila diminta browser') + '</div></div></div></div>';
      return;
    }
    if (!l) {
      box.innerHTML = '<div class="loc-box">' + (Geo.err ? '<div class="c-warn" style="margin:0 0 10px">' + ic('alert', 'xs') + esc(Geo.err) + '</div>' : '')
        + '<button type="button" class="btn btn-accent btn-block" data-getloc>' + ic('locate', 'sm') + 'Kirim Lokasi Saya (GPS)</button>'
        + '<p class="tiny muted" style="margin-top:8px">Wajib untuk pengantaran agar kurir tidak nyasar. Nyalakan GPS/Location di HP dan izinkan akses lokasi.</p></div>';
      return;
    }
    const ok = l.acc <= max;
    box.innerHTML = '<div class="loc-box ' + (ok ? 'ok' : 'bad') + '"><iframe class="loc-map" title="Peta lokasi pengantaran" src="' + esc(mapEmbed(l)) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>'
      + '<div class="row between" style="margin-top:10px;align-items:flex-start"><div class="grow"><b class="row" style="gap:6px;color:' + (ok ? 'var(--success)' : 'var(--danger)') + '">' + ic(ok ? 'check-circle' : 'alert', 'sm') + (ok ? 'Lokasi terkunci' : 'Lokasi kurang akurat') + '</b>'
      + '<div class="tiny muted">Akurasi ±' + l.acc + ' m' + (ok ? '' : ' (maks ±' + max + ' m). Pindah ke area terbuka / dekat jendela, nyalakan GPS, lalu ambil ulang.') + '</div><div class="tiny muted">' + l.lat.toFixed(6) + ', ' + l.lng.toFixed(6) + '</div></div>'
      + '<a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="' + esc(mapLink(l)) + '">' + ic('map', 'xs') + 'Maps</a></div>'
      + '<button type="button" class="btn ' + (ok ? 'btn-soft' : 'btn-accent') + ' btn-block" style="margin-top:10px" data-getloc>' + ic('locate', 'sm') + 'Ambil Ulang Lokasi</button></div>';
  }
  function startGeo(form) {
    if (Geo.busy) return;
    Geo.err = '';
    if (!('geolocation' in navigator)) { Geo.err = 'Browser ini tidak mendukung GPS. Coba buka di Chrome/Safari terbaru.'; renderLoc(form); return; }
    if (!window.isSecureContext) { Geo.err = 'Lokasi hanya bisa diambil di situs https://'; renderLoc(form); return; }
    const max = settings().Akurasi_Lokasi_Maks || 100, t0 = Date.now();
    let best = null;
    Geo.busy = true; S.loc = null; Store.del('loc'); renderLoc(form);
    const stop = () => {
      if (Geo.watch != null) navigator.geolocation.clearWatch(Geo.watch);
      Geo.watch = null; clearTimeout(Geo.timer); Geo.busy = false;
      if (best) { S.loc = best; Store.set('loc', best); setFieldErr(form, 'lokasi', ''); validate(form, 'lokasi'); }
      renderLoc(form);
    };
    const opts = { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 };
    const onPos = p => {
      if (!Geo.busy) return;
      const c = { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6, acc: Math.max(1, Math.round(p.coords.accuracy)), t: Date.now() };
      if (!best || c.acc < best.acc) best = c;
      S.loc = best; renderLoc(form);
      if (best.acc <= Math.min(20, max) || (best.acc <= max && Date.now() - t0 > 6000)) stop();
    };
    const onErr = e => {
      if (!Geo.busy || best) return;
      Geo.err = e.code === 1 ? 'Izin lokasi ditolak. Buka pengaturan situs di browser → izinkan Lokasi, lalu coba lagi.' : e.code === 2 ? 'Sinyal lokasi tidak tersedia. Nyalakan GPS/Location di HP.' : 'Waktu mencari lokasi habis. Coba lagi di area terbuka.';
      stop();
    };
    // getCurrentPosition = fix pertama secepatnya; watchPosition = terus memperbaiki akurasi
    navigator.geolocation.getCurrentPosition(onPos, onErr, opts);
    Geo.watch = navigator.geolocation.watchPosition(onPos, onErr, opts);
    Geo.timer = setTimeout(stop, 12000);
  }

  const RULES = {
    nama: v => v.trim().length >= 2 ? '' : 'Nama wajib diisi (minimal 2 huruf).',
    wa: v => /^\d{9,15}$/.test(v) ? '' : (v ? 'Nomor WhatsApp hanya angka, minimal 9 digit.' : 'Nomor WhatsApp wajib diisi.'),
    alamat: v => S.form.metode !== 'Antar' || v.trim().length >= 5 ? '' : 'Alamat & patokan wajib diisi.',
    lokasi: () => {
      if (S.form.metode !== 'Antar') return '';
      const l = locFresh(), max = settings().Akurasi_Lokasi_Maks || 100;
      return !l ? 'Kirim lokasi GPS untuk pengantaran.' : l.acc > max ? 'Lokasi kurang akurat (±' + l.acc + ' m). Ambil ulang lokasi.' : '';
    },
    bayar: v => (settings().Metode_Bayar || ['Tunai']).includes(v) ? '' : 'Pilih metode pembayaran.'
  };
  function setFieldErr(form, n, msg) {
    const f = $('[data-f="' + n + '"]', form); if (!f) return;
    f.classList.toggle('err', !!msg); const e = $('.f-err', f); if (e) e.textContent = msg || '';
  }
  function validate(form, only) {
    let first = null;
    Object.keys(RULES).forEach(n => {
      if (only && only !== n) return;
      const msg = RULES[n](String(S.form[n] || ''));
      setFieldErr(form, n, msg);
      if (msg && !first) first = n;
    });
    return first;
  }
  function updateCheckoutSummary(el) {
    const body = $('[data-body]', el); if (!body || !$('[data-lines]', body)) return;
    if (!S.cart.length) { go('cart'); return; }
    if (!S.cat) return;
    const T = cartTotals(), s = settings();
    const ongkir = S.form.metode === 'Antar' ? (s.Ongkir_Antar || 0) : 0;
    const total = T.total + ongkir;
    $('[data-nitem]', body).textContent = cartCount() + ' Item';
    $('[data-lines]', body).innerHTML = T.lines.map(x => '<div class="mini-line"><div class="m-img">' + (x.item ? photoHtml(x.item, 160) : phHtml('')) + '</div><div class="grow"><b class="ell">' + esc(x.item ? x.item.nama : '-') + '</b><small>' + x.l.qty + 'x' + (x.vars.length ? ' • ' + esc(x.vars.map(v => v.nama).join(', ')) : '') + '</small>' + (x.bad ? '<div class="c-warn">' + ic('alert', 'xs') + esc(x.bad) + '</div>' : '') + '</div><b>' + rp(x.sub) + '</b></div>').join('')
      + (T.promoOk && T.free ? '<div class="mini-line"><div class="m-img">' + photoHtml(T.free, 160) + '</div><div class="grow"><b class="ell">' + esc(T.free.nama) + '</b><small>1x • Bonus promo</small></div><b style="color:var(--success)">Gratis</b></div>' : '');
    $('[data-sum]', body).innerHTML = '<div class="sumrow"><span class="muted">Subtotal</span><span>' + rp(T.subtotal) + '</span></div>'
      + (T.promo ? '<div class="sumrow"><span class="muted">Promo ' + esc(T.promo.kode) + '</span>' + (T.promoOk ? '<span class="disc-txt">' + (T.diskon ? '-' + rp(T.diskon) : 'Bonus') + '</span>' : '<span class="tiny" style="color:var(--danger)">' + esc(T.promoMsg) + '</span>') + '</div>' : '')
      + (S.form.metode === 'Antar' ? '<div class="sumrow"><span class="muted">Ongkir</span><span>' + (ongkir ? rp(ongkir) : 'Dikonfirmasi') + '</span></div>' : '')
      + '<div class="sumrow"><span class="muted">Pembayaran</span><b>' + esc(S.form.bayar || '-') + '</b></div>'
      + '<div class="sumrow total"><b style="font-size:16px">Total Pembayaran</b><b style="color:var(--accent)">' + rp(total) + '</b></div>';
    const cta = setCta('<button class="btn btn-primary btn-lg btn-block" data-send' + (T.bad || !s.Terima_Pesanan ? ' disabled' : '') + '>' + (T.bad ? 'Perbaiki keranjang dulu' : 'Pesan Sekarang • ' + rp(total)) + ic('arrow-right', 'sm') + '</button>');
    $('[data-send]', cta).onclick = () => submitOrder(el);
  }

  /* ----- Pesan WhatsApp ke admin ----- */
  function waNum(n) { return String(n || '').replace(/\D/g, '').replace(/^0/, '62'); }
  function waLink(text, admin) { const s = settings(); return 'https://wa.me/' + waNum(admin ? (s.No_WA_Admin || s.No_WA_Toko) : (s.No_WA_Toko || s.No_WA_Admin)) + '?text=' + encodeURIComponent(text); }
  function orderWaText(o) {
    const s = settings(), L = [];
    L.push('Halo ' + (s.Nama_Toko || 'BANANA BESTIE') + ', saya mau pesan 🍌');
    L.push('');
    L.push('*No. Pesanan:* #' + o.id);
    L.push('*Nama:* ' + (o.nama || S.form.nama || ''));
    L.push('*WhatsApp:* ' + (o.wa || S.form.wa || ''));
    L.push('');
    o.items.forEach(i => L.push('• ' + i.qty + 'x ' + i.nama + (i.varian ? ' (' + i.varian + ')' : '') + ' = ' + (i.sub ? rp(i.sub) : 'Gratis')));
    L.push('');
    if (o.diskon) L.push('Diskon ' + (o.promo || '') + ': -' + rp(o.diskon));
    if (o.metode === 'Antar') L.push('Ongkir: ' + (o.ongkir ? rp(o.ongkir) : 'mohon dikonfirmasi'));
    L.push('*TOTAL: ' + rp(o.total) + '*');
    L.push('');
    L.push('*Pengambilan:* ' + o.metode);
    if (o.metode === 'Antar') {
      if (o.alamat) L.push('*Alamat:* ' + o.alamat);
      if (o.maps) L.push('*Lokasi:* ' + o.maps + (o.akurasi ? ' (±' + o.akurasi + ' m)' : ''));
    }
    L.push('*Pembayaran:* ' + (o.bayar || '-') + (o.bayar === 'Transfer' || o.bayar === 'QRIS' ? ' (bukti bayar saya kirim di chat ini)' : ''));
    if (o.catatan) L.push('*Catatan:* ' + o.catatan);
    L.push('');
    L.push('Terima kasih! 🙏');
    return L.join('\n');
  }

  let _sending = false;
  async function submitOrder(el) {
    if (_sending) return;
    const form = $('[data-form]', el);
    const bad = validate(form);
    if (bad) {
      const f = $('[data-f="' + bad + '"]', form), inp = $('[name="' + bad + '"]', form);
      if (inp) inp.focus();
      if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast(RULES[bad](String(S.form[bad] || '')) || 'Lengkapi data pemesan dulu ya', 'err'); return;
    }
    const T = cartTotals();
    if (!T.lines.length) { go('cart'); return; }
    if (T.bad) { toast('Ada item yang perlu diperbaiki di keranjang', 'err'); go('cart'); return; }
    const btn = $('[data-send]');
    _sending = true; btnBusy(btn, true, 'Mengirim pesanan…');
    const antar = S.form.metode === 'Antar', loc = antar ? locFresh() : null;
    const payload = {
      nama: S.form.nama.trim(), wa: S.form.wa, catatan: (S.form.catatan || '').trim(), metode: S.form.metode, alamat: antar ? (S.form.alamat || '').trim() : '',
      bayar: S.form.bayar, lokasi: loc ? { lat: loc.lat, lng: loc.lng, acc: loc.acc } : null,
      promo: T.promo && T.promoOk ? T.promo.kode : '',
      items: T.lines.map(x => ({ id: x.l.id, qty: x.l.qty, varian: x.l.v, nama: x.item ? x.item.nama : '' }))
    };
    const r = await api('createOrder', payload, { reqId: S.checkoutReq });
    _sending = false; btnBusy(btn, false);
    if (r.success) {
      const o = r.data.order;
      mergeStok(r.data.stok);
      const saved = { id: o.id, akses: o.akses, ts: o.ts || Date.now(), waktu: o.waktu, status: o.status, total: o.total, subtotal: o.subtotal, diskon: o.diskon, ongkir: o.ongkir, promo: o.promo, metode: o.metode, alamat: o.alamat, estimasi: o.estimasi,
        nama: o.nama, wa: o.wa, catatan: o.catatan, bayar: o.bayar, statusBayar: o.statusBayar, maps: o.maps, akurasi: o.akurasi, items: o.items.map(i => ({ id: i.id, nama: i.nama, varian: i.varian, qty: i.qty, sub: i.sub })) };
      S.orders.unshift(saved);
      S.orders = S.orders.slice(0, 30); Store.set('orders', S.orders);
      S.cart = []; S.promo = ''; Store.del('promo'); saveCart(); S.checkoutReq = '';
      go('sukses/' + encodeURIComponent(o.id));
      if (settings().WA_Otomatis) {
        saved.waSent = Date.now(); Store.set('orders', S.orders);
        const url = waLink(orderWaText(saved), true);
        toast('Membuka WhatsApp admin…', 'info');
        setTimeout(() => { location.href = url; }, 900);
      }
      return;
    }
    const code = r.data && r.data.code;
    if (code === 'VALIDATION' && r.data.fields) { Object.keys(r.data.fields).forEach(n => setFieldErr(form, n, r.data.fields[n])); toast(r.message + ' ' + Object.values(r.data.fields)[0], 'err'); return; }
    if (code === 'STOCK') { mergeStok(r.data.stok); S.checkoutReq = ''; toast(r.message, 'err'); updateCheckoutSummary(el); return; }
    if (code === 'PROMO') { toast(r.message, 'err'); S.promo = ''; Store.del('promo'); S.checkoutReq = ''; updateCheckoutSummary(el); return; }
    if (code === 'CART') { toast(r.message, 'err'); S.checkoutReq = ''; loadCatalog(true).then(() => go('cart')); return; }
    toast(r.message || 'Pesanan gagal dikirim. Coba lagi.', 'err');
  }

  /* ---------------- Konfirmasi ---------------- */
  const STATUS_PILL = { Baru: 'c', Diproses: 'ys', Selesai: 'gs', Batal: 'r', Arsip: 'n' };
  let _pollT = 0;
  page('sukses', {
    header: () => ({ title: 'Order Confirmation', back: '' }), navKey: 'cart',
    template: () => '<div class="wrap narrow" data-body></div>',
    mount(el) {
      el.addEventListener('click', e => {
        const c = e.target.closest('[data-copy]'); if (c) copyText(c.dataset.copy);
      });
    },
    show(el, id) {
      el.dataset.oid = id; renderSukses(el);
      syncOrders();
      clearInterval(_pollT);
      const start = Date.now();
      _pollT = setInterval(() => { if (Router.cur !== 'sukses' || Date.now() - start > 600000) { clearInterval(_pollT); return; } if (!document.hidden) syncOrders(); }, 30000);
    },
    refreshOrders() { const el = $('.page[data-page="sukses"]'); if (el && !el.hidden) renderSukses(el); }
  });
  function renderSukses(el) {
    const body = $('[data-body]', el), o = S.orders.find(x => x.id === el.dataset.oid);
    if (!o) { body.innerHTML = '<div class="empty"><div class="em-ic">' + ic('receipt', 'xl') + '</div><h3>Pesanan tidak ditemukan di perangkat ini</h3><a class="btn btn-primary" href="#/">Kembali ke Beranda</a></div>'; setCta(''); return; }
    const done = o.status === 'Selesai', batal = o.status === 'Batal', lunas = o.statusBayar === 'Lunas';
    const waUrl = waLink(orderWaText(o), true);
    body.innerHTML = '<div class="ok-hero"><div class="ok-ring"' + (batal ? ' style="background:var(--danger-bg)"' : '') + '><div' + (batal ? ' style="color:var(--danger-fill);background:var(--surface)"' : '') + '>' + ic(batal ? 'x' : 'check-circle') + '</div>' + (batal ? '' : '<span class="party">' + ic('party', 'sm') + '</span>') + '</div>'
      + '<h1>' + (batal ? 'Pesanan Dibatalkan' : done ? 'Pesanan Siap!' : 'Pesanan Berhasil!') + '</h1><p>' + (batal ? 'Hubungi toko via WhatsApp bila ada pertanyaan.' : done ? 'Pesananmu sudah siap, selamat menikmati Bestie! 🍌' : 'Yeay! Pesananmu sudah masuk dapur dan sedang disiapkan dengan penuh cinta.') + '</p>'
      + '<div class="order-no"><span>No. Pesanan:</span><b>#' + esc(o.id) + '</b><button data-copy="' + esc(o.id) + '" aria-label="Salin nomor pesanan">' + ic('copy', 'sm') + '</button></div></div>'
      + (!batal ? '<a class="btn btn-wa btn-lg btn-block" style="margin-top:20px" href="' + esc(waUrl) + '" data-wa>' + ic('chat', 'sm') + (o.waSent ? 'Kirim Ulang ke WhatsApp Admin' : 'Kirim Pesanan ke WhatsApp Admin') + '</a>'
        + '<p class="tiny muted" style="text-align:center;margin-top:6px">' + (o.waSent ? 'Sudah diarahkan ke WhatsApp. Pastikan pesan terkirim ya.' : 'Kirim detail pesanan ke admin untuk konfirmasi cepat.') + '</p>' : '')
      + (!batal && o.bayar ? '<div class="card card-p" style="margin-top:16px"><div class="row between" style="margin-bottom:12px"><div class="row">' + ic('wallet', 'sm') + '<b style="font-size:16px">Pembayaran · ' + esc(o.bayar) + '</b></div><span class="pill ' + (lunas ? 'gs' : 'ys') + '">' + (lunas ? 'Lunas' : 'Belum Bayar') + '</span></div>' + (lunas ? '<div class="info-box">' + ic('check-circle') + '<span>Pembayaran sudah dikonfirmasi admin. Terima kasih!</span></div>' : payInfoHtml(o.bayar, o.total)) + '</div>' : '')
      + '<div class="card card-p" style="margin-top:16px"><div class="row between" style="margin-bottom:14px"><div class="row">' + ic('receipt', 'sm') + '<b style="font-size:16px">Ringkasan Pesanan</b></div><span class="pill ' + (STATUS_PILL[o.status] || 'n') + '">' + esc(o.status) + '</span></div>'
      + '<div class="ok-items">' + o.items.map(i => '<div class="it"><span>' + i.qty + 'x ' + esc(i.nama) + (i.varian ? '<small>' + esc(i.varian) + '</small>' : '') + '</span><span>' + (i.sub ? rp(i.sub) : 'Gratis') + '</span></div>').join('') + '</div>'
      + (o.diskon ? '<div class="sumrow" style="margin-top:10px"><span class="muted">Diskon ' + esc(o.promo) + '</span><span class="disc-txt">-' + rp(o.diskon) + '</span></div>' : '')
      + '<div class="sumrow" style="margin-top:8px"><span class="muted">Metode</span><b class="row" style="gap:6px">' + ic(o.metode === 'Antar' ? 'bike' : 'store', 'sm') + esc(o.metode) + '</b></div>'
      + (o.alamat ? '<div class="sumrow"><span class="muted">Alamat</span><span style="text-align:right">' + esc(o.alamat) + '</span></div>' : '')
      + (o.maps ? '<div class="sumrow"><span class="muted">Lokasi</span><a href="' + esc(o.maps) + '" target="_blank" rel="noopener" class="bold">' + ic('map', 'xs') + ' Lihat peta (±' + o.akurasi + ' m)</a></div>' : '')
      + '<div class="sumrow"><span class="muted">Waktu</span><span>' + esc(o.waktu || '') + '</span></div>'
      + '<div class="sumrow total"><b style="font-size:16px">Total</b><b>' + rp(o.total) + '</b></div></div>'
      + '<div class="stack" style="margin-top:20px"><a class="btn btn-primary btn-lg btn-block" href="#/menu">' + ic('menu', 'sm') + 'Kembali ke Menu</a>'
      + '<button class="btn btn-ghost btn-lg btn-block" data-copy="' + esc(o.id) + '">' + ic('copy', 'sm') + 'Salin Nomor Pesanan</button></div>'
      + '<p class="muted tiny" style="text-align:center;margin-top:14px">Status pesanan diperbarui otomatis. Simpan nomor pesanan untuk konfirmasi.</p>';
  }

  /* ---------------- Pesanan saya ---------------- */
  page('pesanan', {
    header: () => ({ title: 'Pesanan Saya', back: '' }), navKey: 'profile',
    template: () => '<div class="wrap narrow" data-body></div>',
    mount(el) { el.addEventListener('click', e => { const r = e.target.closest('[data-oid]'); if (r) go('sukses/' + encodeURIComponent(r.dataset.oid)); }); },
    show(el) { renderPesanan(el); syncOrders(true); },
    refreshOrders() { const el = $('.page[data-page="pesanan"]'); if (el && !el.hidden) renderPesanan(el); }
  });
  function renderPesanan(el) {
    const body = $('[data-body]', el);
    body.innerHTML = !S.orders.length ? '<div class="empty" style="padding-top:60px"><div class="em-ic">' + ic('receipt', 'xl') + '</div><h3>Belum ada pesanan</h3><p>Pesanan yang kamu buat dari perangkat ini akan muncul di sini.</p><a class="btn btn-primary" href="#/menu">Mulai Pesan</a></div>'
      : '<div class="card card-p" style="margin-top:14px">' + S.orders.map(o => '<div class="ord-row" data-oid="' + esc(o.id) + '"><span class="s-ic" style="width:46px;height:46px;border-radius:50%;background:var(--primary-soft);display:grid;place-items:center">' + ic('receipt', 'sm') + '</span><div class="grow"><b class="ell" style="display:block">#' + esc(o.id) + '</b><small class="muted">' + esc(o.waktu || '') + ' · ' + o.items.reduce((s, i) => s + i.qty, 0) + ' item · ' + rp(o.total) + '</small></div><span class="pill ' + (STATUS_PILL[o.status] || 'n') + '">' + esc(o.status) + '</span></div>').join('') + '</div>';
  }

  /* ---------------- Offers ---------------- */
  page('offers', {
    tab: true, title: 'Offers',
    template: () => '<div class="wrap" data-body></div>',
    mount(el) {
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-use]'); if (!b) return;
        const k = b.dataset.use;
        if (S.promo === k) { S.promo = ''; Store.del('promo'); toast('Promo dilepas', 'info'); }
        else { S.promo = k; Store.set('promo', k); toast('Promo ' + k + ' dipakai!', 'ok', S.cart.length ? { label: 'Ke keranjang', fn: () => go('cart') } : { label: 'Pilih menu', fn: () => go('menu') }); }
        renderOffers(el);
      });
    },
    show(el) { renderOffers(el); loadCatalog(); },
    refresh() { const el = $('.page[data-page="offers"]'); if (el && !el.hidden) renderOffers(el); }
  });
  function renderOffers(el) {
    const body = $('[data-body]', el);
    let h = '<div class="row between" style="margin-top:20px;align-items:flex-start"><div><h1 style="font-size:26px;font-weight:700;letter-spacing:-.02em">Promo Spesial Bestie</h1><p class="muted" style="margin-top:4px">Klaim voucher favoritmu sebelum kehabisan!</p></div><span class="s-ic" style="width:56px;height:56px;border-radius:50%;background:var(--primary-soft);display:grid;place-items:center;flex:none">' + ic('gift') + '</span></div>'
      + '<div class="deal-hero" style="margin-top:18px"><div class="grow"><span class="pill y">' + ic('sparkles', 'xs') + 'Bestie Deals</span><h2>Jajan pisang makin hemat hari ini!</h2><p class="muted">Pilih 1 promo untuk pesananmu.</p></div><div class="deal-art"><img src="./icons/logo-288.webp" alt="" width="84" height="84" style="width:84px;height:84px"></div></div>';
    if (!S.cat) { body.innerHTML = h + (S.loadErr ? errorHtml(S.loadErr) : '<div class="card sk" style="height:150px;margin-top:16px"></div><div class="card sk" style="height:150px;margin-top:16px"></div>'); return; }
    const T = S.cart.length ? cartTotals() : null;
    const lines = T ? T.lines : [];
    h += '<div class="promo-grid" style="margin-top:16px">' + (S.cat.promo.length ? S.cat.promo.map(p => {
      const r = evalPromo(p, lines, T ? T.subtotal : 0);
      const sel = S.promo === p.kode;
      const meta = p.jamMulai ? ic('sunset', 'xs') + esc(p.jamMulai + ' - ' + p.jamSelesai) : p.tipe === 'GRATIS' ? ic('flame', 'xs') + 'Favorit Bestie' : ic('clock', 'xs') + 'Semua jam';
      return '<div class="card offer' + (sel ? ' sel' : '') + '" style="margin-top:16px">' + discHtml(p, 'lg') + '<div class="grow"><h3>' + esc(p.judul) + '</h3><p>' + esc(p.desk) + '</p>'
        + (T && !r.ok ? '<p class="tiny" style="color:var(--danger);font-weight:600">' + esc(r.msg) + '</p>' : '')
        + '<div class="o-foot"><span class="o-meta' + (p.tipe === 'GRATIS' ? ' g' : '') + '">' + meta + '</span><button class="btn ' + (sel ? 'btn-soft' : 'btn-accent') + '" data-use="' + esc(p.kode) + '">' + (sel ? ic('check', 'sm') + 'Dipakai' : 'Pakai Promo') + '</button></div></div></div>';
    }).join('') : '<div class="empty"><div class="em-ic">' + ic('ticket', 'xl') + '</div><h3>Belum ada promo</h3><p>Pantau terus ya, Bestie!</p></div>') + '</div>';
    body.innerHTML = h;
  }

  /* ---------------- Profile ---------------- */
  page('profile', {
    tab: true, title: 'Profile',
    template: () => '<div class="wrap narrow" data-body></div>',
    mount(el) {
      el.addEventListener('click', e => {
        if (e.target.closest('[data-theme-t]')) { setTheme(isDark() ? 'light' : 'dark'); renderProfile(el); }
        if (e.target.closest('[data-install]')) doInstall();
      });
      document.addEventListener('bb:installable', () => { if (!el.hidden) renderProfile(el); });
    },
    show(el) { renderProfile(el); loadCatalog(); },
    refresh() { const el = $('.page[data-page="profile"]'); if (el && !el.hidden) renderProfile(el); },
    refreshOrders() { this.refresh(); }
  });
  function renderProfile(el) {
    const s = settings(), dark = isDark(), act = activeOrders().length;
    $('[data-body]', el).innerHTML = '<div class="card prof-hero" style="margin-top:16px"><div class="prof-ava"><img src="./icons/logo-288.webp" alt=""></div><h2>Halo, Bestie!</h2><p class="muted">Pesan cepat tanpa perlu login</p><div class="row" style="justify-content:center;gap:8px;margin-top:12px;flex-wrap:wrap"><span class="pill bs">' + ic('zap', 'xs') + 'Guest Mode Aktif</span><span class="pill gs">' + ic('halal', 'xs') + 'Halal</span></div></div>'
      + '<div class="card card-p" style="margin-top:16px"><p class="muted bold" style="margin-bottom:12px">Pengaturan</p>'
      + '<div class="set-row" data-theme-t style="cursor:pointer" role="switch" aria-checked="' + dark + '" tabindex="0"><span class="s-ic">' + ic(dark ? 'moon' : 'sun') + '</span><div class="grow"><b>Mode Gelap (Dark Mode)</b><small>' + (dark ? 'Aktif · Tampilan espresso' : 'Mati · Tampilan hangat') + '</small></div><span class="switch' + (dark ? ' on' : '') + '"></span></div>'
      + '<a class="set-row" href="#/pesanan"><span class="s-ic">' + ic('receipt') + '</span><div class="grow"><b>Pesanan Saya</b><small>' + (S.orders.length ? S.orders.length + ' pesanan' + (act ? ' · ' + act + ' sedang diproses' : '') : 'Belum ada pesanan') + '</small></div>' + ic('chev-right', 'sm') + '</a>'
      + (canInstall() ? '<div class="set-row" data-install style="cursor:pointer"><span class="s-ic">' + ic('download') + '</span><div class="grow"><b>Pasang Aplikasi</b><small>Akses cepat dari layar utama HP</small></div>' + ic('chev-right', 'sm') + '</div>' : '')
      + '</div>'
      + '<div class="card card-p" style="margin-top:16px"><div class="f-sec-h"><span class="s-ic" style="background:var(--primary);color:var(--on-primary)">' + ic('store') + '</span><h2>About ' + esc(s.Nama_Toko || 'BANANA BESTIE') + '</h2></div>'
      + '<img class="brand-img" src="./icons/brand-full.jpg" alt="Logo dan kontak ' + esc(s.Nama_Toko || 'BANANA BESTIE') + '" loading="lazy" width="720" height="720">'
      + '<p style="margin-top:14px">' + esc(s.Tentang || '') + '</p>'
      + '<div class="info-box" style="margin-top:16px">' + ic('clock') + '<div><small class="muted bold">Jam Operasional</small><div class="bold">Buka Setiap Hari: ' + esc((s.Jam_Buka || '09:00').replace(':', '.') + ' - ' + (s.Jam_Tutup || '21:00').replace(':', '.') + ' ' + (s.Zona_Waktu_Label || '')) + '</div></div></div>'
      + (s.Alamat_Toko ? '<div class="info-box" style="margin-top:10px">' + ic('pin') + '<div><small class="muted bold">' + esc(s.Nama_Outlet || 'Outlet') + '</small><div class="bold">' + esc(s.Alamat_Toko) + '</div></div></div>' : '')
      + '<a class="btn btn-wa btn-lg btn-block" style="margin-top:16px" target="_blank" rel="noopener" href="' + esc(waLink('Halo ' + (s.Nama_Toko || 'BANANA BESTIE') + '!')) + '">' + ic('chat', 'sm') + 'Hubungi Kami via WhatsApp</a>'
      + (s.Instagram ? '<a class="btn btn-ig btn-block" style="margin-top:10px" target="_blank" rel="noopener" href="https://instagram.com/' + encodeURIComponent(s.Instagram) + '">' + ic('instagram', 'sm') + '@' + esc(s.Instagram) + '</a>' : '') + '</div>'
      + '<p class="foot-note">' + esc((s.Nama_Toko || 'BANANA BESTIE') + ' · ' + (s.Tagline || 'Fresh Banana Snacks Every Day')) + '</p>'
      + '<p style="text-align:center;margin-bottom:12px"><a class="muted tiny" href="#/admin">' + ic('lock', 'xs') + ' Masuk Admin</a> <span class="muted tiny">· v' + APP_VER + '</span></p>';
  }

  /* ---------------- Mulai ---------------- */
  if (API_READY) { const c = Store.get('c:boot', null); if (c && c.data) applyBoot(c.data); }   // tampil instan dari cache perangkat (sebelum router)
  document.addEventListener('DOMContentLoaded', () => {
    if (!API_READY) return;
    refreshBadges();
    if (!/^#\/admin/.test(location.hash)) loadCatalog();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.body.classList.contains('is-admin')) { loadCatalog(); syncOrders(); } });
  });

  return { settings, refreshBadges, state: S, loadCatalog };
})();
window.Shop = Shop;
