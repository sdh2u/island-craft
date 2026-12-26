import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MODEL_FILES, CUBEMAP_FACES } from '../src/render/worldBuilder.js';

function parseGlbJson(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'glTF');
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a); // "JSON"
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

test('all 12 Blender-exported GLB assets exist and have valid glTF binary headers', () => {
  assert.equal(MODEL_FILES.length, 12);
  for (const name of MODEL_FILES) {
    const fp = path.join(process.cwd(), 'assets', 'models', name);
    assert.ok(fs.existsSync(fp), `Missing GLB: ${name}`);
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length > 1024, `GLB unexpectedly small (${buf.length}B): ${name}`);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `Invalid glTF magic header in ${name}`);
  }
});

test('broadleaf tree and bush GLBs contain solid core + outer leaf cards with exported custom normals', () => {
  for (const name of ['tree_broadleaf.glb', 'bush.glb']) {
    const buf = fs.readFileSync(path.join(process.cwd(), 'assets', 'models', name));
    const json = parseGlbJson(buf);
    const matNames = (json.materials || []).map((m) => m.name);
    assert.ok(matNames.some((n) => n.includes('FoliageCore')), `${name} missing FoliageCore material`);
    assert.ok(matNames.some((n) => n.includes('FoliageLeafCard')), `${name} missing FoliageLeafCard material`);
    for (const mesh of json.meshes || []) {
      for (const prim of mesh.primitives || []) {
        assert.ok(Number.isInteger(prim.attributes.NORMAL), `${name} mesh ${mesh.name} missing NORMAL attribute`);
      }
    }
  }
});

test('all 6 offline-baked 4-band cumulonimbus Cubemap PNGs exist and are 1024x1024 RGBA', () => {
  assert.equal(CUBEMAP_FACES.length, 6);
  for (const face of CUBEMAP_FACES) {
    const fp = path.join(process.cwd(), 'assets', 'sky', face);
    assert.ok(fs.existsSync(fp), `Missing cubemap face: ${face}`);
    const buf = fs.readFileSync(fp);
    // PNG magic signature + IHDR width/height/colorType (RGBA = 6)
    assert.equal(buf.toString('hex', 0, 8), '89504e470d0a1a0a', `Invalid PNG signature in ${face}`);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const colorType = buf.readUInt8(25);
    assert.equal(width, 1024, `${face} width expected 1024, got ${width}`);
    assert.equal(height, 1024, `${face} height expected 1024, got ${height}`);
    assert.equal(colorType, 6, `${face} expected RGBA PNG (colorType 6), got ${colorType}`);
  }
});

test('offline vendored Three.js and GLTFLoader dependencies exist', () => {
  const required = [
    'vendor/three/three.module.js',
    'vendor/three/three.core.js',
    'vendor/three/addons/loaders/GLTFLoader.js',
    'vendor/three/addons/utils/BufferGeometryUtils.js',
    'vendor/three/addons/utils/SkeletonUtils.js'
  ];
  for (const rel of required) {
    const fp = path.join(process.cwd(), rel);
    assert.ok(fs.existsSync(fp), `Missing vendored file: ${rel}`);
    assert.ok(fs.statSync(fp).size > 2000, `Vendored file empty/too small: ${rel}`);
  }
});
