// Kirim alert WhatsApp lewat "hermes send" (memakai koneksi WhatsApp yang
// sudah di-pairing di Hermes Agent — lihat WHATSAPP_ALLOWED_USERS di
// %LOCALAPPDATA%\hermes\.env). Tidak ada kredensial WhatsApp yang disentuh di
// sini; ini cuma memanggil CLI hermes yang sudah terhubung.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DEFAULT_HERMES_CLI =
  path.join(process.env.LOCALAPPDATA || '', 'hermes', 'hermes-agent', '.venv', 'Scripts', 'hermes.exe');
const HERMES_CLI = process.env.HERMES_CLI_PATH || DEFAULT_HERMES_CLI;

const ALERT_TARGET = process.env.WHATSAPP_ALERT_TARGET || '6282128540631';
const ADS_BALANCE_THRESHOLD = Number(process.env.ADS_BALANCE_ALERT_THRESHOLD) || 20000;
const ALERT_STATE_FILE = path.join(__dirname, '../data/alert-state.json');

function todayJakartaDateKey() {
  // Jakarta = UTC+7, tanpa DST — cukup geser jam lalu ambil tanggalnya.
  const jakarta = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 10);
}

function readAlertState() {
  try {
    return JSON.parse(fs.readFileSync(ALERT_STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeAlertState(state) {
  fs.mkdirSync(path.dirname(ALERT_STATE_FILE), { recursive: true });
  fs.writeFileSync(ALERT_STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function sendWhatsApp(message) {
  const result = execFileSync(HERMES_CLI, ['send', '--to', `whatsapp:${ALERT_TARGET}`, message, '--json'], {
    encoding: 'utf8'
  });
  return JSON.parse(result);
}

/**
 * Cek saldo iklan (Rupiah, sudah dikonversi lewat _convertAdsCurrency) satu toko
 * Shopee — kirim pengingat top-up WhatsApp kalau saldo MENIPIS (di bawah ambang
 * batas). Maksimal satu alert per toko per hari (Jakarta) supaya tidak spam
 * kalau user sync berkali-kali sehari sementara saldo masih menipis; kalau
 * besoknya masih menipis (belum top up), alert akan terkirim lagi.
 */
function checkAdsBalanceAlert(shopName, adsBalanceRupiah) {
  if (typeof adsBalanceRupiah !== 'number' || Number.isNaN(adsBalanceRupiah)) {
    return { sent: false, reason: 'no-data' };
  }
  if (adsBalanceRupiah >= ADS_BALANCE_THRESHOLD) {
    return { sent: false, reason: 'above-threshold' };
  }

  const state = readAlertState();
  const todayKey = todayJakartaDateKey();
  if (state[shopName] === todayKey) {
    return { sent: false, reason: 'already-alerted-today' };
  }

  const message =
    `⚠️ Saldo Iklan Menipis — ${shopName}\n\n` +
    `Saldo iklan saat ini: Rp${adsBalanceRupiah.toLocaleString('id-ID')} ` +
    `(di bawah ambang batas Rp${ADS_BALANCE_THRESHOLD.toLocaleString('id-ID')}).\n\n` +
    `Segera top up supaya campaign tidak otomatis berhenti.`;

  const result = sendWhatsApp(message);
  state[shopName] = todayKey;
  writeAlertState(state);
  return { sent: true, result };
}

/**
 * Kirim alert WhatsApp kalau sync satu toko GAGAL (cookie kadaluarsa, Shopee
 * ubah halaman, dll). Tanpa ini, sync gagal cuma tercatat diam-diam di
 * data/daily-sync-output.json — tidak ada yang tahu kecuali buka dashboard
 * sendiri. Maksimal satu alert per toko per hari (Jakarta), pola dedup sama
 * seperti checkAdsBalanceAlert — supaya tidak spam kalau sync dicoba berkali-kali
 * sehari sementara cookie belum di-refresh, tapi tetap diingatkan lagi besok
 * kalau masalahnya belum diperbaiki.
 */
function checkSyncFailureAlert(shopName, errorMessage, refreshCommand) {
  const state = readAlertState();
  const todayKey = todayJakartaDateKey();
  const stateKey = `sync-failed:${shopName}`;
  if (state[stateKey] === todayKey) {
    return { sent: false, reason: 'already-alerted-today' };
  }

  const message =
    `🔴 Sync Gagal — ${shopName}\n\n` +
    `Sinkronisasi data toko ini gagal hari ini: ${errorMessage}\n\n` +
    (refreshCommand
      ? `Kemungkinan cookie session kadaluarsa. Jalankan: ${refreshCommand}`
      : `Cek log sync untuk detail (kemungkinan Shopee mengubah struktur halaman atau masalah jaringan).`) +
    `\n\nSelama ini belum diperbaiki, data toko ini di dashboard TIDAK akan ter-update.`;

  const result = sendWhatsApp(message);
  state[stateKey] = todayKey;
  writeAlertState(state);
  return { sent: true, result };
}

const STALE_THRESHOLD_HOURS = Number(process.env.STALE_DATA_ALERT_HOURS) || 26;

/**
 * Alert kalau data/daily-sync-output.json sudah lebih tua dari threshold —
 * dipanggil dari scripts/check-staleness.js, sengaja SCRIPT & CRON TERPISAH
 * dari daily-sync.js sendiri. Alasannya: kalau job cron sync yang berhenti
 * jalan (bukan sync-nya gagal, tapi cron-nya sendiri tidak pernah dipicu),
 * tidak ada kode di daily-sync.js yang akan pernah jalan untuk mendeteksi itu
 * — butuh watchdog independen di jadwal terpisah.
 */
function checkStalenessAlert(ageHours, opts = {}) {
  const threshold = opts.thresholdHours ?? STALE_THRESHOLD_HOURS;
  if (ageHours < threshold) {
    return { sent: false, reason: 'not-stale', ageHours, threshold };
  }

  const state = readAlertState();
  const todayKey = todayJakartaDateKey();
  const stateKey = 'stale-data';
  if (state[stateKey] === todayKey) {
    return { sent: false, reason: 'already-alerted-today', ageHours, threshold };
  }

  const message =
    `🔴 Data Dashboard Basi — ${ageHours.toFixed(1)} jam\n\n` +
    `data/daily-sync-output.json belum ter-update selama ${ageHours.toFixed(1)} jam ` +
    `(ambang batas ${threshold} jam). Kemungkinan cron sync harian tidak jalan, atau komputer mati.\n\n` +
    `Cek apakah "npm run dev" / gateway Hermes masih berjalan, lalu jalankan sync manual kalau perlu.`;

  const result = sendWhatsApp(message);
  state[stateKey] = todayKey;
  writeAlertState(state);
  return { sent: true, result, ageHours, threshold };
}

module.exports = { checkAdsBalanceAlert, checkSyncFailureAlert, checkStalenessAlert, ADS_BALANCE_THRESHOLD, ALERT_TARGET, STALE_THRESHOLD_HOURS };
