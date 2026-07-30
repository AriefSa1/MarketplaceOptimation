# Test Hermes Bot — Marketplace Session Automation (Cookie-Based)

Automasi ini **tidak melakukan login otomatis**. Semua login dilakukan manual oleh Anda di browser biasa; script hanya memakai cookie session yang sudah Anda export untuk membuka dashboard dan mengambil data.

> **Fokus saat ini: Shopee saja.** Fungsi TikTok Shop diarsipkan sementara (bukan dihapus) —
> lihat [`archive/tiktok/README.md`](archive/tiktok/README.md) kalau ingin mengaktifkannya lagi.

## Jalankan Semuanya (1 Perintah)

```bash
npm run dev
```

Ini akan:
1. Mengecek apakah Hermes gateway (untuk cron job sync harian jam 08:00) sudah jalan — kalau belum, dinyalakan otomatis
2. Menjalankan dashboard web di **http://localhost:3210** (bukan 3000 — port itu dipakai bridge WhatsApp Hermes yang auto-start saat login Windows)

Dari dashboard, tombol "Jalankan Sync" sudah otomatis memicu `scripts/daily-sync.js` — tidak perlu menjalankan script lain secara manual.

Tekan `Ctrl+C` di terminal untuk menghentikan dashboard.

Panduan deploy dashboard + automasi ke hosting gratis: lihat [`DEPLOYMENT.md`](DEPLOYMENT.md).

## Cara Pakai (Manual / CLI)

### 1. Login manual & export cookie

**Shopee:**
1. Buka `https://seller.shopee.co.id/` di Chrome, login seperti biasa.
2. Install ekstensi export cookie (mis. "Cookie-Editor"), buka di halaman Seller Center.
3. Export cookie sebagai JSON, simpan ke `data/<nama-toko>-shopee-cookies.json`.

Format file harus array of cookie object, contoh:
```json
[
  { "name": "SPC_EC", "value": "xxxx", "domain": ".shopee.co.id", "path": "/" }
]
```

### 2. Konfigurasi

Path cookie & URL dashboard untuk script single-shop lama sudah diatur di `.env.local`:
```
SHOPEE_COOKIE_FILE=data/shopee-cookies.json
SHOPEE_DASHBOARD_URL=https://seller.shopee.co.id/dashboard
```

Untuk multi-toko (dipakai `daily-sync.js`), lihat bagian **Multi-Toko** di bawah — sumber kebenarannya `config/shops.json`.

### 3. Jalankan test (single-shop)

```bash
node scripts/test-shopee.js
```

Jika cookie valid, script akan menampilkan info halaman dashboard. Jika cookie sudah kadaluarsa, script akan memberi tahu Anda untuk login manual lagi dan export ulang.

## Multi-Toko

Untuk sinkronisasi lebih dari satu toko sekaligus (`scripts/daily-sync.js`), daftarkan tiap toko di `config/shops.json`:

```json
[
  {
    "name": "vilofistyle",
    "platform": "shopee",
    "cookieFile": "data/vilofistyle-shopee-cookies.json",
    "dashboardUrl": "https://seller.shopee.co.id/"
  }
]
```

**Menambah toko baru:**
1. Login manual ke toko tersebut di browser, export cookie
2. Simpan dengan nama pola `data/<nama-toko>-shopee-cookies.json`
3. Tambahkan entry baru di `config/shops.json` dengan `name`, `platform` (`"shopee"`), `cookieFile`, dan `dashboardUrl`
4. Jalankan `node scripts/daily-sync.js` — semua toko di config akan disinkronkan satu per satu, hasilnya dikelompokkan per `shop` (nama toko) di output JSON

```bash
node scripts/daily-sync.js
```

## Alert Saldo Iklan (WhatsApp)

Tiap sync mengecek saldo iklan tiap toko Shopee — kalau menipis (di bawah ambang batas),
pengingat top-up otomatis terkirim ke WhatsApp lewat Hermes Agent. Konfigurasi ada di
`lib/whatsapp-alert.js` (ambang batas & nomor tujuan bisa diubah lewat env var
`ADS_BALANCE_ALERT_THRESHOLD` dan `WHATSAPP_ALERT_TARGET` di `.env.local`).

## Struktur

- `scripts/start-all.js` — entry point `npm run dev`/`npm start`: nyalakan gateway Hermes + dashboard web
- `web/` — dashboard Next.js (trigger sync, lihat performa, analisa optimasi, grafik tren)
- `lib/shopee-cookie-automation.js` — kelas automasi berbasis cookie untuk Shopee
- `lib/whatsapp-alert.js` — pengiriman alert saldo iklan menipis ke WhatsApp lewat Hermes
- `scripts/test-shopee.js` — script test/verifikasi session (single-shop, pakai `.env.local`)
- `scripts/daily-sync.js` — sinkronisasi harian multi-toko (pakai `config/shops.json`), juga menyimpan histori ke `data/history.jsonl` dan mengecek alert saldo iklan
- `config/shops.json` — daftar toko yang mau disinkronkan
- `data/` — tempat menyimpan file cookie & histori, pola nama `<nama-toko>-shopee-cookies.json` (jangan dicommit ke git)
- `archive/tiktok/` — kode & data TikTok Shop yang diarsipkan sementara (lihat README di dalamnya untuk cara restore)
- `archive/misc/` — file peninggalan eksperimen awal yang sudah tidak dipakai alur manapun

## Catatan

Cookie session marketplace bisa kadaluarsa kapan saja. Tidak ada mekanisme login otomatis di sini secara sengaja — silakan login manual setiap kali cookie expired.
