import test from 'node:test';
import assert from 'node:assert/strict';
import { HERO_DEFAULT } from '../src/gameplay/roamController.js';
import { SKY_PRESETS, cloneSkyPresetState, lerpSkyPresetState } from '../src/render/ghibliShaders.js';
import { getWalkableHeight } from '../src/world/terrainMath.js';

test('hero default spawn stands cleanly above walkable ground', () => {
  const y = getWalkableHeight(HERO_DEFAULT.x, HERO_DEFAULT.z);
  assert.ok(Number.isFinite(y) && y > 8.0 && y < 16.0);
});

test('4 time-of-day sky mood presets (12:30 / 15:30 / 19:00 / 20:15) have normalized sun vectors & smooth interpolation', () => {
  assert.equal(SKY_PRESETS.length, 4);
  const ids = SKY_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['noon', 'afternoon', 'golden', 'sunset']);
  for (const p of SKY_PRESETS) {
    const len = p.sunDir.length();
    assert.ok(Math.abs(len - 1.0) < 0.001, `sunDir not normalized for ${p.id}`);
    assert.ok(p.timeCode && p.cloudRimColor, `missing timeCode/cloudRimColor on ${p.id}`);
  }

  // Smooth linear state interpolation keeps sunDir normalized & colors strictly finite
  const blended = cloneSkyPresetState(SKY_PRESETS[0]);
  lerpSkyPresetState(blended, SKY_PRESETS[0], SKY_PRESETS[3], 0.5);
  assert.ok(Math.abs(blended.sunDir.length() - 1.0) < 0.001);
  assert.ok(Number.isFinite(blended.waterDeep.r) && Number.isFinite(blended.cloudRimColor.g));
});
