import type { ShopeeRecord, TikTokRecord, Range } from "./types";
import { parseTikTokProducts, tiktokGmvToNumber } from "./parseSync";
import { SHOPEE_PRODUCT_PAGE } from "./optimization";
import type { Finding } from "./optimization";

// Kode produk gaya toko ini: 2-4 huruf kapital diikuti 2-4 angka, mis. "FS154", "VL002".
const PRODUCT_CODE_RE = /\b[A-Z]{2,4}\d{2,4}\b/g;

function extractCode(name: string): string | null {
  const matches = name.match(PRODUCT_CODE_RE);
  return matches ? matches[matches.length - 1] : null; // biasanya kode ada di akhir nama
}

function truncate(name: string, len = 60): string {
  return name.length > len ? name.slice(0, len) + "…" : name;
}

/**
 * Level 4 dari skill shopee-tiktok-optimization: bandingkan toko yang SAMA
 * antara Shopee & TikTok Shop (dicocokkan lewat nama toko yang identik di
 * config/shops.json — bukan semua toko punya keduanya). Pencocokan produk
 * antar platform pakai kode produk (mis. "FS154") yang muncul di nama produk
 * kedua platform, karena tidak ada ID produk yang sama-sama dipakai Shopee & TikTok.
 */
export interface CrossPlatformResult {
  shop: string;
  findings: Finding[];
}

