import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK } from '../src/data/blocks.js';
import { ISLAND_SEED, LANDMARKS, SEA_LEVEL, WORLD_SIZE } from '../src/world/constants.js';
import { generateArchipelagoWorld } from '../src/world/generator.js';

function countBlocksInBox(world, x0, y0, z0, x1, y1, z1, targetIds) {
  const set = new Set(targetIds);
  let count = 0;
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        if (set.has(world.getBlock(x, y, z))) count++;
      }
    }
  }
  return count;
}

test('fixed golden seed generates deterministic world and safe south beach spawn', () => {
  const world = generateArchipelagoWorld();
  assert.equal(world.seed, ISLAND_SEED);
  assert.equal(world.size, WORLD_SIZE);
  assert.ok(world.spawn.y >= SEA_LEVEL + 2, `spawn y should be above sea level, got ${world.spawn.y}`);
  const below = world.getBlock(Math.floor(world.spawn.x), Math.floor(world.spawn.y) - 1, Math.floor(world.spawn.z));
  assert.equal(below, BLOCK.SAND, 'spawn ground should be beach sand');
  assert.equal(world.getBlock(Math.floor(world.spawn.x), Math.floor(world.spawn.y), Math.floor(world.spawn.z)), BLOCK.AIR);

  const world2 = generateArchipelagoWorld();
  for (const [x, y, z] of [[160, 22, 204], [156, 20, 168], [250, 25, 76], [74, 24, 242]]) {
    assert.equal(world.getBlock(x, y, z), world2.getBlock(x, y, z), `determinism mismatch at ${x},${y},${z}`);
  }
});

test('main island has inland freshwater pool, palm trees with coconuts, and ore veins', () => {
  const world = generateArchipelagoWorld();
  assert.ok(countBlocksInBox(world, 144, SEA_LEVEL - 1, 158, 168, SEA_LEVEL, 178, [BLOCK.FRESHWATER]) > 20);
  assert.ok(countBlocksInBox(world, 120, SEA_LEVEL, 120, 200, 48, 215, [BLOCK.PALM_LOG]) > 15);
  assert.ok(countBlocksInBox(world, 120, SEA_LEVEL, 120, 200, 48, 215, [BLOCK.COCONUT]) > 3);
  assert.ok(countBlocksInBox(world, 140, 5, 130, 190, 30, 180, [BLOCK.COAL_ORE]) > 10);
  assert.ok(countBlocksInBox(world, 140, 5, 130, 190, 30, 180, [BLOCK.IRON_ORE]) > 5);
});

test('all 4 outer islands contain signature landmarks and treasure chests', () => {
  const world = generateArchipelagoWorld();
  const coral = LANDMARKS[1];
  const volcano = LANDMARKS[2];
  const shipwreck = LANDMARKS[3];
  const orchard = LANDMARKS[4];

  // Coral atoll has corals & clay
  assert.ok(countBlocksInBox(world, coral.x - 40, 10, coral.z - 40, coral.x + 40, SEA_LEVEL, coral.z + 40, [BLOCK.CORAL_RED, BLOCK.CORAL_TEAL, BLOCK.CORAL_GOLD]) > 20);
  assert.ok(countBlocksInBox(world, coral.x - 30, 10, coral.z - 30, coral.x + 30, SEA_LEVEL, coral.z + 30, [BLOCK.CLAY]) > 5);

  // Volcano island has basalt peak and gold ore
  assert.ok(countBlocksInBox(world, volcano.x - 30, 10, volcano.z - 30, volcano.x + 30, 50, volcano.z + 30, [BLOCK.BASALT]) > 100);
  assert.ok(countBlocksInBox(world, volcano.x - 30, 5, volcano.z - 30, volcano.x + 30, 35, volcano.z + 30, [BLOCK.GOLD_ORE]) > 5);

  // Shipwreck island has planks and 2 populated treasure chests
  assert.ok(countBlocksInBox(world, shipwreck.x - 20, SEA_LEVEL, shipwreck.z - 20, shipwreck.x + 20, 36, shipwreck.z + 20, [BLOCK.TREASURE_CHEST]) >= 2);
  let populatedChests = 0;
  for (const slots of world.chests.values()) {
    if (slots.some(Boolean)) populatedChests++;
  }
  assert.ok(populatedChests >= 2);

  // Orchard island has berry bushes & wild wheat
  assert.ok(countBlocksInBox(world, orchard.x - 35, SEA_LEVEL, orchard.z - 35, orchard.x + 35, 42, orchard.z + 35, [BLOCK.BERRY_BUSH]) > 10);
  assert.ok(countBlocksInBox(world, orchard.x - 35, SEA_LEVEL, orchard.z - 35, orchard.x + 35, 42, orchard.z + 35, [BLOCK.WHEAT_CROP]) > 5);
});
