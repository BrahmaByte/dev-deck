import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const vsixName = process.argv[2] ?? `${pkg.name}-${pkg.version}.vsix`;
const vsixPath = path.resolve(vsixName);

if (!fs.existsSync(vsixPath)) {
  console.error(`Expected VSIX not found: ${vsixName}`);
  process.exit(1);
}

const stat = fs.statSync(vsixPath);
const maxBytes = 2 * 1024 * 1024;
if (stat.size > maxBytes) {
  console.error(`VSIX exceeds 2 MB limit: ${(stat.size / 1024 / 1024).toFixed(2)} MB`);
  process.exit(1);
}

// List zip entries using python3 zipfile (cross-platform)
const entriesRaw = execFileSync(
  'python3',
  [
    '-c',
    'import sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); print("\\n".join(z.namelist()))',
    vsixPath,
  ],
  { encoding: 'utf8' }
);
const entries = new Set(entriesRaw.trim().split(/\r?\n/));

const required = [
  'extension/package.json',
  'extension/dist/extension.js',
  'extension/dist/webview.js',
  'extension/dist/styles.css',
  'extension/dist/icons.svg',
];
for (const req of required) {
  if (!entries.has(req)) {
    console.error(`Missing required file in VSIX: ${req}`);
    process.exit(1);
  }
}

for (const entry of entries) {
  if (entry.startsWith('extension/src/') || entry.startsWith('extension/tests/')) {
    console.error(`Unexpected source/test file in VSIX: ${entry}`);
    process.exit(1);
  }
}

console.log(
  `VSIX verified: ${vsixName} (${(stat.size / 1024).toFixed(1)} KB, ${entries.size} files)`
);
