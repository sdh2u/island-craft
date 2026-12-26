import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRUSH_TEXTURE_SIZE,
  getToroidalWrapPositions,
  buildTerrainDataArray
} from '../src/render/brushTexture.js';
import {
  GRASS_RING_SPECS,
  buildRingCellOffsets,
  buildGrassGeometry,
  computeWorldCellHash,
  getLockedWorldGrassPos
} from '../src/render/grassRings.js';
import {
  PANO_WIDTH,
  PANO_HEIGHT,
  ridgedNoise,
  sampleDistantMountainField,
  buildMountainHeightmapArray
} from '../src/render/mountainPanorama.js';
import { SKY_PRESETS } from '../src/render/ghibliShaders.js';

test('512px seamless brush texture toroidal wrapping covers edges & corners cleanly', () => {
  assert.equal(BRUSH_TEXTURE_SIZE, 512);
  assert.equal(getToroidalWrapPositions(256, 256, 30, 512).length, 1);
  assert.equal(getToroidalWrapPositions(12, 256, 30, 512).length, 2);
  const corner = getToroidalWrapPositions(10, 505, 25, 512);
  assert.equal(corner.length, 4);
  assert.ok(corner.some(([x, y]) => x === 522 && y === -7));
});

test('four camera-following grass rings progress from near dense 8-seg blades to far sparse wide clumps (~65k budget)', () => {
  assert.equal(GRASS_RING_SPECS.length, 4);
  assert.equal(GRASS_RING_SPECS[0].segments, 8);
  assert.equal(GRASS_RING_SPECS[1].segments, 4);
  assert.equal(GRASS_RING_SPECS[2].segments, 2);
  assert.equal(GRASS_RING_SPECS[3].segments, 1);

  let total = 0;
  for (let i = 0; i < GRASS_RING_SPECS.length; i++) {
    const spec = GRASS_RING_SPECS[i];
    const offsets = buildRingCellOffsets(spec);
    const count = offsets.length / 2;
    assert.ok(count > 5000, `${spec.id} unexpectedly sparse: ${count}`);
    total += count;

    const geo = buildGrassGeometry(spec);
    assert.ok(geo.attributes.position.count > 0);
    assert.ok(geo.index.count > 0);
    if (i > 0) {
      assert.ok(spec.cellSize > GRASS_RING_SPECS[i - 1].cellSize, 'cellSize must grow monotonically outward');
    }
  }
  assert.ok(total >= 55000 && total <= 78000, `expected balanced ~65k total grass instances, got ${total}`);
});

test('world-grid hash locking guarantees walking away and returning yields the exact same blade', () => {
  const cellSize = GRASS_RING_SPECS[0].cellSize;
  const targetWorldCell = { ix: -14, iz: 178 };

  const camA = { x: -1.2, z: 49.5 };
  const snapA = { x: Math.floor(camA.x / cellSize), z: Math.floor(camA.z / cellSize) };
  const localOffsetA = { x: targetWorldCell.ix - snapA.x, z: targetWorldCell.iz - snapA.z };

  const camReturned = { x: 2.3, z: 51.8 };
  const snapB = { x: Math.floor(camReturned.x / cellSize), z: Math.floor(camReturned.z / cellSize) };
  const localOffsetB = { x: targetWorldCell.ix - snapB.x, z: targetWorldCell.iz - snapB.z };

  const worldCellA = { ix: snapA.x + localOffsetA.x, iz: snapA.z + localOffsetA.z };
  const worldCellB = { ix: snapB.x + localOffsetB.x, iz: snapB.z + localOffsetB.z };

  assert.deepEqual(worldCellA, worldCellB);
  assert.deepEqual(
    getLockedWorldGrassPos(worldCellA.ix, worldCellA.iz, cellSize),
    getLockedWorldGrassPos(worldCellB.ix, worldCellB.iz, cellSize)
  );

  for (const v of computeWorldCellHash(targetWorldCell.ix, targetWorldCell.iz)) {
    assert.ok(v >= 0 && v < 1, `hash component out of [0,1): ${v}`);
  }
});

test('pre-baked distant mountain heightmap uses sharp ridged noise and forms 360-deg alpine panorama field', () => {
  assert.equal(PANO_WIDTH, 4096);
  assert.equal(PANO_HEIGHT, 1024);

  // Ridged noise returns clean bounded values in [0, 1]
  for (let i = 0; i < 20; i++) {
    const r = ridgedNoise(i * 0.73, i * -0.41, 4);
    assert.ok(r >= 0 && r <= 1, `ridgedNoise out of range: ${r}`);
  }

  // Hollow inner island center, soaring snow-capped north alpine massif, flanking ranges & southern islets
  assert.equal(sampleDistantMountainField(0.0, 0.0).height, 0.0);
  const peak = sampleDistantMountainField(-0.015, -0.76);
  assert.ok(peak.height > 0.20, `expected soaring central north alpine peak, got ${peak.height}`);
  assert.ok(peak.snow > 0.5, `expected snowline on central peak, got ${peak.snow}`);

  const eastRange = sampleDistantMountainField(0.62, 0.0);
  const westRange = sampleDistantMountainField(-0.62, 0.0);
  const southArch = sampleDistantMountainField(0.36, 0.72);
  assert.ok(eastRange.height > 0.03 && westRange.height > 0.03 && southArch.height > 0.02);

  const hm = buildMountainHeightmapArray(64);
  assert.equal(hm.length, 64 * 64 * 4);
  for (let i = 0; i < hm.length; i++) {
    assert.ok(Number.isFinite(hm[i]));
  }
});

test('every sky mood preset defines strictly 4 cloud bands and live mountain relighting uniforms', () => {
  for (const preset of SKY_PRESETS) {
    assert.equal(preset.cloudBands.length, 4, `${preset.id} must have 4 cloud bands`);
    assert.ok(preset.mtnSunTint && preset.mtnShadowTint && preset.mtnRimTint && preset.mtnFogColor);
    assert.ok(preset.mtnFogStrength > 0.2 && preset.mtnFogStrength <= 1.0);
  }
});

test('terrain data texture array encodes finite height and [0,1] masks cleanly', () => {
  const arr = buildTerrainDataArray(64);
  assert.equal(arr.length, 64 * 64 * 4);
  for (let i = 0; i < arr.length; i += 4) {
    assert.ok(Number.isFinite(arr[i]));
    assert.ok(arr[i + 1] >= 0 && arr[i + 1] <= 1);
    assert.ok(arr[i + 2] >= 0 && arr[i + 2] <= 1);
    assert.ok(arr[i + 3] >= 0 && arr[i + 3] <= 1);
  }
});
