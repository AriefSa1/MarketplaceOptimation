#!/usr/bin/env node
require('dotenv').config({ path: '.env.local' });
const ShopeeCookieAutomation = require('../lib/shopee-cookie-automation');

console.log('\n' + '='.repeat(50));
console.log('SHOPEE get_user_info CHECK');
console.log('='.repeat(50) + '\n');

const shopee = new ShopeeCookieAutomation(
  process.env.SHOPEE_COOKIE_FILE,
  process.env.SHOPEE_DASHBOARD_URL,
  { headless: process.env.HEADLESS_MODE !== 'false' }
);

(async () => {
  try {
    await shopee.startBrowser();
    await shopee.openDashboard();
    const result = await shopee.getUserInfo();
    console.log('HTTP status:', result.status, result.ok ? '(OK)' : '(NOT OK)');
    console.log('Response body:');
    console.log(JSON.stringify(result.body, null, 2));
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error('FAILED:', error.message);
    process.exit(1);
  } finally {
    await shopee.closeBrowser();
  }
})();
