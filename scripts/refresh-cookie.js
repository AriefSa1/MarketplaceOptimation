#!/usr/bin/env node
// Refresh cookie session untuk satu toko: buka browser (visible), TUNGGU Anda
// login manual, lalu simpan cookie baru begitu terdeteksi berhasil login.
// Tidak ada credential yang diisi otomatis oleh script ini.
//
// Usage: node scripts/refresh-cookie.js <nama-toko> <platform>
// Contoh: node scripts/refresh-cookie.js flarionstyle tiktok
require('dotenv').config({ path: '.env.local' });
const fs = require('fs');
const path = require('path');
const ShopeeCookieAutomation = require('../lib/shopee-cookie-automation');
// TikTokCookieAutomation diarsipkan sementara (lihat archive/tiktok/README.md) —
// di-require lazy di dalam branch 'tiktok' di bawah, bukan di top-level, supaya
// script ini tetap jalan normal untuk Shopee walau file itu sudah dipindah.

const LOGIN_URLS = {
  shopee: 'https://seller.shopee.co.id/',
  tiktok: 'https://seller-id.tiktok.com/homepage'
};

function loadShop(name, platform) {
  const configPath = path.join(__dirname, '../config/shops.json');
  const shops = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const shop = shops.find((s) => s.name === name && s.platform === platform);
  if (!shop) {
    throw new Error(
      `Toko "${name}" dengan platform "${platform}" tidak ditemukan di config/shops.json`
    );
  }
  return shop;
}

(async () => {
  const [, , shopName, platform] = process.argv;
  if (!shopName || !platform) {
    console.error('Usage: node scripts/refresh-cookie.js <nama-toko> <shopee|tiktok>');
    process.exit(1);
  }

  let shop;
  try {
    shop = loadShop(shopName, platform);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  console.log(`Refresh cookie untuk: ${shop.name} (${shop.platform})`);
  console.log(`File cookie: ${shop.cookieFile}`);

  if (shop.platform === 'shopee') {
    const shopee = new ShopeeCookieAutomation(shop.cookieFile, shop.dashboardUrl, { headless: false });
    await shopee.startBrowser();
    try {
      await shopee.waitForManualLogin({ loginUrl: LOGIN_URLS.shopee });
      console.log('\nCookie berhasil diperbarui.');
    } finally {
      await shopee.closeBrowser();
    }
  } else if (shop.platform === 'tiktok') {
    let TikTokCookieAutomation;
    try {
      TikTokCookieAutomation = require('../lib/tiktok-cookie-automation');
    } catch {
      console.error(
        'lib/tiktok-cookie-automation.js tidak ditemukan — TikTok diarsipkan sementara.\n' +
        'Lihat archive/tiktok/README.md untuk cara mengaktifkan lagi.'
      );
      process.exit(1);
    }
    const tiktok = new TikTokCookieAutomation(shop.cookieFile, shop.dashboardUrl, { headless: false });
    await tiktok.startBrowser();
    try {
      await tiktok.waitForManualLogin({ loginUrl: LOGIN_URLS.tiktok });
      console.log('\nCookie berhasil diperbarui.');
    } finally {
      await tiktok.closeBrowser();
    }
  } else {
    console.error(`Platform tidak dikenal: ${shop.platform}`);
    process.exit(1);
  }
})();
