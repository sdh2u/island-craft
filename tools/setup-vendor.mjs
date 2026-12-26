import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const threeRoot = path.join(rootDir, 'node_modules', 'three');
const outDir = path.join(rootDir, 'vendor', 'three');

if (!fs.existsSync(threeRoot)) {
  console.error('Error: node_modules/three not found. Run "npm install --save-dev three" first.');
  process.exit(1);
}

const copies = [
  { src: 'build/three.module.js', dst: 'three.module.js', required: true },
  { src: 'build/three.core.js', dst: 'three.core.js', required: true },
  { src: 'examples/jsm/loaders/GLTFLoader.js', dst: 'addons/loaders/GLTFLoader.js', required: true },
  { src: 'examples/jsm/utils/BufferGeometryUtils.js', dst: 'addons/utils/BufferGeometryUtils.js', required: true },
  { src: 'examples/jsm/utils/SkeletonUtils.js', dst: 'addons/utils/SkeletonUtils.js', required: true }
];

const results = [];
for (const entry of copies) {
  const srcPath = path.join(threeRoot, entry.src);
  if (!fs.existsSync(srcPath)) {
    if (entry.required) {
      console.error(`Error: required file missing: ${srcPath}`);
      process.exit(1);
    }
    continue;
  }
  const dstPath = path.join(outDir, entry.dst);
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  fs.copyFileSync(srcPath, dstPath);
  const stat = fs.statSync(dstPath);
  if (stat.size <= 0) {
    console.error(`Error: copied file is empty: ${dstPath}`);
    process.exit(1);
  }
  results.push({ dst: entry.dst, size: stat.size });
}

const pkgJson = JSON.parse(fs.readFileSync(path.join(threeRoot, 'package.json'), 'utf8'));
fs.writeFileSync(
  path.join(outDir, 'VERSION.txt'),
  `three@${pkgJson.version}\nentry=three.module.js\naddons=GLTFLoader,BufferGeometryUtils,SkeletonUtils\n`,
  'utf8'
);

console.log(`Vendored three@${pkgJson.version} + GLTF addons into vendor/three/:`);
for (const r of results) {
  console.log(`  - ${r.dst} (${(r.size / 1024).toFixed(1)} KB)`);
}
