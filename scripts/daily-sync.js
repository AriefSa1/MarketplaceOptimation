#!/usr/bin/env node
// Sinkronisasi harian: performa toko + performa iklan, untuk semua toko di config/shops.json.
// Semua akses memakai cookie session manual (tidak ada login otomatis).
require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const path = require('path');
const ShopeeCookieAutomation = require('../lib/shopee-cookie-automation');
const { checkAdsBalanceAlert, checkSyncFailureAlert } = require('../lib/whatsapp-alert');

function loadShops() {
  const configPath = path.join(__dirname, '../config/shops.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const shops = JSON.parse(raw);
  if (!Array.isArray(shops) || shops.length === 0) {
    throw new Error(`config/shops.json kosong atau tidak valid. Tambahkan minimal satu toko.`);
  }
  return shops;
}

async function syncShopee(shop) {
  const shopee = new ShopeeCookieAutomation(shop.cookieFile, shop.dashboardUrl, {
    headless: process.env.HEADLESS_MODE !== 'false'
  });
  await shopee.startBrowser();
  try {
    await shopee.openDashboard();
    const [
      perfToday, perfWeek, perfMonth,
      productsToday, productsWeek, productsMonth,
      ads,
      adsItemsToday, adsItemsWeek, adsItemsMonth,
      adsCampaignsToday, adsCampaignsWeek, adsCampaignsMonth
    ] = await Promise.all([
      shopee.getShopPerformance('today'),
      shopee.getShopPerformance('week'),
      shopee.getShopPerformance('month'),
      shopee.getAllProductPerformance('today'),
      shopee.getAllProductPerformance('week'),
      shopee.getAllProductPerformance('month'),
      shopee.getAdsSummary(),
      shopee.getAdsItemPerformance('today'),
      shopee.getAdsItemPerformance('week'),
      shopee.getAdsItemPerformance('month'),
      shopee.getAdsCampaignReport('search', 'today'),
      shopee.getAdsCampaignReport('search', 'week'),
      shopee.getAdsCampaignReport('search', 'month')
    ]);
    return {
      shop: shop.name,
      platform: 'shopee',
      fetchedAt: new Date().toISOString(),
      shopPerformance: { today: perfToday.body, week: perfWeek.body, month: perfMonth.body },
      productPerformance: { today: productsToday.body, week: productsWeek.body, month: productsMonth.body },
      adsSummary: ads,
      adsItemPerformance: { today: adsItemsToday, week: adsItemsWeek, month: adsItemsMonth },
      adsCampaignReport: { today: adsCampaignsToday, week: adsCampaignsWeek, month: adsCampaignsMonth }
    };
  } finally {
    await shopee.closeBrowser();
  }
}

async function syncShop(shop) {
  // Dukungan TikTok diarsipkan sementara (lihat archive/tiktok/README.md) —
  // fokus toko Shopee dulu. Tambahkan lagi branch platform di sini kalau restore.
  if (shop.platform === 'shopee') return syncShopee(shop);
  throw new Error(`Platform tidak dikenal/tidak aktif untuk toko "${shop.name}": ${shop.platform}`);
}

/**
 * Ubah satu record hasil sync jadi baris ringkas untuk histori tren (data/history.jsonl).
 * Sengaja hanya field kecil & datar (bukan dump JSON penuh) supaya file histori
 * tetap ringan dipakai bertahun-tahun untuk grafik tren.
 */
function toHistoryRow(record, timestamp) {
  const base = { timestamp, shop: record.shop, platform: record.platform };

  if (record.error) {
    return { ...base, error: record.error };
  }

  if (record.platform === 'shopee') {
    const perf = record.shopPerformance && record.shopPerformance.today;
    const ads = record.adsSummary && record.adsSummary.data;
    return {
      ...base,
      uv: (perf && perf.uv && perf.uv.value) || 0,
      pv: (perf && perf.pv && perf.pv.value) || 0,
      atcUnits: (perf && perf.atc_unit_num && perf.atc_unit_num.value) || 0,
      placedOrders: (perf && perf.placed_orders && perf.placed_orders.value) || 0,
      confirmedGmv: (perf && perf.confirmed_gmv && perf.confirmed_gmv.value) || 0,
      adsBalance: (ads && ads.ads_credit && ads.ads_credit.available) || 0,
      adsSpendToday: (ads && ads.ads_expense_today && ads.ads_expense_today.total) || 0
    };
  }

  return base;
}

function appendHistory(results) {
  const timestamp = new Date().toISOString();
  const historyFile = path.join(__dirname, '../data/history.jsonl');
  const lines = results.map((r) => JSON.stringify(toHistoryRow(r, timestamp))).join('\n') + '\n';
  fs.appendFileSync(historyFile, lines, 'utf8');
  console.log(`\nHistori tersimpan: ${results.length} baris ditambahkan ke data/history.jsonl`);
}

(async () => {
  console.log('='.repeat(70));
  console.log('DAILY MARKETPLACE SYNC —', new Date().toISOString());
  console.log('='.repeat(70));

  const shops = loadShops();
  const results = [];

  for (const shop of shops) {
    console.log(`\n[${shop.name} / ${shop.platform}] syncing...`);
    try {
      const result = await syncShop(shop);
      results.push(result);
      console.log(`[${shop.name} / ${shop.platform}] OK`);
    } catch (error) {
      console.error(`[${shop.name} / ${shop.platform}] FAILED:`, error.message);
      const cookieExpired = error.message.includes('redirect ke halaman login') ||
        error.message.includes('Cookie file not found') ||
        error.message.includes('Cookie sudah tidak valid');
      if (cookieExpired) {
        console.error(
          `  -> Jalankan: node scripts/refresh-cookie.js ${shop.name} ${shop.platform}`
        );
      }
      const refreshCommand = cookieExpired ? `node scripts/refresh-cookie.js ${shop.name} ${shop.platform}` : undefined;
      results.push({
        shop: shop.name,
        platform: shop.platform,
        error: error.message,
        ...(refreshCommand && { refreshCommand })
      });
      try {
        const alert = checkSyncFailureAlert(shop.name, error.message, refreshCommand);
        if (alert.sent) {
          console.error(`  -> Alert kegagalan sync terkirim ke WhatsApp untuk ${shop.name}`);
        }
      } catch (alertError) {
        console.error(`  -> Gagal kirim alert kegagalan sync untuk ${shop.name}:`, alertError.message);
      }
    }
  }

  try {
    appendHistory(results);
  } catch (error) {
    console.error('Gagal menyimpan histori:', error.message);
  }

  for (const record of results) {
    if (record.platform !== 'shopee' || record.error) continue;
    const available = record.adsSummary?.data?.ads_credit?.available;
    try {
      const alert = checkAdsBalanceAlert(record.shop, available);
      if (alert.sent) {
        console.log(`[${record.shop}] Alert saldo iklan terkirim ke WhatsApp (saldo: Rp${available.toLocaleString('id-ID')})`);
      }
    } catch (error) {
      console.error(`[${record.shop}] Gagal kirim alert WhatsApp:`, error.message);
    }
  }

  console.log('\n' + '='.repeat(70));
  console.log(JSON.stringify(results, null, 2));

  // Tulis data/daily-sync-output.json LANGSUNG dari sini — sebelumnya file ini
  // HANYA ditulis oleh web/lib/syncState.ts saat sync dipicu lewat tombol
  // "Jalankan Sync" di dashboard (spawn child process, tangkap stdout, tulis
  // manual). Kalau script ini dijalankan lewat CLI/cron langsung (seperti yang
  // diinstruksikan skill Hermes shopee-tiktok-daily-sync), file itu TIDAK
  // PERNAH ter-update — dashboard diam-diam menampilkan data basi tanpa
  // sinyal apa pun. Sekarang ditulis di sini juga supaya konsisten apa pun
  // cara scriptnya dijalankan. Kalau dipicu lewat dashboard, syncState.ts akan
  // menimpa file ini lagi setelah proses selesai (format raw-stdout-capture,
  // perilaku lama tidak berubah) — dua tulisan ke file yang sama tidak masalah.
  try {
    const outputFile = path.join(__dirname, '../data/daily-sync-output.json');
    fs.writeFileSync(outputFile, JSON.stringify(results, null, 2), 'utf8');
    console.log(`\nHasil sync tersimpan langsung ke data/daily-sync-output.json (${results.length} toko).`);
  } catch (error) {
    console.error('Gagal menyimpan data/daily-sync-output.json langsung dari daily-sync.js:', error.message);
  }
})();
