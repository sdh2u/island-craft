import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK } from '../src/data/blocks.js';
import { World } from '../src/world/world.js';
import { SurvivalSystem } from '../src/gameplay/survival.js';
import { FarmingSystem } from '../src/gameplay/farming.js';
import { FishingSystem } from '../src/gameplay/fishing.js';
import { resolveLeftClickAction } from '../src/gameplay/actionResolver.js';

test('survival system drains vitals, depletes oxygen underwater, and warms near campfire', () => {
  const world = new World();
  const surv = new SurvivalSystem();
  surv.warmth = 20;
  world.setBlock(10, 20, 10, BLOCK.CAMPFIRE, 0, { relight: false });

  surv.update(5, {
    world, x: 10.5, y: 20, z: 11.5,
    sprinting: false, headUnderwater: true, isNight: true, isRaining: false
  });
  assert.ok(surv.warmth > 45, `campfire should warm player, got ${surv.warmth}`);
  assert.ok(surv.oxygen < 70, `oxygen should fall underwater, got ${surv.oxygen}`);
  assert.ok(surv.hunger < 100);
  assert.ok(surv.thirst < 100);
});

test('farming hydrates near freshwater and advances wheat growth stages', () => {
  const world = new World();
  const farming = new FarmingSystem();
  world.setBlock(10, 20, 10, BLOCK.FRESHWATER, 0, { relight: false });
  world.setBlock(12, 20, 10, BLOCK.FARMLAND_DRY, 0, { relight: false });
  world.setBlock(12, 21, 10, BLOCK.WHEAT_CROP, 0, { relight: false });

  for (let i = 0; i < 12; i++) {
    farming.update(1.0, world, false);
  }
  assert.equal(world.getBlock(12, 20, 10), BLOCK.FARMLAND_WET);
  assert.ok(world.getMeta(12, 21, 10) >= 1, 'wheat should advance at least one growth stage');
});

test('fishing bobber bites and returns loot on reel', () => {
  const fish = new FishingSystem();
  let bit = false;
  fish.cast(10, 20.9, 10, true, true);
  fish.update(10, () => { bit = true; });
  assert.equal(bit, true);
  const res = fish.reel(true, 0.5);
  assert.equal(res.caught, true);
  assert.equal(res.item, 'tropical_fish');
});

test('unified Left-Click resolver enforces exact priority and Ctrl dismantle override', () => {
  // Active bobber reels first
  assert.equal(resolveLeftClickAction({
    heldItemId: 'fishing_rod', fishingActive: true, fishingBiting: true
  }).type, 'reel');

  // Aiming at workbench with block normally interacts; Ctrl+Left-Click places/dismantles!
  const benchHit = { x: 5, y: 20, z: 5, nx: 0, ny: 1, nz: 0, blockId: BLOCK.WORKBENCH };
  assert.equal(resolveLeftClickAction({
    heldItemId: 'wood_axe', targetBlock: benchHit, sneaking: false
  }).type, 'interact');
  assert.equal(resolveLeftClickAction({
    heldItemId: 'wood_axe', targetBlock: benchHit, sneaking: true
  }).type, 'mine');

  // Holding planks targeting sand places block
  assert.equal(resolveLeftClickAction({
    heldItemId: 'planks', targetBlock: { x: 5, y: 20, z: 5, nx: 0, ny: 1, nz: 0, blockId: BLOCK.SAND }, sneaking: false
  }).type, 'place');

  // Holding food consumes it when not aiming at station
  assert.equal(resolveLeftClickAction({
    heldItemId: 'coconut_drink', targetBlock: { x: 5, y: 20, z: 5, nx: 0, ny: 1, nz: 0, blockId: BLOCK.SAND }, sneaking: false
  }).type, 'consume');

  // Holding fishing rod targeting water casts bobber
  assert.equal(resolveLeftClickAction({
    heldItemId: 'fishing_rod', waterTarget: { x: 5, y: 20, z: 5, blockId: BLOCK.WATER }
  }).type, 'cast_rod');

  // Holding wooden raft targeting water deploys raft
  assert.equal(resolveLeftClickAction({
    heldItemId: 'wooden_raft', waterTarget: { x: 5, y: 20, z: 5, blockId: BLOCK.WATER }
  }).type, 'deploy_raft');
});
