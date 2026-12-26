import test from 'node:test';
import assert from 'node:assert/strict';
import { HERO_DEFAULT } from '../src/gameplay/roamController.js';
import { SKY_PRESETS } from '../src/render/ghibliShaders.js';
import { getWalkableHeight } from '../src/world/terrainMath.js';

test('hero default spawn stands cleanly above walkable ground', () => {
  const y = getWalkableHeight(HERO_DEFAULT.x, HERO_DEFAULT.z);
  assert.ok(Number.isFinite(y) && y > 8.0 && y < 16.0);
});

test('sky mood presets include afternoon, morning, and sunset with normalized sun vectors', () => {
  assert.equal(SKY_PRESETS.length, 3);
  const ids = SKY_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['afternoon', 'morning', 'sunset']);
  for (const p of SKY_PRESETS) {
    const len = p.sunDir.length();
    assert.ok(Math.abs(len - 1.0) < 0.001, `sunDir not normalized for ${p.id}`);
  }
});
