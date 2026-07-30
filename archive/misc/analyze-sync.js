const fs = require('fs');

const dataFile = 'data/daily-sync-output.json';
const raw = fs.readFileSync(dataFile, 'utf8');
const records = JSON.parse(raw);

function getVal(obj, key) {
  if (!obj || !obj.hasOwnProperty(key)) return 0;
  const v = obj[key];
  if (typeof v === 'object' && v !== null && v.hasOwnProperty('value')) return v.value;
  return v;
}

for (const rec of records) {
  if (rec.error) {
    console.log(`=== ${rec.shop} - ERROR: ${rec.error} ===`);
    continue;
  }
  const shop = rec.shop;
  console.log('\n' + '='.repeat(60));
  console.log('TOKO: ' + shop);
  console.log('='.repeat(60));

  const sp = rec.shopPerformance || {};
  const today = sp.today || {};
  const week = sp.week || {};
  const month = sp.month || {};

  console.log('\n--- SHOP PERFORMANCE TODAY ---');
  console.log('  UV           : ' + getVal(today, 'uv'));
  console.log('  PV           : ' + getVal(today, 'pv'));
  console.log('  ATC units    : ' + getVal(today, 'atc_unit_num'));
  console.log('  ATC rate     : ' + (getVal(today, 'atc_rate') * 100).toFixed(1) + '%');
  console.log('  Bounce rate  : ' + (getVal(today, 'bounce_rate') * 100).toFixed(1) + '%');
  console.log('  Placed orders: ' + getVal(today, 'placed_orders'));
  console.log('  Placed GMV   : ' + getVal(today, 'placed_gmv'));
  console.log('  Conf orders  : ' + getVal(today, 'confirmed_orders'));
  console.log('  Conf GMV     : ' + getVal(today, 'confirmed_gmv'));
  console.log('  Paid orders  : ' + getVal(today, 'paid_orders'));
  console.log('  Paid GMV     : ' + getVal(today, 'paid_gmv'));

  console.log('\n--- SHOP PERFORMANCE WEEK (total) ---');
  console.log('  UV (total week): ' + getVal(week, 'uv') + ', avg/day: ' + (getVal(week, 'uv')/7).toFixed(1));
  console.log('  ATC rate (week): ' + (getVal(week, 'atc_rate') * 100).toFixed(1) + '%');
  console.log('  Bounce rate (wk): ' + (getVal(week, 'bounce_rate') * 100).toFixed(1) + '%');
  console.log('  Placed orders (wk): ' + getVal(week, 'placed_orders') + ', avg/day: ' + (getVal(week, 'placed_orders')/7).toFixed(1));
  console.log('  Conf GMV (week): ' + getVal(week, 'confirmed_gmv') + ', avg/day: ' + (getVal(week, 'confirmed_gmv')/7).toLocaleString('id-ID'));
  console.log('  Paid GMV (week): ' + getVal(week, 'paid_gmv') + ', avg/day: ' + (getVal(week, 'paid_gmv')/7).toLocaleString('id-ID'));

  console.log('\n--- SHOP PERFORMANCE MONTH (avg/day) ---');
  console.log('  UV (total month): ' + getVal(month, 'uv') + ', avg/day: ' + (getVal(month, 'uv')/30).toFixed(1));
  console.log('  ATC rate (month): ' + (getVal(month, 'atc_rate') * 100).toFixed(1) + '%');
  console.log('  Bounce rate (mon): ' + (getVal(month, 'bounce_rate') * 100).toFixed(1) + '%');
  console.log('  Conf GMV (month): ' + getVal(month, 'confirmed_gmv') + ', avg/day: ' + (getVal(month, 'confirmed_gmv')/30).toLocaleString('id-ID'));

  // Product Performance Today
  const pp = rec.productPerformance || {};
  const ptoday = pp.today || {};
  const items = (ptoday.result && ptoday.result.items) || [];

  console.log('\n--- PRODUCT PERFORMANCE TODAY (' + items.length + ' products) ---');
  const ranked = items.slice().sort(function(a, b) { return (b.confirmed_sales || 0) - (a.confirmed_sales || 0); });
  for (var i = 0; i < Math.min(ranked.length, 10); i++) {
    var it = ranked[i];
    var name = (it.name || '?').substring(0, 60);
    console.log('  #' + (i+1) + ' [' + (it.confirmed_sales||0) + ' ord] CTR=' + ((it.ctr||0)*100).toFixed(1) + '% UV=' + (it.uv||0) + ' ATC=' + (it.atc||0) + ' Impr=' + (it.impressions||0) + ' | ' + name);
  }

  // Ads Summary
  const ads = rec.adsSummary || {};
  var adsData = ads.data;
  if (adsData === undefined) adsData = ads;
  console.log('\n--- ADS SUMMARY ---');
  console.log('  Ads credit avail : ' + ((adsData.ads_credit && adsData.ads_credit.available) || 'N/A'));
  console.log('  Ads expense today: ' + ((adsData.ads_expense_today && adsData.ads_expense_today.total) || 'N/A'));

  // Ads Item Performance Today
  const aip = rec.adsItemPerformance || {};
  if (Array.isArray(aip.today)) {
    var todayItems = aip.today;
    console.log('\n--- ADS ITEM PERFORMANCE TODAY (' + todayItems.length + ' items) ---');
    var sortedByCost = todayItems.slice().sort(function(a, b) { return (b.cost || 0) - (a.cost || 0); });
    for (var j = 0; j < sortedByCost.length; j++) {
      var it2 = sortedByCost[j];
      var title = (it2.title || '?').substring(0, 50);
      console.log('  Cost=' + (it2.cost||0) + ' Impr=' + (it2.impression||0) + ' Click=' + (it2.click||0) + ' CTR=' + ((it2.ctr||0)*100).toFixed(1) + '% ATC=' + (it2.atc||0) + ' Rank=' + (it2.avg_rank||0) + ' ROI=' + (it2.broad_roi||0) + ' Budget=' + (it2.dailyBudget||0) + ' | ' + title);
    }
  }

  // Ads Campaign Today
  const acr = rec.adsCampaignReport || {};
  const acrToday = acr.today || {};
  const acrEntries = (acrToday.data && acrToday.data.entry_list) ? acrToday.data.entry_list : [];
  if (acrEntries.length > 0) {
    console.log('\n--- ADS CAMPAIGN TODAY (' + acrEntries.length + ' campaigns) ---');
    for (var k = 0; k < acrEntries.length; k++) {
      var entry = acrEntries[k];
      var title2 = (entry.title || '?').substring(0, 50);
      var state = entry.state || '?';
      var budget = (entry.campaign && entry.campaign.daily_budget) || 0;
      var rpt = entry.report || {};
      console.log('  [' + state + '] ' + title2 + ' | Budget=' + budget + ' | Cost=' + (rpt.cost||0) + ' | Click=' + (rpt.click||0) + ' | Impr=' + (rpt.impression||0) + ' | CTR=' + ((rpt.ctr||0)*100).toFixed(1) + '% | ATC=' + (rpt.atc||0) + ' | Checkout=' + (rpt.checkout||0) + ' | GMV=' + (rpt.broad_gmv||0) + ' | ROI=' + (rpt.broad_roi||0));
    }
  }

  // Ads Campaign Week
  const acrWeek = acr.week || {};
  const acrWeekEntries = (acrWeek.data && acrWeek.data.entry_list) ? acrWeek.data.entry_list : [];
  if (acrWeekEntries.length > 0) {
    console.log('\n--- ADS CAMPAIGN WEEK (' + acrWeekEntries.length + ' campaigns) ---');
    for (var k2 = 0; k2 < acrWeekEntries.length; k2++) {
      var entry2 = acrWeekEntries[k2];
      var title3 = (entry2.title || '?').substring(0, 50);
      var state2 = entry2.state || '?';
      var budget2 = (entry2.campaign && entry2.campaign.daily_budget) || 0;
      var rpt2 = entry2.report || {};
      console.log('  [' + state2 + '] ' + title3 + ' | Budget=' + budget2 + ' | Cost=' + (rpt2.cost||0) + ' | Click=' + (rpt2.click||0) + ' | Impr=' + (rpt2.impression||0) + ' | CTR=' + ((rpt2.ctr||0)*100).toFixed(1) + '% | ATC=' + (rpt2.atc||0) + ' | Checkout=' + (rpt2.checkout||0) + ' | GMV=' + (rpt2.broad_gmv||0) + ' | ROI=' + (rpt2.broad_roi||0));
    }
  }

  // Ads Campaign Month
  const acrMonth = acr.month || {};
  const acrMonthEntries = (acrMonth.data && acrMonth.data.entry_list) ? acrMonth.data.entry_list : [];
  if (acrMonthEntries.length > 0) {
    console.log('\n--- ADS CAMPAIGN MONTH (' + acrMonthEntries.length + ' campaigns) ---');
    for (var k3 = 0; k3 < acrMonthEntries.length; k3++) {
      var entry3 = acrMonthEntries[k3];
      var title4 = (entry3.title || '?').substring(0, 50);
      var state3 = entry3.state || '?';
      var budget3 = (entry3.campaign && entry3.campaign.daily_budget) || 0;
      var rpt3 = entry3.report || {};
      console.log('  [' + state3 + '] ' + title4 + ' | Budget=' + budget3 + ' | Cost=' + (rpt3.cost||0) + ' | Click=' + (rpt3.click||0) + ' | Impr=' + (rpt3.impression||0) + ' | CTR=' + ((rpt3.ctr||0)*100).toFixed(1) + '% | ATC=' + (rpt3.atc||0) + ' | Checkout=' + (rpt3.checkout||0) + ' | GMV=' + (rpt3.broad_gmv||0) + ' | ROI=' + (rpt3.broad_roi||0));
    }
  }
}
