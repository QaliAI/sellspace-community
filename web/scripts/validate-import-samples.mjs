/* global console, process */
import fs from 'fs'
import path from 'path'

function detectPlatform(headers) {
  const h = headers.toLowerCase();
  if (h.includes('pulse id') || h.includes('item name')) return 'Monday.com';
  if (h.includes('company name') || h.includes('deal name')) return 'HubSpot';
  if (h.includes('organization name') || h.includes('desired unit')) return 'Pipedrive';
  return 'Generic CSV';
}

const files = [
  { name: 'monday-sample.csv', platform: 'Monday.com' },
  { name: 'hubspot-sample.csv', platform: 'HubSpot' },
  { name: 'pipedrive-sample.csv', platform: 'Pipedrive' },
  { name: 'generic-leads-sample.csv', platform: 'Generic CSV' }
];

console.log("⚡ Starting Migration Import Validation Checks...");
let failCount = 0;

files.forEach(f => {
  // Resolve relative to process.cwd() which is web/
  const filePath = path.resolve(process.cwd(), '../docs/sample-imports', f.name);
  if (!fs.existsSync(filePath)) {
    console.error(`❌ File not found: ${filePath}`);
    failCount++;
    return;
  }
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const firstLine = content.split('\n')[0] || '';
  const detected = detectPlatform(firstLine);
  
  if (detected === f.platform) {
    console.log(`  ✅ Success: ${f.name} correctly detected as ${detected}`);
  } else {
    console.error(`  ❌ Error: ${f.name} detected as ${detected}, expected ${f.platform}`);
    failCount++;
  }
});

console.log("---------------------------------------------");
if (failCount > 0) {
  console.error("❌ Some validation checks failed!");
  process.exit(1);
} else {
  console.log("🎉 All migration import validation checks passed successfully!");
  process.exit(0);
}
