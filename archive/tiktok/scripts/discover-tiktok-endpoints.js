#!/usr/bin/env node
require('dotenv').config({ path: '.env.local' });
const TikTokCookieAutomation = require('../lib/tiktok-cookie-automation');

const urls = [
  'https://seller-id.tokopedia.com/compass/single-product-card?shop_region=ID',
  'https://seller-id.tokopedia.com/ads-creation/dashboard?origin=SC_ads_tab_button_PC&btm_pre_unit_params=%7B%22btm_origin%22%3A%22sidebar_menu_Ads+Creation-SEA-REST%22%7D&mpa=1&type=product&sp_campaign_list_pgm=%5B%5D_'
];

const tiktok = new TikTokCookieAutomation(
  process.env.TIKTOK_COOKIE_FILE,
  process.env.TIKTOK_DASHBOARD_URL
);

(async () => {
  await tiktok.startBrowser();
  try {
    for (const url of urls) {
      console.log('\n' + '='.repeat(70));
      console.log('PAGE:', url);
      console.log('='.repeat(70));
      const results = await tiktok.discoverJsonEndpoints(url);
      if (results.length === 0) {
        console.log('  (tidak ada response JSON yang tertangkap)');
      }
      results.forEach((r, i) => {
        const snippet = JSON.stringify(r.body).slice(0, 300);
        console.log(`\n  [${i}] ${r.status}  ${r.url}`);
        console.log(`      ${snippet}${snippet.length >= 300 ? '...' : ''}`);
      });
    }
  } finally {
    await tiktok.closeBrowser();
  }
})();
