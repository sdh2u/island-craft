import { getWalkableHeight, getWaterInfo, getCameraGroundHeight, WORLD_HALF_SIZE } from '../world/terrainMath.js';

// Pure desktop third-person roaming controller (zero voxel/mining clutter).
// Controls:
//   WASD: Move relative to camera
//   Shift: Sprint
//   Ctrl / C: Slow scenic stroll
//   Space: Jump
//   Right-Click (Hold): Zoom camera closer over shoulder
//   [ / ]: Adjust third-person camera distance
//   T: Cycle sky lighting mood | H: Toggle clean photo mode | R: Return to reference hero shot | Esc: Settings

export const HERO_DEFAULT = {
  x: -1.2,
  z: 49.5, // Blender yB = -49.5 -> Three.js z = +49.5
  yaw: 0.06,
  camYaw: -0.02,
  camPitch: 0.06,
  dist: 8.6
};

export class RoamController {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.x = HERO_DEFAULT.x;
    this.z = HERO_DEFAULT.z;
    this.y = getWalkableHeight(this.x, this.z);
    this.vy = 0;
    this.onGround = true;

    this.facingYaw = HERO_DEFAULT.yaw;
    this.cameraYaw = HERO_DEFAULT.camYaw;
    this.cameraPitch = HERO_DEFAULT.camPitch;
    this.baseDist = HERO_DEFAULT.dist;
    this.curDist = HERO_DEFAULT.dist;
    this.curFov = 54;

    this.keys = new Set();
    this.enabled = false;
    this.locked = false;
    this.rightDown = false;
    this.lastMX = null;
    this.lastMY = null;
    this.sensitivity = 0.0024;
    this.speed = 0;
    this.isMoving = false;
    this.isSprinting = false;

