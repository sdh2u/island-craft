import { BLOCK } from '../data/blocks.js';
import { mulberry32 } from '../world/noise.js';
import { placePalmTree } from '../world/generator.js';
import { coordKey } from '../world/world.js';

// Timed farming, rain collector filling, berry regrowth & palm sapling growth.

export class FarmingSystem {
  constructor() {
    this.tickAccum = 0;
  }

  isNearFreshwater(world, x, y, z) {
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (world.getBlock(x + dx, y + dy, z + dz) === BLOCK.FRESHWATER) return true;
        }
      }
    }
    return false;
  }

  update(dt, world, isRaining) {
    this.tickAccum += dt;
    if (this.tickAccum < 1.0) return;
    const step = this.tickAccum;
    this.tickAccum = 0;

    // 1. Update crops & saplings
    for (const [key, crop] of world.crops.entries()) {
      const [x, y, z] = key.split(',').map(Number);
      const blockId = world.getBlock(x, y, z);

      if (crop.type === 'wheat' && blockId === BLOCK.WHEAT_CROP) {
        const below = world.getBlock(x, y - 1, z);
        const wet = below === BLOCK.FARMLAND_WET || isRaining || this.isNearFreshwater(world, x, y - 1, z);
        if (below === BLOCK.FARMLAND_DRY && (isRaining || this.isNearFreshwater(world, x, y - 1, z))) {
          world.setBlock(x, y - 1, z, BLOCK.FARMLAND_WET, 0, { relight: false });
        }
        if (crop.stage < 3) {
          crop.timer += step * (wet ? 1.8 : 0.45);
          if (crop.timer >= 18) {
            crop.timer = 0;
            crop.stage += 1;
            world.setMeta(x, y, z, crop.stage);
          }
        }
      } else if (crop.type === 'berry' && blockId === BLOCK.BERRY_BUSH) {
        if (crop.stage === 0) {
          crop.timer += step * (isRaining ? 1.8 : 1.0);
          if (crop.timer >= 28) {
            crop.timer = 0;
            crop.stage = 1;
            world.setMeta(x, y, z, 1);
          }
        }
      } else if (crop.type === 'sapling' && blockId === BLOCK.PALM_SAPLING) {
        crop.timer += step * (isRaining ? 2.0 : 1.0);
        if (crop.timer >= 40) {
          const rng = mulberry32((x * 73856093) ^ (z * 19349663) ^ 2026);
          world.crops.delete(key);
          world.setBlock(x, y, z, BLOCK.AIR, 0, { relight: false });
          placePalmTree(world, x, y, z, rng, true);
          world.markDirtyAt(x, z);
        }
      }
    }

    // 2. Fill rain collectors during tropical showers
    if (isRaining) {
      for (const [key, col] of world.collectors.entries()) {
        if (col.water >= 4) continue;
        col.timer = (col.timer || 0) + step;
        if (col.timer >= 10) {
          col.timer = 0;
          col.water = Math.min(4, col.water + 1);
        }
      }
    }
  }
}
