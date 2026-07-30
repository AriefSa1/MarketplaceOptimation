# Panduan Deploy (Gratis)

Sebelum ikuti langkah apa pun di sini, penting paham **kenapa project ini tidak
bisa "deploy ke Vercel lalu selesai"** seperti kebanyakan project Next.js.

## Kenapa tidak bisa asal deploy

Project ini punya dua bagian dengan kebutuhan yang sangat berbeda:

| Bagian | Kebutuhan | Cocok di serverless (Vercel/Netlify/dll)? |
|---|---|---|
| **Automasi sync** (`scripts/daily-sync.js`) | Browser Chromium sungguhan (Puppeteer, `HEADLESS_MODE=false` supaya tidak kena deteksi bot Shopee), cookie session tersimpan di disk (`data/*-cookies.json`), proses bisa jalan bermenit-menit | **Tidak.** Fungsi serverless dibatasi durasi eksekusi (detik, bukan menit), filesystem-nya sementara/reset tiap invocation, dan tidak bisa membuka browser asli |
| **Dashboard** (`web/`) | Baca file lokal (`data/daily-sync-output.json`, `data/history.jsonl`, `config/product-costs.json`) lewat `fs`, dan tombol "Jalankan Sync" men-spawn `daily-sync.js` sebagai child process | Baca-tulis file lokal & spawn child process **tidak bekerja** di platform serverless — storage-nya sementara, tidak ada akses ke proses lain |
| **Hermes Agent** (gateway + cron + WhatsApp bridge) | Proses Python/Node yang jalan terus-menerus, sesi WhatsApp (Baileys) yang butuh koneksi persisten | Butuh proses **selalu menyala**, bukan cocok untuk platform yang mematikan proses saat idle |

Kesimpulan: **automasi + WhatsApp alert harus tetap jalan di komputer/server yang
benar-benar menyala terus** (bukan serverless). Yang bisa dipindah ke hosting
gratis biasa hanyalah tampilan dashboard-nya — dan itu pun perlu sumber data
yang bisa diakses dari jauh kalau mau benar-benar terpisah dari mesin lokal.

Di bawah ini 3 opsi, dari yang **paling simpel & direkomendasikan** ke yang
paling banyak butuh perubahan kode.

---

## Opsi A — Tetap Lokal + Cloudflare Tunnel (Direkomendasikan)

**Biaya: Rp0. Perubahan kode: tidak ada.** Cocok kalau Anda hanya butuh akses
dashboard dari HP/laptop lain tanpa mengubah arsitektur apa pun.

Semua yang sudah berjalan sekarang (PC Windows Anda) tetap sama — Hermes
gateway, cron 08:00, WhatsApp alert, dashboard di `localhost:3210`. Yang
ditambah cuma "jembatan" supaya `localhost:3210` bisa diakses lewat URL publik
tanpa buka port router.

### Langkah

1. **Install `cloudflared`** (gratis, tanpa akun wajib untuk quick tunnel):
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. **Pastikan dashboard sudah jalan** (`npm run dev` di root project, dashboard di `http://localhost:3210`).
3. **Buka tunnel** (di terminal terpisah, biarkan tetap jalan):
   ```bash
   cloudflared tunnel --url http://localhost:3210
   ```
   Ini langsung memberi URL publik acak seperti `https://random-words-1234.trycloudflare.com` yang mengarah ke dashboard lokal Anda. Setiap kali dijalankan ulang, URL-nya berubah (quick tunnel gratis tanpa akun).
4. **(Opsional) URL tetap** — kalau Anda punya domain sendiri (atau mau beli domain murah), daftar akun Cloudflare gratis, tambahkan domain ke Cloudflare, lalu buat *named tunnel* (`cloudflared tunnel create nama-tunnel` + arahkan DNS) supaya URL-nya permanen, bukan acak tiap restart. Panduan resmi: [Cloudflare Tunnel docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/).

### Kelebihan & keterbatasan

- ✅ Tidak ada perubahan kode sama sekali.
- ✅ Semua fitur (Jalankan Sync, WhatsApp alert, cron) tetap berfungsi persis seperti sekarang.
- ⚠️ PC Windows harus tetap menyala & terhubung internet supaya dashboard bisa diakses dari luar.
- ⚠️ URL berubah tiap restart tunnel kalau tidak pakai domain sendiri (opsional di atas).

---

## Opsi B — VM Gratis Selamanya (Oracle Cloud Always Free)

**Biaya: Rp0 (tidak ada masa percobaan, benar-benar gratis selamanya). Perubahan
kode: sedikit (path & env saja).** Cocok kalau PC Windows Anda tidak selalu
menyala, atau ingin semuanya (automasi + dashboard) jalan di server terpisah.

Oracle Cloud Free Tier memberi VM ARM (Ampere A1, sampai 4 OCPU / 24GB RAM)
gratis selamanya — cukup kuat untuk Node.js + Chromium headless + Hermes Agent.

### Langkah besar

1. **Buat akun Oracle Cloud** (perlu kartu kredit untuk verifikasi, tapi tidak ditagih selama tetap di Always Free tier) → buat instance **VM.Standard.A1.Flex** (Ubuntu 22.04, Always Free eligible).
2. **Install dependency di VM**:
   ```bash
   sudo apt update && sudo apt install -y nodejs npm chromium-browser xvfb
   ```
   `xvfb` dipakai untuk menyediakan "layar virtual" supaya Puppeteer tetap bisa jalan non-headless (`HEADLESS_MODE=false`) tanpa monitor fisik — jalankan script lewat `xvfb-run node scripts/daily-sync.js` kalau perlu simulasi browser terlihat.
