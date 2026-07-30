#!/usr/bin/env node
// Satu perintah untuk menjalankan semua yang dibutuhkan:
// 1. Pastikan Hermes gateway jalan (supaya cron job "Sync & Analisa Harian
//    Marketplace" jam 08:00 benar-benar ter-trigger).
// 2. Jalankan Next.js dashboard (web/) di http://localhost:3210.
//    (BUKAN 3000 — itu port default bridge WhatsApp Hermes yang auto-start
//    saat login Windows; ditabrak dashboard sebelumnya bikin hermes send gagal
//    dengan 404 nyasar ke halaman Next.js.)
//
// Dashboard sendiri yang men-trigger scripts/daily-sync.js saat tombol
// "Jalankan Sync" diklik — jadi tidak ada proses ketiga yang perlu dijalankan
// terpisah.
const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const HERMES_EXE = path.join(
  process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local'),
  'hermes', 'hermes-agent', '.venv', 'Scripts', 'hermes.exe'
);

function log(msg) {
  console.log(`[start-all] ${msg}`);
}

function isHermesProcessRunning() {
  // Cek lewat tasklist (bukan "hermes cron status") — memanggil CLI hermes di
  // sini pernah memicu proses auto-update internalnya sendiri (interrupted
  // update recovery) yang lambat & gagal karena gateway sedang memegang file
  // hermes.exe. tasklist murni cek proses OS, tidak menyentuh CLI-nya sama sekali.
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq hermes.exe" /NH', { encoding: 'utf8' });
    return /hermes\.exe/i.test(out);
  } catch {
    return false;
  }
}

function ensureGatewayRunning() {
  if (!fs.existsSync(HERMES_EXE)) {
    log('Hermes Agent tidak ditemukan di ' + HERMES_EXE + ' — lewati (dashboard tetap bisa jalan tanpa cron).');
    return;
  }

  if (isHermesProcessRunning()) {
    log('Hermes gateway sudah jalan — cron job akan tetap ter-trigger otomatis.');
    return;
  }

  log('Hermes gateway belum terdeteksi jalan, menyalakan (hermes gateway start)...');
  try {
    execSync(`"${HERMES_EXE}" gateway start`, { stdio: 'inherit' });
    log('Hermes gateway berhasil dinyalakan.');
  } catch (error) {
    log(`Gagal menyalakan gateway otomatis (${error.message}). Dashboard tetap lanjut jalan; jalankan manual kalau perlu: "${HERMES_EXE}" gateway start`);
  }
}

console.log('='.repeat(70));
console.log('TEST-HERMES-BOT — start-all');
console.log('='.repeat(70));

ensureGatewayRunning();

log('Menjalankan dashboard Next.js (web/) di http://localhost:3210 ...');
const webDir = path.join(__dirname, '..', 'web');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

// npm.cmd di Windows adalah batch file — child_process.spawn butuh shell:true
// untuk menjalankannya (tanpa ini gagal dengan "spawn EINVAL"). Seluruh command
// digabung jadi satu string (bukan args array terpisah) supaya Node tidak
// memunculkan DEP0190 (args tidak di-escape saat shell:true).
const webProcess = spawn(`${npmCmd} run dev`, [], {
  cwd: webDir,
  stdio: 'inherit',
  shell: isWindows
});

webProcess.on('error', (error) => {
  console.error('[start-all] Gagal menjalankan dashboard:', error.message);
  process.exit(1);
});

webProcess.on('exit', (code) => {
  process.exit(code === null ? 0 : code);
});

function shutdown() {
  log('Menghentikan dashboard...');
  webProcess.kill();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
