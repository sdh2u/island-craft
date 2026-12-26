import { BLOCK } from '../data/blocks.js';
import { ISLAND_SEED, WORLD_SIZE, CHUNK_HEIGHT, SEA_LEVEL, LANDMARKS } from './constants.js';
import { mulberry32, fbm2D, noise2D, noise3D, clamp, smoothstep } from './noise.js';
import { World, coordKey } from './world.js';
import { initializeWorldLighting } from './lighting.js';

export function generateArchipelagoWorld(options = {}) {
  const world = new World(ISLAND_SEED);
  const seed = ISLAND_SEED;
  const rng = mulberry32(seed);
  const heightMap = new Int16Array(WORLD_SIZE * WORLD_SIZE);
  const islandMap = new Uint8Array(WORLD_SIZE * WORLD_SIZE);
  // islandMap codes: 0 ocean, 1 main, 2 coral, 3 volcano, 4 shipwreck, 5 orchard

  const main = LANDMARKS[0];
  const coral = LANDMARKS[1];
  const volcano = LANDMARKS[2];
  const shipwreck = LANDMARKS[3];
  const orchard = LANDMARKS[4];

  const freshwaterPool = { x: 156, z: 168, rx: 10.5, rz: 8.5 };
  const orchardPool = { x: 74, z: 74, rx: 6.5, rz: 5.5 };

  // === Pass 1: Heightmap & biome base strata ===
  for (let z = 0; z < WORLD_SIZE; z++) {
    for (let x = 0; x < WORLD_SIZE; x++) {
      const idx = z * WORLD_SIZE + x;
      const warpX = (fbm2D(x * 0.022, z * 0.022, seed + 17, 3) - 0.5) * 18;
      const warpZ = (fbm2D(x * 0.022, z * 0.022, seed + 91, 3) - 0.5) * 18;
      const wx = x + warpX;
      const wz = z + warpZ;
      const detail = fbm2D(x * 0.045, z * 0.045, seed + 303, 4);
      const fine = noise2D(x * 0.12, z * 0.12, seed + 709);

      let oceanFloor = 9 + Math.floor(detail * 7);
      let h = oceanFloor;
      let zone = 0;

      // Main Island (lush central tropical paradise)
      const dMain = Math.hypot((wx - main.x) / 1.08, (wz - main.z) / 0.96);
      if (dMain < main.radius + 14) {
        const mask = 1 - smoothstep(14, main.radius + 4, dMain);
        const ridgeNoise = fbm2D(x * 0.05, z * 0.05, seed + 44, 4);
        // Slightly elevate north-east half for jungle ridge & cave cliff
        const hillBias = clamp((main.z + 4 - z) / 48, 0, 1);
        const landH = SEA_LEVEL + 1 + mask * (11 + ridgeNoise * 13 + hillBias * 10) + (fine - 0.5) * 1.4;
        const blended = oceanFloor + (landH - oceanFloor) * smoothstep(main.radius + 13, main.radius - 10, dMain);
        if (blended > h) {
          h = blended;
          if (dMain < main.radius + 2) zone = 1;
        }
      }

      // Coral Atoll Island (SE shallow ring lagoon with sandbars)
      const dCoral = Math.hypot(wx - coral.x, wz - coral.z);
      if (dCoral < coral.radius + 16) {
        const ring = Math.exp(-Math.pow((dCoral - 20) / 11, 2));
        const lagoon = dCoral < 16 ? 1 - smoothstep(4, 16, dCoral) : 0;
        const reefH = 16 + ring * (7.5 + detail * 3.5) - lagoon * 3.8;
        const shelf = 1 - smoothstep(coral.radius + 15, coral.radius - 5, dCoral);
        const candidate = oceanFloor + (reefH - oceanFloor) * Math.max(shelf, ring);
        if (candidate > h) {
          h = candidate;
          if (dCoral < coral.radius + 8) zone = 2;
        }
      }

      // Volcano Ore Island (NE dramatic basalt peak)
      const dVol = Math.hypot(wx - volcano.x, wz - volcano.z);
      if (dVol < volcano.radius + 12) {
        const mask = 1 - smoothstep(6, volcano.radius + 2, dVol);
        const peak = Math.pow(mask, 1.35) * (25 + detail * 8);
        // Small volcanic crater dip right at summit
        const crater = dVol < 7 ? (1 - dVol / 7) * 5.5 : 0;
        const candidate = oceanFloor + (SEA_LEVEL + 1 + peak - crater - oceanFloor) * smoothstep(volcano.radius + 11, volcano.radius - 9, dVol);
        if (candidate > h) {
          h = candidate;
          if (dVol < volcano.radius + 4) zone = 3;
        }
      }

      // Shipwreck Ruins Island (SW scenic bay + ruins plateau)
      const dShip = Math.hypot(wx - shipwreck.x, wz - shipwreck.z);
      if (dShip < shipwreck.radius + 12) {
        const mask = 1 - smoothstep(8, shipwreck.radius + 2, dShip);
        const landH = SEA_LEVEL + 1 + mask * (7.5 + detail * 6.5);
        const candidate = oceanFloor + (landH - oceanFloor) * smoothstep(shipwreck.radius + 11, shipwreck.radius - 8, dShip);
        if (candidate > h) {
          h = candidate;
          if (dShip < shipwreck.radius + 3) zone = 4;
        }
      }

      // Orchard Island (NW fertile green terraces)
      const dOrc = Math.hypot(wx - orchard.x, wz - orchard.z);
      if (dOrc < orchard.radius + 12) {
        const mask = 1 - smoothstep(10, orchard.radius + 2, dOrc);
        const stepped = Math.round((mask * 9 + detail * 4) / 2.2) * 2.2;
        const landH = SEA_LEVEL + 1.4 + stepped;
        const candidate = oceanFloor + (landH - oceanFloor) * smoothstep(orchard.radius + 11, orchard.radius - 8, dOrc);
        if (candidate > h) {
          h = candidate;
          if (dOrc < orchard.radius + 3) zone = 5;
        }
      }

      // Soften world edge down to deeper ocean floor
      const edgeDist = Math.min(x, z, WORLD_SIZE - 1 - x, WORLD_SIZE - 1 - z);
      if (edgeDist < 18) {
        h = h * smoothstep(0, 18, edgeDist) + 6 * (1 - smoothstep(0, 18, edgeDist));
      }

      // Carve clean south sandy beach spawn plaza on Main Island so Frame 1 is bright & open
      const dSpawn = Math.hypot((x - 160) / 14, (z - 203) / 9);
      if (dSpawn < 1.2) {
        const targetBeach = SEA_LEVEL + 2;
        const s = 1 - smoothstep(0.45, 1.2, dSpawn);
        h = h * (1 - s) + targetBeach * s;
        zone = 1;
      }

      // Carve main island inland freshwater pool
      const dPool = Math.hypot((x - freshwaterPool.x) / freshwaterPool.rx, (z - freshwaterPool.z) / freshwaterPool.rz);
      let isFreshwater = false;
      if (dPool < 1.15) {
        if (dPool < 0.92) {
          h = SEA_LEVEL - 2;
          isFreshwater = true;
        } else {
          h = Math.min(h, SEA_LEVEL + 1);
        }
      }

      // Carve orchard freshwater pond
      const dOPool = Math.hypot((x - orchardPool.x) / orchardPool.rx, (z - orchardPool.z) / orchardPool.rz);
      if (dOPool < 1.1) {
        if (dOPool < 0.88) {
          h = SEA_LEVEL - 2;
          isFreshwater = true;
        } else {
          h = Math.min(h, SEA_LEVEL + 1);
        }
      }

      const finalH = clamp(Math.round(h), 4, CHUNK_HEIGHT - 12);
      heightMap[idx] = finalH;
      islandMap[idx] = zone;

      // Fill vertical column
      world.setBlockRaw(x, 0, z, BLOCK.BEDROCK);
      for (let y = 1; y <= finalH; y++) {
        let blockId = BLOCK.STONE;
        if (zone === 3) {
          // Volcano island uses basalt rock strata
          blockId = y >= finalH - 4 ? BLOCK.BASALT : (y >= 10 && noise3D(x * 0.11, y * 0.13, z * 0.11, seed + 505) > 0.52 ? BLOCK.BASALT : BLOCK.STONE);
        } else if (finalH <= SEA_LEVEL) {
          if (y === finalH) {
            blockId = isFreshwater ? BLOCK.SAND : (zone === 2 && detail > 0.55 ? BLOCK.CLAY : (fine > 0.68 ? BLOCK.GRAVEL : BLOCK.WET_SAND));
          } else if (y >= finalH - 2) {
            blockId = BLOCK.SAND;
          }
        } else if (finalH <= SEA_LEVEL + 3 && zone !== 3) {
          // Tropical sandy beach band
          if (y >= finalH - 2) blockId = BLOCK.SAND;
        } else if (zone === 1 || zone === 4 || zone === 5) {
          if (y === finalH) {
            blockId = (dPool < 1.18 || dOPool < 1.15) ? BLOCK.SAND : BLOCK.GRASS;
          } else if (y >= finalH - 3) {
            blockId = BLOCK.DIRT;
          }
        }

        // Underground ore veins
        if (blockId === BLOCK.STONE || blockId === BLOCK.BASALT) {
          const oreCoal = noise3D(x * 0.16, y * 0.18, z * 0.16, seed + 811);
          const oreIron = noise3D(x * 0.18, y * 0.2, z * 0.18, seed + 929);
          const oreGold = noise3D(x * 0.2, y * 0.22, z * 0.2, seed + 1217);
          if (y >= 3 && y <= 34 && oreCoal > (zone === 3 ? 0.72 : 0.77)) {
            blockId = BLOCK.COAL_ORE;
          } else if (y >= 3 && y <= (zone === 3 ? 38 : 26) && oreIron > (zone === 3 ? 0.74 : 0.79)) {
            blockId = BLOCK.IRON_ORE;
          } else if (y >= 3 && y <= (zone === 3 ? 34 : 18) && oreGold > (zone === 3 ? 0.78 : 0.85)) {
            blockId = BLOCK.GOLD_ORE;
          }
        }

        world.setBlockRaw(x, y, z, blockId);
      }

      // Fill water up to sea level
      for (let y = finalH + 1; y <= SEA_LEVEL; y++) {
        world.setBlockRaw(x, y, z, isFreshwater ? BLOCK.FRESHWATER : BLOCK.WATER);
      }
    }
  }

  // === Pass 2: Carve natural cliffside caves on Main Island & Volcano Island ===
  carveTunnel(world, 184, 24, 152, 166, 15, 140, 2.8, seed + 404);
  carveTunnel(world, 166, 15, 140, 148, 12, 150, 2.6, seed + 405);
  carveTunnel(world, 232, 23, 86, 250, 18, 76, 3.0, seed + 406);
  carveTunnel(world, 250, 18, 76, 262, 13, 68, 2.7, seed + 407);
  // Ensure ore veins visibly line main cave walls for exciting exploration
  world.setBlockRaw(178, 20, 147, BLOCK.COAL_ORE);
  world.setBlockRaw(177, 19, 147, BLOCK.COAL_ORE);
  world.setBlockRaw(169, 16, 142, BLOCK.IRON_ORE);
  world.setBlockRaw(168, 15, 141, BLOCK.IRON_ORE);
  world.setBlockRaw(251, 18, 73, BLOCK.GOLD_ORE);
  world.setBlockRaw(252, 18, 73, BLOCK.GOLD_ORE);
  world.setBlockRaw(248, 17, 74, BLOCK.IRON_ORE);
  world.setBlockRaw(247, 17, 74, BLOCK.IRON_ORE);

  // Guarantee accessible cave mouth markers on main island ridge (stone arch framing)
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = 0; dy <= 3; dy++) {
      world.setBlockRaw(184 + dx, 23 + dy, 153, BLOCK.AIR);
    }
  }
  world.setBlockRaw(183, 23, 152, BLOCK.TORCH);

  // === Pass 3: Coral reefs around Coral Atoll ===
  for (let i = 0; i < 65; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 5 + rng() * 34;
    const cx = Math.floor(coral.x + Math.cos(angle) * dist);
    const cz = Math.floor(coral.z + Math.sin(angle) * dist);
    if (cx < 8 || cx >= WORLD_SIZE - 8 || cz < 8 || cz >= WORLD_SIZE - 8) continue;
    const sy = heightMap[cz * WORLD_SIZE + cx];
    if (sy < SEA_LEVEL - 7 || sy >= SEA_LEVEL - 1) continue;
    const coralType = i % 3 === 0 ? BLOCK.CORAL_RED : i % 3 === 1 ? BLOCK.CORAL_TEAL : BLOCK.CORAL_GOLD;
    world.setBlockRaw(cx, sy + 1, cz, coralType);
    if (rng() > 0.45 && sy + 2 < SEA_LEVEL) {
      world.setBlockRaw(cx, sy + 2, cz, coralType);
    }
    if (rng() > 0.5) {
      world.setBlockRaw(cx + 1, sy + 1, cz, coralType);
    }
  }

  // Ensure a few rich clay patches on Coral Atoll shoreline
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const cx = coral.x + 18 + dx;
      const cz = coral.z - 6 + dz;
      const sy = heightMap[cz * WORLD_SIZE + cx];
      if (sy <= SEA_LEVEL) {
        world.setBlockRaw(cx, sy, cz, BLOCK.CLAY);
      }
    }
  }

  // === Pass 4: Trees, bushes, tall grass, sugarcane, wild wheat ===
  // Scenic starter palms framing the south beach spawn (without blocking spawn view!)
  const heroPalms = [
    [149, 200], [154, 194], [170, 199], [166, 192], [176, 192], [144, 190]
  ];
  for (const [px, pz] of heroPalms) {
    const sy = world.getHighestSolidY(px, pz);
    if (sy >= SEA_LEVEL + 1) {
      placePalmTree(world, px, sy + 1, pz, rng, true);
    }
  }

  // Scatter palm & oak trees across islands
  for (let attempt = 0; attempt < 460; attempt++) {
    const x = 18 + Math.floor(rng() * (WORLD_SIZE - 36));
    const z = 18 + Math.floor(rng() * (WORLD_SIZE - 36));
    const idx = z * WORLD_SIZE + x;
    const zone = islandMap[idx];
    if (zone === 0 || zone === 3) continue;
    // Keep spawn sightline open
    if (Math.hypot(x - 160, z - 203) < 9.5) continue;
    // Keep shipwreck footprint clear
    if (Math.hypot(x - shipwreck.x, z - shipwreck.z) < 13) continue;

    const y = world.getHighestSolidY(x, z);
    if (y < SEA_LEVEL + 1) continue;
    const ground = world.getBlock(x, y, z);
    if (world.getBlock(x, y + 1, z) !== BLOCK.AIR) continue;

    // Avoid crowding trunks
    if (hasNearbyLog(world, x, y + 1, z, 4)) continue;

    if (ground === BLOCK.SAND && (zone === 1 || zone === 2 || zone === 4)) {
      placePalmTree(world, x, y + 1, z, rng, rng() > 0.3);
    } else if (ground === BLOCK.GRASS && (zone === 1 || zone === 5 || zone === 4)) {
      if (zone === 1 && rng() > 0.45 && y >= SEA_LEVEL + 5) {
        placeOakTree(world, x, y + 1, z, rng);
      } else {
        placePalmTree(world, x, y + 1, z, rng, rng() > 0.4);
      }
    }
  }

  // Ground foliage: tall grass, berry bushes, wild wheat, sugarcane
  for (let z = 16; z < WORLD_SIZE - 16; z++) {
    for (let x = 16; x < WORLD_SIZE - 16; x++) {
      const idx = z * WORLD_SIZE + x;
      const zone = islandMap[idx];
      if (zone === 0 || zone === 3) continue;
      if (Math.hypot(x - 160, z - 203) < 7) continue;

      const y = heightMap[idx];
      if (y < SEA_LEVEL + 1) continue;
      if (world.getBlock(x, y + 1, z) !== BLOCK.AIR) continue;
      const g = world.getBlock(x, y, z);
      const r = rng();

      if (g === BLOCK.SAND && y === SEA_LEVEL + 1) {
        // Check adjacent freshwater for sugarcane
        if (hasAdjacentBlock(world, x, SEA_LEVEL, z, BLOCK.FRESHWATER) && r < 0.24) {
          world.setBlockRaw(x, y + 1, z, BLOCK.SUGARCANE);
          if (r < 0.12) world.setBlockRaw(x, y + 2, z, BLOCK.SUGARCANE);
        }
      } else if (g === BLOCK.GRASS) {
        if (zone === 5) {
          if (r < 0.045) {
            world.setBlockRaw(x, y + 1, z, BLOCK.BERRY_BUSH, 1);
            world.crops.set(coordKey(x, y + 1, z), { type: 'berry', stage: 1, timer: 0 });
          } else if (r < 0.075) {
            world.setBlockRaw(x, y + 1, z, BLOCK.WHEAT_CROP, 3);
            world.crops.set(coordKey(x, y + 1, z), { type: 'wheat', stage: 3, timer: 0 });
          } else if (r < 0.24) {
            world.setBlockRaw(x, y + 1, z, BLOCK.TALL_GRASS);
          }
        } else {
          if (r < 0.018) {
            world.setBlockRaw(x, y + 1, z, BLOCK.BERRY_BUSH, 1);
            world.crops.set(coordKey(x, y + 1, z), { type: 'berry', stage: 1, timer: 0 });
          } else if (r < 0.16) {
            world.setBlockRaw(x, y + 1, z, BLOCK.TALL_GRASS);
          }
        }
      }
    }
  }

  // Guarantee several ripe berry bushes near main island inland meadow & freshwater pool
  const guaranteedBerries = [
    [152, 180], [164, 179], [168, 174], [146, 172]
  ];
  for (const [bx, bz] of guaranteedBerries) {
    const by = world.getHighestSolidY(bx, bz);
    if (by > SEA_LEVEL) {
      world.setBlockRaw(bx, by, bz, BLOCK.GRASS);
      world.setBlockRaw(bx, by + 1, bz, BLOCK.BERRY_BUSH, 1);
      world.crops.set(coordKey(bx, by + 1, bz), { type: 'berry', stage: 1, timer: 0 });
    }
  }

  // === Pass 5: Shipwreck & Ancient Ruins on Shipwreck Island ===
  buildShipwreckAndRuins(world, shipwreck.x, shipwreck.z);

  // === Pass 6: Place two starter coconuts cleanly on open beach sand ===
  for (const [cx, cz] of [[158, 200], [163, 200]]) {
    const sy = world.getHighestSolidY(cx, cz);
    if (sy >= SEA_LEVEL + 1 && world.getBlock(cx, sy + 1, cz) === BLOCK.AIR) {
      world.setBlockRaw(cx, sy + 1, cz, BLOCK.COCONUT);
    }
  }

  // Compute safe spawn point on south sandy beach facing the palm grove & island center
  const spawnX = 160;
  const spawnZ = 204;
  const spawnY = world.getHighestSolidY(spawnX, spawnZ) + 1;
  world.spawn = { x: spawnX + 0.5, y: Math.max(SEA_LEVEL + 2, spawnY), z: spawnZ + 0.5 };
  world.markExploredAround(world.spawn.x, world.spawn.z, 3);

  // Initialize sky & block light propagation
  initializeWorldLighting(world);
  world.recordDeltas = true;

  return world;
}

