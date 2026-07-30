const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r0 = d[0];

// Check vilofistyle adsItemPerformance today structure
const aip0 = r0.adsItemPerformance || {};
console.log('aip0.today type:', typeof aip0.today);
if (typeof aip0.today === 'object' && aip0.today !== null && !Array.isArray(aip0.today)) {
  const t = aip0.today;
  console.log('aip0.today top-level keys:', Object.keys(t).join(', '));
  if (t.result && t.result.items) {
    console.log('result.items count:', t.result.items.length);
    if (t.result.items.length > 0) {
      console.log('First item keys:', Object.keys(t.result.items[0]).join(', '));
      console.log('First item summary:', JSON.stringify({
        title: t.result.items[0].title,
        cost: t.result.items[0].report && t.result.items[0].report.cost,
        impression: t.result.items[0].report && t.result.items[0].report.impression,
        click: t.result.items[0].report && t.result.items[0].report.click,
        ctr: t.result.items[0].report && t.result.items[0].report.ctr,
        atc: t.result.items[0].report && t.result.items[0].report.atc,
        avg_rank: t.result.items[0].report && t.result.items[0].report.avg_rank,
        dailyBudget: t.result.items[0].dailyBudget,
        broad_gmv: t.result.items[0].report && t.result.items[0].report.broad_gmv,
        broad_roi: t.result.items[0].report && t.result.items[0].report.broad_roi,
      }));
    }
  }
}

// Check vilofistyle adsCampaignReport today
const acr0 = r0.adsCampaignReport || {};
const ct0 = acr0.today || {};
if (ct0.data && ct0.data.entry_list) {
  console.log('\nCampaign today entry_list count:', ct0.data.entry_list.length);
} else {
  console.log('\nCampaign today no entry_list');
}

// Check week campaign for vilofistyle
const cw0 = acr0.week || {};
if (cw0.data && cw0.data.entry_list) {
  console.log('Campaign week entry_list count:', cw0.data.entry_list.length);
  if (cw0.data.entry_list.length > 0) {
    const first = cw0.data.entry_list[0];
    console.log('First week entry:', JSON.stringify({
      title: first.title,
      state: first.state,
      cost: first.report.cost,
      click: first.report.click,
      impression: first.report.impression,
      broad_gmv: first.report.broad_gmv,
      broad_roi: first.report.broad_roi,
      dailyBudget: first.campaign.daily_budget,
    }, null, 2).substring(0, 500));
  }
}

// Check month campaign for vilofistyle
const cm0 = acr0.month || {};
if (cm0.data && cm0.data.entry_list) {
  console.log('\nCampaign month entry_list count:', cm0.data.entry_list.length);
  for (const entry of cm0.data.entry_list) {
    console.log('Month:', entry.title, '| state:', entry.state, '| cost:', entry.report.cost, '| click:', entry.report.click, '| gmv:', entry.report.broad_gmv, '| roi:', entry.report.broad_roi, '| budget:', entry.campaign.daily_budget);
  }
}

// Ads summary for vilofistyle
console.log('\nAds summary vilofistyle:', JSON.stringify(r0.adsSummary, null, 2).substring(0, 500));
