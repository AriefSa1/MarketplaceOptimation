#!/usr/bin/env node
require('dotenv').config({ path: '.env.local' });
const ShopeeCookieAutomation = require('../lib/shopee-cookie-automation');

const urls = [
  'https://seller.shopee.co.id/datacenter/product/overview',
  'https://seller.shopee.co.id/datacenter/product/performance',
  'https://seller.shopee.co.id/portal/marketing/pas/index?source_page_id=1&from=1785171600&to=1785257999&type=new_cpc_homepage&group=today&offset=600',
  'https://seller.shopee.co.id/portal/marketing/pas/index?source_page_id=1&from=1784653200&to=1785257999&type=new_cpc_homepage&group=last_week&offset=500',
  'https://seller.shopee.co.id/portal/marketing/pas/index?source_page_id=1&from=1782579600&to=1785257999&type=new_cpc_homepage&group=last_month&offset=500'
];

const shopee = new ShopeeCookieAutomation(
  process.env.SHOPEE_COOKIE_FILE,
  process.env.SHOPEE_DASHBOARD_URL,
  { headless: process.env.HEADLESS_MODE !== 'false' }
);

(async () => {
  await shopee.startBrowser();
  try {
    for (const url of urls) {
      console.log('\n' + '='.repeat(70));
      console.log('PAGE:', url);
      console.log('='.repeat(70));
      const results = await shopee.discoverJsonEndpoints(url);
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
    await shopee.closeBrowser();
  }
})();
