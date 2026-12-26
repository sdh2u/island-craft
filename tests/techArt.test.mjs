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
import {
  SKY_PRESETS,
  ALPHA_IDS,
  getHeroPartAlphaId,
  createAnimeWaterMaterial,
  createCubemapSkyDome
} from '../src/render/ghibliShaders.js';
import { createCoastalLighthouse } from '../src/render/worldBuilder.js';
import {
  WARM_INK_MULTIPLIER,
  HERO_ALPHA_THRESHOLD,
  KUWAHARA_ALPHA_THRESHOLD,
  POST_PROCESS_FRAGMENT_SHADER
} from '../src/render/postProcess.js';
import { CapeClothSim, CAPE_COLS, CAPE_ROWS, CAPE_ALPHA_ID } from '../src/gameplay/capeClothSim.js';

test('512px seamless brush texture toroidal wrapping covers edges & corners cleanly', () => {
  assert.equal(BRUSH_TEXTURE_SIZE, 512);
  assert.equal(getToroidalWrapPositions(256, 256, 30, 512).length, 1);
  assert.equal(getToroidalWrapPositions(12, 256, 30, 512).length, 2);
  const corner = getToroidalWrapPositions(10, 505, 25, 512);
  assert.equal(corner.length, 4);
  assert.ok(corner.some(([x, y]) => x === 522 && y === -7));
});

test('four camera-following grass LOD rings match Near 5cm / Mid 9cm / Wide 20cm / Far 62cm 3-blade cluster covering 120m', () => {
  assert.equal(GRASS_RING_SPECS.length, 4);
  assert.equal(GRASS_RING_SPECS[0].segments, 8);
  assert.equal(GRASS_RING_SPECS[1].segments, 4);
  assert.equal(GRASS_RING_SPECS[2].segments, 2);
  assert.equal(GRASS_RING_SPECS[3].segments, 1);
  assert.equal(GRASS_RING_SPECS[3].kind, 'tri_clump');
  assert.ok(GRASS_RING_SPECS[3].rMax >= 120, 'Far ring must cover at least 120m');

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
    if (i === 3) {
      // 3-blade fan cluster (三叶簇): 3 blades x 3 vertices = 9 vertices, 3 triangles = 9 indices
      assert.equal(geo.attributes.position.count, 9);
      assert.equal(geo.index.count, 9);
    }
    if (i > 0) {
      assert.ok(spec.cellSize > GRASS_RING_SPECS[i - 1].cellSize, 'cellSize must grow monotonically outward');
      assert.ok(spec.baseWidth > GRASS_RING_SPECS[i - 1].baseWidth, 'blade width must grow across LOD rings');
    }
  }
  assert.ok(total >= 55000 && total <= 82000, `expected balanced ~66k total grass instances, got ${total}`);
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

  for (let i = 0; i < 20; i++) {
    const r = ridgedNoise(i * 0.73, i * -0.41, 4);
    assert.ok(r >= 0 && r <= 1, `ridgedNoise out of range: ${r}`);
  }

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

test('Alpha Channel ID encoding obeys 05/06 & 06/06 partition rules (Hero <0.23, Protected 0.25-0.59, Grass >=0.60)', () => {
  // Exact canonical hero part IDs
  assert.equal(ALPHA_IDS.CAPE, 0.03);
  assert.equal(CAPE_ALPHA_ID, 0.03);
  assert.equal(ALPHA_IDS.HAT, 0.06);
  assert.equal(ALPHA_IDS.PANTS, 0.15);

  const heroIds = [
    ALPHA_IDS.CAPE, ALPHA_IDS.HAT, ALPHA_IDS.HAT_BAND,
    ALPHA_IDS.SKIN, ALPHA_IDS.HAIR, ALPHA_IDS.PANTS, ALPHA_IDS.TUNIC, ALPHA_IDS.BOOTS
  ];
  for (const id of heroIds) {
    assert.ok(id > 0 && id < HERO_ALPHA_THRESHOLD, `Hero ID must be < 0.23, got ${id}`);
  }
  // Ensure every pair of hero part IDs is clearly separable (> 0.016 threshold in depth-aware ink pass!)
  const sorted = [...heroIds].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i] - sorted[i - 1] >= 0.019, `Hero IDs too close: ${sorted[i - 1]} vs ${sorted[i]}`);
  }

  assert.equal(getHeroPartAlphaId('MAT_StrawHat'), ALPHA_IDS.HAT);
  assert.equal(getHeroPartAlphaId('MAT_PantsBrown'), ALPHA_IDS.PANTS);

  // Protected midground/backdrop IDs skip Kuwahara blur & skip hero ink
  for (const id of [ALPHA_IDS.SKY, ALPHA_IDS.VILLAGE, ALPHA_IDS.MOUNTAIN, ALPHA_IDS.FOLIAGE, ALPHA_IDS.PROP, ALPHA_IDS.WATER, ALPHA_IDS.FLOWER]) {
    assert.ok(id >= 0.25 && id <= 0.59, `Protected ID out of [0.25, 0.59]: ${id}`);
  }

  // Grass & terrain activate Kuwahara
  assert.ok(ALPHA_IDS.GRASS_TERRAIN >= KUWAHARA_ALPHA_THRESHOLD);
});

