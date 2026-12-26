import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function collectFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (entry.isFile() && (entry.name.endsWith('.js') || entry.name.endsWith('.mjs'))) {
      out.push(full);
    }
  }
  return out;
}

const files = [
  ...collectFiles(path.join(rootDir, 'src')),
  ...collectFiles(path.join(rootDir, 'tools')),
  ...collectFiles(path.join(rootDir, 'tests'))
];

let failed = false;
console.log(`Checking syntax for ${files.length} JS/MJS files...`);
for (const file of files) {
  const rel = path.relative(rootDir, file);
  const res = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (res.status !== 0) {
    console.error(`Syntax check failed: ${rel}`);
    failed = true;
  }
}
if (failed) {
  process.exit(1);
}
console.log('Syntax check passed.');

const testDir = path.join(rootDir, 'tests');
const testFiles = fs.existsSync(testDir)
  ? fs.readdirSync(testDir).filter((name) => name.endsWith('.test.mjs')).sort()
  : [];

if (testFiles.length === 0) {
  console.log('No test files found.');
  process.exit(0);
}

console.log(`Running ${testFiles.length} test suites...`);
const testRes = spawnSync(
  process.execPath,
  ['--test', ...testFiles.map((name) => path.join(testDir, name))],
  { cwd: rootDir, stdio: 'inherit' }
);

process.exit(testRes.status ?? 1);
