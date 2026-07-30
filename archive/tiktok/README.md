# Arsip TikTok Shop

Fungsi TikTok Shop dinonaktifkan sementara (2026-07-28) supaya project fokus ke
Shopee dulu. Semua kode & data yang murni khusus TikTok dipindah ke sini —
**tidak dihapus** — supaya gampang dipasang lagi kapan pun dibutuhkan.

## Isi arsip

| Path di sini | Path asli | Fungsi |
|---|---|---|
| `lib/tiktok-cookie-automation.js` | `lib/tiktok-cookie-automation.js` | Kelas automasi Playwright untuk TikTok Shop Seller Center (baca Data Compass via DOM text) |
| `scripts/test-tiktok.js` | `scripts/test-tiktok.js` | Script test session cookie TikTok single-shop |
| `scripts/discover-tiktok-endpoints.js` | `scripts/discover-tiktok-endpoints.js` | Script eksplorasi endpoint TikTok |
| `data/*-tiktok-cookies.json` | `data/*-tiktok-cookies.json` | Cookie session TikTok (vilofyootd, flarionstyle) — kemungkinan sudah kedaluwarsa, cek ulang saat restore |
| `config/shops-tiktok-entries.json` | (potongan dari `config/shops.json`) | Entry toko TikTok yang dihapus dari config aktif |
| `web/components/TikTokCard.tsx` | `web/components/TikTokCard.tsx` | Kartu ringkasan + tabel produk TikTok di dashboard |
| `web/lib/optimizationTiktok.ts` | `web/lib/optimizationTiktok.ts` | Analisa optimasi khusus TikTok |
| `web/lib/crossPlatform.ts` | `web/lib/crossPlatform.ts` | Analisa perbandingan Shopee vs TikTok per kode produk |

## Cara mengaktifkan lagi TikTok

1. **Kembalikan file** — pindahkan semua file di tabel atas ke path aslinya (root project & `web/`).
2. **`config/shops.json`** — gabungkan isi `config/shops-tiktok-entries.json` kembali ke array utama.
3. **`scripts/daily-sync.js`** — tambahkan lagi:
   - `const TikTokCookieAutomation = require('../lib/tiktok-cookie-automation');`
   - Konstanta `ADS_DASHBOARD_URL` dan `COMPASS_URL`
   - Fungsi `syncTikTok(shop)` (lihat riwayat git kalau ada, atau tulis ulang — logikanya: `openDashboard()` lalu `getRenderedPageText()` untuk Data Compass & dashboard iklan)
   - Branch `if (shop.platform === 'tiktok') return syncTikTok(shop);` di `syncShop()`
   - Branch `if (record.platform === 'tiktok')` di `toHistoryRow()` (butuh `parseTikTokProducts`/`tiktokGmvToNumber` — bisa disalin dari `web/lib/parseSync.ts` yang tetap ada, versi CommonJS-nya perlu ditulis ulang di file ini)
4. **`web/lib/shopGroups.ts`** — import balik `analyzeTikTokRecord` dari `./optimizationTiktok` dan `analyzeCrossPlatform` dari `./crossPlatform`, tambahkan lagi parameter `tiktokRecords` di `buildShopGroups()`, dan loop yang mengisi findings TikTok + cross-platform (lihat pola yang masih ada untuk Shopee sebagai referensi).
5. **`web/lib/urgentCount.ts`** — tambahkan lagi parameter `tiktokRecords` dan loop cross-platform.
6. **`web/components/OptimizationPanel.tsx`** dan **`web/components/Dashboard.tsx`** — tambahkan lagi prop/import `tiktokRecords`, render `<TikTokCard>` + tab "Produk TikTok", dan teruskan `tiktokRecords` ke `buildShopGroups`/`countUrgentFindings`.
7. **`web/app/globals.css`** — tambahkan lagi class `.tiktok-hero`, `.tiktok-hero .value`, `.tiktok-hero .of` (dipakai `TikTokCard.tsx`) — lihat isinya di riwayat perubahan atau tulis ulang: flex row untuk angka GMV besar + keterangan kecil di sampingnya, pola yang sama seperti `.stat .value`/`.stat .label`.
8. Cek cookie TikTok di `data/` masih valid — kalau tidak, jalankan `node scripts/refresh-cookie.js <nama-toko> tiktok` untuk login manual ulang.

## Yang TIDAK diarsipkan (sengaja dibiarkan di kode aktif)

Beberapa tipe/util generik yang mendukung dua platform sekaligus dibiarkan
seperti semula karena tidak murni "kode TikTok" dan tidak mengganggu:

- `web/lib/types.ts` — `TikTokRecord`, `isTikTokRecord()` (union type generik, tidak pernah dipakai selama config toko TikTok kosong)
- `web/lib/historyTypes.ts` — `TikTokHistoryRow` (histori lama tetap bisa dibaca kalau ada data historis)
- `web/lib/parseSync.ts` — `parseTikTokProducts()`, `tiktokGmvToNumber()` (dipakai `insights.ts` untuk data historis TikTok kalau ada, harmless)
- `web/lib/insights.ts`, `web/components/TrendSection.tsx` — punya cabang kondisional untuk TikTok, tapi tidak pernah tereksekusi selama tidak ada `TikTokRecord` baru yang masuk

Ini bukan celah — cabang-cabang ini murni tidak pernah terpanggil selama
`config/shops.json` tidak punya entry `platform: "tiktok"`.