3. **Clone/upload project** ke VM (lewat `git` kalau sudah diinisialisasi, atau `scp`/`rsync` manual karena project ini belum jadi git repo).
4. **Login manual sekali** untuk tiap toko Shopee lewat `node scripts/refresh-cookie.js <nama-toko> shopee` — ini butuh cara melihat browser dari VM (VNC lewat Xvfb + x11vnc, atau lebih simpel: login di PC lokal dulu, lalu upload file cookie hasilnya ke `data/` di VM).
5. **Install Hermes Agent** di VM (ikuti proses setup yang sama seperti di Windows, disesuaikan untuk Linux) supaya cron & WhatsApp bridge tetap jalan.
6. **Jalankan dashboard** sebagai service yang selalu hidup (`pm2 start npm --name dashboard -- run dev` di dalam `web/`, atau `systemd` unit) supaya otomatis restart kalau VM reboot.
7. **Akses dari luar**: buka port 3210 di Oracle Cloud Security List/firewall, atau (lebih aman) pasang Nginx/Caddy reverse-proxy dengan HTTPS gratis (Let's Encrypt) di depan port 3210, memakai domain gratis (mis. dari [DuckDNS](https://www.duckdns.org/)) atau domain sendiri.

### Kelebihan & keterbatasan

- ✅ Server benar-benar terpisah dari PC Anda, gratis selamanya (bukan trial).
- ✅ Bisa pasang domain + HTTPS sungguhan.
- ⚠️ Setup awal jauh lebih teknis (Linux server administration, VNC untuk login pertama kali).
- ⚠️ Refresh cookie session (kalau expired) jadi sedikit lebih ribet karena browsernya di server jauh, bukan di depan mata Anda.

---

## Opsi C — Dashboard di Vercel, Automasi Tetap Lokal (Lanjutan)

**Biaya: Rp0 (Vercel Hobby tier). Perubahan kode: cukup besar.** Cocok kalau
Anda spesifik ingin dashboard di URL Vercel yang cepat & modern, sementara
scraping tetap jalan di PC/VPS seperti biasa.

Ini **bukan langkah plug-and-play** — perlu perubahan arsitektur karena Vercel
tidak bisa baca file lokal. Ringkasan perubahan yang dibutuhkan (belum
dikerjakan di project ini, murni panduan konsep):

1. **Pindahkan sumber data** dari file lokal (`data/daily-sync-output.json`, `data/history.jsonl`, `config/product-costs.json`) ke database gratis yang bisa diakses dari internet — paling gampang [Supabase](https://supabase.com) (500MB Postgres gratis) atau Vercel KV (Upstash Redis, ada free tier).
2. **Ubah `scripts/daily-sync.js`** supaya di akhir proses, alih-alih (atau selain) menulis file lokal, ia juga `POST` hasilnya ke API Supabase/endpoint sendiri.
3. **Ubah `web/lib/data.ts`, `web/lib/history.ts`, `web/lib/productCosts.ts`** supaya baca dari database itu, bukan `fs.readFile`.
4. **Nonaktifkan/hilangkan tombol "Jalankan Sync"** di deployment Vercel — Vercel tidak punya akses untuk men-trigger Puppeteer di PC Anda. Sync tetap dipicu dari PC lokal (manual atau cron Hermes seperti sekarang), dashboard Vercel murni jadi **tampilan read-only** dari data yang sudah disinkronkan.
5. Deploy `web/` ke Vercel: `vercel --prod` dari dalam folder `web/` (setelah `npm i -g vercel` dan `vercel login`), set environment variable untuk koneksi database di dashboard Vercel.

### Kapan opsi ini masuk akal

Kalau Anda ingin bagikan link dashboard ke orang lain (misalnya partner bisnis)
tanpa mereka perlu tahu soal PC/tunnel Anda, dan tampilan read-only (tanpa
tombol sync manual) itu cukup. Kalau butuh ini dikerjakan, sebutkan saja —
ini pekerjaan terpisah dari panduan deploy murni.

---

## Ringkasan Perbandingan

| | Opsi A: Tunnel | Opsi B: VPS Gratis | Opsi C: Vercel + DB |
|---|---|---|---|
| Biaya | Rp0 | Rp0 | Rp0 |
| Perubahan kode | Tidak ada | Sedikit (path/env) | Cukup besar |
| Kompleksitas setup | Rendah | Tinggi (admin Linux) | Sedang-tinggi |
| PC lokal harus menyala? | Ya | Tidak | Tidak (tapi automasi tetap butuh mesin menyala di suatu tempat) |
| Tombol "Jalankan Sync" tetap ada? | Ya | Ya | Tidak (read-only) |
| Cocok untuk | Pakai sendiri, akses dari HP | Semua pindah ke server, uptime lebih pasti | Bagikan link read-only ke orang lain |

**Rekomendasi:** mulai dari **Opsi A** — hampir tidak ada risiko, tidak ada
perubahan kode, dan sudah cukup untuk kebanyakan kebutuhan (cek dashboard dari
HP, WhatsApp alert tetap jalan). Pindah ke Opsi B kalau PC Anda tidak bisa
menyala 24 jam. Opsi C hanya kalau memang butuh bagikan link ke pihak luar.

## Catatan Keamanan

- **Jangan pernah** upload folder `data/` (isi cookie session) atau `.env.local`
  ke repository publik atau layanan apa pun yang tidak Anda percaya — cookie
  session setara dengan akses login ke akun Shopee Anda.
- Kalau pakai Opsi A/B dan URL-nya publik, pertimbangkan tambahkan proteksi
  password sederhana (mis. Cloudflare Access — gratis untuk penggunaan
  personal — di depan tunnel) supaya dashboard tidak bisa diakses sembarang
  orang yang menebak URL-nya.
