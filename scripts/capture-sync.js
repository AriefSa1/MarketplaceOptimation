const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const result = execSync('node scripts/daily-sync.js 2>/dev/null', { timeout: 300, encoding: 'utf8' });
const lines = result.trim().split('\n');

// Find the start of the JSON array (the final JSON output from console.log)
let jsonStart = -1;
for (let i = lines.length - 1; i >= 0; i--) {
  const line = lines[i].trim();
  if (line.startsWith('[')) { jsonStart = i; break; }
  if (line === '='.repeat(70) && i > 0) {
    for (let j = i - 1; j >= 0; j--) {
      if (lines[j].trim().startsWith('[')) { jsonStart = j; break; }
    }
    break;
  }
}

if (jsonStart === -1) {
  console.error('Could not find JSON output');
  process.exit(1);
}

const jsonStr = lines.slice(jsonStart).join('\n');
const results = JSON.parse(jsonStr);
const outPath = path.join(__dirname, '../data/daily-sync-output.json');
fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
console.log('Saved', results.length, 'records to', outPath);
console.log('Shops:', results.map(r => r.shop + ' (' + r.platform + ')').join(', '));
