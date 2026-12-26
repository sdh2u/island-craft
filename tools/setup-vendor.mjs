import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcBuildDir = path.join(rootDir, 'node_modules', 'three', 'build');
const outDir = path.join(rootDir, 'vendor', 'three');

if (!fs.existsSync(srcBuildDir)) {
  console.error('Error: node_modules/three/build not found. Run "npm install --save-dev three" first.');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

// Three.js 0.18x ships three.module.js + three.core.js; older versions use *.min.js.
const candidates = fs.existsSync(path.join(srcBuildDir, 'three.module.min.js'))
  ? ['three.module.min.js', 'three.core.min.js']
  : ['three.module.js', 'three.core.js'];

const copied = [];
for (const name of candidates) {
  const src = path.join(srcBuildDir, name);
  if (!fs.existsSync(src)) {
    if (name.startsWith('three.module.')) {
      console.error(`Error: required module file missing: ${src}`);
      process.exit(1);
    }
    continue;
  }
  const dest = path.join(outDir, name);
  fs.copyFileSync(src, dest);
  const stat = fs.statSync(dest);
  if (stat.size <= 0) {
    console.error(`Error: copied file is empty: ${dest}`);
    process.exit(1);
  }
  copied.push({ name, size: stat.size });
}

const mainName = candidates[0];
const moduleContent = fs.readFileSync(path.join(outDir, mainName), 'utf8');
if (moduleContent.includes('./three.core.js') && !copied.some((f) => f.name === 'three.core.js')) {
  console.error('Error: three.module.js imports ./three.core.js, which was not copied.');
  process.exit(1);
}
if (moduleContent.includes('./three.core.min.js') && !copied.some((f) => f.name === 'three.core.min.js')) {
  console.error('Error: three.module.min.js imports ./three.core.min.js, which was not copied.');
  process.exit(1);
}

const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'node_modules', 'three', 'package.json'), 'utf8'));
fs.writeFileSync(
  path.join(outDir, 'VERSION.txt'),
  `three@${pkgJson.version}\nentry=${mainName}\n`,
  'utf8'
);

console.log(`Vendored three@${pkgJson.version} into vendor/three/:`);
for (const file of copied) {
  console.log(`  - ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
}
