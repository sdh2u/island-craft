import { BLOCK, isOpaqueBlock } from '../data/blocks.js';

// Survival stats engine: Health, Hunger, Thirst, Oxygen, Nighttime Warmth.
// Balanced for cozy long-term island living (no instant unfair deaths).

export class SurvivalSystem {
  constructor() {
    this.health = 100;
    this.hunger = 100;
    this.thirst = 100;
    this.oxygen = 100;
    this.warmth = 80; // 0..100 (cold below 25)
    this.dead = false;
    this.lastDamageReason = '';
  }

  resetVitals() {
    this.health = 100;
    this.hunger = 90;
    this.thirst = 90;
    this.oxygen = 100;
    this.warmth = 80;
    this.dead = false;
    this.lastDamageReason = '';
  }

  applyFood(foodEffect) {
    if (!foodEffect) return;
    if (foodEffect.health) this.health = Math.min(100, this.health + foodEffect.health);
    if (foodEffect.hunger) this.hunger = Math.max(0, Math.min(100, this.hunger + foodEffect.hunger));
    if (foodEffect.thirst) this.thirst = Math.max(0, Math.min(100, this.thirst + foodEffect.thirst));
    if (foodEffect.warmth) this.warmth = Math.min(100, this.warmth + foodEffect.warmth);
  }

  checkWarmthSources(world, px, py, pz) {
    const ix = Math.floor(px);
    const iy = Math.floor(py + 1);
    const iz = Math.floor(pz);
    let nearFire = false;
    let hasRoof = false;

    for (let dy = 1; dy <= 5; dy++) {
      if (isOpaqueBlock(world.getBlock(ix, iy + dy, iz))) {
        hasRoof = true;
        break;
      }
    }

    for (let dz = -6; dz <= 6 && !nearFire; dz++) {
      for (let dx = -6; dx <= 6 && !nearFire; dx++) {
        for (let dy = -2; dy <= 3; dy++) {
          const b = world.getBlock(ix + dx, iy + dy, iz + dz);
          if (b === BLOCK.CAMPFIRE || b === BLOCK.FURNACE || b === BLOCK.TORCH) {
            nearFire = true;
            break;
          }
        }
      }
    }
    return { nearFire, hasRoof };
  }

  update(dt, ctx) {
    if (this.dead) return;
    const { world, x, y, z, sprinting, headUnderwater, isNight, isRaining } = ctx;

    // Hunger & thirst gently drain over time (faster when sprinting)
    const sprintMult = sprinting ? 1.8 : 1.0;
    this.hunger = Math.max(0, this.hunger - dt * 0.22 * sprintMult);
    this.thirst = Math.max(0, this.thirst - dt * 0.30 * sprintMult);

    // Underwater oxygen
    if (headUnderwater) {
      this.oxygen = Math.max(0, this.oxygen - dt * 7.8);
    } else {
      this.oxygen = Math.min(100, this.oxygen + dt * 28);
    }

    // Warmth (tropical days warm you up; nights/rain chill you unless near fire or indoors)
    const { nearFire, hasRoof } = this.checkWarmthSources(world, x, y, z);
    let targetWarmth = 82;
    let rate = 1.4;
    if (nearFire) {
      targetWarmth = 96;
      rate = 6.5;
    } else if (isNight) {
      targetWarmth = hasRoof ? 58 : (isRaining ? 12 : 24);
      rate = hasRoof ? 1.2 : 2.1;
    } else if (isRaining && !hasRoof) {
      targetWarmth = 45;
      rate = 1.8;
    }
    if (this.warmth < targetWarmth) {
      this.warmth = Math.min(targetWarmth, this.warmth + dt * rate);
    } else {
      this.warmth = Math.max(targetWarmth, this.warmth - dt * rate);
    }

    // Passive health regeneration when well fed & hydrated & warm
    if (this.hunger >= 60 && this.thirst >= 60 && this.warmth >= 30 && this.oxygen > 50) {
      this.health = Math.min(100, this.health + dt * 1.4);
    }

    // Gentle survival drain when vitals are critically empty
    if (this.oxygen <= 0) {
      this.damage(dt * 11, '水下缺氧');
    }
    if (this.hunger <= 0) {
      this.damage(dt * 2.2, '过度饥饿');
    }
    if (this.thirst <= 0) {
      this.damage(dt * 3.0, '严重缺水');
    }
    if (this.warmth <= 15) {
      this.damage(dt * 1.6, '夜间失温');
    }

    return { nearFire, hasRoof };
  }

  damage(amount, reason = '受伤') {
    if (this.dead || amount <= 0) return;
    this.health = Math.max(0, this.health - amount);
    this.lastDamageReason = reason;
    if (this.health <= 0) {
      this.dead = true;
    }
  }

  exportState() {
    return {
      health: this.health,
      hunger: this.hunger,
      thirst: this.thirst,
      oxygen: this.oxygen,
      warmth: this.warmth
    };
  }

  applyState(state) {
    if (!state) return;
    if (typeof state.health === 'number') this.health = state.health;
    if (typeof state.hunger === 'number') this.hunger = state.hunger;
    if (typeof state.thirst === 'number') this.thirst = state.thirst;
    if (typeof state.oxygen === 'number') this.oxygen = state.oxygen;
    if (typeof state.warmth === 'number') this.warmth = state.warmth;
    this.dead = this.health <= 0;
  }
}
