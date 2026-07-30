// Riset tren konten TikTok untuk niche "outfit setelan wanita" — TIDAK memakai
// cookie/login untuk pencarian (berbeda dari lib/tiktok-cookie-automation.js
// yang dipakai untuk data performa toko). Hasil pencarian TikTok bisa dibaca
// publik tanpa session.
//
// Sama seperti automasi lain di project ini: TIDAK ada reverse-engineering
// signed request (X-Bogus/X-Gnarly) — kita cuma buka halaman asli dan baca teks
// yang sudah dirender browser, persis seperti manusia yang scroll TikTok.
//
// Kata kunci di bawah ini diturunkan dari nama produk riil di
// data/daily-sync-output.json (kategori "3in1 setelan wanita", varian hijab/non
// hijab, gaya Korean/oneset/casual) — edit KEYWORDS kalau katalog berubah.
// "outfit aesthetic wanita" DIHAPUS dari daftar (riset sebelumnya membuktikan
// keyword ini generic/non-hijab, tidak relevan untuk katalog toko).
const { chromium } = require("playwright");
const fs = require("fs/promises");
const path = require("path");

const OUTPUT_FILE = path.join(__dirname, "..", "data", "tiktok-trend-research.json");
const CC_COOKIE_FILE = path.join(__dirname, "..", "data", "tiktok-creativecenter-cookies.json");

const KEYWORDS = [
  "setelan wanita hijab kekinian",
  "ootd hijab 3in1",
  "setelan wanita korean style",
  "one set outfit wanita",
  "hijab kekinian",
  "oneset viral",
  "setelan murah",
  "ootd casual hijab",
];

// Creative Center Trends butuh login TikTok Business (bukan publik seperti
// dugaan awal). Kalau Anda ingin data ini, login manual sekali di browser biasa
// ke https://ads.tiktok.com/business/creativecenter/ lalu export cookie session
// ke file CC_COOKIE_FILE (format sama seperti data/*-cookies.json lain di
// project ini) — script akan otomatis memakainya kalau ada. Tanpa cookie, step
// ini tetap dicoba best-effort dan hasilnya diberi label requiresLogin: true.
const CREATIVE_CENTER_URL = "https://ads.tiktok.com/business/creativecenter/trends/hashtag/pc/en";

const CAPTCHA_MARKERS = ["tarik penggeser", "verifikasi keamanan", "verify to continue", "drag the slider", "memverifikasi"];
const CURRENT_YEAR = new Date().getFullYear();

function looksLikeCaptcha(text) {
  const lower = (text || "").toLowerCase();
  return CAPTCHA_MARKERS.some((m) => lower.includes(m));
}

function randomDelay(minMs, maxMs) {
  return minMs + Math.random() * (maxMs - minMs);
}

/** TikTok menampilkan tanggal singkat "M-D" untuk video di tahun berjalan, dan
 * "YYYY-M-D" penuh untuk video tahun-tahun sebelumnya. Kalau ada tahun eksplisit
 * yang lebih kecil dari tahun sekarang di teks kartu video, itu sinyal kuat
 * video itu LAMA (bukan tren terkini) — dipakai untuk menandai bias "halaman
 * Teratas bisa berisi video setahun lebih lalu" yang ditemukan di riset pertama. */
function looksStale(cardText) {
  const yearMatch = (cardText || "").match(/\b(20[12]\d)-\d{1,2}-\d{1,2}\b/);
  if (!yearMatch) return false;
  return parseInt(yearMatch[1], 10) < CURRENT_YEAR;
}

async function getRenderedText(page, url, waitMs = 7000) {
  await page.goto(url, { waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForTimeout(waitMs);
  const currentUrl = page.url();
  const text = await page.evaluate(() => document.body.innerText).catch(() => "");
  return { url, currentUrl, text };
}

/** Ekstrak video SATU PER SATU dari kartu hasil pencarian (selector nyata,
 * diverifikasi manual: [data-e2e="search_video-item"]) — bukan satu blob teks
 * seluruh halaman. Ini memperbaiki 2 masalah dari riset pertama: (1) link video
 * asli per item sekarang tersedia untuk verifikasi manual, (2) tanggal/caption
 * jadi jelas milik video yang mana, bukan tercampur dalam satu string panjang.
 *
 * PENTING: caption TIDAK ada di elemen teks biasa — TikTok merender kartu
 * pencarian sebagai thumbnail gambar dengan caption+nama sound DISIMPAN DI
 * ATRIBUT alt gambar (format: "<caption> dibuat oleh <kreator> dengan
 * <jenis sound> - <nama sound> karya <artis>"), bukan di elemen
 * [data-e2e="search-card-video-caption"] (selector itu ada di DOM tapi
 * kosong/tidak dipakai untuk kartu grid ini). Ditemukan lewat inspeksi
 * outerHTML manual, bukan tebakan — lihat riwayat riset tren TikTok. */
async function extractStructuredVideos(page) {
  return page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('[data-e2e="search_video-item"]'));
    return cards.map((card) => {
      const imgEl = card.querySelector("img[alt]");
      const altText = imgEl?.getAttribute("alt") || "";
      const soundSplit = altText.split(/\s+dibuat oleh\s+/i);
      const caption = soundSplit[0] || null;
      let sound = null;
      if (soundSplit[1]) {
        const soundMatch = soundSplit[1].match(/dengan\s+(.+)$/i);
        sound = soundMatch ? soundMatch[1] : soundSplit[1];
      }
      return {
        href: card.querySelector('a[href*="/video/"]')?.href || null,
        // currentSrc menangkap URL yang benar-benar dimuat browser dari srcset
        // (thumbnail asli, bukan placeholder) — dipakai untuk visual style
        // matching (bandingkan thumbnail video vs foto produk toko).
        // URL CDN TikTok ini bertanda-tangan & kadaluarsa dalam beberapa jam,
        // jadi harus di-download SEGERA setelah scrape, bukan disimpan untuk dipakai nanti.
        thumbnail: imgEl?.currentSrc || imgEl?.src || null,
        caption,
        sound,
        views: card.querySelector('[data-e2e="video-views"]')?.textContent || null,
        user: card.querySelector('[data-e2e="search-card-user-unique-id"]')?.textContent || null,
        cardText: card.textContent || "",
      };
    });
  });
}

