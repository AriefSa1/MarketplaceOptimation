<?php
// Halaman kecil untuk memulai alur otorisasi toko Shopee — buka ini di browser
// (pemilik toko harus sedang login ke akun Shopee seller-nya), klik link-nya,
// approve di Shopee, lalu otomatis di-redirect balik ke callback.php.

$config = require __DIR__ . '/config.php';
$partnerId = $config['partner_id'];
$partnerKey = $config['partner_key'];

if (!$partnerId || !$partnerKey) {
    header('Content-Type: text/plain; charset=utf-8');
    echo "partner_id/partner_key belum diisi di config.php — isi dulu setelah app disetujui Shopee.";
    exit;
}

$path = '/api/v2/shop/auth_partner';
$timestamp = time();
$baseString = $partnerId . $path . $timestamp;
$sign = hash_hmac('sha256', $baseString, $partnerKey);

$redirectUri = 'https://' . $_SERVER['HTTP_HOST'] . '/shopee-oauth/callback.php';
$authUrl = "https://partner.shopeemobile.com{$path}?partner_id={$partnerId}&redirect=" . urlencode($redirectUri) . "&timestamp={$timestamp}&sign={$sign}";
?>
<!doctype html>
<html lang="id">
<head><meta charset="UTF-8"><title>Otorisasi Toko Shopee</title></head>
<body style="font-family: sans-serif; max-width: 560px; margin: 60px auto; line-height: 1.6;">
  <h2>Otorisasi Toko Shopee — PDC Media Group</h2>
  <p>Pastikan Anda sudah login ke akun Shopee seller toko yang mau diotorisasi, lalu klik tombol di bawah.</p>
  <a href="<?= htmlspecialchars($authUrl) ?>" style="display:inline-block;padding:12px 24px;background:#7a2e3a;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold;">
    Otorisasi Toko Shopee
  </a>
</body>
</html>
