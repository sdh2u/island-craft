import { BLOCK, isOpaqueBlock, getBlockDef } from '../data/blocks.js';
import { WORLD_SIZE, CHUNK_SIZE, CHUNK_HEIGHT, CHUNKS_PER_AXIS } from './constants.js';

// Light packing inside Uint8Array: high nibble (bits 4..7) = sky light (0..15), low nibble (bits 0..3) = block light (0..15)
export function packLight(sky, block) {
  return ((sky & 0xf) << 4) | (block & 0xf);
}

export function getSkyLight(packed) {
  return (packed >> 4) & 0xf;
}

export function getBlockLight(packed) {
  return packed & 0xf;
}

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1]
];

export function computeChunkSkylight(world, cx, cz) {
  const chunk = world.getChunk(cx, cz);
  if (!chunk) return;
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const queue = [];

  for (let lz = 0; lz < CHUNK_SIZE; lz++) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      let sky = 15;
      for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const idx = (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
        const id = chunk.blocks[idx];
        if (isOpaqueBlock(id)) {
          sky = 0;
        } else if (id === BLOCK.WATER || id === BLOCK.FRESHWATER) {
          sky = Math.max(0, sky - 2);
        } else if (id === BLOCK.PALM_LEAVES || id === BLOCK.JUNGLE_LEAVES) {
          sky = Math.max(0, sky - 1);
        }
        const bl = getBlockDef(id).lightLevel || 0;
        chunk.light[idx] = packLight(sky, bl);
        if (bl > 0) {
          queue.push(x0 + lx, y, z0 + lz, bl);
        }
      }
    }
  }

  // Spread local block light within chunk & immediate neighborhood
  let head = 0;
  while (head < queue.length) {
    const x = queue[head++];
    const y = queue[head++];
    const z = queue[head++];
    const level = queue[head++];
    if (level <= 1) continue;
    const nextLevel = level - 1;
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (!world.inBounds(nx, ny, nz)) continue;
      if (Math.abs(nx - (x0 + 8)) > 20 || Math.abs(nz - (z0 + 8)) > 20) continue;
      const nid = world.getBlock(nx, ny, nz);
      if (isOpaqueBlock(nid)) continue;
      const curPacked = world.getLightPacked(nx, ny, nz);
      const curBlock = getBlockLight(curPacked);
      if (nextLevel > curBlock) {
        world.setLightPacked(nx, ny, nz, packLight(getSkyLight(curPacked), nextLevel));
        queue.push(nx, ny, nz, nextLevel);
      }
    }
  }
}

export function initializeWorldLighting(world) {
  for (let cz = 0; cz < CHUNKS_PER_AXIS; cz++) {
    for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
      computeChunkSkylight(world, cx, cz);
    }
  }
  // Second pass: softly spread skylight horizontally under overhangs/caves
  for (let cz = 0; cz < CHUNKS_PER_AXIS; cz++) {
    for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
      spreadHorizontalSkylight(world, cx, cz);
    }
  }
}

function spreadHorizontalSkylight(world, cx, cz) {
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const queue = [];
  for (let lz = 0; lz < CHUNK_SIZE; lz++) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = x0 + lx;
      const wz = z0 + lz;
      for (let y = CHUNK_HEIGHT - 1; y >= 1; y--) {
        const p = world.getLightPacked(wx, y, wz);
        const sky = getSkyLight(p);
        if (sky < 14) continue;
        // Only seed nodes adjacent to darker open space (cave mouths / overhangs)
        for (const [dx, dy, dz] of DIRS) {
          const nx = wx + dx;
          const ny = y + dy;
          const nz = wz + dz;
          if (!world.inBounds(nx, ny, nz)) continue;
          if (isOpaqueBlock(world.getBlock(nx, ny, nz))) continue;
          if (getSkyLight(world.getLightPacked(nx, ny, nz)) < sky - 1) {
            queue.push(wx, y, wz, sky);
            break;
          }
        }
      }
    }
  }

  let head = 0;
  while (head < queue.length) {
    const x = queue[head++];
    const y = queue[head++];
    const z = queue[head++];
    const level = queue[head++];
    if (level <= 1) continue;
    const nextLevel = level - 1;
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (!world.inBounds(nx, ny, nz)) continue;
      if (isOpaqueBlock(world.getBlock(nx, ny, nz))) continue;
      const curPacked = world.getLightPacked(nx, ny, nz);
      const curSky = getSkyLight(curPacked);
      if (nextLevel > curSky) {
        world.setLightPacked(nx, ny, nz, packLight(nextLevel, getBlockLight(curPacked)));
        queue.push(nx, ny, nz, nextLevel);
      }
    }
  }
}