    this.bindEvents();
  }

  resetToHeroShot() {
    this.x = HERO_DEFAULT.x;
    this.z = HERO_DEFAULT.z;
    this.y = getWalkableHeight(this.x, this.z);
    this.vy = 0;
    this.onGround = true;
    this.facingYaw = HERO_DEFAULT.yaw;
    this.cameraYaw = HERO_DEFAULT.camYaw;
    this.cameraPitch = HERO_DEFAULT.camPitch;
    this.baseDist = HERO_DEFAULT.dist;
    this.curDist = HERO_DEFAULT.dist;
  }

  teleportTo(x, zThree, yaw = 0.0, camPitch = 0.06) {
    this.x = x;
    this.z = zThree;
    this.y = getWalkableHeight(this.x, this.z);
    this.vy = 0;
    this.onGround = true;
    this.facingYaw = yaw;
    this.cameraYaw = yaw;
    this.cameraPitch = camPitch;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) {
      this.keys.clear();
      this.rightDown = false;
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch { /* ignore */ }
      }
    }
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        this.cb.onEscape?.();
        return;
      }
      if (e.code === 'KeyH' && !e.repeat) {
        this.cb.onTogglePhotoMode?.();
        return;
      }
      if (e.code === 'KeyT' && !e.repeat) {
        this.cb.onCycleSky?.();
        return;
      }
      if (e.code === 'KeyR' && !e.repeat) {
        this.resetToHeroShot();
        this.cb.onResetView?.();
        return;
      }
      if (e.code === 'KeyP' && !e.repeat) {
        this.cb.onSnapshot?.();
        return;
      }
      if (!this.enabled) return;
      if (e.ctrlKey && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'BracketLeft') this.baseDist = Math.max(4.0, this.baseDist - 0.8);
      if (e.code === 'BracketRight') this.baseDist = Math.min(18.0, this.baseDist + 0.8);
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.cb.onUserGesture?.();
      if (e.button === 0 && !this.locked && this.canvas.requestPointerLock) {
        try {
          const p = this.canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch { /* ignore */ }
      } else if (e.button === 2) {
        e.preventDefault();
        this.rightDown = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.rightDown = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        this.cameraYaw -= e.movementX * this.sensitivity;
        this.cameraPitch = Math.max(-0.55, Math.min(0.68, this.cameraPitch - e.movementY * this.sensitivity));
      } else if (this.rightDown || (e.buttons & 1) || (e.buttons & 4)) {
        if (this.lastMX !== null) {
          this.cameraYaw -= (e.clientX - this.lastMX) * this.sensitivity * 1.4;
          this.cameraPitch = Math.max(-0.55, Math.min(0.68, this.cameraPitch - (e.clientY - this.lastMY) * this.sensitivity * 1.2));
        }
      }
      this.lastMX = e.clientX;
      this.lastMY = e.clientY;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) { this.lastMX = null; this.lastMY = null; }
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.rightDown = false;
    });
  }

  update(dt, colliders = [], camera = null) {
    const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const stroll = this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');
    const jump = this.keys.has('Space');

    const fx = -Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    const rx = Math.cos(this.cameraYaw);
    const rz = -Math.sin(this.cameraYaw);

    let mx = fx * fwd + rx * strafe;
    let mz = fz * fwd + rz * strafe;
    const len = Math.hypot(mx, mz);
    this.isMoving = len > 0.01;
    this.isSprinting = this.isMoving && sprint && !stroll;

    const infoNow = getWaterInfo(this.x, this.z);
    const wadeMul = infoNow.isWading ? 0.72 : 1.0;
    const targetSpeed = !this.isMoving ? 0 : (stroll ? 3.2 : (sprint ? 12.5 : 7.8)) * wadeMul;
    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * 10);

    const canStandAt = (tx, tz) => {
      const w = getWaterInfo(tx, tz);
      if (w.isDeepWater) return false;
      for (const c of colliders) {
        if (Math.hypot(tx - c.x, tz - c.z) < c.r + 0.55) {
          return false;
        }
      }
      return true;
    };

    if (len > 0.01) {
      mx /= len;
      mz /= len;
      const stepX = mx * this.speed * dt;
      const stepZ = mz * this.speed * dt;
      const clampCoord = (v) => Math.max(-(WORLD_HALF_SIZE - 18), Math.min(WORLD_HALF_SIZE - 18, v));
      const nx = clampCoord(this.x + stepX);
      const nz = clampCoord(this.z + stepZ);

      // Smooth shoreline & obstacle sliding: prevents walking onto deep pond/ocean water!
      if (canStandAt(nx, nz)) {
        this.x = nx;
        this.z = nz;
      } else if (canStandAt(nx, this.z)) {
        this.x = nx;
      } else if (canStandAt(this.x, nz)) {
        this.z = nz;
      }

      // Smoothly turn character toward travel direction (model front = -Z in Three.js)
      const targetYaw = Math.atan2(-mx, -mz);
      let diff = targetYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 10);
    }

    // Solid terrain / wooden pier deck follow + crisp jumping (boots step onto real bed, never floating on water!)
    const groundY = getWalkableHeight(this.x, this.z);
    if (this.onGround && jump) {
      this.vy = 9.2;
      this.onGround = false;
    }
    this.vy -= 24.0 * dt;
    this.y += this.vy * dt;
    if (this.y <= groundY) {
      this.y = groundY;
      this.vy = 0;
      this.onGround = true;
    } else if (this.onGround && Math.abs(this.y - groundY) < 1.2) {
      this.y = groundY;
    }

    // Update smooth third-person chase camera (zooms closer on Right-Click hold!)
    if (camera) {
      const targetDist = this.rightDown ? 4.4 : this.baseDist;
      const targetFov = this.rightDown ? 42 : 54;
      this.curDist += (targetDist - this.curDist) * Math.min(1, dt * 8);
      this.curFov += (targetFov - this.curFov) * Math.min(1, dt * 8);
      if (Math.abs(camera.fov - this.curFov) > 0.05) {
        camera.fov = this.curFov;
        camera.updateProjectionMatrix();
      }

      const cosP = Math.cos(this.cameraPitch);
      const cx = this.x - (-Math.sin(this.cameraYaw) * cosP) * this.curDist + Math.cos(this.cameraYaw) * 0.45;
      const cz = this.z - (-Math.cos(this.cameraYaw) * cosP) * this.curDist - Math.sin(this.cameraYaw) * 0.45;
      const camGroundY = getCameraGroundHeight(cx, cz);
      const cy = Math.max(camGroundY + 1.5, this.y + 2.3 + Math.sin(this.cameraPitch) * this.curDist * -0.55);
      camera.position.set(cx, cy, cz);

      const lookAheadX = this.x + (-Math.sin(this.cameraYaw)) * 38;
      const lookAheadZ = this.z + (-Math.cos(this.cameraYaw)) * 38;
      const lookAheadY = this.y + 3.8 + this.cameraPitch * 22.0;
      camera.lookAt(lookAheadX, lookAheadY, lookAheadZ);
    }

    return {
      x: this.x,
      y: this.y,
      z: this.z,
      yaw: this.facingYaw,
      moving: this.isMoving,
      sprinting: this.isSprinting,
      airborne: !this.onGround
    };
  }
}
