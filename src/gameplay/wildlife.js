import { BLOCK, isSolidBlock } from '../data/blocks.js';
import { SEA_LEVEL, WORLD_SIZE, LANDMARKS } from '../world/constants.js';

// Lightweight ecosystem AI: swimming fish schools, beach crabs, island pigs & chickens, gliding seagulls.

export class WildlifeSystem {
  constructor() {
    this.entities = [];
    this.nextId = 1;
    this.initialized = false;
  }

  populate(world) {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Fish schools near main island coast & coral atoll
    this.spawnFishSchool(world, 160, 218, 8);
    this.spawnFishSchool(world, 198, 200, 6);
    this.spawnFishSchool(world, LANDMARKS[1].x, LANDMARKS[1].z, 10);

    // 2. Beach crabs along south shore
    for (let i = 0; i < 8; i++) {
      const x = 138 + i * 7;
      const z = 204 + (i % 3) * 3;
      const y = world.getHighestSolidY(x, z);
      if (y >= SEA_LEVEL + 1 && y <= SEA_LEVEL + 3) {
        this.entities.push({
          id: this.nextId++,
          type: 'crab',
          hp: 6,
          x: x + 0.5,
          y: y + 1,
          z: z + 0.5,
          yaw: Math.random() * Math.PI * 2,
          timer: Math.random() * 3,
          fleeTimer: 0,
          drops: [{ item: 'raw_crab', count: 1 }]
        });
      }
    }

    // 3. Island pigs & chickens on main island meadow & orchard island
    const animalSpots = [
      [154, 178, 'pig'], [167, 172, 'pig'], [148, 164, 'pig'],
      [162, 182, 'chicken'], [158, 176, 'chicken'], [172, 176, 'chicken'],
      [LANDMARKS[4].x + 6, LANDMARKS[4].z + 8, 'pig'],
      [LANDMARKS[4].x - 5, LANDMARKS[4].z + 4, 'chicken']
    ];
    for (const [ax, az, type] of animalSpots) {
      const y = world.getHighestSolidY(ax, az);
      if (y > SEA_LEVEL) {
        this.entities.push({
          id: this.nextId++,
          type,
          hp: type === 'pig' ? 12 : 8,
          x: ax + 0.5,
          y: y + 1,
          z: az + 0.5,
          yaw: Math.random() * Math.PI * 2,
          timer: Math.random() * 4,
          fleeTimer: 0,
          drops: [{ item: 'raw_meat', count: type === 'pig' ? 2 : 1 }]
        });
      }
    }

    // 4. Gliding seagulls overhead
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      this.entities.push({
        id: this.nextId++,
        type: 'seagull',
        hp: 99,
        x: 160 + Math.cos(angle) * (28 + (i % 3) * 14),
        y: 38 + (i % 4) * 3,
        z: 170 + Math.sin(angle) * (28 + (i % 3) * 14),
        yaw: angle,
        orbitCenterX: i < 5 ? 160 : LANDMARKS[1].x,
        orbitCenterZ: i < 5 ? 175 : LANDMARKS[1].z,
        orbitR: 22 + (i % 3) * 12,
        orbitAngle: angle,
        speed: 0.22 + (i % 3) * 0.05
      });
    }
  }

  spawnFishSchool(world, cx, cz, count) {
    for (let i = 0; i < count; i++) {
      const x = cx + (Math.random() - 0.5) * 18;
      const z = cz + (Math.random() - 0.5) * 18;
      if (x < 8 || x >= WORLD_SIZE - 8 || z < 8 || z >= WORLD_SIZE - 8) continue;
      if (world.getBlock(x, SEA_LEVEL, z) === BLOCK.WATER) {
        this.entities.push({
          id: this.nextId++,
          type: 'fish',
          variant: i % 3,
          hp: 4,
          x,
          y: SEA_LEVEL - 0.4 - Math.random() * 0.8,
          z,
          yaw: Math.random() * Math.PI * 2,
          timer: 1 + Math.random() * 3,
          homeX: cx,
          homeZ: cz,
          drops: [{ item: i % 3 === 0 ? 'raw_fish' : 'tropical_fish', count: 1 }]
        });
      }
    }
  }

  hasFishNear(x, z, radius = 8) {
    for (const e of this.entities) {
      if (e.type === 'fish' && Math.hypot(e.x - x, e.z - z) <= radius) return true;
    }
    return false;
  }

  findTargetAlongRay(origin, dir, playerPos, maxDist = 4.6) {
    let best = null;
    let bestT = maxDist + 10;
    for (const e of this.entities) {
      if (e.type === 'seagull' || e.type === 'fish') continue;
      const cx = e.x;
      const cy = e.y + (e.type === 'crab' ? 0.22 : 0.45);
      const cz = e.z;
      const pDist = Math.hypot(cx - playerPos.x, cy - (playerPos.y + 1.0), cz - playerPos.z);
      if (pDist > maxDist) continue;
      const ox = cx - origin.x;
      const oy = cy - origin.y;
      const oz = cz - origin.z;
      const proj = ox * dir.x + oy * dir.y + oz * dir.z;
      if (proj < 0) continue;
      const perpSq = (ox * ox + oy * oy + oz * oz) - proj * proj;
      const hitR = e.type === 'pig' ? 0.65 : 0.48;
      if (perpSq <= hitR * hitR && proj < bestT) {
        bestT = proj;
        best = e;
      }
    }
    return best;
  }

  hitEntity(entity, damage, fromX, fromZ) {
    entity.hp -= damage;
    entity.fleeTimer = 3.0;
    entity.yaw = Math.atan2(fromX - entity.x, fromZ - entity.z) + Math.PI;
    if (entity.hp <= 0) {
      this.entities = this.entities.filter((e) => e.id !== entity.id);
      return entity.drops || [];
    }
    return null;
  }

  update(dt, world, bobberPos = null) {
    for (const e of this.entities) {
      if (e.type === 'seagull') {
        e.orbitAngle += dt * e.speed;
        const nx = e.orbitCenterX + Math.cos(e.orbitAngle) * e.orbitR;
        const nz = e.orbitCenterZ + Math.sin(e.orbitAngle) * e.orbitR;
        e.yaw = Math.atan2(e.x - nx, e.z - nz);
        e.x = nx;
        e.z = nz;
        continue;
      }

      if (e.type === 'fish') {
        e.timer -= dt;
        if (bobberPos && Math.hypot(bobberPos.x - e.x, bobberPos.z - e.z) < 9) {
          // Gently swim toward player's fishing bobber
          e.yaw = Math.atan2(e.x - bobberPos.x, e.z - bobberPos.z);
        } else if (e.timer <= 0) {
          e.timer = 2 + Math.random() * 3;
          if (Math.hypot(e.x - e.homeX, e.z - e.homeZ) > 14) {
            e.yaw = Math.atan2(e.x - e.homeX, e.z - e.homeZ);
          } else {
            e.yaw += (Math.random() - 0.5) * 1.8;
          }
        }
        const nx = e.x - Math.sin(e.yaw) * 1.2 * dt;
        const nz = e.z - Math.cos(e.yaw) * 1.2 * dt;
        if (world.getBlock(nx, SEA_LEVEL, nz) === BLOCK.WATER) {
          e.x = nx;
          e.z = nz;
        } else {
          e.yaw += Math.PI * 0.7;
        }
        continue;
      }

      // Ground critters (crab, pig, chicken)
      if (e.fleeTimer > 0) e.fleeTimer -= dt;
      e.timer -= dt;
      if (e.timer <= 0) {
        e.timer = 1.6 + Math.random() * 3.5;
        e.yaw += (Math.random() - 0.5) * 2.4;
      }
      const speed = e.fleeTimer > 0 ? 2.6 : (e.type === 'crab' ? 0.55 : 0.75);
      const nx = e.x - Math.sin(e.yaw) * speed * dt;
      const nz = e.z - Math.cos(e.yaw) * speed * dt;
      const ix = Math.floor(nx);
      const iz = Math.floor(nz);
      const curY = Math.floor(e.y);
      const groundHere = world.getBlock(ix, curY - 1, iz);
      const blockAtFoot = world.getBlock(ix, curY, iz);
      if (isSolidBlock(groundHere) && !isSolidBlock(blockAtFoot) && curY >= SEA_LEVEL + 1) {
        e.x = nx;
        e.z = nz;
      } else {
        e.yaw += Math.PI * 0.65;
      }
    }
  }
}
