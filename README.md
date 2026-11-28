# 🍌 BANANA BESTIE — Pesanan Online

PWA pemesanan camilan pisang: pelanggan memesan tanpa login dari HP, admin mengelola pesanan, menu & stok, dan laporan harian.

- **Frontend**: HTML/CSS/JS statis (repo ini) → GitHub Pages, bisa dipasang sebagai aplikasi (PWA).
- **Backend**: Google Apps Script REST API + Google Sheets + Google Drive + Gmail (berkas `Kode.gs` terpisah, tidak ada di repo ini).

Panduan lengkap: [PANDUAN-INSTALASI.md](./PANDUAN-INSTALASI.md)

## Struktur

```text
index.html          Shell SPA
manifest.json       Identitas PWA
sw.js               Service worker (cache shell, foto menu, font)
css/app.css         Design system "Sunlit Banana" (terang & gelap)
css/admin.css       Gaya panel admin (dimuat saat membuka #/admin)
js/config.js        SATU-SATUNYA konfigurasi: GAS_URL
js/icons.js         Subset ikon Lucide
js/core.js          api() tahan jaringan, SWR, router, toast, tema
js/shop.js          Halaman pelanggan
js/admin.js         Panel admin (lazy)
js/xlsx.js          Penulis Excel mini (lazy)
icons/              Logo Banana_Bestie_MKW & ikon aplikasi
```

## Rute

| Pelanggan | Admin |
|---|---|
| `#/` Beranda · `#/menu` · `#/item/ID` · `#/cart` · `#/checkout` · `#/sukses/ID` · `#/pesanan` · `#/offers` · `#/profile` | `#/admin/pesanan` · `#/admin/menu` · `#/admin/laporan` · `#/admin/pengaturan` |
