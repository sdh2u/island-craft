import { BLOCK, isSolidBlock, isLiquidBlock } from '../data/blocks.js';
import { WORLD_SIZE, SEA_LEVEL } from '../world/constants.js';

// Swept AABB player physics with Shift Sprint, Ctrl/C Sneak ledge-guard & dive,
// swimming, stair step-up, and F-key wooden raft boarding/sailing/dismounting.

export class PlayerPhysics {
  constructor(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.z = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    this.width = 0.6;
    this.height = 1.8;
    this.halfW = 0.3;

    // Facing & camera angles
    // Slight scenic angle looking NE across palms, beach, turquoise bay & coral island
    this.cameraYaw = -0.68;
    this.cameraPitch = -0.18;
    this.facingYaw = -0.68;

    this.onGround = false;
    this.inWater = false;
    this.headUnderwater = false;
    this.sprinting = false;
    this.sneaking = false;
    this.aboardRaftId = null;

    this.fallStartY = null;
    this.stepAccum = 0;
  }

  getAABB(x = this.x, y = this.y, z = this.z) {
    return {
      minX: x - this.halfW,
      maxX: x + this.halfW,
      minY: y,
      maxY: y + this.height,
      minZ: z - this.halfW,
      maxZ: z + this.halfW
    };
  }

