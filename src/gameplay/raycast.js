import { BLOCK, isLiquidBlock, getBlockDef } from '../data/blocks.js';

// Exact Amanatides-Woo DDA voxel raycaster.
// Supports skipping voxels inside the player's own AABB (for crisp third-person aiming).

export function raycastVoxels(world, origin, dir, maxDist = 14, options = {}) {
  const { includeLiquids = false, ignoreAABB = null, playerPos = null, maxPlayerDist = Infinity } = options;

  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX = stepX > 0 ? (x + 1 - origin.x) * tDeltaX : stepX < 0 ? (origin.x - x) * tDeltaX : Infinity;
  let tMaxY = stepY > 0 ? (y + 1 - origin.y) * tDeltaY : stepY < 0 ? (origin.y - y) * tDeltaY : Infinity;
  let tMaxZ = stepZ > 0 ? (z + 1 - origin.z) * tDeltaZ : stepZ < 0 ? (origin.z - z) * tDeltaZ : Infinity;

  let nx = 0, ny = 0, nz = 0;
  let dist = 0;

  for (let steps = 0; steps < 96 && dist <= maxDist; steps++) {
    if (world.inBounds(x, y, z)) {
      const id = world.getBlock(x, y, z);
      const def = getBlockDef(id);
      const isLiq = isLiquidBlock(id);

      const hittable = id !== BLOCK.AIR && (includeLiquids || !isLiq) && def.shape !== 'none';
      if (hittable) {
        const insidePlayer = ignoreAABB && (
          x + 1 > ignoreAABB.minX && x < ignoreAABB.maxX &&
          y + 1 > ignoreAABB.minY && y < ignoreAABB.maxY &&
          z + 1 > ignoreAABB.minZ && z < ignoreAABB.maxZ
        );
        if (!insidePlayer) {
          if (playerPos) {
            const pDist = Math.hypot(x + 0.5 - playerPos.x, y + 0.5 - (playerPos.y + 1.1), z + 0.5 - playerPos.z);
            if (pDist > maxPlayerDist) {
              // Keep marching or stop if we're moving away
              if (dist > 10) return null;
            } else {
              return { x, y, z, nx, ny, nz, blockId: id, isLiquid: isLiq, distance: dist, playerDist: pDist };
            }
          } else {
            return { x, y, z, nx, ny, nz, blockId: id, isLiquid: isLiq, distance: dist };
          }
        }
      }
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX; ny = 0; nz = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0; ny = 0; nz = -stepZ;
      }
    }
  }
  return null;
}