function carveTunnel(world, x0, y0, z0, x1, y1, z1, radius, seed) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t + (noise2D(t * 5, 0.3, seed) - 0.5) * 3;
    const cy = y0 + (y1 - y0) * t;
    const cz = z0 + (z1 - z0) * t + (noise2D(0.7, t * 5, seed + 19) - 0.5) * 3;
    const r = Math.ceil(radius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.hypot(dx, dy * 1.15, dz);
          if (dist <= radius) {
            const wx = Math.floor(cx + dx);
            const wy = Math.floor(cy + dy);
            const wz = Math.floor(cz + dz);
            if (wy >= 3 && world.inBounds(wx, wy, wz)) {
              world.setBlockRaw(wx, wy, wz, BLOCK.AIR);
            }
          }
        }
      }
    }
  }
}

export function placePalmTree(world, x, y, z, rng, withCoconuts = true) {
  const trunkH = 5 + Math.floor(rng() * 3);
  const leanX = rng() > 0.5 ? (rng() > 0.5 ? 1 : -1) : 0;
  const leanZ = leanX === 0 && rng() > 0.5 ? (rng() > 0.5 ? 1 : -1) : 0;

  let tx = x;
  let tz = z;
  for (let i = 0; i < trunkH; i++) {
    if (i === 2 || i === 4) {
      tx += leanX;
      tz += leanZ;
    }
    world.setBlockRaw(tx, y + i, tz, BLOCK.PALM_LOG);
  }

  const topY = y + trunkH;
  // Center crown
  world.setBlockRaw(tx, topY, tz, BLOCK.PALM_LEAVES);
  // 4 arching tropical palm fronds
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dz] of dirs) {
    world.setBlockRaw(tx + dx, topY, tz + dz, BLOCK.PALM_LEAVES);
    world.setBlockRaw(tx + dx * 2, topY, tz + dz * 2, BLOCK.PALM_LEAVES);
    world.setBlockRaw(tx + dx * 2, topY - 1, tz + dz * 2, BLOCK.PALM_LEAVES);
    world.setBlockRaw(tx + dx * 3, topY - 1, tz + dz * 3, BLOCK.PALM_LEAVES);
    world.setBlockRaw(tx + dx * 3, topY - 2, tz + dz * 3, BLOCK.PALM_LEAVES);
  }
  // Diagonal frond tips
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    world.setBlockRaw(tx + dx, topY, tz + dz, BLOCK.PALM_LEAVES);
    world.setBlockRaw(tx + dx * 2, topY - 1, tz + dz * 2, BLOCK.PALM_LEAVES);
  }

  // Hanging coconuts underneath crown
  if (withCoconuts) {
    const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of spots) {
      if (rng() > 0.35) {
        const cx = tx + dx;
        const cy = topY - 1;
        const cz = tz + dz;
        if (world.getBlock(cx, cy, cz) === BLOCK.AIR) {
          world.setBlockRaw(cx, cy, cz, BLOCK.COCONUT);
        }
      }
    }
  }
}

