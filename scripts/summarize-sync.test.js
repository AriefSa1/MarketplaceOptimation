#!/usr/bin/env node
// Test sederhana (tanpa dependency test framework): pastikan
// data/daily-sync-output.json bisa di-parse dan tiap record punya field wajib.
const fs = require('fs');
const path = require('path');
const { parseSyncOutput } = require('./summarize-sync');

// Jumlah toko yang diharapkan mengikuti config/shops.json (bukan angka tetap) —
// supaya test tidak perlu diubah manual tiap kali toko ditambah/dihapus.
const EXPECTED_SHOP_COUNT = JSON.parse(fs.readFileSync(path.join(__dirname, '../config/shops.json'), 'utf8')).length;
const REQUIRED_FIELDS = ['shop', 'platform', 'fetchedAt'];

let failures = 0;

function check(condition, message) {
  if (condition) {
    console.log(`  PASS: ${message}`);
  } else {
    console.log(`  FAIL: ${message}`);
    failures++;
  }
}

const file = path.join(__dirname, '../data/daily-sync-output.json');

console.log('summarize-sync.test.js');
console.log('='.repeat(72));

if (!fs.existsSync(file)) {
  console.log(`FAIL: File tidak ditemukan: ${file}`);
  console.log('Jalankan "node scripts/daily-sync.js > data/daily-sync-output.json" dulu.');
  process.exit(1);
}

const raw = fs.readFileSync(file, 'utf8');

let results;
try {
  results = parseSyncOutput(raw);
  check(true, 'parseSyncOutput() berhasil parse tanpa exception');
} catch (error) {
  console.log(`  FAIL: parseSyncOutput() melempar error — ${error.message}`);
  process.exit(1);
}

check(Array.isArray(results), 'Hasil parse berupa array');
check(
  results.length === EXPECTED_SHOP_COUNT,
  `Jumlah toko = ${EXPECTED_SHOP_COUNT} (didapat: ${results.length})`
);

results.forEach((r, i) => {
  const label = `record[${i}]${r.shop ? ` (${r.shop}/${r.platform})` : ''}`;
  REQUIRED_FIELDS.forEach((field) => {
    check(field in r, `${label} punya field "${field}"`);
  });

  if (r.error) {
    check(typeof r.error === 'string' && r.error.length > 0, `${label} field "error" berupa string tidak kosong`);
    return;
  }

  if (r.platform === 'shopee') {
    check('shopPerformance' in r, `${label} punya "shopPerformance"`);
    check('productPerformance' in r, `${label} punya "productPerformance"`);
    check('adsSummary' in r, `${label} punya "adsSummary"`);
    ['today', 'week', 'month'].forEach((range) => {
      check(r.shopPerformance && range in r.shopPerformance, `${label} shopPerformance punya "${range}"`);
      check(r.productPerformance && range in r.productPerformance, `${label} productPerformance punya "${range}"`);
    });
  } else if (r.platform === 'tiktok') {
    check('shopPerformanceRenderedText' in r, `${label} punya "shopPerformanceRenderedText"`);
    check('adsDashboardRenderedText' in r, `${label} punya "adsDashboardRenderedText"`);
  } else {
    check(false, `${label} punya platform yang dikenal ("${r.platform}" tidak dikenal)`);
  }
});

console.log('='.repeat(72));
if (failures === 0) {
  console.log('SEMUA TEST LOLOS');
  process.exit(0);
} else {
  console.log(`${failures} TEST GAGAL`);
  process.exit(1);
}
