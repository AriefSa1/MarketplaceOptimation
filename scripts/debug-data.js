const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r0 = d[0];
const r1 = d[1];

console.log('=== RECORD 0 (vilofistyle) ===');
console.log('adsItemPerformance keys:', Object.keys(r0.adsItemPerformance || {}));
const aip0 = r0.adsItemPerformance || {};
console.log('today is array:', Array.isArray(aip0.today));
if (Array.isArray(aip0.today)) {
  console.log('today length:', aip0.today.length);
  if (aip0.today.length > 0) {
    console.log('first item:', JSON.stringify(aip0.today[0]).substring(0, 500));
  }
}

console.log('\n=== RECORD 1 (flarionstyle) ===');
console.log('adsItemPerformance keys:', Object.keys(r1.adsItemPerformance || {}));
const aip1 = r1.adsItemPerformance || {};
console.log('today is array:', Array.isArray(aip1.today));
if (Array.isArray(aip1.today)) {
  console.log('today length:', aip1.today.length);
  if (aip1.today.length > 0) {
    console.log('first item:', JSON.stringify(aip1.today[0]).substring(0, 500));
  }
}

// Check campaign report for vilofistyle
console.log('\n=== VILofistyle Campaign Today ===');
const acr0 = r0.adsCampaignReport || {};
const ct0 = acr0.today || {};
const data0 = ct0.data || {};
const entries0 = data0.entry_list || [];
console.log('Campaign today entries:', entries0.length);
if (entries0.length > 0) {
  console.log('First entry:', JSON.stringify(entries0[0]).substring(0, 500));
}

// Check flarionstyle campaign week
console.log('\n=== Flarionstyle Campaign Week ===');
const acr1 = r1.adsCampaignReport || {};
const cw1 = acr1.week || {};
const data1w = cw1.data || {};
const entries1w = data1w.entry_list || [];
console.log('Campaign week entries:', entries1w.length);
if (entries1w.length > 0) {
  console.log('First entry:', JSON.stringify(entries1w[0]).substring(0, 500));
}
