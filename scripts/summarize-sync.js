#!/usr/bin/env node
// Parser: baca data/daily-sync-output.json hasil daily-sync.js, cetak ringkasan bersih.
const fs = require('fs');
const path = require('path');

// Buang baris banner (dotenvx) di awal. Cari '[' yang membuka array JSON,
// yaitu '[' terdekat SEBELUM key "shop" pertama (bukan bracket banner, dan
// bukan '[' di dalam nama produk seperti "[ELEGANT MONOCHROME]").
function parseSyncOutput(raw) {
  const firstShop = raw.indexOf('"shop":');
  if (firstShop === -1) {
    throw new Error('Tidak ditemukan key "shop" di output — format daily-sync-output.json berubah?');
  }
  const start = raw.lastIndexOf('[', firstShop);
  const end = raw.lastIndexOf(']');
  const jsonStr = raw.slice(start, end + 1);
  return JSON.parse(jsonStr);
}

module.exports = { parseSyncOutput };

if (require.main === module) {
  main();
}

function main() {
  const f = path.join(__dirname, '../data/daily-sync-output.json');
  const raw = fs.readFileSync(f, 'utf8');
  const results = parseSyncOutput(raw);
  printSummary(results);
}

function fmtNum(n) {
  if (n === null || n === undefined) return '-';
  const x = Number(n);
  if (Number.isNaN(x)) return String(n);
  return x.toLocaleString('id-ID');
}
function fmtPct(r) {
  if (r === null || r === undefined || r === 0) return '';
  const s = (r * 100).toFixed(1);
  return ` (${r > 0 ? '+' : ''}${s}% vs hari sblm)`;
}
function money(n) {
  if (n === null || n === undefined) return 'Rp0';
  return 'Rp' + Number(n).toLocaleString('id-ID');
}