function placeOakTree(world, x, y, z, rng) {
  const trunkH = 4 + Math.floor(rng() * 2);
  for (let i = 0; i < trunkH; i++) {
    world.setBlockRaw(x, y + i, z, BLOCK.OAK_LOG);
  }
  for (let dy = -1; dy <= 2; dy++) {
    const r = dy >= 1 ? 1 : 2;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && rng() > 0.4) continue;
        const lx = x + dx;
        const ly = y + trunkH + dy;
        const lz = z + dz;
        if (world.getBlock(lx, ly, lz) === BLOCK.AIR) {
          world.setBlockRaw(lx, ly, lz, BLOCK.JUNGLE_LEAVES);
        }
      }
    }
  }
}

function hasNearbyLog(world, x, y, z, r) {
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -2; dy <= 4; dy++) {
        const id = world.getBlock(x + dx, y + dy, z + dz);
        if (id === BLOCK.PALM_LOG || id === BLOCK.OAK_LOG) return true;
      }
    }
  }
  return false;
}

function hasAdjacentBlock(world, x, y, z, blockId) {
  return (
    world.getBlock(x + 1, y, z) === blockId ||
    world.getBlock(x - 1, y, z) === blockId ||
    world.getBlock(x, y, z + 1) === blockId ||
    world.getBlock(x, y, z - 1) === blockId
  );
}

