import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK } from '../src/data/blocks.js';
import { World } from '../src/world/world.js';
import { getBlockLight, getSkyLight, packLight, relightAround } from '../src/world/lighting.js';

test('cross-chunk block read/write and dirty neighbor marking', () => {
  const world = new World();
  for (const c of world.chunks) c.dirty = false;
  world.recordDeltas = true;
  world.setBlock(16, 20, 15, BLOCK.PLANKS, 0, { relight: false });
  assert.equal(world.getBlock(16, 20, 15), BLOCK.PLANKS);
  assert.equal(world.getChunk(1, 0).dirty, true);
  assert.equal(world.getChunk(0, 0).dirty, true); // x=16 touches cx=0 border
  assert.equal(world.getChunk(1, 1).dirty, true); // z=15 touches cz=1 border
  assert.equal(world.getChunk(2, 2).dirty, false);
});

test('block light spreads from torch and decays with distance', () => {
  const world = new World();
  // Create dark enclosed room
  for (let z = 10; z <= 20; z++) {
    for (let x = 10; x <= 20; x++) {
      world.setBlockRaw(x, 15, z, BLOCK.STONE); // roof blocking skylight
    }
  }
  world.setBlock(15, 10, 15, BLOCK.TORCH);
  relightAround(world, 15, 10, 15, 14);
  const atTorch = getBlockLight(world.getLightPacked(15, 10, 15));
  const dist1 = getBlockLight(world.getLightPacked(16, 10, 15));
  const dist4 = getBlockLight(world.getLightPacked(19, 10, 15));
  assert.equal(atTorch, 14);
  assert.equal(dist1, 13);
  assert.equal(dist4, 10);
  assert.equal(getSkyLight(packLight(12, 5)), 12);
});

test('delta export/import round-trips blocks, chests, rafts and bedSpawn losslessly', () => {
  const w1 = new World();
  w1.recordDeltas = true;
  w1.setBlock(30, 22, 30, BLOCK.CHEST, 0, { relight: false });
  w1.chests.get('30,22,30')[0] = { item: 'iron_ingot', count: 5 };
  w1.rafts.push({ id: 77, x: 40, y: 20.8, z: 45, yaw: 1.2 });
  w1.bedSpawn = { x: 32.5, y: 23, z: 32.5 };

  const snapshot = JSON.parse(JSON.stringify(w1.exportState()));

  const w2 = new World();
  w2.applyState(snapshot);
  assert.equal(w2.getBlock(30, 22, 30), BLOCK.CHEST);
  assert.deepEqual(w2.chests.get('30,22,30')[0], { item: 'iron_ingot', count: 5 });
  assert.equal(w2.rafts.length, 1);
  assert.equal(w2.rafts[0].id, 77);
  assert.deepEqual(w2.bedSpawn, { x: 32.5, y: 23, z: 32.5 });
});
