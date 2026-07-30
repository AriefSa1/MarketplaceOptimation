const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r1 = d[1]; // flarionstyle

// Flarionstyle adsItemPerformance week data
console.log('=== Flarionstyle ADS WEEK ===');
const aip1_week = r1.adsItemPerformance.week;
console.log('Week type:', typeof aip1_week);
if (typeof aip1_week === 'object' && aip1_week !== null && !Array.isArray(aip1_week)) {
  console.log('Week keys:', Object.keys(aip1_week));
  if (aip1_week.result && aip1_week.result.items) {
    const weekItems = aip1_week.result.items;
    console.log('Items count:', weekItems.length);
    for (const it of weekItems) {
      console.log('\nProduct:', (it.title || '?').substring(0, 60));
      const rpt = it.report || {};
      console.log('  cost:', rpt.cost, 'click:', rpt.click, 'impr:', rpt.impression, 'ctr:', rpt.ctr, 'atc:', rpt.atc, 'rank:', rpt.avg_rank, 'gmv:', rpt.broad_gmv, 'roi:', rpt.broad_roi, 'budget:', it.dailyBudget);
    }
  } else {
    console.log('No result.items');
    console.log(JSON.stringify(aip1_week, null, 2).substring(0, 1500));
  }
} else if (Array.isArray(aip1_week)) {
  console.log('Array length:', aip1_week.length);
}

// Flarionstyle ads campaigns today - full detail (the ones we saw earlier)
console.log('\n=== Flarionstyle Campaign Today ===');
const acr1 = r1.adsCampaignReport || {};
const ct1 = acr1.today || {};
const e1 = (ct1.data && ct1.data.entry_list) || [];
for (const en of e1) {
  console.log('Campaign:', en.title, '| state:', en.state, '| budget:', en.campaign.daily_budget);
  const rpt = en.report || {};
  console.log('  cost:', rpt.cost, 'click:', rpt.click, 'impr:', rpt.impression, 'ctr:', rpt.ctr, 'atc:', rpt.atc, 'checkout:', rpt.checkout, 'gmv:', rpt.broad_gmv, 'roi:', rpt.broad_roi);
}

// Check if vilofistyle has ads campaigns this week/month that were active
console.log('\n=== Vilofistyle Campaign Week & Month ===');
const acr0 = r0.adsCampaignReport || {};
for (const period of ['week', 'month']) {
  const pd = acr0[period] || {};
  const entries = (pd.data && pd.data.entry_list) || [];
  console.log(period + ':', entries.length, 'entries');
  for (const en of entries) {
    console.log('  -', en.title, '|', en.state, '| cost:', (en.report||{}).cost, '| click:', (en.report||{}).click, '| gmv:', (en.report||{}).broad_gmv);
  }
}

// Also read the 2nd record (flarionstyle) campaign today more carefully
console.log('\n=== Flarionstyle Campaign This Month (detailed) ===');
const cm1 = acr1.month || {};
const cm1_entries = (cm1.data && cm1.data.entry_list) || [];
for (const en of cm1_entries) {
  console.log('Campaign:', en.title, '| state:', en.state, '| budget:', en.campaign.daily_budget);
  const rpt = en.report || {};
  console.log('  cost:', rpt.cost, 'click:', rpt.click, 'impr:', rpt.impression, 'ctr:', rpt.ctr, 'gmv:', rpt.broad_gmv, 'roi:', rpt.broad_roi, 'avg_rank:', rpt.avg_rank);
}