// Fast incremental local relight around an edited block (torches, campfires, digging, roofs)
export function relightAround(world, wx, wy, wz, radius = 15) {
  const minX = Math.max(0, wx - radius);
  const maxX = Math.min(WORLD_SIZE - 1, wx + radius);
  const minZ = Math.max(0, wz - radius);
  const maxZ = Math.min(WORLD_SIZE - 1, wz + radius);
  const minY = Math.max(0, wy - radius);
  const maxY = Math.min(CHUNK_HEIGHT - 1, wy + radius);

  const skyQueue = [];
  const blockQueue = [];

  // Recompute vertical skylight in affected columns
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      let sky = 15;
      for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const id = world.getBlock(x, y, z);
        if (isOpaqueBlock(id)) {
          sky = 0;
        } else if (id === BLOCK.WATER || id === BLOCK.FRESHWATER) {
          sky = Math.max(0, sky - 2);
        } else if (id === BLOCK.PALM_LEAVES || id === BLOCK.JUNGLE_LEAVES) {
          sky = Math.max(0, sky - 1);
        }
        const bl = (y >= minY && y <= maxY)
          ? (getBlockDef(id).lightLevel || 0)
          : getBlockLight(world.getLightPacked(x, y, z));
        if (y >= minY && y <= maxY) {
          world.setLightPacked(x, y, z, packLight(sky, bl));
          if (sky > 1) skyQueue.push(x, y, z, sky);
          if (bl > 0) blockQueue.push(x, y, z, bl);
        } else {
          world.setLightPacked(x, y, z, packLight(sky, bl));
        }
      }
      world.markDirtyAt(x, z);
    }
  }

  // Seed boundary lights from outside the box
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (const x of [minX - 1, maxX + 1]) {
        if (!world.inBounds(x, y, z)) continue;
        const p = world.getLightPacked(x, y, z);
        const s = getSkyLight(p);
        const b = getBlockLight(p);
        if (s > 1) skyQueue.push(x, y, z, s);
        if (b > 1) blockQueue.push(x, y, z, b);
      }
    }
  }
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (const z of [minZ - 1, maxZ + 1]) {
        if (!world.inBounds(x, y, z)) continue;
        const p = world.getLightPacked(x, y, z);
        const s = getSkyLight(p);
        const b = getBlockLight(p);
        if (s > 1) skyQueue.push(x, y, z, s);
        if (b > 1) blockQueue.push(x, y, z, b);
      }
    }
  }

  let head = 0;
  while (head < skyQueue.length) {
    const x = skyQueue[head++];
    const y = skyQueue[head++];
    const z = skyQueue[head++];
    const level = skyQueue[head++];
    if (level <= 1) continue;
    const nextLevel = level - 1;
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || nz < minZ || nz > maxZ) continue;
      if (isOpaqueBlock(world.getBlock(nx, ny, nz))) continue;
      const curPacked = world.getLightPacked(nx, ny, nz);
      if (nextLevel > getSkyLight(curPacked)) {
        world.setLightPacked(nx, ny, nz, packLight(nextLevel, getBlockLight(curPacked)));
        skyQueue.push(nx, ny, nz, nextLevel);
      }
    }
  }

  head = 0;
  while (head < blockQueue.length) {
    const x = blockQueue[head++];
    const y = blockQueue[head++];
    const z = blockQueue[head++];
    const level = blockQueue[head++];
    if (level <= 1) continue;
    const nextLevel = level - 1;
    for (const [dx, dy, dz] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || nz < minZ || nz > maxZ) continue;
      if (isOpaqueBlock(world.getBlock(nx, ny, nz))) continue;
      const curPacked = world.getLightPacked(nx, ny, nz);
      if (nextLevel > getBlockLight(curPacked)) {
        world.setLightPacked(nx, ny, nz, packLight(getSkyLight(curPacked), nextLevel));
        blockQueue.push(nx, ny, nz, nextLevel);
      }
    }
  }
}