function buildShipwreckAndRuins(world, cx, cz) {
  const groundY = Math.max(SEA_LEVEL + 1, world.getHighestSolidY(cx, cz));
  // Clear a small deck pad
  for (let dz = -6; dz <= 6; dz++) {
    for (let dx = -8; dx <= 8; dx++) {
      for (let dy = 1; dy <= 9; dy++) {
        world.setBlockRaw(cx + dx, groundY + dy, cz + dz, BLOCK.AIR);
      }
    }
  }

  // Wooden shipwreck hull tilted subtly into the sand
  for (let dx = -6; dx <= 6; dx++) {
    const halfW = Math.abs(dx) >= 5 ? 1 : Math.abs(dx) >= 3 ? 2 : 3;
    for (let dz = -halfW; dz <= halfW; dz++) {
      world.setBlockRaw(cx + dx, groundY, cz + dz, BLOCK.PLANKS);
      if (Math.abs(dz) === halfW || Math.abs(dx) === 6) {
        world.setBlockRaw(cx + dx, groundY + 1, cz + dz, BLOCK.OAK_LOG);
        if (dx <= 2 && Math.abs(dz) === halfW) {
          world.setBlockRaw(cx + dx, groundY + 2, cz + dz, BLOCK.PLANKS);
        }
      }
    }
  }
  // Broken mast + wooden stairs
  for (let dy = 1; dy <= 6; dy++) {
    world.setBlockRaw(cx, groundY + dy, cz, BLOCK.OAK_LOG);
  }
  world.setBlockRaw(cx + 1, groundY + 5, cz - 1, BLOCK.THATCH);
  world.setBlockRaw(cx + 1, groundY + 5, cz + 1, BLOCK.THATCH);
  world.setBlockRaw(cx + 1, groundY + 5, cz, BLOCK.THATCH);
  world.setBlockRaw(cx - 2, groundY + 1, cz, BLOCK.TORCH);

  // Treasure Chest #1 inside shipwreck bow
  const c1x = cx - 4, c1y = groundY + 1, c1z = cz;
  world.setBlockRaw(c1x, c1y, c1z, BLOCK.TREASURE_CHEST);
  world.chests.set(coordKey(c1x, c1y, c1z), makeLootChest([
    { item: 'iron_ingot', count: 6 },
    { item: 'gold_ingot', count: 3 },
    { item: 'glass_bottle', count: 4 },
    { item: 'compass', count: 1 },
    { item: 'wheat_seeds', count: 6 },
    { item: 'bread', count: 3 }
  ]));

  // Small stone ruin shrine nearby on same island
  const rx = cx + 10;
  const rz = cz - 8;
  const ry = Math.max(SEA_LEVEL + 1, world.getHighestSolidY(rx, rz));
  for (let dz = -2; dz <= 2; dz++) {
    for (let dx = -2; dx <= 2; dx++) {
      world.setBlockRaw(rx + dx, ry, rz + dz, BLOCK.STONE_BRICKS);
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) {
        world.setBlockRaw(rx + dx, ry + 1, rz + dz, BLOCK.STONE_BRICKS);
        world.setBlockRaw(rx + dx, ry + 2, rz + dz, BLOCK.STONE_BRICKS);
        world.setBlockRaw(rx + dx, ry + 3, rz + dz, BLOCK.TORCH);
      }
    }
  }
  const c2x = rx, c2y = ry + 1, c2z = rz;
  world.setBlockRaw(c2x, c2y, c2z, BLOCK.TREASURE_CHEST);
  world.chests.set(coordKey(c2x, c2y, c2z), makeLootChest([
    { item: 'iron_pickaxe', count: 1, durability: 280 },
    { item: 'fishing_rod', count: 1, durability: 80 },
    { item: 'coal', count: 8 },
    { item: 'berry_seeds', count: 5 },
    { item: 'island_stew', count: 2 },
    { item: 'wooden_bucket', count: 1 }
  ]));
}

function makeLootChest(items) {
  const slots = new Array(18).fill(null);
  items.forEach((entry, i) => {
    if (i < 18) slots[i] = { ...entry };
  });
  return slots;
}