async function searchKeywordOnce(context, keyword) {
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(30000);
  try {
    const searchUrl = `https://www.tiktok.com/search/video?q=${encodeURIComponent(keyword)}`;
    const result = await getRenderedText(page, searchUrl, 8000);
    await page.evaluate(() => window.scrollBy(0, 1500)).catch(() => {});
    await page.waitForTimeout(2500);
    const afterScroll = await page.evaluate(() => document.body.innerText).catch(() => "");
    const rawVideos = await extractStructuredVideos(page).catch(() => []);
    const videos = rawVideos
      .filter((v) => v.href)
      .map((v) => ({
        href: v.href,
        thumbnail: v.thumbnail,
        caption: v.caption,
        sound: v.sound,
        views: v.views,
        user: v.user,
        stale: looksStale(v.cardText),
      }));
    return { keyword, ...result, textAfterScroll: afterScroll, videos };
  } finally {
    await page.close();
  }
}

/** CAPTCHA TikTok itu acak (bukan selalu muncul) — retry dengan jeda lebih
 * panjang & acak biasanya cukup untuk lolos di percobaan berikutnya, karena
 * bukan pemblokiran permanen per-keyword, cuma deteksi pola request yang
 * kadang overSENSITIVE. Maks 3 percobaan supaya tidak menunggu tanpa batas
 * kalau memang lagi diblokir ketat. Selain teks CAPTCHA, videos kosong (0 item)
 * juga dianggap gagal — kadang halaman "berhasil" dimuat tapi list-nya kosong. */
async function searchKeywordWithRetry(context, keyword, maxAttempts = 3) {
  let lastResult = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await searchKeywordOnce(context, keyword);
    lastResult = result;
    const captcha = looksLikeCaptcha(result.text) || looksLikeCaptcha(result.textAfterScroll);
    if (!captcha && result.videos.length > 0) {
      return { ...result, attempts: attempt };
    }
    if (attempt < maxAttempts) {
      const reason = captcha ? "CAPTCHA terdeteksi" : "0 video terekstrak";
      const wait = randomDelay(8000, 15000);
      console.log(`  ${reason} untuk "${keyword}" (percobaan ${attempt}/${maxAttempts}) — tunggu ${(wait / 1000).toFixed(1)}s lalu coba lagi...`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  return { ...lastResult, attempts: maxAttempts, blocked: true };
}

async function loadCreativeCenterCookies(context) {
  try {
    const raw = await fs.readFile(CC_COOKIE_FILE, "utf8");
    const cookies = JSON.parse(raw);
    if (Array.isArray(cookies) && cookies.length > 0) {
      await context.addCookies(cookies);
      return true;
    }
  } catch {
    // Tidak ada file cookie — itu normal (opsional), lanjut tanpa login.
  }
  return false;
}

async function main() {
  console.log("Membuka browser (headed — TikTok sering minta verifikasi kalau headless)...");
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "id-ID",
  });

  const results = { timestamp: new Date().toISOString(), keywords: [], creativeCenter: null };

  try {
    const hasCookie = await loadCreativeCenterCookies(context);
    console.log(
      hasCookie
        ? "Mengambil Creative Center Trends (cookie login ditemukan)..."
        : `Mengambil Creative Center Trends (best-effort, tanpa cookie — taruh cookie di ${path.basename(CC_COOKIE_FILE)} kalau ingin data ini)...`
    );
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(30000);
    const cc = await getRenderedText(page, CREATIVE_CENTER_URL, 8000);
    const requiresLogin = /log in|sign up/i.test(cc.text) && !/#/.test(cc.text);
    results.creativeCenter = { ...cc, requiresLogin, usedCookie: hasCookie };
    if (requiresLogin) {
      console.log("  → Creative Center Trends butuh login TikTok Business — hasil cuma landing page, bukan data trend.");
    }
    await page.close();

    for (const keyword of KEYWORDS) {
      console.log(`Mencari: "${keyword}"...`);
      try {
        const r = await searchKeywordWithRetry(context, keyword);
        if (r.blocked) {
          console.log(`  → "${keyword}" tetap gagal setelah ${r.attempts} percobaan — dilewati.`);
        } else {
          const staleCount = r.videos.filter((v) => v.stale).length;
          console.log(`  → ${r.videos.length} video terekstrak${staleCount > 0 ? ` (${staleCount} ditandai video lama)` : ""}.`);
        }
        results.keywords.push(r);
      } catch (err) {
        results.keywords.push({ keyword, error: err.message });
      }
      // Jeda acak antar kata kunci supaya polanya tidak seperti bot yang menembak beruntun teratur.
      await new Promise((r) => setTimeout(r, randomDelay(4000, 8000)));
    }
  } finally {
    await browser.close();
  }

  await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await fs.writeFile(OUTPUT_FILE, JSON.stringify(results, null, 2));
  console.log(`\nSelesai. Hasil mentah disimpan ke ${OUTPUT_FILE}`);
}

main().catch((err) => {
  console.error("Gagal:", err.message);
  process.exit(1);
});
