// File: lib/shopee-cookie-automation.js
// Menggunakan cookie session yang diexport manual dari browser (bukan login otomatis).
const puppeteer = require('puppeteer');
const fs = require('fs').promises;
const path = require('path');
const { normalizeCookies } = require('./cookie-utils');

class ShopeeCookieAutomation {
  constructor(cookieFilePath, dashboardUrl, options = {}) {
    this.cookieFilePath = path.resolve(cookieFilePath);
    this.dashboardUrl = dashboardUrl;
    this.headless = options.headless !== false;
    this.browser = null;
    this.page = null;
  }

  async startBrowser() {
    console.log(`Starting browser (headless: ${this.headless})...`);
    this.browser = await puppeteer.launch({
      headless: this.headless,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    this.page = await this.browser.newPage();
    await this.page.setViewport({ width: 1366, height: 768 });
    this.page.setDefaultTimeout(30000);
    this.page.setDefaultNavigationTimeout(30000);
  }

  async closeBrowser() {
    if (this.browser) {
      await this.browser.close();
      console.log('Browser closed');
    }
  }

  async loadCookies() {
    let raw;
    try {
      raw = await fs.readFile(this.cookieFilePath, 'utf8');
    } catch (error) {
      throw new Error(
        `Cookie file not found at ${this.cookieFilePath}. ` +
        `Login manual di browser biasa lalu export cookie ke file ini terlebih dulu.`
      );
    }
    const rawCookies = JSON.parse(raw);
    if (!Array.isArray(rawCookies) || rawCookies.length === 0) {
      throw new Error('Cookie file kosong atau formatnya tidak valid.');
    }
    const cookies = normalizeCookies(rawCookies);
    await this.page.setCookie(...cookies);
    console.log(`Loaded ${cookies.length} cookies from ${this.cookieFilePath}`);
  }

  async openDashboard() {
    await this.loadCookies();
    await this.page.goto(this.dashboardUrl, { waitUntil: 'networkidle2' });

    const currentUrl = this.page.url();
    if (currentUrl.includes('/auth/login') || currentUrl.includes('/login')) {
      throw new Error(
        'Cookie sudah tidak valid (redirect ke halaman login). ' +
        'Login manual lagi di browser dan export ulang cookie-nya.'
      );
    }

    console.log('Dashboard loaded, session is valid.');
    return currentUrl;
  }

  async getShopInfo() {
    const info = await this.page.evaluate(() => ({
      timestamp: new Date().toISOString(),
      currentPage: window.location.href,
      pageTitle: document.title
    }));
    return info;
  }

  async getUserInfo() {
    const url = 'https://chatbot.seller.shopee.co.id/chat/v2/get_user_info';
    const result = await this.page.evaluate(async (endpoint) => {
      const res = await fetch(endpoint, {
        method: 'GET',
        credentials: 'include'
      });
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch (e) {
        body = text;
      }
      return { status: res.status, ok: res.ok, body };
    }, url);
    return result;
  }

  async fetchJson(url) {
    const result = await this.page.evaluate(async (endpoint) => {
      const res = await fetch(endpoint, { method: 'GET', credentials: 'include' });
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch (e) {
        body = text;
      }
      return { status: res.status, ok: res.ok, body };
    }, url);
    return result;
  }

  // Alias period mydata/*: "today" -> real_time, "week" -> past7days,
  // "month" -> past30days. Berbeda dari homepage/query (endpoint iklan),
  // start_time/end_time di sini TIDAK berpengaruh sama sekali — cuma period
  // yang menentukan rentangnya (server hitung sendiri window-nya).
  _mydataPeriod(range) {
    const map = { today: 'real_time', week: 'past7days', month: 'past30days' };
    const period = map[range];
    if (!period) throw new Error(`range tidak dikenal: "${range}". Pakai "today", "week", atau "month".`);
    return period;
  }

  // Performa toko: visitor, conversion, GMV (placed/confirmed/paid).
  // range: "today" (default), "week" (7 hari terakhir), "month" (30 hari terakhir).
  async getShopPerformance(range = 'today') {
    const period = this._mydataPeriod(range);
    const now = Math.floor(Date.now() / 1000);
    const startOfDay = now - (now % 86400);
    const url = `https://seller.shopee.co.id/api/mydata/v2/product/overview/?start_time=${startOfDay}&end_time=${now}&period=${period}`;
    return this.fetchJson(url);
  }

  // Performa per-produk (confirmed sales, dsb).
  // range: "today" (default), "week" (7 hari terakhir), "month" (30 hari terakhir).
  // Catatan: Shopee membatasi page_size maks 50 meski diminta lebih besar (diam-diam
  // di-clamp, bukan error) — pakai getAllProductPerformance() kalau butuh semua produk.
  async getProductPerformance({ pageSize = 20, pageNum = 1, range = 'today' } = {}) {
    const period = this._mydataPeriod(range);
    const now = Math.floor(Date.now() / 1000);
    const startOfDay = now - (now % 86400);
    const url =
      `https://seller.shopee.co.id/api/mydata/v4/product/performance/` +
      `?start_time=${startOfDay}&end_time=${now}&period=${period}&keyword=` +
      `&category_type=shopee&category_id=-1&page_size=${pageSize}&page_num=${pageNum}` +
      `&order_type=confirmed&order_by=confirmed_sales.desc`;
    return this.fetchJson(url);
  }

  // Ambil SEMUA produk toko (bukan cuma top-20/50), dengan auto-pagination.
  // maxPages membatasi jumlah request (default 10 halaman x 50 = maks 500 produk)
  // supaya toko dengan katalog sangat besar tidak bikin sync jadi lama tak terkendali.
  async getAllProductPerformance(range = 'today', { maxPages = 10 } = {}) {
    const pageSize = 50;
    const first = await this.getProductPerformance({ pageSize, pageNum: 1, range });
    if (first.body?.code !== 0 || !first.body.result) {
      return first;
    }

    const total = first.body.result.total || 0;
    const items = [...first.body.result.items];
    const totalPages = Math.min(Math.ceil(total / pageSize), maxPages);

    for (let pageNum = 2; pageNum <= totalPages; pageNum++) {
      const page = await this.getProductPerformance({ pageSize, pageNum, range });
      if (page.body?.code !== 0 || !page.body.result?.items?.length) break;
      items.push(...page.body.result.items);
    }

    return {
      status: first.status,
      ok: first.ok,
      body: { code: 0, msg: 'ok', result: { total, items, fetchedPages: totalPages } }
    };
  }

  // Ringkasan iklan (PAS = Product Ads System): saldo & pengeluaran hari ini.
  // Endpoint report/campaign per-produk yang lebih detail butuh campaign_id yang
  // di-set lewat interaksi UI (dropdown campaign) dan tidak tersedia sebagai
  // parameter statis, jadi kita pakai wallet/get yang sudah memuat ads_expense_today.
  async getAdsSummary() {
    const wallet = await this.fetchJson('https://seller.shopee.co.id/api/pas/v1/wallet/get/');
    return this._convertAdsCurrency(wallet.body);
  }

  // Nilai currency dari Shopee PAS dalam satuan 1/100.000 Rupiah (dikonfirmasi
  // dengan mencocokkan saldo asli di dashboard: 4.076.916.621 / 100000 ≈ Rp40.769,
  // sesuai saldo aktual ~Rp40.813 pada waktu yang berdekatan).
  _convertAdsCurrency(node) {
    const CURRENCY_KEYS = new Set([
      'total', 'top_up', 'free', 'overdue', 'available', 'frozen',
      'universal', 'product__roi_two', 'live_stream', 'search_brand',
      'general', 'one_to_one', 'product_ads', 'product_ads_auto_bidding',
      'product_ads_manual_bidding', 'live_ads', 'shop_ads',
      'search_brand_ads', 'video_ads'
    ]);

    const walk = (obj) => {
      if (Array.isArray(obj)) return obj.map(walk);
      if (obj && typeof obj === 'object') {
        const out = {};
        for (const [key, value] of Object.entries(obj)) {
          if (typeof value === 'number' && CURRENCY_KEYS.has(key)) {
            out[key] = Math.round((value / 100000) * 100) / 100;
          } else {
            out[key] = walk(value);
          }
        }
        return out;
      }
      return obj;
    };

    return walk(node);
  }

  // Performa iklan per-produk (product ads / ROI dua) hari ini. Dulu dicoba lewat
  // product/get_setup_status untuk cari campaign_id, tapi itu hanya mengecek
  // program-level (auto/manual/gms/mpd), bukan campaign per-produk yang sebenarnya
  // aktif — jadi selalu bilang "tidak ada campaign" walau sebenarnya ada. Query
  // homepage/query dengan filter_list campaign_type=product_homepage_v3 & state=
  // ongoing adalah cara yang benar untuk melihat campaign iklan per-produk.
  // range: "today" (default), "week" (7 hari termasuk hari ini), "month" (30 hari).
  async getAdsItemPerformance(range = 'today') {
    const { startTime, endTime, period } = this._adsRange(range);
    const url = 'https://seller.shopee.co.id/api/pas/v1/homepage/query/';
    const result = await this.postJson(url, {
      start_time: startTime,
      end_time: endTime,
      period,
      filter_list: [
        { campaign_type: 'product_homepage_v3', state: 'ongoing', search_term: '', is_valid_rebate_only: false }
      ],
      offset: 0,
      limit: 20,
      use_paid_gmv: false
    });

    const entries = result.body?.data?.entry_list || [];
    if (entries.length === 0) {
      return { hasActiveCampaign: false, message: 'Tidak ada campaign iklan per-produk yang sedang aktif saat ini.' };
    }

    return {
      hasActiveCampaign: true,
      total: result.body.data.total,
      items: entries.map((e) => ({
        title: e.title,
        itemId: e.manual_product_ads?.item_id ?? null,
        campaignId: e.campaign?.campaign_id ?? null,
        state: e.state,
        dailyBudget: e.campaign?.daily_budget != null ? Math.round((e.campaign.daily_budget / 100000) * 100) / 100 : null,
        report: e.report
      }))
    };
  }

  async postJson(url, body) {
    const result = await this.page.evaluate(async (endpoint, payload) => {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        parsed = text;
      }
      return { status: res.status, ok: res.ok, body: parsed };
    }, url, body);
    return result;
  }

  // Jam 00:00:00 - 23:59:59 hari ini di waktu Jakarta (WIB, UTC+7). Endpoint
  // laporan iklan Shopee (homepage/query) menolak window selain batas hari penuh.
  _todayJakartaRange() {
    const JAKARTA_OFFSET = 7 * 3600;
    const now = Math.floor(Date.now() / 1000);
    const localNow = now + JAKARTA_OFFSET;
    const localMidnightToday = localNow - (localNow % 86400);
    const startTime = localMidnightToday - JAKARTA_OFFSET;
    const endTime = startTime + 86399;
    return { startTime, endTime };
  }

  // Rentang waktu untuk endpoint iklan (homepage/query). end_time selalu
  // 23:59:59 hari ini (waktu Jakarta); start_time mundur sesuai range. Ini
  // TERVERIFIKASI bekerja (angka cost/impression benar-benar berubah sesuai
  // range, bukan diam-diam diabaikan) — beda dari endpoint mydata/* (product
  // overview & performance) yang punya sistem period sendiri, lihat
  // _mydataPeriod() di atas (real_time / past7days / past30days).
  _adsRange(range = 'today') {
    const { startTime: todayStart, endTime } = this._todayJakartaRange();
    const daysBack = { today: 0, week: 6, month: 29 }[range];
    if (daysBack === undefined) {
      throw new Error(`range tidak dikenal: "${range}". Pakai "today", "week", atau "month".`);
    }
    const startTime = todayStart - daysBack * 86400;
    const period = range === 'today' ? 'today' : range;
    return { startTime, endTime, period };
  }

  // Laporan performa iklan per-campaign. campaignType salah satu dari:
  // cpc_homepage, search, search_product, search_shop, targeting, display.
  // range: "today" (default), "week" (7 hari termasuk hari ini), "month" (30 hari).
  async getAdsCampaignReport(campaignType = 'search', range = 'today') {
    const { startTime, endTime, period } = this._adsRange(range);
    const url = 'https://seller.shopee.co.id/api/pas/v1/homepage/query/';
    const result = await this.postJson(url, {
      start_time: startTime,
      end_time: endTime,
      period,
      offset: 0,
      limit: 20,
      filter: { campaign_type: campaignType }
    });
    return result.body;
  }

  async saveCookies() {
    const cookies = await this.page.cookies();
    await fs.mkdir(path.dirname(this.cookieFilePath), { recursive: true });
    await fs.writeFile(this.cookieFilePath, JSON.stringify(cookies, null, 2));
    console.log(`Saved ${cookies.length} cookies to ${this.cookieFilePath}`);
    return cookies.length;
  }

  // Buka browser (headed) ke halaman login dan TUNGGU pengguna login manual.
  // Tidak ada credential yang diisi oleh kode ini — murni polling URL sampai
  // terdeteksi sudah keluar dari halaman login, lalu cookie baru disimpan.
  async waitForManualLogin({ loginUrl, timeoutMs = 5 * 60 * 1000, pollMs = 2000 } = {}) {
    if (this.headless) {
      throw new Error('waitForManualLogin butuh browser headed (headless: false) supaya bisa dipakai login manual.');
    }
    await this.page.goto(loginUrl || this.dashboardUrl, { waitUntil: 'networkidle2' }).catch(() => {});
    console.log('\nSilakan login manual di jendela browser yang terbuka...');
    console.log(`Menunggu sampai berhasil login (timeout ${timeoutMs / 1000}s)...`);

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const currentUrl = this.page.url();
      const stillOnLogin = currentUrl.includes('/auth/login') || currentUrl.includes('/login');
      if (!stillOnLogin) {
        console.log('Login terdeteksi berhasil. Menyimpan cookie...');
        await this.saveCookies();
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
    throw new Error(`Timeout menunggu login manual (${timeoutMs / 1000}s). Coba lagi.`);
  }

  async discoverJsonEndpoints(url, waitMs = 8000) {
    await this.loadCookies();

    const captured = [];
    const onResponse = async (response) => {
      try {
        const contentType = response.headers()['content-type'] || '';
        if (!contentType.includes('application/json')) return;
        const reqUrl = response.url();
        if (reqUrl.includes('.js') || reqUrl.includes('.css')) return;
        const body = await response.json().catch(() => null);
        if (body === null) return;
        captured.push({ url: reqUrl, status: response.status(), body });
      } catch (e) {
        // ignore responses that can't be read (redirects, aborted, etc.)
      }
    };

    this.page.on('response', onResponse);
    await this.page.goto(url, { waitUntil: 'networkidle2' }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    this.page.off('response', onResponse);

    return captured;
  }

  async test() {
    try {
      await this.startBrowser();
      await this.openDashboard();
      const info = await this.getShopInfo();
      console.log('Shop info:', info);
      console.log('\nTEST PASSED - session cookie valid, dashboard accessible.');
      return true;
    } catch (error) {
      console.error('\nTEST FAILED:', error.message);
      return false;
    } finally {
      await this.closeBrowser();
    }
  }
}

module.exports = ShopeeCookieAutomation;
