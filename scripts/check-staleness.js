#!/usr/bin/env node
// Watchdog independen — cek apakah data/daily-sync-output.json sudah lama
// tidak ter-update, kirim WhatsApp alert kalau iya. Sengaja SCRIPT & JADWAL
// TERPISAH dari daily-sync.js: kalau job cron sync harian sendiri yang
// berhenti terpicu (bukan sync-nya gagal, tapi cron-nya sendiri mati/tidak
// jalan), tidak ada kode di daily-sync.js yang akan pernah berjalan untuk
// mendeteksi itu — butuh proses independen di jadwal sendiri.
require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const path = require('path');
const { checkStalenessAlert } = require('../lib/whatsapp-alert');

const DATA_FILE = path.join(__dirname, '../data/daily-sync-output.json');

(() => {
  let ageHours;
  if (!fs.existsSync(DATA_FILE)) {
    console.error('data/daily-sync-output.json tidak ditemukan — belum pernah sync sama sekali.');
    ageHours = Infinity;
  } else {
    const stat = fs.statSync(DATA_FILE);
    ageHours = (Date.now() - stat.mtimeMs) / (1000 * 60 * 60);
    console.log(`data/daily-sync-output.json terakhir diubah ${ageHours.toFixed(1)} jam lalu.`);
  }

  try {
    const result = checkStalenessAlert(ageHours);
    if (result.sent) {
      console.log(`Alert data basi terkirim ke WhatsApp (umur data: ${ageHours.toFixed(1)} jam, ambang batas: ${result.threshold} jam).`);
    } else {
      console.log(`Tidak mengirim alert (alasan: ${result.reason}).`);
    }
  } catch (error) {
    console.error('Gagal cek/kirim alert data basi:', error.message);
    process.exitCode = 1;
  }
})();
