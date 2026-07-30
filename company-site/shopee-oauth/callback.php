<?php
// Redirect URL untuk otorisasi toko Shopee Open Platform — didaftarkan sebagai
// "Redirect URL" saat membuat App di open.shopee.com/apps.
//
// Alur: Anda arahkan pemilik toko ke auth_url() di bawah -> Shopee minta approve
// -> redirect ke sini dengan ?code=...&shop_id=... -> ditukar ke access_token.
//
// Sesuai pola project ini untuk semua kredensial: token disimpan HANYA di file
// lokal di server ini, tidak pernah dikirim ke layanan pihak ketiga.

$config = require __DIR__ . '/config.php';
$partnerId = $config['partner_id'];
$partnerKey = $config['partner_key'];

$code = $_GET['code'] ?? null;
$shopId = $_GET['shop_id'] ?? null;

header('Content-Type: text/plain; charset=utf-8');

if (!$code || !$shopId) {
    http_response_code(400);
    echo "Gagal: Shopee tidak mengirim code/shop_id di redirect ini. Coba ulangi proses otorisasi dari open.shopee.com.";
    exit;
}

if (!$partnerId || !$partnerKey) {
    http_response_code(500);
    echo "code diterima, tapi partner_id/partner_key belum diisi di config.php. " .
         "Isi dulu dengan Partner ID & Partner Key dari open.shopee.com/apps (setelah app disetujui Shopee), " .
         "lalu ulangi proses otorisasi dari awal (code kadaluarsa kalau menunggu terlalu lama).";
    exit;
}

$path = '/api/v2/auth/token/get';
$timestamp = time();
$baseString = $partnerId . $path . $timestamp;
$sign = hash_hmac('sha256', $baseString, $partnerKey);

$url = "https://partner.shopeemobile.com{$path}?partner_id={$partnerId}&timestamp={$timestamp}&sign={$sign}";
$body = json_encode([
    'code' => $code,
    'shop_id' => (int) $shopId,
    'partner_id' => (int) $partnerId,
]);

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => $body,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_TIMEOUT => 20,
]);
$response = curl_exec($ch);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    http_response_code(500);
    echo "Error saat menghubungi Shopee: {$curlError}";
    exit;
}

$data = json_decode($response, true);

if (!$data || isset($data['error']) && $data['error'] !== '') {
    http_response_code(502);
    echo "Gagal menukar code jadi access_token: " . ($data['message'] ?? $response);
    exit;
}

$data['saved_at'] = date('c');
$tokenFile = __DIR__ . '/token_' . $shopId . '.json';
file_put_contents($tokenFile, json_encode($data, JSON_PRETTY_PRINT));

echo "Otorisasi Shopee berhasil untuk shop_id {$shopId}. Access token disimpan. Anda boleh menutup tab ini.";
