import type { TikTokRecord } from "./types";
import { parseTikTokProducts, tiktokGmvToNumber } from "./parseSync";
import type { Finding } from "./optimization";

function truncate(name: string, len = 60): string {
  return name.length > len ? name.slice(0, len) + "…" : name;
}

function parseRb(value: string): number {
  // "40,65RB" -> 40650 (perkiraan), "972" -> 972
  const cleaned = value.replace(/\./g, "").replace(",", ".");
  if (cleaned.endsWith("RB")) {
    return parseFloat(cleaned.slice(0, -2)) * 1000;
  }
  const n = parseFloat(cleaned);
  return Number.isNaN(n) ? 0 : n;
}

function parseCtr(value: string): number {
  const n = parseFloat(value.replace(",", ".").replace("%", ""));
  return Number.isNaN(n) ? 0 : n;
}

// Satu-satunya URL TikTok yang benar-benar diverifikasi dipakai automasi
// (config/shops.json dashboardUrl) — Data Compass & halaman produk/campaign
// spesifik tidak punya URL statis yang aman ditebak, jadi semua temuan TikTok
// mengarah ke sini.
const TIKTOK_HOME = "https://seller-id.tiktok.com/homepage";

/**
 * Analisa TikTok Shop (Data Compass, 7 hari terakhir). Cakupannya lebih terbatas
 * dari Shopee karena data mentah TikTok berupa teks dashboard yang sudah dirender
 * (bukan JSON terstruktur) — lihat catatan di lib/tiktok-cookie-automation.js soal
 * kenapa API internalnya (X-Bogus/X-Gnarly signing) sengaja tidak dipakai.
 */
export function analyzeTikTokRecord(record: TikTokRecord): Finding[] {
  if (record.error) {
    return [
      {
        scope: "toko",
        priority: "urgent",
        title: "Sync gagal — data tidak bisa dianalisa",
        detail: record.error,
        recommendation: record.refreshCommand ? `Jalankan: ${record.refreshCommand}` : "Cek cookie session toko ini.",
        link: TIKTOK_HOME,
        impactScore: 0,
      },
    ];
  }

  const findings: Finding[] = [];
  const products = parseTikTokProducts(record.shopPerformanceRenderedText ?? "");
  const totalGmv = products.reduce((s, p) => s + tiktokGmvToNumber(p.gmv), 0);

  // Konsentrasi GMV ekstrem
  if (totalGmv > 0) {
    const top = [...products].sort((a, b) => tiktokGmvToNumber(b.gmv) - tiktokGmvToNumber(a.gmv))[0];
    const share = tiktokGmvToNumber(top.gmv) / totalGmv;
    if (share > 0.7) {
      findings.push({
        scope: "toko",
        priority: "menengah",
        title: "Konsentrasi GMV ekstrem di satu produk",
        detail: `"${truncate(top.name)}" menyumbang ${(share * 100).toFixed(0)}% dari total GMV 7 hari (${top.gmv} dari Rp${totalGmv.toLocaleString("id-ID")}).`,
        recommendation: "Diversifikasi katalog/promosi produk lain — risiko besar kalau produk ini kehabisan stok atau trennya turun.",
        product: top.name,
        link: TIKTOK_HOME,
        impactScore: tiktokGmvToNumber(top.gmv),
        trendMetric: "totalGmv7d",
      });
    }
  } else if (products.length > 0) {
    findings.push({
      scope: "toko",
      priority: "urgent",
      title: "Tidak ada penjualan sama sekali dalam 7 hari",
      detail: `${products.length} produk punya traffic, tapi 0 GMV dari semuanya.`,
      recommendation: "Cek harga, deskripsi produk, dan apakah toko sudah lolos verifikasi penuh — trafik ada tapi tidak ada satupun yang closing.",
      link: TIKTOK_HOME,
      impactScore: products.length,
      trendMetric: "totalGmv7d",
    });
  }

  // Produk dengan trafik tinggi tapi 0 order — level produk
  const highTrafficNoSales = products
    .filter((p) => p.buyers === "0" && parseRb(p.viewers) >= 1000)
    .sort((a, b) => parseRb(b.viewers) - parseRb(a.viewers))
    .slice(0, 3);

  for (const p of highTrafficNoSales) {
    findings.push({
      scope: "produk",
      priority: "ringan",
      title: `Trafik tinggi tanpa order — "${truncate(p.name)}"`,
      detail: `${p.viewers} penonton, ${p.uniqueClicks} klik unik, CTR ${p.ctr}, tapi 0 pembeli (7 hari terakhir).`,
      recommendation: "Cek harga/varian/ulasan di halaman produk — trafik besar tapi konversi nol biasanya soal harga atau kepercayaan (review masih sedikit).",
      product: p.name,
      link: TIKTOK_HOME,
      impactScore: parseRb(p.viewers),
    });
  }

  // CTR sangat rendah dibanding rata-rata toko — kandidat perbaikan thumbnail/judul
  const ctrValues = products.map((p) => parseCtr(p.ctr)).filter((c) => c > 0);
  if (ctrValues.length >= 3) {
    const avgCtr = ctrValues.reduce((a, b) => a + b, 0) / ctrValues.length;
    const worst = products
      .filter((p) => parseCtr(p.ctr) > 0 && parseCtr(p.ctr) < avgCtr * 0.5 && parseRb(p.viewers) >= 1000)
      .sort((a, b) => parseRb(b.viewers) - parseRb(a.viewers))[0];
    if (worst) {
      findings.push({
        scope: "produk",
        priority: "ringan",
        title: `CTR di bawah rata-rata toko — "${truncate(worst.name)}"`,
        detail: `CTR ${worst.ctr} vs rata-rata toko ${avgCtr.toFixed(2)}%, padahal ${worst.viewers} penonton (7 hari terakhir).`,
        recommendation: "Ganti thumbnail/judul kartu produk — trafik masuk tapi kalah menarik dibanding produk lain di toko yang sama.",
        product: worst.name,
        link: TIKTOK_HOME,
        impactScore: parseRb(worst.viewers),
      });
    }
  }

  // Iklan: data belum cukup (lihat catatan skill) — selalu tampilkan sebagai pengingat,
  // bukan ditebak-tebak dari teks dashboard yang tidak berisi angka campaign.
  const adsText = record.adsDashboardRenderedText ?? "";
  const hasCampaignMenu = /Campaign/.test(adsText) || /GMV Max/.test(adsText);
  if (hasCampaignMenu) {
    findings.push({
      scope: "campaign",
      priority: "ringan",
      title: "Detail performa iklan TikTok belum tersedia otomatis",
      detail: "Menu GMV Max/Campaign terdeteksi di dashboard, tapi angka spend/ROI belum bisa ditarik terstruktur (API internal TikTok dilindungi signing).",
      recommendation: "Cek saldo & performa campaign secara manual di TikTok Shop Seller Center → Pemasaran → Campaign.",
      link: TIKTOK_HOME,
      impactScore: 0,
    });
  }

  return findings;
}
