import { isOpaqueBlock } from '../data/blocks.js';

// Desktop-only keyboard + mouse input controller & Third-Person spring-arm camera.
// Exact user-specified keybindings:
//   WASD: Move / Steer Raft
//   Space: Jump / Swim Up
//   Shift: Sprint
//   Ctrl (or safe alias C to avoid browser Ctrl+W tab-close): Sneak edge-guard / Dive
//   Right-Click (Hold): Aim zoom
//   Left-Click (Tap / Hold): Unified context action
//   F: Board / Dismount Raft
//   1-9 / Wheel: Hotbar
//   [ / ]: Camera distance
//   E: Inventory & Recipe Book | M: Mini-Map | Esc: Pause / Settings

export class DesktopControls {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.keys = new Set();
    this.leftDown = false;
    this.rightDown = false; // Hold Right-Click = Aim
    this.locked = false;
    this.enabled = false;
    this.sensitivity = 0.0024;

    // Third-person camera tuning
    this.baseDistance = 5.0;
    this.currentDistance = 5.0;
    this.currentShoulder = 0.38;
    this.currentFov = 68;
    this.lastMouseX = null;
    this.lastMouseY = null;

    this.bindEvents();
  }

  bindEvents() {
    this.onKeyDown = (e) => {
      // Prevent browser shortcuts for Ctrl+W/S/A/D when actively playing
      if (this.enabled && (e.ctrlKey || e.code === 'ControlLeft' || e.code === 'ControlRight')) {
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
      }

      if (e.code === 'Escape') {
        if (this.cb.onEscape) this.cb.onEscape();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        if (this.cb.onToggleInventory) this.cb.onToggleInventory();
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        if (this.cb.onToggleMap) this.cb.onToggleMap();
        return;
      }

      if (!this.enabled) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }

      this.keys.add(e.code);

      if (!e.repeat && e.code === 'KeyF') {
        if (this.cb.onToggleRaft) this.cb.onToggleRaft();
      }
      if (!e.repeat && e.code.startsWith('Digit')) {
        const idx = parseInt(e.code.slice(5), 10) - 1;
        if (idx >= 0 && idx < 9 && this.cb.onHotbarSelect) {
          this.cb.onHotbarSelect(idx);
        }
      }
      if (e.code === 'BracketLeft') {
        this.baseDistance = Math.max(3.5, this.baseDistance - 0.5);
      }
      if (e.code === 'BracketRight') {
        this.baseDistance = Math.min(8.0, this.baseDistance + 0.5);
      }
    };

    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this.onMouseDown = (e) => {
      if (!this.enabled) return;
      if (e.target !== this.canvas) return;
      if (e.button === 0) {
        this.leftDown = true;
        if (!this.locked && this.canvas.requestPointerLock) {
          try {
            const p = this.canvas.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch {
            // Browser may block pointer lock in automated mode; fallback drag/hover handles it
          }
        }
        if (this.cb.onLeftDown) this.cb.onLeftDown();
      } else if (e.button === 2) {
        e.preventDefault();
        this.rightDown = true;
      }
    };

    this.onMouseUp = (e) => {
      if (e.button === 0) {
        this.leftDown = false;
        if (this.cb.onLeftUp) this.cb.onLeftUp();
      } else if (e.button === 2) {
        this.rightDown = false;
      }
    };

    this.onMouseMove = (e) => {
      if (!this.enabled) return;
      if (this.locked) {
        this.applyLookDelta(e.movementX, e.movementY);
      } else if (this.rightDown || (e.buttons & 4)) {
        // Friendly non-pointer-lock fallback: hold Right-Click or Middle-Click to turn camera
        if (this.lastMouseX !== null) {
          this.applyLookDelta(e.clientX - this.lastMouseX, e.clientY - this.lastMouseY);
        }
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    };

    this.onWheel = (e) => {
      if (!this.enabled) return;
      if (this.cb.onHotbarStep) {
        this.cb.onHotbarStep(e.deltaY > 0 ? 1 : -1);
      }
    };

    this.onContextMenu = (e) => {
      if (e.target === this.canvas) {
        e.preventDefault();
      }
    };

    this.onPointerLockChange = () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) {
        this.lastMouseX = null;
        this.lastMouseY = null;
      }
    };

    this.onBlur = () => {
      this.keys.clear();
      this.leftDown = false;
      this.rightDown = false;
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  applyLookDelta(dx, dy) {
    if (this.cb.onLook) {
      this.cb.onLook(-dx * this.sensitivity, -dy * this.sensitivity);
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.leftDown = false;
      this.rightDown = false;
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch { /* ignore */ }
      }
    }
  }

  getInputState() {
    const ctrlHeld = this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');
    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      back: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      jump: this.keys.has('Space'),
      sprint: shiftHeld,
      sneak: ctrlHeld,
      aiming: this.rightDown,
      leftHeld: this.leftDown
    };
  }

  // Spring-arm Third-Person camera positioning with smooth Right-Click Aim zoom & voxel wall collision
  updateThirdPersonCamera(dt, camera, world, player) {
    const aiming = this.rightDown;
    const targetDist = aiming ? 2.55 : this.baseDistance;
    const targetShoulder = aiming ? 0.56 : 0.38;
    const targetFov = aiming ? 50 : 68;

    const blend = Math.min(1, dt * 11);
    this.currentDistance += (targetDist - this.currentDistance) * blend;
    this.currentShoulder += (targetShoulder - this.currentShoulder) * blend;
    this.currentFov += (targetFov - this.currentFov) * blend;

    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    const yaw = player.cameraYaw;
    const pitch = player.cameraPitch;

    // Camera forward unit vector
    const cosP = Math.cos(pitch);
    const fx = -Math.sin(yaw) * cosP;
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * cosP;

    // Right vector for slight over-the-shoulder offset so avatar never obscures crosshair
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    // Pivot sits just above player shoulders/head
    const pivotX = player.x + rx * this.currentShoulder;
    const pivotY = player.y + (player.sneaking ? 1.56 : 1.72);
    const pivotZ = player.z + rz * this.currentShoulder;

    // Step backward along -forward to check voxel collisions (prevents cave/wall clipping!)
    let allowedDist = this.currentDistance;
    const steps = 24;
    for (let i = 1; i <= steps; i++) {
      const d = (this.currentDistance * i) / steps;
      const cx = pivotX - fx * d;
      const cy = pivotY - fy * d;
      const cz = pivotZ - fz * d;
      if (isOpaqueBlock(world.getBlock(cx, cy, cz))) {
        allowedDist = Math.max(0.75, d - 0.28);
        break;
      }
    }

    const camX = pivotX - fx * allowedDist;
    const camY = Math.max(1.5, pivotY - fy * allowedDist);
    const camZ = pivotZ - fz * allowedDist;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(camX + fx * 20, camY + fy * 20, camZ + fz * 20);

    return {
      origin: { x: camX, y: camY, z: camZ },
      dir: { x: fx, y: fy, z: fz },
      aiming
    };
  }
}
