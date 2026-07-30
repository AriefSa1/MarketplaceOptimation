// File: lib/tiktok-cookie-automation.js
// Menggunakan cookie session yang diexport manual dari browser (bukan login otomatis).
const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');
const { normalizeCookies } = require('./cookie-utils');

class TikTokCookieAutomation {
  constructor(cookieFilePath, dashboardUrl, options = {}) {
    this.cookieFilePath = path.resolve(cookieFilePath);
    this.dashboardUrl = dashboardUrl;
    this.headless = options.headless !== false;
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async startBrowser() {
    console.log(`Starting browser (headless: ${this.headless})...`);
    this.browser = await chromium.launch({ headless: this.headless });
    this.context = await this.browser.newContext({
      viewport: { width: 1366, height: 768 }
    });
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(30000);
    this.page.setDefaultNavigationTimeout(30000);
  }

  async closeBrowser() {
    if (this.page) await this.page.close();
    if (this.context) await this.context.close();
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
    await this.context.addCookies(cookies);
    console.log(`Loaded ${cookies.length} cookies from ${this.cookieFilePath}`);
  }

  async openDashboard() {
    await this.loadCookies();
    await this.page.goto(this.dashboardUrl, { waitUntil: 'domcontentloaded' });

    const currentUrl = this.page.url();
    if (currentUrl.includes('/login') || currentUrl.includes('/account/login')) {
      throw new Error(
        'Cookie sudah tidak valid (redirect ke halaman login). ' +
        'Login manual lagi di browser dan export ulang cookie-nya.'
      );
    }

    console.log('Dashboard loaded, session is valid.');
    return currentUrl;
  }

  async getDashboardInfo() {
    return {
      timestamp: new Date().toISOString(),
      currentPage: this.page.url(),
      pageTitle: await this.page.title()
    };
  }

  // Dashboard performa toko (Data Compass) memakai signed request (X-Bogus/X-Gnarly)
  // yang dibuat oleh JS TikTok sendiri per-request, jadi tidak bisa diputar ulang lewat
  // fetch manual. Sebagai gantinya kita baca teks yang sudah dirender di halaman,
  // sama seperti manusia yang buka dashboard dan membaca angkanya langsung.
  async getRenderedPageText(url, waitMs = 6000) {
    await this.loadCookies();
    await this.page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await this.page.waitForTimeout(waitMs);

    const currentUrl = this.page.url();
    if (currentUrl.includes('/login') || currentUrl.includes('/account/login')) {
      throw new Error(
        'Cookie sudah tidak valid (redirect ke halaman login). ' +
        'Login manual lagi di browser dan export ulang cookie-nya.'
      );
    }

    const text = await this.page.evaluate(() => document.body.innerText);
    return { currentUrl, text };
  }

  async saveCookies() {
    const cookies = await this.context.cookies();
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
    await this.page.goto(loginUrl || this.dashboardUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
    console.log('\nSilakan login manual di jendela browser yang terbuka...');
    console.log(`Menunggu sampai berhasil login (timeout ${timeoutMs / 1000}s)...`);

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const currentUrl = this.page.url();
      const stillOnLogin = currentUrl.includes('/login') || currentUrl.includes('/account/login');
      if (!stillOnLogin) {
        console.log('Login terdeteksi berhasil. Menyimpan cookie...');
        await this.saveCookies();
        return true;
      }
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
    throw new Error(`Timeout menunggu login manual (${timeoutMs / 1000}s). Coba lagi.`);
  }

  // Daftar campaign iklan (endpoint ini tidak memakai signing, jadi bisa fetch langsung)
  async getAdsCampaignList({ oecSellerId, aadvid }) {
    const url =
      `https://seller-id.tokopedia.com/oec_ads/shopping/v1/oec/stat/post_campaign_list` +
      `?locale=id&language=id&oec_seller_id=${oecSellerId}&aadvid=${aadvid}`;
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

  // Cari oec_seller_id & aadvid dari request yang lewat saat membuka halaman ads dashboard
  async discoverAdsIds(adsDashboardUrl) {
    const requests = await this.discoverJsonEndpoints(adsDashboardUrl, 6000);
    for (const r of requests) {
      const match = r.url.match(/oec_seller_id=(\d+).*?aadvid=(\d+)|aadvid=(\d+).*?oec_seller_id=(\d+)/);
      if (match) {
        const oecSellerId = match[1] || match[4];
        const aadvid = match[2] || match[3];
        if (oecSellerId && aadvid) return { oecSellerId, aadvid };
      }
    }
    return null;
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
    await this.page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    this.page.off('response', onResponse);

    return captured;
  }

  async test() {
    try {
      await this.startBrowser();
      await this.openDashboard();
      const info = await this.getDashboardInfo();
      console.log('Dashboard info:', info);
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

module.exports = TikTokCookieAutomation;
