const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r0 = d[0]; // vilofistyle

// Vilofistyle adsItemPerformance today full
const aip0 = r0.adsItemPerformance || {};
console.log('Vilofistyle adsItemPerformance.today full:', JSON.stringify(aip0.today, null, 2).substring(0, 1000));

// Vilofistyle adsItemPerformance week - check structure
console.log('\nVilofistyle adsItemPerformance.week type:', typeof aip0.week);
if (typeof aip0.week === 'object' && aip0.week !== null && !Array.isArray(aip0.week)) {
  console.log('week keys:', Object.keys(aip0.week));
}
if (Array.isArray(aip0.week)) {
  console.log('week is array, length:', aip0.week.length);
  if (aip0.week.length > 0) {
    console.log('first week item:', JSON.stringify(aip0.week[0], null, 2).substring(0, 500));
  }
}

// Vilofistyle adsItemPerformance month
console.log('\nVilofistyle adsItemPerformance.month type:', typeof aip0.month);
if (Array.isArray(aip0.month)) {
  console.log('month is array, length:', aip0.month.length);
  if (aip0.month.length > 0) {
    console.log('first month item:', JSON.stringify(aip0.month[0], null, 2).substring(0, 500));
  }
}

// ALL vilofistyle campaign data
console.log('\n=== ALL Vilofistyle Campaign Data ===');
const acr0 = r0.adsCampaignReport || {};
for (const period of ['today', 'week', 'month']) {
  const periodData = acr0[period] || {};
  const entries = (periodData.data && periodData.data.entry_list) ? periodData.data.entry_list : [];
  console.log(period + ': ' + entries.length + ' entries');
  for (const e of entries) {
    console.log('  -', e.title, '| state:', e.state, '| cost:', e.report.cost, '| click:', e.report.click, '| gmv:', e.report.broad_gmv, '| roi:', e.report.broad_roi);
  }
}
