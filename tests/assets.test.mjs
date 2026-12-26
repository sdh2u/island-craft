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

function getNodeWorldYBounds(json) {
  const parentOf = new Map();
  (json.nodes || []).forEach((n, idx) => {
    for (const ch of n.children || []) parentOf.set(ch, idx);
  });
  function worldTy(idx) {
    let y = 0;
    let cur = idx;
    while (cur !== undefined) {
      const t = json.nodes[cur]?.translation;
      if (t) y += t[1];
      cur = parentOf.get(cur);
    }
    return y;
  }
  const res = {};
  (json.nodes || []).forEach((n, idx) => {
    if (n.mesh === undefined) return;
    const prim = json.meshes[n.mesh].primitives[0];
    const posAcc = json.accessors[prim.attributes.POSITION];
    const ty = worldTy(idx);
    res[n.name] = { minY: posAcc.min[1] + ty, maxY: posAcc.max[1] + ty, ty };
  });
  return res;
}

test('all 12 active Blender GLB assets exist and have valid glTF binary headers', () => {
  assert.equal(MODEL_FILES.length, 12);
  for (const name of MODEL_FILES) {
    const fp = path.join(process.cwd(), 'assets', 'models', name);
    assert.ok(fs.existsSync(fp), `Missing GLB: ${name}`);
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length > 1024, `GLB unexpectedly small (${buf.length}B): ${name}`);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `Invalid glTF magic header in ${name}`);
  }
});

test('broadleaf tree, pine tree, and windmill GLBs have grounded origins with zero detached canopies or rotors', () => {
  const broadJson = parseGlbJson(fs.readFileSync(path.join(process.cwd(), 'assets', 'models', 'tree_broadleaf.glb')));
  const broadB = getNodeWorldYBounds(broadJson);
  assert.ok(Math.abs(broadB.SM_TreeBroadleaf.minY) < 0.05, `trunk base not grounded: ${broadB.SM_TreeBroadleaf.minY}`);
  assert.ok(
    broadB.SM_TreeBroadleaf_Core.minY < broadB.SM_TreeBroadleaf.maxY - 0.8,
    `broadleaf canopy detached from trunk`
  );
  assert.ok(
    broadB.SM_TreeBroadleaf_LeafCards.minY < broadB.SM_TreeBroadleaf.maxY - 0.8,
    `broadleaf leaf cards detached from trunk`
  );

  const pineJson = parseGlbJson(fs.readFileSync(path.join(process.cwd(), 'assets', 'models', 'tree_pine.glb')));
  const pineB = getNodeWorldYBounds(pineJson);
  assert.ok(Math.abs(pineB.SM_TreePine.minY) < 0.05, `pine trunk not grounded: ${pineB.SM_TreePine.minY}`);
  assert.ok(
    pineB.SM_TreePine_Canopy.minY < pineB.SM_TreePine.maxY - 0.6,
    `pine canopy detached from trunk`
  );

  const wmJson = parseGlbJson(fs.readFileSync(path.join(process.cwd(), 'assets', 'models', 'windmill.glb')));
  const wmB = getNodeWorldYBounds(wmJson);
  assert.ok(Math.abs(wmB.SM_Windmill.minY) < 0.05, `windmill tower not grounded: ${wmB.SM_Windmill.minY}`);
  assert.ok(
    Math.abs(wmB.WindmillBlades.ty - 10.6) < 0.25,
    `windmill blades hub detached from shaft top: ty=${wmB.WindmillBlades.ty}`
  );
});

test('broadleaf tree, pine tree, and bush GLBs contain solid core + outer leaf cards with exported custom normals', () => {
  for (const name of ['tree_broadleaf.glb', 'tree_pine.glb', 'bush.glb']) {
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
