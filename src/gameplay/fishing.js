// Buoyant bobber fishing mechanic with fish-school & rain bonuses.

export class FishingSystem {
  constructor() {
    this.active = false;
    this.bobber = null;
    this.timer = 0;
    this.biting = false;
    this.biteWindow = 0;
  }

  cast(targetX, targetY, targetZ, nearFish = false, isRaining = false) {
    this.active = true;
    this.bobber = { x: targetX, y: targetY, z: targetZ };
    const baseWait = 4.0 + Math.random() * 5.0;
    const mult = (nearFish ? 0.55 : 1.0) * (isRaining ? 0.72 : 1.0);
    this.timer = Math.max(1.8, baseWait * mult);
    this.biting = false;
    this.biteWindow = 0;
  }

  cancel() {
    this.active = false;
    this.bobber = null;
    this.biting = false;
    this.biteWindow = 0;
  }

  reel(isCoralZone = false, roll = Math.random()) {
    if (!this.active) return null;
    const caught = this.biting;
    this.cancel();
    if (!caught) return { caught: false };

    if (roll < 0.08) {
      return { caught: true, item: 'iron_ingot', count: 1, name: '漂流铁锭' };
    }
    if (roll < 0.14) {
      return { caught: true, item: 'glass_bottle', count: 1, name: '漂流玻璃瓶' };
    }
    if (isCoralZone ? roll < 0.72 : roll < 0.42) {
      return { caught: true, item: 'tropical_fish', count: 1, name: '热带鱼' };
    }
    return { caught: true, item: 'raw_fish', count: 1, name: '海鱼' };
  }

  update(dt, onBite, onMiss) {
    if (!this.active) return;
    if (!this.biting) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.biting = true;
        this.biteWindow = 2.6;
        if (onBite) onBite(this.bobber);
      }
    } else {
      this.biteWindow -= dt;
      if (this.biteWindow <= 0) {
        this.biting = false;
        this.timer = 3.5 + Math.random() * 4.5;
        if (onMiss) onMiss();
      }
    }
  }
}
