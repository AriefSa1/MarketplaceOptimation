#!/usr/bin/env node
require('dotenv').config({ path: '.env.local' });
const TikTokCookieAutomation = require('../lib/tiktok-cookie-automation');

console.log('\n' + '='.repeat(50));
console.log('TIKTOK SHOP COOKIE SESSION TEST');
console.log('='.repeat(50) + '\n');

const tiktok = new TikTokCookieAutomation(
  process.env.TIKTOK_COOKIE_FILE,
  process.env.TIKTOK_DASHBOARD_URL
);

(async () => {
  const ok = await tiktok.test();
  process.exit(ok ? 0 : 1);
})();