export function analyzeCrossPlatform(shopeeRecords: ShopeeRecord[], tiktokRecords: TikTokRecord[], range: Range): CrossPlatformResult[] {
  const results: CrossPlatformResult[] = [];

  for (const shopeeRecord of shopeeRecords) {
    const tiktokRecord = tiktokRecords.find((t) => t.shop === shopeeRecord.shop);
    if (!tiktokRecord || shopeeRecord.error || tiktokRecord.error) continue;

    const findings: Finding[] = [];

    const shopeeProducts = shopeeRecord.productPerformance?.[range]?.result?.items ?? [];
    const tiktokProducts = parseTikTokProducts(tiktokRecord.shopPerformanceRenderedText ?? "");

    const shopeeByCode = new Map<string, (typeof shopeeProducts)[number]>();
    for (const p of shopeeProducts) {
      const code = extractCode(p.name);
      if (code) shopeeByCode.set(code, p);
    }
    const tiktokByCode = new Map<string, (typeof tiktokProducts)[number]>();
    for (const p of tiktokProducts) {
      const code = extractCode(p.name);
      if (code) tiktokByCode.set(code, p);
    }

    if (shopeeByCode.size === 0 || tiktokByCode.size === 0) {
      continue; // tidak ada kode produk yang bisa dicocokkan — jangan menebak
    }

    // TikTok laris (GMV > 0) tapi di Shopee produk yang sama 0 confirmed sales / tidak ada traffic.
    const tiktokWinners = [...tiktokByCode.entries()]
      .filter(([, p]) => tiktokGmvToNumber(p.gmv) > 0)
      .sort((a, b) => tiktokGmvToNumber(b[1].gmv) - tiktokGmvToNumber(a[1].gmv));

    for (const [code, tkProduct] of tiktokWinners.slice(0, 3)) {
      const shProduct = shopeeByCode.get(code);
      if (!shProduct) {
        findings.push({
          scope: "produk",
          priority: "ringan",
          title: `Produk laris TikTok tidak terlihat di top produk Shopee — kode ${code}`,
          detail: `"${truncate(tkProduct.name)}" GMV ${tkProduct.gmv} di TikTok (7 hari), tapi kode ini tidak ada di produk Shopee yang ter-sync — bisa jadi belum ada di Shopee.`,
          recommendation: `Cek manual di Shopee apakah produk kode ${code} sudah listing. Kalau belum, cross-list untuk tangkap permintaan yang sama.`,
          product: tkProduct.name,
          impactScore: tiktokGmvToNumber(tkProduct.gmv),
        });
      } else if ((shProduct.confirmed_sales || 0) === 0) {
        findings.push({
          scope: "produk",
          priority: "ringan",
          title: `Produk laris di TikTok tapi belum closing di Shopee — "${truncate(shProduct.name)}"`,
          detail: `TikTok: GMV ${tkProduct.gmv} (7 hari). Shopee: 0 confirmed sales pada periode yang sama, impression ${shProduct.product_card_impressions}.`,
          recommendation: "Pertimbangkan samakan harga/promo dengan versi TikTok, atau boost dengan iklan produk di Shopee — permintaan produk ini sudah terbukti laku di platform lain.",
          product: shProduct.name,
          link: `${SHOPEE_PRODUCT_PAGE}?keyword=${encodeURIComponent(code)}`,
          impactScore: tiktokGmvToNumber(tkProduct.gmv),
        });
      }
    }

    // Shopee laris tapi di TikTok belum ada traffic/penjualan untuk kode yang sama.
    const shopeeWinners = [...shopeeByCode.entries()]
      .filter(([, p]) => (p.confirmed_sales || 0) > 0)
      .sort((a, b) => (b[1].confirmed_sales || 0) - (a[1].confirmed_sales || 0));

    for (const [code, shProduct] of shopeeWinners.slice(0, 3)) {
      const tkProduct = tiktokByCode.get(code);
      if (!tkProduct) {
        findings.push({
          scope: "produk",
          priority: "ringan",
          title: `Produk laris Shopee tidak terlihat di top produk TikTok — kode ${code}`,
          detail: `"${truncate(shProduct.name)}" confirmed sales Rp${shProduct.confirmed_sales.toLocaleString("id-ID")} di Shopee, tapi kode ini tidak ada di 10 kartu produk TikTok yang ter-sync (Data Compass hanya menampilkan top 10) — bisa jadi belum ada di TikTok, atau ada tapi trafiknya di luar top 10.`,
          recommendation: `Cek manual di TikTok Shop apakah produk kode ${code} sudah listing. Kalau belum, cross-list — sudah terbukti laku di Shopee.`,
          product: shProduct.name,
          link: `${SHOPEE_PRODUCT_PAGE}?keyword=${encodeURIComponent(code)}`,
          impactScore: shProduct.confirmed_sales || 0,
        });
      } else if (tiktokGmvToNumber(tkProduct.gmv) === 0) {
        findings.push({
          scope: "produk",
          priority: "ringan",
          title: `Produk laris di Shopee tapi belum closing di TikTok — "${truncate(shProduct.name)}"`,
          detail: `Shopee: confirmed sales Rp${shProduct.confirmed_sales.toLocaleString("id-ID")}. TikTok: ${tkProduct.viewers} penonton tapi 0 GMV (7 hari).`,
          recommendation: "Cek harga & materi promosi versi TikTok — trafik ada tapi belum convert, padahal produk yang sama laku di Shopee.",
          product: shProduct.name,
          link: `${SHOPEE_PRODUCT_PAGE}?keyword=${encodeURIComponent(code)}`,
          impactScore: shProduct.confirmed_sales || 0,
        });
      }
    }

    // Efisiensi iklan lintas platform — datanya memang belum bisa dibandingkan apple-to-apple.
    findings.push({
      scope: "campaign",
      priority: "ringan",
      title: "Efisiensi iklan Shopee vs TikTok belum bisa dibandingkan",
      detail: "Shopee punya data cost/order terstruktur (adsItemPerformance), tapi TikTok Ads belum ada angka spend/order terstruktur (lihat catatan di skill shopee-tiktok-optimization soal signing TikTok).",
      recommendation: "Data belum cukup untuk realokasi budget lintas platform secara otomatis — bandingkan manual dari TikTok Ads Manager kalau perlu.",
      impactScore: 0,
    });

    results.push({ shop: shopeeRecord.shop, findings });
  }

  return results;
}
