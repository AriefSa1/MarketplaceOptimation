// File: lib/cookie-utils.js
// Normalisasi cookie hasil export ekstensi browser (Cookie-Editor, EditThisCookie, dll)
// ke format yang diterima Puppeteer/Playwright.

function normalizeSameSite(value) {
  if (!value) return undefined;
  const v = String(value).toLowerCase();
  if (v === 'no_restriction' || v === 'none') return 'None';
  if (v === 'lax') return 'Lax';
  if (v === 'strict') return 'Strict';
  return undefined; // 'unspecified' or unknown -> omit field
}

function normalizeCookies(rawCookies) {
  return rawCookies.map((c) => {
    const cookie = {
      name: c.name,
      value: c.value,
      domain: c.domain,
      path: c.path || '/',
      httpOnly: !!c.httpOnly,
      secure: !!c.secure
    };

    const sameSite = normalizeSameSite(c.sameSite);
    if (sameSite) cookie.sameSite = sameSite;

    const expires = c.expirationDate || c.expires;
    if (expires && !c.session) cookie.expires = Math.floor(expires);

    return cookie;
  });
}

module.exports = { normalizeCookies };
