const fs = require('fs');
const d = JSON.parse(fs.readFileSync('data/daily-sync-output.json', 'utf8'));
const r0 = d[0]; // vilofistyle
const r1 = d[1]; // flarionstyle

// Flarionstyle full adsItemPerformance today - all 7 items
console.log('=== Flarionstyle ADS ITEM PERFORMANCE TODAY (all ' + r1.adsItemPerformance.today.total + ' items) ===');
const aip1_today = r1.adsItemPerformance.today.items || r1.adsItemPerformance.today;
// If items is nested inside a result or directly
let items1 = aip1_today;
if (!Array.isArray(items1) && aip1_today.result) {
  items1 = aip1_today.result.items || aip1_today.result;
}
if (Array.isArray(items1)) {
  for (const it of items1) {
    console.log('\nProduct:', (it.title || '?').substring(0, 80));
    console.log('  itemId:', it.itemId, '| state:', it.state, '| dailyBudget:', it.dailyBudget);
    const rpt = it.report || {};
    console.log('  cost:', rpt.cost, '| click:', rpt.click, '| impr:', rpt.impression, '| ctr:', rpt.ctr, '| atc:', rpt.atc, '| avg_rank:', rpt.avg_rank);
    console.log('  broad_gmv:', rpt.broad_gmv, '| broad_roi:', rpt.broad_roi, '| broad_order:', rpt.broad_order);
    console.log('  checkout:', rpt.checkout, ' checkout_rate:', rpt.checkout_rate, ' cr:', rpt.cr);
    console.log('  page_views:', rpt.page_views, ' cpm:', rpt.cpm);
  }
} else if (Array.isArray(aip1_today)) {
  for (const it of aip1_today) {
    console.log('\nProduct:', (it.title || '?').substring(0, 80));
    console.log('  dailyBudget:', it.dailyBudget, ' cost:', it.cost, ' click:', it.click, ' impr:', it.impression, ' ctr:', it.ctr, ' atc:', it.atc, ' rank:', it.avg_rank);
    console.log('  broad_gmv:', it.broad_gmv, ' broad_roi:', it.broad_roi);
  }
} else {
  console.log('Type:', typeof aip1_today, 'Keys:', Object.keys(aip1_today || {}));
  console.log(JSON.stringify(aip1_today, null, 2).substring(0, 2000));
}

// Flarionstyle ads item performance week - check
console.log('\n=== Flarionstyle adsItemPerformance WEEK type ===');
const aip1_week = r1.adsItemPerformance.week;
console.log('Week type:', typeof aip1_week);
if (Array.isArray(aip1_week)) {
  console.log('Length:', aip1_week.length);
} else if (typeof aip1_week === 'object' && aip1_week !== null) {
  console.log('Keys:', Object.keys(aip1_week));
  if (aip1_week.result && aip1_week.result.items) {
    console.log('result.items count:', aip1_week.result.items.length);
  }
}

// Check vilofistyle week for trend comparison
console.log('\n=== Vilofistyle Weekly Trend ===');
const sp0 = r0.shopPerformance || {};
const w0 = sp0.week || {};
const m0 = sp0.month || {};
function v(obj, key) { return (obj[key] && obj[key].value !== undefined) ? obj[key].value : 0; }
console.log('UV today:', v(sp0.today, 'uv'), 'week avg:', (v(w0, 'uv')/7).toFixed(1), 'month avg:', (v(m0, 'uv')/30).toFixed(1));
console.log('ATC today:', v(sp0.today, 'atc_unit_num'), 'week avg:', (v(w0, 'atc_unit_num')/7).toFixed(1), 'month avg:', (v(m0, 'atc_unit_num')/30).toFixed(1));
console.log('Placed_today:', v(sp0.today, 'placed_orders'), 'week avg:', (v(w0, 'placed_orders')/7).toFixed(1), 'month avg:', (v(m0, 'placed_orders')/30).toFixed(1));
console.log('Conf_GMV_today:', v(sp0.today, 'confirmed_gmv'), 'week avg:', (v(w0, 'confirmed_gmv')/7).toFixed(0), 'month avg:', (v(m0, 'confirmed_gmv')/30).toFixed(0));
console.log('Bounce_today:', (v(sp0.today, 'bounce_rate')*100).toFixed(1) + '%', 'week:', (v(w0, 'bounce_rate')*100).toFixed(1) + '%', 'month:', (v(m0, 'bounce_rate')*100).toFixed(1) + '%');
console.log('ATC_rate_today:', (v(sp0.today, 'atc_rate')*100).toFixed(1) + '%', 'week:', (v(w0, 'atc_rate')*100).toFixed(1) + '%', 'month:', (v(m0, 'atc_rate')*100).toFixed(1) + '%');

// Flarionstyle weekly trend
console.log('\n=== Flarionstyle Weekly Trend ===');
const sp1 = r1.shopPerformance || {};
const w1 = sp1.week || {};
const m1 = sp1.month || {};
console.log('UV today:', v(sp1.today, 'uv'), 'week avg:', (v(w1, 'uv')/7).toFixed(1), 'month avg:', (v(m1, 'uv')/30).toFixed(1));
console.log('ATC today:', v(sp1.today, 'atc_unit_num'), 'week avg:', (v(w1, 'atc_unit_num')/7).toFixed(1), 'month avg:', (v(m1, 'atc_unit_num')/30).toFixed(1));
console.log('Placed_today:', v(sp1.today, 'placed_orders'), 'week avg:', (v(w1, 'placed_orders')/7).toFixed(1), 'month avg:', (v(m1, 'placed_orders')/30).toFixed(1));
console.log('Conf_GMV_today:', v(sp1.today, 'confirmed_gmv'), 'week avg:', (v(w1, 'confirmed_gmv')/7).toFixed(0), 'month avg:', (v(m1, 'confirmed_gmv')/30).toFixed(0));
console.log('Paid_GMV_today:', v(sp1.today, 'paid_gmv'), 'week avg:', (v(w1, 'paid_gmv')/7).toFixed(0));
console.log('Bounce_today:', (v(sp1.today, 'bounce_rate')*100).toFixed(1) + '%', 'week:', (v(w1, 'bounce_rate')*100).toFixed(1) + '%', 'month:', (v(m1, 'bounce_rate')*100).toFixed(1) + '%');
console.log('ATC_rate_today:', (v(sp1.today, 'atc_rate')*100).toFixed(1) + '%', 'week:', (v(w1, 'atc_rate')*100).toFixed(1) + '%', 'month:', (v(m1, 'atc_rate')*100).toFixed(1) + '%');
