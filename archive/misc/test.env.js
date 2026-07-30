require('dotenv').config({path: '.env.local'})
console.log('✅ Environment variables loaded:');
console.log('Shopee Email:', process.env.SHOPEE_EMAIL);
console.log('TikTok Email:', process.env.TIKTOK_EMAIL);
console.log('Database Host:', process.env.DB_HOST);
console.log('Node Environment:', process.env.NODE_ENV);

if (!process.env.SHOPEE_EMAIL) {
  console.error('❌ Missing SHOPEE_EMAIL in .env.local');
  process.exit(1);
}

if (!process.env.TIKTOK_EMAIL) {
  console.error('❌ Missing TIKTOK_EMAIL in .env.local');
  process.exit(1);
}

console.log('\n✅ All required environment variables are set!');