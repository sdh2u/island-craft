import * as THREE from 'three';

// 05 / 06 · Real-Time Verlet Cloth Simulation for the Wanderer's Royal-Blue Cape!
// - 9x9 spring-mass cloth grid pinned dynamically to the traveler's shoulder collar (world space).
// - Reacts live to gravity, sweeping valley wind gusts, sprint aerodynamic slipstream, jumping air lift,
//   and torso capsule collision (zero back-clipping!).
// - Rendered with a custom 3-Band Cel Flat Shader (Lit Royal Blue / Cool Indigo Shadow / Deep Crease)
//   + anti-flicker fwidth()-filtered fine pen hatching in shadow creases
//   + golden bottom hem trim & crisp white crescent emblem
//   + Alpha Channel ID = 0.03 (exact hero cape ID for Depth-Aware Warm Ink Outline pass!).

export const CAPE_COLS = 9;
export const CAPE_ROWS = 9;
export const CAPE_ALPHA_ID = 0.03;

const WIND_DIR_X = 0.84;
const WIND_DIR_Z = -0.54;

export function createCapeClothMaterial(skyPreset) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity },
      uPartId: { value: CAPE_ALPHA_ID }
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uPartId;

      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        // Flip normal cleanly on back-facing inside of the cloak so inner lining stays cool-shaded
        vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));
        float isInside = gl_FrontFacing ? 0.0 : 1.0;

        // Crisp procedural golden cape hem trim & centered white crescent moon emblem
        float isHem = smoothstep(0.915, 0.935, vUv.y);
        vec2 cP = (vUv - vec2(0.50, 0.29)) * vec2(1.0, 1.35);
        float dOuter = length(cP);
        float dInner = length(cP - vec2(0.020, -0.018));
        float isCrest = (1.0 - isInside) * (1.0 - smoothstep(0.056, 0.064, dOuter)) * smoothstep(0.044, 0.052, dInner);

        // 05 / 06 · 3-Band Cel Flat Shading (亮面色 + 独立偏冷暗面 + 褶皱深阴影!)
        vec3 blueLit   = vec3(0.095, 0.215, 0.560); // vibrant royal-blue anime gouache lit face (linear)
        vec3 blueCool  = vec3(0.036, 0.088, 0.295); // independent cool cobalt-indigo mid-shadow
        vec3 blueDeep  = vec3(0.016, 0.038, 0.148); // deep fold crease shadow

        vec3 hemLit    = vec3(0.84, 0.65, 0.24);
        vec3 hemCool   = vec3(0.42, 0.30, 0.14);
        vec3 hemDeep   = vec3(0.22, 0.14, 0.08);

        vec3 crestLit  = vec3(0.95, 0.96, 0.98);
        vec3 crestCool = vec3(0.58, 0.66, 0.80);

        vec3 litC  = mix(blueLit, hemLit, isHem);
        vec3 coolC = mix(blueCool, hemCool, isHem);
        vec3 deepC = mix(blueDeep, hemDeep, isHem);

        litC  = mix(litC, crestLit, isCrest);
        coolC = mix(coolC, crestCool, isCrest);

        // Crisp anime cel thresholds calibrated so curved cloak back naturally shows lit right drape +
        // cool indigo shadow fold with anti-flicker fine pen hatching + deep crease shadow!
        float foldBias = (vUv.x - 0.5) * 0.22;
        float effectiveNdl = ndl + foldBias - isInside * 0.48;
        float bandMid = smoothstep(-0.08, -0.02, effectiveNdl);
        float bandLit = smoothstep(0.34, 0.40, effectiveNdl);

        vec3 col = mix(deepC, coolC, bandMid);
        col = mix(col, litC, bandLit);

        // 05 / 06 · Anti-flicker fine pen hatching overlaid cleanly ONLY inside shadow & deep crease zones!
        // Uses fwidth() screen-space derivative filtering so lines stay crisp up close & dissolve cleanly far away!
        float shadowZone = 1.0 - bandLit;
        float deepZone = 1.0 - bandMid;
        if (shadowZone > 0.01) {
          float hCoord1 = (vUv.x * 1.15 + vUv.y * 0.92) * 34.0;
          float fw1 = max(fwidth(hCoord1), 0.001);
          float fade1 = 1.0 - smoothstep(0.32, 0.82, fw1);
          float line1 = 1.0 - smoothstep(0.08, 0.08 + fw1 * 1.25, abs(fract(hCoord1) - 0.5));

          // Secondary cross-hatch in deepest cape folds
          float hCoord2 = (vUv.x * 0.92 - vUv.y * 1.15) * 30.0;
          float fw2 = max(fwidth(hCoord2), 0.001);
          float fade2 = 1.0 - smoothstep(0.32, 0.82, fw2);
          float line2 = 1.0 - smoothstep(0.07, 0.07 + fw2 * 1.25, abs(fract(hCoord2) - 0.5));

          float hatchAmt = line1 * fade1 * shadowZone * 0.28 + line2 * fade2 * deepZone * 0.24;
          vec3 penInk = col * vec3(0.30, 0.24, 0.34);
          col = mix(col, penInk, clamp(hatchAmt, 0.0, 0.45));
        }

        col *= mix(vec3(1.0), uSunTint, 0.20);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        // Linear RGB + exact Alpha ID = 0.03 (Cape!)
        gl_FragColor = vec4(col, uPartId);
      }
    `
  });
}

export class CapeClothSim {
  constructor(skyPreset) {
    this.cols = CAPE_COLS;
    this.rows = CAPE_ROWS;
    this.count = this.cols * this.rows;

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.pinned = new Uint8Array(this.count);
    this.constraints = [];

    this.lastHeroPos = new THREE.Vector3();
    this.initialized = false;

    this._buildTopology();
    this.geometry = this._buildGeometry();
    this.material = createCapeClothMaterial(skyPreset);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'HeroClothCape';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  _idx(r, c) {
    return r * this.cols + c;
  }

  // Local hero-space rest coordinates (hero faces -Z in Three.js, so cape hangs along +Z behind the back!)
  _restLocalPos(r, c) {
    const u = (c / (this.cols - 1)) * 2.0 - 1.0; // -1..+1
    const v = r / (this.rows - 1);               // 0 (collar) .. 1 (hem)

    // Collar curves gracefully around shoulders; lower hem flares into classic Ghibli traveler cloak
    const halfW = 0.26 + v * 0.34;
    const x = u * halfW;
    const y = 1.38 - v * 0.90;
    // Slight wrap curve around shoulders (ends curve gently forward, center hangs cleanly behind spine +Z)
    const arch = (1.0 - u * u) * (0.14 + v * 0.10);
    const z = 0.06 + v * 0.28 + arch;
    return [x, y, z];
  }

  _buildTopology() {
    // Store local rest positions to measure exact rest distances
    const rest = new Float32Array(this.count * 3);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        const [x, y, z] = this._restLocalPos(r, c);
        rest[i * 3 + 0] = x;
        rest[i * 3 + 1] = y;
        rest[i * 3 + 2] = z;
        this.pinned[i] = r === 0 ? 1 : 0;
      }
    }

    const addConstraint = (a, b, stiffness) => {
      const dx = rest[b * 3 + 0] - rest[a * 3 + 0];
      const dy = rest[b * 3 + 1] - rest[a * 3 + 1];
      const dz = rest[b * 3 + 2] - rest[a * 3 + 2];
      const dist = Math.hypot(dx, dy, dz);
      this.constraints.push({ a, b, dist, stiffness });
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        if (c + 1 < this.cols) addConstraint(i, this._idx(r, c + 1), 0.92);
        if (r + 1 < this.rows) addConstraint(i, this._idx(r + 1, c), 0.96);
        // Shear springs keep cloak trapezoid crisp
        if (r + 1 < this.rows && c + 1 < this.cols) addConstraint(i, this._idx(r + 1, c + 1), 0.65);
        if (r + 1 < this.rows && c - 1 >= 0) addConstraint(i, this._idx(r + 1, c - 1), 0.65);
        // Gentle bending springs prevent paper-thin creasing
        if (r + 2 < this.rows) addConstraint(i, this._idx(r + 2, c), 0.32);
        if (c + 2 < this.cols) addConstraint(i, this._idx(r, c + 2), 0.28);
      }
    }
  }

  _buildGeometry() {
    const geo = new THREE.BufferGeometry();
    const uvs = new Float32Array(this.count * 2);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        uvs[i * 2 + 0] = c / (this.cols - 1);
        uvs[i * 2 + 1] = r / (this.rows - 1);
      }
    }
    const indices = [];
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        const a = this._idx(r, c);
        const b = this._idx(r, c + 1);
        const d = this._idx(r + 1, c);
        const e = this._idx(r + 1, c + 1);
        // Winding faces outward toward +Z (back of cape facing chase camera!)
        indices.push(a, d, b, b, d, e);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  _localToWorld(lx, ly, lz, hx, hy, hz, yaw, spineTilt) {
    // Apply subtle forward spine lean around shoulder/hip height (~0.95m)
    const dy = ly - 0.95;
    const ct = Math.cos(spineTilt);
    const st = Math.sin(spineTilt);
    const ty = 0.95 + dy * ct + lz * st;
    const tz = -dy * st + lz * ct;

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    return [
      hx + lx * cy + tz * sy,
      hy + ty,
      hz - lx * sy + tz * cy
    ];
  }

  reset(hx, hy, hz, yaw = 0, spineTilt = 0) {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        const [lx, ly, lz] = this._restLocalPos(r, c);
        const [wx, wy, wz] = this._localToWorld(lx, ly, lz, hx, hy, hz, yaw, spineTilt);
        this.pos[i * 3 + 0] = wx;
        this.pos[i * 3 + 1] = wy;
        this.pos[i * 3 + 2] = wz;
        this.prev[i * 3 + 0] = wx;
        this.prev[i * 3 + 1] = wy;
        this.prev[i * 3 + 2] = wz;
      }
    }
    this.lastHeroPos.set(hx, hy, hz);
    this.initialized = true;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  update(dt, elapsed, heroState) {
    const { x: hx, y: hy, z: hz, yaw = 0, moving = false, sprinting = false, airborne = false } = heroState;
    const spineTilt = moving ? (sprinting ? 0.16 : 0.11) : 0.02;

    if (!this.initialized || Math.hypot(hx - this.lastHeroPos.x, hy - this.lastHeroPos.y, hz - this.lastHeroPos.z) > 2.8) {
      this.reset(hx, hy, hz, yaw, spineTilt);
    }

    const safeDt = Math.min(0.033, Math.max(0.001, dt));
    const dt2 = safeDt * safeDt;
    const vxHero = (hx - this.lastHeroPos.x) / safeDt;
    const vzHero = (hz - this.lastHeroPos.z) / safeDt;
    this.lastHeroPos.set(hx, hy, hz);

    // Back vector behind traveler (+Z rotated by yaw -> [sin(yaw), 0, cos(yaw)])
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);

    const damping = 0.94;
    const windBase = moving ? (sprinting ? 5.6 : 4.0) : 2.8;
    const trailPush = (moving ? (sprinting ? 9.5 : 5.6) : 1.2) + (airborne ? 4.2 : 0.0);

    // 1. Verlet integration on free cloth particles
    for (let r = 0; r < this.rows; r++) {
      const v = r / (this.rows - 1);
      for (let c = 0; c < this.cols; c++) {
        const i = this._idx(r, c);
        if (this.pinned[i]) {
          const [lx, ly, lz] = this._restLocalPos(r, c);
          const [wx, wy, wz] = this._localToWorld(lx, ly, lz, hx, hy, hz, yaw, spineTilt);
          this.pos[i * 3 + 0] = wx;
          this.pos[i * 3 + 1] = wy;
          this.pos[i * 3 + 2] = wz;
          this.prev[i * 3 + 0] = wx;
          this.prev[i * 3 + 1] = wy;
          this.prev[i * 3 + 2] = wz;
          continue;
        }

        const p3 = i * 3;
        const px = this.pos[p3 + 0];
        const py = this.pos[p3 + 1];
        const pz = this.pos[p3 + 2];

        const vx = (px - this.prev[p3 + 0]) * damping;
        const vy = (py - this.prev[p3 + 1]) * damping;
        const vz = (pz - this.prev[p3 + 2]) * damping;

        this.prev[p3 + 0] = px;
        this.prev[p3 + 1] = py;
        this.prev[p3 + 2] = pz;

        // Lively Studio Ghibli breeze waves rippling smoothly from shoulders down to the scalloped hem!
        const gust = 0.65 + 0.35 * Math.sin(elapsed * 2.4 + c * 0.55 - r * 0.62);
        const flutter = Math.sin(elapsed * 6.4 - r * 0.92 + c * 0.85) * (0.85 + v * 1.9);
        const windX = WIND_DIR_X * windBase * gust + backX * (trailPush * (0.45 + 0.55 * v) + flutter * 0.65) - vxHero * 0.25;
        const windZ = WIND_DIR_Z * windBase * gust + backZ * (trailPush * (0.45 + 0.55 * v) + flutter * 0.65) - vzHero * 0.25;
        const uplift = (moving ? (sprinting ? 2.6 : 1.5) : 0.45) * v + Math.cos(elapsed * 4.8 - r * 0.7) * 0.45 * v;

        this.pos[p3 + 0] = px + vx + windX * dt2;
        this.pos[p3 + 1] = py + vy + (-11.2 + uplift) * dt2;
        this.pos[p3 + 2] = pz + vz + windZ * dt2;
      }
    }

    // 2. Iterative constraint satisfaction + torso capsule collision (zero back-clipping!)
    const bodyX = hx - backX * 0.02;
    const bodyZ = hz - backZ * 0.02;
    const bodyRadius = 0.28;

    for (let iter = 0; iter < 4; iter++) {
      for (let k = 0; k < this.constraints.length; k++) {
        const con = this.constraints[k];
        const a3 = con.a * 3;
        const b3 = con.b * 3;
        const dx = this.pos[b3 + 0] - this.pos[a3 + 0];
        const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
        const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
        const d = Math.hypot(dx, dy, dz) || 1e-5;
        const diff = ((d - con.dist) / d) * con.stiffness;

        const pinA = this.pinned[con.a];
        const pinB = this.pinned[con.b];
        if (!pinA && !pinB) {
          const half = diff * 0.5;
          this.pos[a3 + 0] += dx * half;
          this.pos[a3 + 1] += dy * half;
          this.pos[a3 + 2] += dz * half;
          this.pos[b3 + 0] -= dx * half;
          this.pos[b3 + 1] -= dy * half;
          this.pos[b3 + 2] -= dz * half;
        } else if (pinA && !pinB) {
          this.pos[b3 + 0] -= dx * diff;
          this.pos[b3 + 1] -= dy * diff;
          this.pos[b3 + 2] -= dz * diff;
        } else if (!pinA && pinB) {
          this.pos[a3 + 0] += dx * diff;
          this.pos[a3 + 1] += dy * diff;
          this.pos[a3 + 2] += dz * diff;
        }
      }

      // Keep every free cloth particle outside the traveler's back/waist capsule & above boot level
      for (let i = this.cols; i < this.count; i++) {
        const p3 = i * 3;
        const py = this.pos[p3 + 1];
        if (py > hy + 0.35 && py < hy + 1.40) {
          const rx = this.pos[p3 + 0] - bodyX;
          const rz = this.pos[p3 + 2] - bodyZ;
          const distXZ = Math.hypot(rx, rz);
          if (distXZ < bodyRadius) {
            if (distXZ > 1e-4) {
              const push = bodyRadius / distXZ;
              this.pos[p3 + 0] = bodyX + rx * push;
              this.pos[p3 + 2] = bodyZ + rz * push;
            } else {
              this.pos[p3 + 0] = bodyX + backX * bodyRadius;
              this.pos[p3 + 2] = bodyZ + backZ * bodyRadius;
            }
          }
        }
        if (this.pos[p3 + 1] < hy + 0.16) {
          this.pos[p3 + 1] = hy + 0.16;
        }
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  applySkyPreset(p) {
    const u = this.material.uniforms;
    u.uSunDir.value.copy(p.sunDir);
    if (p.sunColor instanceof THREE.Color) u.uSunTint.value.copy(p.sunColor);
    else u.uSunTint.value.setHex(p.sunColor);
    if (p.fogColor instanceof THREE.Color) u.uFogColor.value.copy(p.fogColor);
    else u.uFogColor.value.setHex(p.fogColor);
    u.uFogDensity.value = p.fogDensity;
  }
}