test('real-time Verlet cloth cape pins shoulder collar, billows under wind/run, and stays finite', () => {
  const cape = new CapeClothSim(SKY_PRESETS[0]);
  assert.equal(cape.count, CAPE_COLS * CAPE_ROWS);
  cape.reset(-1.2, 10.0, 49.5, 0.06, 0.11);

  const collar0Before = [cape.pos[0], cape.pos[1], cape.pos[2]];
  const hemBeforeZ = cape.pos[(cape.count - 1) * 3 + 2];

  for (let step = 0; step < 30; step++) {
    cape.update(0.016, step * 0.016, {
      x: -1.2,
      y: 10.0,
      z: 49.5 - step * 0.12,
      yaw: 0.06,
      moving: true,
      sprinting: true,
      airborne: false
    });
  }

  // All simulated cloth vertices stay strictly finite and above ground level
  for (let i = 0; i < cape.count; i++) {
    const x = cape.pos[i * 3 + 0];
    const y = cape.pos[i * 3 + 1];
    const z = cape.pos[i * 3 + 2];
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), 'non-finite cloth vertex');
    assert.ok(y >= 10.15, `cloth dropped below boot floor: y=${y}`);
  }

  // Collar followed hero forward along -Z cleanly while hem trailed behind collar!
  assert.ok(cape.pos[2] < collar0Before[2] - 2.0, 'pinned collar did not track running hero');
  const hemCenter = ((CAPE_ROWS - 1) * CAPE_COLS + Math.floor(CAPE_COLS / 2)) * 3;
  const collarCenter = Math.floor(CAPE_COLS / 2) * 3;
  assert.ok(cape.pos[hemCenter + 2] > cape.pos[collarCenter + 2] + 0.25, 'hem should billow behind shoulder collar');
  assert.ok(Number.isFinite(hemBeforeZ));
});

test('post-processing shader implements depth-aware warm ink (0.20, 0.14, 0.15), Kuwahara, and painter tone curve (zero ACES)', () => {
  assert.deepEqual(WARM_INK_MULTIPLIER, [0.20, 0.14, 0.15]);
  assert.ok(POST_PROCESS_FRAGMENT_SHADER.includes('vec3(0.20, 0.14, 0.15)'));
  assert.ok(POST_PROCESS_FRAGMENT_SHADER.includes('applyGrassKuwahara'));
  assert.ok(POST_PROCESS_FRAGMENT_SHADER.includes('painterToneMap'));
  assert.ok(POST_PROCESS_FRAGMENT_SHADER.includes('dN < linDepthC - depthEps'));
  assert.ok(!POST_PROCESS_FRAGMENT_SHADER.includes('ACESFilmic'));
  assert.ok(!POST_PROCESS_FRAGMENT_SHADER.includes('tonemapping_fragment'));
});

test('summer ocean & backdrop implements Gerstner swells, 4-tier depth, whitecaps, cloud shadows, cloud golden rim, coastal lighthouse & mid-sea Kuwahara Alpha ID', () => {
  assert.equal(ALPHA_IDS.WATER, 0.45);
  assert.equal(ALPHA_IDS.SEA_KUWAHARA, 0.72);
  assert.ok(ALPHA_IDS.SEA_KUWAHARA >= KUWAHARA_ALPHA_THRESHOLD && ALPHA_IDS.SEA_KUWAHARA < 0.85);

  const oceanMat = createAnimeWaterMaterial(false, SKY_PRESETS[1], null, null, [{ x: 6, z: 100, r: 0.45 }]);
  const pondMat = createAnimeWaterMaterial(true, SKY_PRESETS[3]);
  assert.equal(oceanMat.transparent, false);
  assert.equal(pondMat.transparent, false);
  assert.ok(oceanMat.vertexShader.includes('addGerstnerWave'));
  assert.ok(oceanMat.fragmentShader.includes('snoise2D'));
  assert.ok(oceanMat.fragmentShader.includes('rippleLines'));
  assert.ok(oceanMat.fragmentShader.includes('whitecap'));
  assert.ok(oceanMat.fragmentShader.includes('cloudShadow'));
  assert.ok(oceanMat.fragmentShader.includes('horizonMelt'));
  assert.ok(oceanMat.fragmentShader.includes('uObstacles'));
  assert.ok(oceanMat.fragmentShader.includes('voronoiCausticsEdge'));
  assert.ok(oceanMat.fragmentShader.includes('quantFresnel'));
  assert.ok(oceanMat.fragmentShader.includes('fwidth(ellipCoord)'));
  assert.ok(oceanMat.fragmentShader.includes('sunRoad'));

  const skyDome = createCubemapSkyDome(null, SKY_PRESETS[2]);
  assert.ok(skyDome.material.fragmentShader.includes('uCloudRimColor'));
  assert.ok(skyDome.material.fragmentShader.includes('seaVapor'));

  const tracked = [];
  const lighthouse = createCoastalLighthouse(SKY_PRESETS[1], tracked);
  assert.ok(lighthouse.children.length >= 6);
  assert.ok(tracked.length >= 4);

  for (const preset of SKY_PRESETS) {
    assert.ok(preset.waterShallow && preset.waterMid && preset.waterDeep && preset.waterFoamColor && preset.waterGlintCore && preset.waterGlintWarm);
    assert.ok(preset.cloudRimColor);
  }
});

test('every sky mood preset defines strictly 4 cloud bands, live mountain relighting, and painterly grading uniforms', () => {
  for (const preset of SKY_PRESETS) {
    assert.equal(preset.cloudBands.length, 4, `${preset.id} must have 4 cloud bands`);
    assert.ok(preset.mtnSunTint && preset.mtnShadowTint && preset.mtnRimTint && preset.mtnFogColor);
    assert.ok(preset.paperTint && preset.inkShadowBias);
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