function printSummary(results) {
for (const r of results) {
  console.log('\n' + '='.repeat(72));
  console.log(`TOKO: ${r.shop}  | PLATFORM: ${r.platform}  | ${new Date(r.fetchedAt).toLocaleString('id-ID')}`);
  console.log('='.repeat(72));

  if (r.error) {
    console.log(`STATUS: GAGAL — ${r.error}`);
    if (r.refreshCommand) console.log(`PERBAIKI: ${r.refreshCommand}`);
    continue;
  }

  if (r.platform === 'shopee') {
    const perf = r.shopPerformance || {};
    const p = perf.today || {};
    console.log('\n-- PERFORMA TOKO (Shopee) — hari ini --');
    console.log(`Pengunjung unik (UV): ${fmtNum(p.uv && p.uv.value)}${fmtPct(p.uv && p.uv.ratio)}`);
    console.log(`Page view (PV):      ${fmtNum(p.pv && p.pv.value)}${fmtPct(p.pv && p.pv.ratio)}`);
    console.log(`Bounce rate:         ${fmtNum(p.bounce_rate && p.bounce_rate.value)}${fmtPct(p.bounce_rate && p.bounce_rate.ratio)}`);
    console.log(`Add-to-cart (unit):  ${fmtNum(p.atc_unit_num && p.atc_unit_num.value)}${fmtPct(p.atc_unit_num && p.atc_unit_num.ratio)}`);
    console.log(`Placed  - pembeli: ${fmtNum(p.placed_buyers && p.placed_buyers.value)} | GMV: ${money(p.placed_gmv && p.placed_gmv.value)}`);
    console.log(`Confirm - pembeli: ${fmtNum(p.confirmed_buyers && p.confirmed_buyers.value)} | GMV: ${money(p.confirmed_gmv && p.confirmed_gmv.value)}`);
    console.log(`Paid    - pembeli: ${fmtNum(p.paid_buyers && p.paid_buyers.value)} | GMV: ${money(p.paid_gmv && p.paid_gmv.value)}`);
    const uvConfirm = (p.uv_to_confirmed_buyers_rate && p.uv_to_confirmed_buyers_rate.value) || 0;
    console.log(`Konversi UV->Confirm: ${(uvConfirm * 100).toFixed(2)}%`);

    if (perf.week && perf.month) {
      const pw = perf.week, pm = perf.month;
      console.log('\n-- PERFORMA TOKO — 7 hari vs 30 hari --');
      console.log(`UV: 7 hari ${fmtNum(pw.uv && pw.uv.value)} | 30 hari ${fmtNum(pm.uv && pm.uv.value)}`);
      console.log(`PV: 7 hari ${fmtNum(pw.pv && pw.pv.value)} | 30 hari ${fmtNum(pm.pv && pm.pv.value)}`);
      console.log(`Confirmed GMV: 7 hari ${money(pw.confirmed_gmv && pw.confirmed_gmv.value)} | 30 hari ${money(pm.confirmed_gmv && pm.confirmed_gmv.value)}`);
    }

    // Produk dengan penjualan confirmed > 0 (hari ini)
    const prod = (r.productPerformance && r.productPerformance.today && r.productPerformance.today.result && r.productPerformance.today.result.items) || [];
    const sold = prod.filter(i => (i.confirmed_sales || 0) > 0 || (i.placed_sales || 0) > 0)
      .sort((a, b) => (b.confirmed_sales || 0) - (a.confirmed_sales || 0));
    console.log(`\n-- PRODUK TERLARIS HARI INI (dari ${prod.length} aktif) --`);
    if (sold.length === 0) {
      console.log('Tidak ada produk dengan penjualan tercatat hari ini.');
    } else {
      sold.slice(0, 8).forEach((i, idx) => {
        const name = (i.name || '').slice(0, 70);
        console.log(`${idx + 1}. ${name}`);
        console.log(`   confirmed: ${money(i.confirmed_sales)} | placed: ${money(i.placed_sales)} | impressions: ${fmtNum(i.product_card_impressions)} | ctr: ${((i.ctr||0)*100).toFixed(1)}%`);
      });
    }

    // Iklan
    const ads = r.adsSummary && r.adsSummary.data;
    if (ads) {
      console.log('\n-- PERFORMA IKLAN (Shopee Ads) --');
      console.log(`Saldo iklan tersedia: ${money(ads.ads_credit && ads.ads_credit.available)}`);
      const exp = ads.ads_expense_today || {};
      console.log(`Pengeluaran hari ini:  ${money(exp.total)} (product ads: ${money(exp.product_ads)})`);
    }

    // adsItemPerformance & adsCampaignReport sekarang berisi { today, week, month }
    const itemAdsToday = (r.adsItemPerformance && r.adsItemPerformance.today) || {};
    if (itemAdsToday.hasActiveCampaign) {
      const totalCostToday = (itemAdsToday.items || []).reduce((a, i) => a + (i.report.cost || 0), 0) / 100000;
      console.log(`Iklan produk (product ads) hari ini: ${itemAdsToday.items.length} campaign ongoing, cost ${money(totalCostToday)}`);
      const itemAdsWeek = (r.adsItemPerformance && r.adsItemPerformance.week) || {};
      const itemAdsMonth = (r.adsItemPerformance && r.adsItemPerformance.month) || {};
      if (itemAdsWeek.hasActiveCampaign) {
        const costWeek = itemAdsWeek.items.reduce((a, i) => a + (i.report.cost || 0), 0) / 100000;
        console.log(`  7 hari terakhir: cost ${money(costWeek)}`);
      }
      if (itemAdsMonth.hasActiveCampaign) {
        const costMonth = itemAdsMonth.items.reduce((a, i) => a + (i.report.cost || 0), 0) / 100000;
        console.log(`  30 hari terakhir: cost ${money(costMonth)}`);
      }
    } else {
      console.log(`Iklan item: ${itemAdsToday.message || 'tidak ada campaign aktif'}`);
    }

    const campToday = r.adsCampaignReport && r.adsCampaignReport.today && r.adsCampaignReport.today.data;
    if (campToday && campToday.entry_list) {
      const active = campToday.entry_list.filter(c => c.state === 'active' || c.state === 'ongoing');
      const paused = campToday.entry_list.filter(c => c.state === 'paused');
      console.log(`\nCampaign iklan toko: ${campToday.entry_list.length} total | ${active.length} aktif | ${paused.length} paused`);
      campToday.entry_list.forEach(c => {
        const rep = c.report || {};
        console.log(`  - "${c.title}" [${c.state}] cost hari ini:${money((rep.cost||0)/100000)} gmv:${money(rep.broad_gmv||0)} order:${fmtNum(rep.broad_order||0)} roi:${(rep.broad_roi||0)}`);
      });
    }
  }

  // Dukungan TikTok diarsipkan sementara — lihat archive/tiktok/README.md.
}

console.log('\n' + '='.repeat(72));
console.log('SELESAI — ringkasan di-generate dari data/daily-sync-output.json');
}
