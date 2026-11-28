# Panduan Instalasi BANANA BESTIE

Aplikasi pesanan online BANANA BESTIE terdiri dari **dua bagian** yang dipasang terpisah:

| Bagian | Isi | Dipasang di |
|---|---|---|
| **Backend** | `Kode.gs` + `appsscript.json` | Google Apps Script (otomatis membuat Google Sheets & folder Drive) |
| **Frontend** | Folder hasil ekstrak `banana-bestie.zip` (berisi `index.html`, `css/`, `js/`, `icons/`, `sw.js`, `manifest.json`) | GitHub Pages |

Urutan pemasangan: **Backend dulu → isi `config.js` → Frontend → (opsional) Login Google admin.**
Perkiraan waktu: 30–45 menit untuk pertama kali.

> **Sudah memasang versi sebelumnya?** Langsung ke bagian [Update ke versi 1.3](#update-ke-versi-13) di bawah.

---

## Update ke versi 1.3

**Fitur stok dihapus total.** Semua menu dianggap selalu tersedia:

- Form dan tabel **Kelola Menu** tidak lagi punya kolom Stok. Menu baru langsung tampil tanpa perlu mengisi jumlah.
- Label **Habis / Sisa n**, KPI *Stok Menipis*, filter *Hanya yang tersedia*, dan pengecekan stok saat pelanggan memesan sudah dihapus.
- Batal atau hapus pesanan tidak lagi mengubah stok.
- Untuk menyembunyikan menu yang sedang tidak dijual, matikan **sakelar Status** di tabel menu. Menu langsung hilang dari katalog pelanggan dan bisa diaktifkan lagi kapan saja.

**Langkah update:**

1. **Backend:** tempel `Kode.gs` v1.3 → Simpan → **Deploy → Manage deployments → ✏️ Edit → New version → Deploy.** Tidak perlu menjalankan setup lagi.
2. **Frontend:** salin isi `banana-bestie.zip` v1.3 ke folder repo dan timpa semua berkas **kecuali `js/config.js`**, lalu `git add .` → `git commit -m "Update v1.3"` → `git push`.

Kolom `Stok` lama di sheet `Menu` tidak dipakai lagi dan boleh dihapus manual. Bila dibiarkan pun tidak berpengaruh.


---

## Update ke versi 1.2

> Bila memperbarui dari 1.0/1.1 langsung ke 1.3, ikuti langkah 1.2 ini (termasuk menjalankan `setupAppEnvironment`), lalu cukup gunakan berkas versi 1.3.

Perubahan di versi 1.2:

- Hapus menu/pesanan sekarang **aman diulang**. Bila datanya sudah tidak ada (misalnya sudah dihapus dari HP lain atau langsung di Google Sheets), aplikasi menampilkan info "sudah terhapus sebelumnya" lalu memperbarui daftar, bukan error "Menu tidak ditemukan".
- Kotak **unggah foto** menu diperbaiki tampilannya.
- **Badge & Rating** dihapus dari form menu dan dari tampilan pelanggan.
- Admin **login dengan username & sandi** sendiri, dan bisa menggantinya di **Pengaturan → Akun Saya**.
- Menu **Login Admin** ditambahkan di halaman Profil pelanggan.
- Semua fitur **Promo** dihapus: halaman Offers, voucher di keranjang, kelola promo, dan sheet `Promo`. Tab bawah *Offers* diganti **Pesanan**. Banner beranda kini diatur dari Pengaturan → Profil Toko (Judul & Teks Banner).

**Langkah update**

1. **Backend:** tempel `Kode.gs` v1.2 → Simpan → jalankan **`setupAppEnvironment`** sekali. Fungsi ini:
   - menambah kolom `Username` di sheet `Admin`,
   - menghapus sheet `Promo` (bisa dipulihkan lewat *File → Histori versi* di Google Sheets),
   - membuat **username & sandi awal** untuk setiap admin yang belum punya, lalu menampilkannya **sekali** di log, misalnya:

     ```text
     👤 LOGIN ADMIN anda@gmail.com → username: anda | sandi: Xy7kPq2mRt   (CATAT — ganti di Pengaturan → Akun Saya)
     ```

   Catat username & sandi itu, lalu **Deploy → Manage deployments → ✏️ Edit → New version → Deploy**.
2. **Frontend:** salin isi `banana-bestie.zip` v1.2 ke folder repo dan timpa semua berkas **kecuali `js/config.js`**, lalu `git add .` → `git commit -m "Update v1.2"` → `git push`.
3. Buka `#/admin` → masuk dengan username & sandi dari log → **Pengaturan → Akun Saya** → ganti sandi dengan sandi Anda sendiri → **Simpan Akun**.

Data pesanan lama tetap utuh. Kolom lama `Badge`, `Rating`, `Kode_Promo`, dan `Diskon` di Sheets tidak dipakai lagi dan boleh dibiarkan atau dihapus manual.

**Cara masuk admin sekarang**

| Cara | Keterangan |
|---|---|
| Username & sandi | Cara utama. Atur sendiri di Pengaturan → Akun Saya. 5x salah → terkunci 15 menit |
| Login Google | Opsional, muncul bila `GOOGLE_CLIENT_ID` diisi (Tahap 5) |
| Username `darurat` | Cadangan bila semua admin lupa sandi. Sandinya ada di log setup pertama, atau buat baru dengan fungsi `resetAksesDarurat` |

Menambah admin lain: Pengaturan → **Admin** → tombol **+ Admin** → isi email, nama, username, sandi. Lupa sandi: admin lain membuka ikon ✏️ pada admin tersebut lalu mengisi sandi baru.


---

## Update ke versi 1.1

Isi versi 1.1: menu **Pengaturan** di panel admin, pesanan langsung dikirim ke **WhatsApp admin**, aksi **Hapus** di semua halaman admin, **logo baru**, pembayaran **Tunai / Transfer / QRIS**, dan **lokasi GPS wajib** untuk pesanan antar. (Bila memperbarui dari 1.0 langsung ke 1.2, cukup ikuti langkah 1.2 di atas lalu isi Pengaturan seperti poin 3 di bawah.)

Data lama (menu, pesanan, admin) **tidak berubah**. Update hanya menambah kolom dan pengaturan baru.

**1. Backend (Apps Script)**

1. Buka proyek Apps Script → berkas `Kode.gs` → hapus semua isinya → tempel `Kode.gs` versi 1.1 → **Simpan**.
2. Buka `appsscript.json` → ganti `"timeZone": "Asia/Jakarta"` menjadi `"timeZone": "Asia/Jayapura"` (jam WIT, sesuai Manokwari) → **Simpan**.
3. Jalankan fungsi **`setupAppEnvironment`** sekali. Fungsi ini menambahkan kolom baru di sheet `Pesanan` (`Metode_Bayar`, `Status_Bayar`, `Lokasi`, `Akurasi_M`, `Link_Maps`) dan pengaturan baru di sheet `Pengaturan`. Data lama tidak diubah.
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.** URL `/exec` tetap sama.

**2. Frontend (GitHub)**

1. Ekstrak `banana-bestie.zip` versi 1.1, lalu salin semua isinya ke folder repo lama dan timpa berkas lama, **kecuali `js/config.js`**. File itu berisi `GAS_URL` Anda, jadi jangan ditimpa.
   Kalau sempat tertimpa, isi lagi `GAS_URL` seperti di Tahap 3.
2. Di folder repo:

   ```bash
   git add .
   git commit -m "Update BANANA BESTIE v1.1"
   git push
   ```

   (`git add .` juga mencatat berkas yang dihapus, misalnya `icons/logo.svg` lama.)
3. Tunggu 1–2 menit, lalu buka situsnya. Pengunjung lama akan melihat tulisan "Versi baru tersedia — Muat ulang".

**3. Isi Pengaturan (wajib setelah update)**

Buka `#/admin` → menu **Pengaturan**:

- **No. WA Admin** → nomor yang menerima pesanan (misal `081343016067`, otomatis jadi `6281343016067`).
- **Pembayaran** → isi Nama Bank, Nomor Rekening, Atas Nama; unggah **Gambar QRIS** dari aplikasi merchant. Transfer dan QRIS baru muncul di aplikasi setelah datanya diisi.
- **Operasional** → periksa Jam Buka/Tutup dan ubah **Label Zona Waktu** menjadi `WIT`. Nilai lama dari versi 1.0 (misal `WIB`, nomor WA contoh `6281234567890`) **tidak berubah otomatis**.
- Klik **Simpan Pengaturan**. Perubahan langsung berlaku untuk pelanggan.

---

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
   👤 LOGIN ADMIN anda@gmail.com → username: anda | sandi: Xy7kPq2mRt   (CATAT — ganti di Pengaturan → Akun Saya)
   🔐 AKSES DARURAT (CATAT SEKARANG — hanya tampil sekali):
       Username : darurat
       Password : Ab3dEf...
   ⏱️  Trigger: keepWarm tiap 1 menit
   ✅ Setup selesai.
   ```

   **Catat username & sandi admin** serta **password akses darurat** di tempat aman. Username & sandi admin dipakai untuk masuk panel admin; segera ganti sandinya di Pengaturan → Akun Saya. Akses darurat (username `darurat`) adalah cadangan bila semua admin lupa sandi — lupa juga? Jalankan fungsi `resetAksesDarurat`.

8. Buka tautan Spreadsheet di log. Di sana sudah ada sheet: `Menu`, `Varian`, `Pesanan`, `Detail_Pesanan`, `Admin`, `Pengaturan`, `Log`. Email Anda otomatis terdaftar di sheet `Admin` beserta username-nya.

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

## Tahap 5 — (Opsional) Aktifkan Login Google untuk admin

Admin sudah bisa masuk dengan username & sandi tanpa langkah ini. Login Google hanya pilihan tambahan. Bila ingin tombol Google muncul, buat **OAuth Client ID** sekali:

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

- **Pengaturan** → **Akun Saya** (username & sandi), profil toko & banner, **No. WA Admin** (penerima pesanan), jam buka, ongkir, batas akurasi GPS, rekening bank & gambar QRIS, email notifikasi, serta **Admin** (tambah/atur/hapus admin).

- **Menu** → ubah/hapus menu contoh, unggah foto (otomatis dikecilkan dan disimpan di folder Drive), atur varian.
  - Varian dalam satu **grup** dengan centang **Wajib pilih 1** tampil sebagai pilihan tunggal (misal *Level Pedas*).
  - Tanpa centang = topping opsional (boleh pilih beberapa).
- Semua isian Pengaturan tersimpan di sheet `Pengaturan`, jadi tetap bisa diedit langsung di Google Sheets bila perlu.

### Cara kerja pesanan (v1.1)

1. Pelanggan memilih menu → Checkout → mengisi nama & WhatsApp → memilih **Ambil di Tempat** atau **Antar**.
2. Untuk **Antar**, pelanggan **wajib** menekan **Kirim Lokasi Saya (GPS)**. Lokasi hanya diterima bila akurasinya ≤ batas di Pengaturan (bawaan ±100 m). Peta kecil ditampilkan agar pelanggan bisa memastikan titiknya, dan alamat/patokan tetap wajib diisi. Server juga memeriksa ulang lokasi dan akurasinya.
3. Pelanggan memilih pembayaran **Tunai / Transfer / QRIS**. Transfer menampilkan nomor rekening (bisa disalin), QRIS menampilkan gambar kode QR.
4. Setelah **Pesan Sekarang**, pesanan tersimpan di Sheets, lalu pelanggan **langsung diarahkan ke WhatsApp admin** dengan pesan berisi nomor pesanan, daftar item, total, metode bayar, alamat, dan **link Google Maps lokasi**. Fitur ini bisa dimatikan lewat sakelar di Pengaturan → WhatsApp.
5. Di **Pesanan Masuk**, admin melihat kolom Bayar, menandai **Lunas**, membuka lokasi di Google Maps, dan mengubah status.

### Aksi Hapus di panel admin

| Halaman | Yang bisa dihapus | Catatan |
|---|---|---|
| Pesanan | Satu pesanan (ikon 🗑 / tombol di panel detail) atau **banyak sekaligus** (centang → *Hapus n Pesanan*) | Baris pesanan & detail itemnya dihapus dari Sheets |
| Menu | Menu (ikon 🗑 / tombol di panel edit) | Varian ikut terhapus, foto Drive dipindah ke Sampah, riwayat pesanan lama tetap aman |
| Laporan | Transaksi per baris | Sama dengan hapus pesanan |
| Pengaturan | Admin, gambar QRIS | Admin tidak bisa menghapus dirinya sendiri; minimal 1 admin |

Semua penghapusan meminta konfirmasi dan bersifat **permanen** (baris dihapus dari Google Sheets). Untuk menyembunyikan menu sementara, pakai sakelar **Status**, bukan hapus.

Edit langsung di Google Sheets ikut terbaca otomatis: menu & pengaturan dalam ±5 menit. Mau segera? Klik **Sinkron** di halaman Kelola Menu, atau jalankan `segarkanCache`.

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
- **Server membaca cache, bukan Sheets.** Katalog dan daftar pesanan admin disimpan di CacheService.
- **Pesanan aman.** Harga dihitung ulang di server di dalam kunci (LockService), jadi nomor pesanan tidak pernah kembar walau banyak pembeli bersamaan. Tiap pesanan punya ID permintaan unik sehingga koneksi putus-sambung tidak menghasilkan pesanan ganda.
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
| Pelanggan: "Izin lokasi ditolak" | Browser memblokir lokasi | Ketuk ikon gembok di bilah alamat → Izin → Lokasi: Izinkan, lalu ambil ulang |
| Pelanggan: "Lokasi kurang akurat" | GPS mati / di dalam gedung | Nyalakan GPS (mode akurasi tinggi), dekat jendela/area terbuka, tunggu beberapa detik lalu ambil ulang. Batas bisa dilonggarkan di Pengaturan |
| Transfer/QRIS tidak muncul di checkout | Rekening/QRIS belum diisi atau sakelar mati | Isi di Pengaturan → Pembayaran → Simpan |
| WhatsApp tidak terbuka otomatis | WhatsApp belum terpasang / diblokir browser | Pelanggan bisa menekan tombol hijau **Kirim Pesanan ke WhatsApp Admin** di halaman konfirmasi |
| "Kolom Status_Bayar belum ada" | Belum menjalankan setup setelah update | Jalankan `setupAppEnvironment` sekali |
