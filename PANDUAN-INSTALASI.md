# Panduan Instalasi BANANA BESTIE

Aplikasi pesanan online BANANA BESTIE terdiri dari **dua bagian** yang dipasang terpisah:

| Bagian | Isi | Dipasang di |
|---|---|---|
| **Backend** | `Kode.gs` + `appsscript.json` | Google Apps Script (otomatis membuat Google Sheets & folder Drive) |
| **Frontend** | Folder hasil ekstrak `banana-bestie.zip` (berisi `index.html`, `css/`, `js/`, `icons/`, `sw.js`, `manifest.json`) | GitHub Pages |

Urutan pemasangan: **Backend dulu → isi `config.js` → Frontend → (opsional) Login Google admin.**
Perkiraan waktu: 30–45 menit untuk pertama kali.

---

## Tahap 1 — Pasang backend di Google Apps Script

1. Buka <https://script.google.com> dengan akun Google yang akan menjadi **pemilik toko**.
2. Klik **New project** (Proyek baru). Ganti nama proyek menjadi `BANANA BESTIE API`.
3. Klik ikon ⚙️ **Project Settings** → centang **Show "appsscript.json" manifest file in editor**.
4. Kembali ke ikon **Editor** (`< >`):
   - Buka berkas `appsscript.json` → hapus semua isinya → tempel isi berkas `appsscript.json` dari paket ini → **Simpan** (Ctrl+S).
   - Buka berkas `Code.gs` (boleh diganti nama menjadi `Kode.gs`) → hapus semua isinya → tempel isi berkas `Kode.gs` → **Simpan**.
5. Di toolbar atas, pilih fungsi **`setupAppEnvironment`** → klik **▶ Run**.
6. Muncul jendela izin → **Review permissions** → pilih akun → **Advanced** → **Go to BANANA BESTIE API (unsafe)** → **Allow**.
   > Peringatan "unsafe" muncul karena skrip ini milik Anda sendiri dan belum diverifikasi Google. Aman.
7. Buka **Execution log** di bawah. Anda akan melihat:

   ```text
   📄 Spreadsheet: https://docs.google.com/spreadsheets/d/....
   🍌 Contoh menu & varian ditulis (boleh diubah/dihapus)
   📁 Folder foto: https://drive.google.com/drive/folders/....
   🔐 AKSES DARURAT (CATAT SEKARANG — hanya tampil sekali):
       Username : darurat
       Password : Ab3dEf...
   ⏱️  Trigger: keepWarm tiap 1 menit
   ✅ Setup selesai.
   ```

   **Catat password akses darurat** di tempat aman. Ini cara masuk admin sebelum Login Google aktif. Lupa? Jalankan fungsi `resetAksesDarurat`.

8. Buka tautan Spreadsheet di log. Di sana sudah ada sheet: `Menu`, `Varian`, `Pesanan`, `Detail_Pesanan`, `Admin`, `Promo`, `Pengaturan`, `Log`. Email Anda otomatis terdaftar di sheet `Admin`.

`setupAppEnvironment` aman dijalankan ulang kapan saja: data, rahasia, dan sandi yang sudah ada tidak akan ditimpa.

## Tahap 2 — Deploy sebagai Web App

1. Klik **Deploy** → **New deployment**.
2. Klik ikon ⚙️ di samping *Select type* → pilih **Web app**.
3. Isi:
   - **Description**: `BANANA BESTIE v1.0`
   - **Execute as**: **Me** (email Anda)
   - **Who has access**: **Anyone**
4. Klik **Deploy** → salin **Web app URL** yang berakhiran **`/exec`**.
5. Uji: tempel URL itu di tab browser baru. Harus tampil teks seperti:
   `{"success":true,"app":"BANANA BESTIE API","v":"1.0.0",...}`

## Tahap 3 — Isi `config.js`

Di folder frontend, buka `js/config.js` dengan Notepad / VS Code, ganti alamatnya dengan URL `/exec` dari Tahap 2:

```js
window.APP_CONFIG = {
  GAS_URL: 'https://script.google.com/macros/s/AKfycb.................../exec'
};
```

Hanya ini yang perlu diisi di frontend. **Jangan** menaruh sandi atau token apa pun di file ini — file frontend bersifat publik.

## Tahap 4 — Upload frontend ke GitHub Pages

1. Ekstrak `banana-bestie.zip`. Folder hasil ekstrak (yang langsung berisi `index.html`) adalah **folder repository Anda**. Jalankan `git init` **di folder ini**, bukan di folder induknya.
2. Pastikan dulu isi folder benar:

   ```powershell
   cd "C:\Users\NAMA\Downloads\banana-bestie"
   dir
   ```

   Baris yang harus terlihat: `index.html`, `sw.js`, `manifest.json`, folder `css`, `js`, `icons`.
