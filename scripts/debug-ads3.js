const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r0 = d[0]; // vilofistyle
const r1 = d[1]; // flarionstyle

// Vilofistyle adsItemPerformance today full content
console.log('=== VILofistyle adsItemPerformance.today ===');
console.log(JSON.stringify(r0.adsItemPerformance.today, null, 2).substring(0, 1000));

// Flarionstyle adsItemPerformance today full content
console.log('\n=== Flarionstyle adsItemPerformance.today ===');
console.log(JSON.stringify(r1.adsItemPerformance.today, null, 2).substring(0, 1000));

// Vilofistyle campaign report month
console.log('\n=== Vilofistyle Campaigns Month ===');
const cm0 = (r0.adsCampaignReport || {}).month || {};
const e0 = (cm0.data && cm0.data.entry_list) ? cm0.data.entry_list : [];
console.log('Count:', e0.length);
for (const en of e0) {
  console.log(JSON.stringify({title: en.title, state: en.state, cost: en.report.cost, click: en.report.click, gmv: en.report.broad_gmv, roi: en.report.broad_roi, dailyBudget: en.campaign.daily_budget}, null, 2).substring(0, 300));
}

// Flarionstyle campaign report month
console.log('\n=== Flarionstyle Campaigns Month ===');
const cm1 = (r1.adsCampaignReport || {}).month || {};
const e1 = (cm1.data && cm1.data.entry_list) ? cm1.data.entry_list : [];
console.log('Count:', e1.length);
for (const en of e1) {
  console.log(JSON.stringify({title: en.title, state: en.state, cost: en.report.cost, click: en.report.click, gmv: en.report.broad_gmv, roi: en.report.broad_roi, dailyBudget: en.campaign.daily_budget}, null, 2).substring(0, 300));
}

// Flarionstyle productPerformance today top products
console.log('\n=== Flarionstyle Top Products Today ===');
const pp1 = (r1.productPerformance || {}).today || {};
const items1 = (pp1.result && pp1.result.items) ? pp1.result.items : [];
const top1 = items1.slice().sort(function(a,b) { return (b.confirmed_sales||0) - (a.confirmed_sales||0); });
for (var i = 0; i < 10; i++) {
  console.log('#' + (i+1) + ' confirmed_sales=' + top1[i].confirmed_sales + ' CTR=' + top1[i].ctr + ' UV=' + top1[i].uv + ' ATC=' + top1[i].atc + ' Impressions=' + top1[i].impressions);
}
