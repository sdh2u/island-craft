import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sampleTerrainBlender,
  getTerrainHeight,
  getWaterInfo,
  getWalkableHeight,
  POND_CENTER,
  POND_SURFACE_Y,
  LANDMARKS,
  SEA_LEVEL
} from '../src/world/terrainMath.js';

test('hero meadow viewpoint sits cleanly on foreground Gaussian slope beside winding dirt road', () => {
  const hero = sampleTerrainBlender(LANDMARKS.heroSpawn.x, LANDMARKS.heroSpawn.yB);
  assert.ok(hero.height > 9.0 && hero.height < 16.0, `unexpected hero height: ${hero.height}`);
  assert.ok(!hero.isOcean && !hero.isPond);
  assert.ok(hero.pathWeight > 0.5, `expected winding dirt road near hero spawn, got ${hero.pathWeight}`);
  const besideRoad = sampleTerrainBlender(6.0, -49.5);
  assert.ok(besideRoad.grassMask > 0.8, `expected lush meadow beside road, got ${besideRoad.grassMask}`);
});

test('pond basin dips below pond surface and northern treeline horizon stays open for 360-deg mountain panorama', () => {
  const pond = sampleTerrainBlender(POND_CENTER.x, POND_CENTER.yB);
  assert.equal(pond.isPond, true);
  assert.ok(pond.height < 7.0);
  assert.equal(pond.grassMask, 0.0);

  // Northern playable edge stays low behind pine treeline so the raymarched alpine range is never occluded
  const northEdge = sampleTerrainBlender(0.0, 76.0);
  assert.ok(northEdge.height > 8.0 && northEdge.height < 22.0, `unexpected north treeline berm height: ${northEdge.height}`);
});

test('southern sandy cove descends cleanly to ocean sea level and horizon islets rise', () => {
  const shore = sampleTerrainBlender(0, -96);
  const deepOcean = sampleTerrainBlender(0, -160);
  const isle = sampleTerrainBlender(66, -128);
  assert.ok(shore.beachWeight > 0.25);
  assert.ok(deepOcean.height < SEA_LEVEL);
  assert.equal(deepOcean.isOcean, true);
  assert.ok(isle.height > 4.0);
  assert.equal(getTerrainHeight(0, 49.5), sampleTerrainBlender(0, -49.5).height);
});

test('water physics blocks walking on deep pond & ocean water while allowing wooden pier & dry shore', () => {
  // Pond center is deep water — player must NOT stand on top of pond water!
  const pondMid = getWaterInfo(POND_CENTER.x, -POND_CENTER.yB);
  assert.equal(pondMid.isDeepWater, true, `pond center should be deep water, depth=${pondMid.waterDepth}`);
  assert.ok(pondMid.floorY < POND_SURFACE_Y - 0.5, 'solid floor inside pond must be submerged bed, not water top');

  // Deep ocean off the beach blocks walking
  const ocean = getWaterInfo(0, 145);
  assert.equal(ocean.isDeepWater, true);

  // Wooden pier deck above turquoise ocean IS safely walkable
  const pierDeck = getWaterInfo(6.0, 102.0);
  assert.equal(pierDeck.onPier, true);
  assert.equal(pierDeck.isDeepWater, false);
  assert.ok(getWalkableHeight(6.0, 102.0) > SEA_LEVEL + 1.0);

  // Pond overlook scenic spot sits on dry shoreline, NOT inside pond water
  const pondShore = getWaterInfo(5.5, 16.5);
  assert.equal(pondShore.isDeepWater, false);
});
