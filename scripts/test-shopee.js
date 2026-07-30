#!/usr/bin/env node
require('dotenv').config({ path: '.env.local' });
const ShopeeCookieAutomation = require('../lib/shopee-cookie-automation');

console.log('\n' + '='.repeat(50));
console.log('SHOPEE COOKIE SESSION TEST');
console.log('='.repeat(50) + '\n');

const shopee = new ShopeeCookieAutomation(
  process.env.SHOPEE_COOKIE_FILE,
  process.env.SHOPEE_DASHBOARD_URL,
  { headless: process.env.HEADLESS_MODE !== 'false' }
);

(async () => {
  const ok = await shopee.test();
  process.exit(ok ? 0 : 1);
})();