  collidesAt(world, x, y, z) {
    const minX = Math.floor(x - this.halfW + 0.001);
    const maxX = Math.floor(x + this.halfW - 0.001);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + this.height - 0.001);
    const minZ = Math.floor(z - this.halfW + 0.001);
    const maxZ = Math.floor(z + this.halfW - 0.001);

    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const b = world.getBlock(bx, by, bz);
          const m = world.getMeta(bx, by, bz);
          if (isSolidBlock(b, m)) {
            if (b === BLOCK.STAIRS_WOOD) {
              // Step allows walking up easily
              if (y >= by + 0.52) continue;
            }
            return true;
          }
        }
      }
    }
    return false;
  }

  hasGroundSupport(world, x, y, z) {
    const minX = Math.floor(x - this.halfW + 0.02);
    const maxX = Math.floor(x + this.halfW - 0.02);
    const minZ = Math.floor(z - this.halfW + 0.02);
    const maxZ = Math.floor(z + this.halfW - 0.02);
    const by = Math.floor(y - 0.12);
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (isSolidBlock(world.getBlock(bx, by, bz), world.getMeta(bx, by, bz))) {
          return true;
        }
      }
    }
    return false;
  }

  findNearbyRaft(world, maxDist = 4.6) {
    let best = null;
    let bestD = maxDist;
    for (const r of world.rafts) {
      const d = Math.hypot(r.x - this.x, r.y - this.y, r.z - this.z);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  toggleRaft(world) {
    if (this.aboardRaftId !== null) {
      const raft = world.rafts.find((r) => r.id === this.aboardRaftId);
      this.aboardRaftId = null;
      if (raft) {
        // Prefer stepping onto nearby dry land; else hover gently beside raft in water
        const offsets = [
          [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6],
          [2.2, 1.5], [-2.2, 1.5], [1.5, -2.2], [-1.5, -2.2]
        ];
        for (const [ox, oz] of offsets) {
          const tx = raft.x + ox;
          const tz = raft.z + oz;
          const gy = world.getHighestSolidY(tx, tz);
          if (gy >= SEA_LEVEL && !this.collidesAt(world, tx, gy + 1.05, tz)) {
            this.x = tx;
            this.y = gy + 1.05;
            this.z = tz;
            this.vx = this.vy = this.vz = 0;
            return { mounted: false, text: '已登岸' };
          }
        }
        this.x = raft.x + 1.4;
        this.y = SEA_LEVEL + 0.35;
        this.z = raft.z;
      }
      return { mounted: false, text: '已离开木筏' };
    }

    const raft = this.findNearbyRaft(world, 4.8);
    if (!raft) return null;
    this.aboardRaftId = raft.id;
    this.x = raft.x;
    this.y = raft.y + 0.25;
    this.z = raft.z;
    this.vx = this.vy = this.vz = 0;
    this.onGround = true;
    return { mounted: true, text: '已登上木筏（WASD划行，F下筏）' };
  }

  update(dt, world, input, callbacks = {}) {
    const { onFallDamage, onStep } = callbacks;

    // === Raft Sailing Mode ===
    if (this.aboardRaftId !== null) {
      const raft = world.rafts.find((r) => r.id === this.aboardRaftId);
      if (!raft) {
        this.aboardRaftId = null;
      } else {
        const fwd = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
        const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        raft.yaw += turn * dt * 2.1;
        const speed = input.sprint ? 8.6 : 6.4;
        const vx = -Math.sin(raft.yaw) * fwd * speed;
        const vz = -Math.cos(raft.yaw) * fwd * speed;
        const nx = raft.x + vx * dt;
        const nz = raft.z + vz * dt;
        if (nx > 6 && nx < WORLD_SIZE - 6 && nz > 6 && nz < WORLD_SIZE - 6) {
          if (isLiquidBlock(world.getBlock(nx, SEA_LEVEL, nz)) && !isSolidBlock(world.getBlock(nx, SEA_LEVEL + 1, nz))) {
            raft.x = nx;
            raft.z = nz;
          }
        }
        raft.y = SEA_LEVEL + 0.85;
        this.x = raft.x;
        this.y = raft.y + 0.22;
        this.z = raft.z;
        this.vx = vx;
        this.vz = vz;
        this.vy = 0;
        this.facingYaw = raft.yaw;
        this.inWater = false;
        this.headUnderwater = false;
        this.onGround = true;
        this.sprinting = input.sprint && Math.abs(fwd) > 0;
        this.sneaking = false;
        return;
      }
    }

    // Check water immersion
    const footBlock = world.getBlock(this.x, this.y + 0.2, this.z);
    const chestBlock = world.getBlock(this.x, this.y + 1.0, this.z);
    const headBlock = world.getBlock(this.x, this.y + 1.58, this.z);
    this.inWater = isLiquidBlock(footBlock) || isLiquidBlock(chestBlock);
    this.headUnderwater = isLiquidBlock(headBlock);

    this.sneaking = input.sneak;
    this.sprinting = input.sprint && !this.sneaking && (input.forward || input.back || input.left || input.right);

    // Horizontal wish direction relative to cameraYaw
    const fwdX = -Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    let mx = 0;
    let mz = 0;
    if (input.forward) { mx += fwdX; mz += fwdZ; }
    if (input.back) { mx -= fwdX; mz -= fwdZ; }
    if (input.right) { mx += rightX; mz += rightZ; }
    if (input.left) { mx -= rightX; mz -= rightZ; }
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0) {
      mx /= mLen;
      mz /= mLen;
    }

    // Character facing: align with camera while aiming, else smoothly turn into movement direction
    if (input.aiming) {
      this.facingYaw = this.cameraYaw;
    } else if (mLen > 0.01) {
      const targetYaw = Math.atan2(-mx, -mz);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 12);
    }

    const moveSpeed = this.inWater
      ? (this.sprinting ? 4.4 : 3.3)
      : (this.sneaking ? 2.15 : (this.sprinting ? 6.8 : 4.5));

    this.vx = mx * moveSpeed;
    this.vz = mz * moveSpeed;

    // Vertical velocity (gravity / jump / swimming)
    if (this.inWater) {
      this.fallStartY = null;
      if (input.jump) {
        this.vy = 4.2;
      } else if (input.sneak) {
        this.vy = -3.8;
      } else {
        this.vy += (-3.6 - this.vy) * Math.min(1, dt * 5);
        // Buoyantly float near surface when idle
        if (chestBlock !== BLOCK.AIR && isLiquidBlock(chestBlock)) {
          this.vy = Math.max(this.vy, -0.6);
        }
      }
    } else {
      if (this.onGround && input.jump) {
        this.vy = 8.45;
        this.onGround = false;
      }
      this.vy -= 23.0 * dt;
      if (this.vy < -28) this.vy = -28;
    }

    // Horizontal move with stair step-up & Ctrl sneak ledge-guard
    const stepX = this.vx * dt;
    if (stepX !== 0) {
      const nx = Math.max(2, Math.min(WORLD_SIZE - 2, this.x + stepX));
      if (!this.collidesAt(world, nx, this.y, this.z)) {
        if (!this.sneaking || !this.onGround || this.hasGroundSupport(world, nx, this.y, this.z)) {
          this.x = nx;
        }
      } else if (this.onGround && !this.collidesAt(world, nx, this.y + 0.6, this.z)) {
        this.x = nx;
        this.y += 0.6;
      } else if (this.onGround && !this.collidesAt(world, nx, this.y + 1.02, this.z) && world.getBlock(Math.floor(nx), Math.floor(this.y), Math.floor(this.z)) === BLOCK.STAIRS_WOOD) {
        this.x = nx;
        this.y += 1.02;
      }
    }

    const stepZ = this.vz * dt;
    if (stepZ !== 0) {
      const nz = Math.max(2, Math.min(WORLD_SIZE - 2, this.z + stepZ));
      if (!this.collidesAt(world, this.x, this.y, nz)) {
        if (!this.sneaking || !this.onGround || this.hasGroundSupport(world, this.x, this.y, nz)) {
          this.z = nz;
        }
      } else if (this.onGround && !this.collidesAt(world, this.x, this.y + 0.6, nz)) {
        this.z = nz;
        this.y += 0.6;
      } else if (this.onGround && !this.collidesAt(world, this.x, this.y + 1.02, nz) && world.getBlock(Math.floor(this.x), Math.floor(this.y), Math.floor(nz)) === BLOCK.STAIRS_WOOD) {
        this.z = nz;
        this.y += 1.02;
      }
    }

    // Vertical move
    const prevGround = this.onGround;
    const ny = this.y + this.vy * dt;
    if (this.collidesAt(world, this.x, ny, this.z)) {
      if (this.vy < 0) {
        // Landed
        const snapped = Math.floor(this.y) + 0.001;
        this.y = this.collidesAt(world, this.x, snapped, this.z) ? Math.ceil(ny) : snapped;
        if (!prevGround && this.fallStartY !== null && !this.inWater) {
          const fell = this.fallStartY - this.y;
          if (fell > 4.6 && onFallDamage) {
            onFallDamage(Math.min(45, (fell - 4.0) * 6.5));
          }
        }
        this.fallStartY = null;
        this.onGround = true;
      } else {
        this.onGround = false;
      }
      this.vy = 0;
    } else {
      if (prevGround && this.vy < 0) {
        this.fallStartY = this.y;
      }
      this.y = ny;
      this.onGround = false;
    }

    if (this.y < 1.5) {
      this.y = 2.0;
      this.vy = 0;
    }

    // Footstep sound trigger
    const speed = Math.hypot(this.vx, this.vz);
    if ((this.onGround || this.inWater) && speed > 0.6) {
      this.stepAccum += dt * (this.sprinting ? 1.45 : 1.0);
      if (this.stepAccum >= 0.36) {
        this.stepAccum = 0;
        if (onStep) {
          const gb = this.inWater ? BLOCK.WATER : world.getBlock(this.x, this.y - 0.15, this.z);
          onStep(gb);
        }
      }
    }
  }

  getSurfaceMaterial(world) {
    return this.inWater ? BLOCK.WATER : world.getBlock(this.x, this.y - 0.15, this.z);
  }

  exportState() {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      cameraYaw: this.cameraYaw,
      cameraPitch: this.cameraPitch,
      facingYaw: this.facingYaw,
      aboardRaftId: this.aboardRaftId
    };
  }

  applyState(s) {
    if (!s) return;
    if (typeof s.x === 'number') this.x = s.x;
    if (typeof s.y === 'number') this.y = s.y;
    if (typeof s.z === 'number') this.z = s.z;
    if (typeof s.cameraYaw === 'number') this.cameraYaw = s.cameraYaw;
    if (typeof s.cameraPitch === 'number') this.cameraPitch = s.cameraPitch;
    if (typeof s.facingYaw === 'number') this.facingYaw = s.facingYaw;
    this.aboardRaftId = typeof s.aboardRaftId === 'number' ? s.aboardRaftId : null;
    this.vx = this.vy = this.vz = 0;
  }
}