3. Buat repository **Public** baru di GitHub (misal `banana-bestie`), **tanpa** centang README.
4. Jalankan satu per satu:

   ```bash
   git init
   git add .
   git commit -m "Upload pertama BANANA BESTIE"
   git branch -M main
   git remote add origin https://github.com/USERNAME/banana-bestie.git
   git push -u origin main
   ```

   Saat diminta password, tempel **Personal Access Token** (buat di <https://github.com/settings/tokens> → *Generate new token (classic)* → centang **repo**). Layar memang tidak menampilkan apa pun saat token ditempel — itu normal.
5. Di repository GitHub: **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main** / **(root)** → **Save**. Centang **Enforce HTTPS**.
6. Tunggu 1–2 menit. Situs aktif di `https://USERNAME.github.io/banana-bestie/`.

> Jangan pakai fitur "Upload files" di web GitHub — struktur folder `css/` dan `js/` akan rusak. Selalu lewat terminal.

## Tahap 5 — Aktifkan Login Google untuk admin (disarankan)

Admin masuk dengan akun Google. Email yang diizinkan diatur di sheet `Admin`. Agar tombol Google muncul, buat **OAuth Client ID** sekali:

1. Buka <https://console.cloud.google.com> → buat project baru (misal `Banana Bestie`).
2. **APIs & Services → OAuth consent screen** → User type **External** → isi nama aplikasi `BANANA BESTIE`, email dukungan, email developer → Simpan. Di bagian **Audience / Publishing status**, klik **Publish app** (agar admin selain Anda bisa masuk).
3. **APIs & Services → Credentials → + Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: `Banana Bestie Web`
   - **Authorized JavaScript origins**: `https://USERNAME.github.io` (tanpa garis miring dan tanpa nama repo di belakang)
   - Klik **Create** → salin **Client ID** (berakhiran `.apps.googleusercontent.com`).
4. Kembali ke Apps Script → ⚙️ **Project Settings** → **Script Properties** → **Add script property**:
   - Property: `GOOGLE_CLIENT_ID`
   - Value: Client ID tadi → **Save script properties**.
5. Di editor, jalankan fungsi **`segarkanCache`** sekali.
6. Buka `https://USERNAME.github.io/banana-bestie/#/admin` → tombol **Sign in with Google** muncul.

Menambah admin lain: tulis emailnya di sheet `Admin` (kolom `Email` dan `Nama`). Berlaku dalam ±5 menit. Menghapus admin: hapus barisnya; sesi orang itu otomatis ditolak.

## Tahap 6 — Siapkan toko

Masuk ke `#/admin` (Login Google atau akses darurat), lalu:

- **Menu & Stok** → ubah/hapus menu contoh, unggah foto (otomatis dikecilkan dan disimpan di folder Drive), atur varian.
  - Varian dalam satu **grup** dengan centang **Wajib pilih 1** tampil sebagai pilihan tunggal (misal *Level Pedas*).
  - Tanpa centang = topping opsional (boleh pilih beberapa).
- Sheet **Pengaturan**: nama toko, nomor WhatsApp toko (format `628...`), jam buka/tutup, estimasi menit, ongkir, `Terima_Pesanan` (TRUE/FALSE untuk tutup sementara), `Email_Notifikasi`.
- Sheet **Promo**: kode, judul, tipe (`PERSEN`, `NOMINAL`, `GRATIS`), nilai, minimal belanja, jam berlaku, syarat menu, menu gratis, `Aktif`, `Banner` (TRUE = tampil di carousel beranda).

Edit langsung di Google Sheets ikut terbaca otomatis: stok dalam ±1 menit, menu/promo/pengaturan dalam ±5 menit. Mau segera? Klik **Sinkron** di halaman Menu & Stok, atau jalankan `segarkanCache`.

Uji notifikasi email: jalankan fungsi `tesEmailNotifikasi` di editor.

## Memperbarui aplikasi nanti

**Backend** (setelah mengubah `Kode.gs`):
**Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**
Jangan pilih *New deployment* — itu membuat URL `/exec` baru dan frontend akan berhenti tersambung.

**Frontend** (setelah mengubah berkas di folder repo):

```bash
git add .
git commit -m "Update tampilan"
git push
```

Jika mengubah CSS/JS, naikkan juga angka `?v=1.0.0` di `index.html` dan `VERSION` di `sw.js` agar pengguna langsung mendapat versi baru. Pengguna akan melihat notifikasi "Versi baru tersedia — Muat ulang".

## Fungsi editor yang tersedia

| Fungsi | Kegunaan |
|---|---|
| `setupAppEnvironment` | Setup awal / perbaikan struktur (aman diulang) |
| `segarkanCache` | Paksa baca ulang Sheets setelah edit langsung |
| `cekPerforma` | Status cache, antrean email, trigger, ukuran Script Properties |
| `tesEmailNotifikasi` | Kirim email uji ke admin |
| `resetAksesDarurat` | Buat sandi darurat baru (tampil di log) |
| `cabutSesiAdmin` | Keluarkan seorang admin dari semua perangkat |
| `rotasiSecretSesi` | Keluarkan semua admin dari semua perangkat |
| `matikanKeepWarm` / `nyalakanKeepWarm` | Matikan/nyalakan trigger pemanas server |

## Cara kerja kecepatan (kenapa terasa instan)

- **Data tampil dari HP dulu.** Menu, keranjang, dan pesanan disimpan di perangkat; server dicek di latar. Pindah halaman, cari, dan filter tidak memanggil server sama sekali.
- **Server membaca cache, bukan Sheets.** Katalog, stok, dan daftar pesanan admin disimpan di CacheService. Pesanan baru langsung memperbarui cache stok.
- **Pesanan aman.** Harga & stok dihitung ulang di server di dalam kunci (LockService), jadi dua pembeli stok terakhir tidak membuat stok minus. Tiap pesanan punya ID permintaan unik sehingga koneksi putus-sambung tidak menghasilkan pesanan ganda.
- **Email tidak membuat pelanggan menunggu.** Email masuk antrean dan dikirim sesaat setelah pelanggan melihat halaman konfirmasi.
- **Pemanas server.** Trigger `keepWarm` (tiap 1 menit) menjaga cache tetap hangat dan mengirim sisa antrean email. Pemakaian kuota trigger ±10–20 menit/hari (batas akun Gmail biasa 90 menit/hari). Bila perlu dihemat, jalankan `matikanKeepWarm`.
- **Panel admin hemat kuota.** Pengecekan pesanan baru hanya berjalan saat tab admin terlihat (tiap 15 detik, melambat jadi 60 detik bila tidak ada aktivitas) dan tidak membaca Sheets bila tidak ada perubahan.

Catatan jujur: permintaan pertama setelah server lama tidak dipakai (cold start Google) bisa butuh 1–4 detik. Pelanggan tetap melihat menu dari cache perangkat; yang menunggu hanya tombol **Pesan Sekarang**, dan tombol itu menampilkan status "Mengirim pesanan…".

Di HP, buka console (atau DevTools laptop) lalu ketik `Perf.table()` untuk melihat waktu total vs waktu server setiap panggilan.

## Keamanan

- Semua rahasia (`SESSION_SECRET`, `ORDER_SECRET`, hash sandi darurat, `GOOGLE_CLIENT_ID`, ID Spreadsheet & folder) hanya ada di **Script Properties**, tidak di kode atau Sheets. Jangan hapus `SESSION_SECRET` (semua admin akan logout).
- Login Google diverifikasi di server (token harus untuk Client ID Anda) dan emailnya harus ada di sheet `Admin`.
- Akses darurat terkunci 15 menit setelah 5x salah sandi.
- Pelanggan melihat status pesanannya lewat kode akses unik yang tersimpan di perangkatnya, jadi orang lain tidak bisa menebak pesanan pelanggan lain.
- Input yang diawali `=`, `+`, `-`, `@` disimpan sebagai teks agar tidak menjadi rumus di Sheets.

## Kendala umum

| Gejala | Penyebab | Solusi |
|---|---|---|
| Halaman menampilkan "Satu langkah lagi! Isi GAS_URL" | `js/config.js` belum diisi | Isi URL `/exec` (Tahap 3), push ulang |
| "Menu belum bisa dimuat" | URL salah / deployment belum *Anyone* | Buka URL `/exec` di browser; cek *Who has access: Anyone* |
| Perubahan backend tidak berlaku | Belum deploy versi baru | Manage deployments → Edit → New version |
| Situs GitHub 404 | `git init` di folder yang salah | Pastikan `index.html` terlihat di halaman utama repo |
| Tombol Google tidak muncul | `GOOGLE_CLIENT_ID` kosong | Tahap 5, lalu `segarkanCache` |
| Google: "origin_mismatch" / error 400 | Origin belum didaftarkan | Tambahkan `https://USERNAME.github.io` di Authorized JavaScript origins |
| "Email ... tidak terdaftar sebagai admin" | Email belum ada di sheet `Admin` | Tambahkan email, tunggu ±5 menit |
| Foto menu tidak tampil | Folder Drive tidak boleh dibagikan publik (akun kantor/sekolah) | Bagikan folder foto: *Anyone with the link – Viewer*, atau pakai akun Gmail pribadi |
| Email notifikasi tidak masuk | `Email_Notifikasi` FALSE / kuota habis | Cek sheet Pengaturan; jalankan `tesEmailNotifikasi` dan `cekPerforma` |
| Tampilan masih versi lama | Cache browser / service worker | Ctrl+Shift+R; naikkan `?v=` dan `VERSION` di `sw.js` |
| Stok di aplikasi beda dengan Sheets | Edit langsung di Sheets | Tunggu ±1 menit atau klik **Sinkron** |
