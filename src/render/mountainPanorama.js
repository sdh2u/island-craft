import * as THREE from 'three';
import { clamp, smoothstep, gauss2 } from '../world/terrainMath.js';

// Pre-baked Distant Mountain Heightmap + Sharp Ridged-Noise Raymarching -> 360-deg Panorama Strip.
// Runs a single one-shot GPU raymarch pass at startup (<10ms) writing 3 synchronized 2048x512 RGBA strips:
//   - litTex:   RGB = 亮色 (sunlit faceted snow / rock / lush foothill green), A = hit silhouette mask
//   - darkTex:  RGB = 暗色 (cool shadow snow / slate rock / deep hill green), A = 雾度 (distance/altitude fog)
//   - lightTex: RGB = 锐利分面世界法线 (encoded N*0.5+0.5), A = 基准受光/脊线权重 (litWeight)
// Switching Afternoon / Morning / Sunset (T key) relights the panorama in real time with ZERO re-baking!

export const PANO_WIDTH = 4096;
export const PANO_HEIGHT = 1024;
export const HEIGHTMAP_SIZE = 512;
export const PANO_ELEV_MIN = -0.04; // -2.3 deg below horizon
export const PANO_ELEV_MAX = 0.44;  // +25.2 deg above horizon

function hash2(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function quintic(t) {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = quintic(x - ix);
  const fy = quintic(y - iy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

// Sharp ridged multifractal noise (1 - |2n - 1|)^p for crisp faceted Ghibli/alpine mountain arêtes!
export function ridgedNoise(x, y, octaves = 4) {
  let sum = 0.0;
  let amp = 0.55;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0.0;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(px * freq, py * freq);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r; // Crisp triangular ridge crease!
    r *= weight;
    weight = clamp(r * 1.85, 0.25, 1.0);
    sum += r * amp;
    norm += amp;
    // Rotate domain per octave to prevent axis-aligned grid artifacts
    const nx = px * 0.80 - py * 0.60;
    const ny = px * 0.60 + py * 0.80;
    px = nx;
    py = ny;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum / Math.max(norm, 1e-5);
}

function smoothFbm(x, y, octaves = 3) {
  let sum = 0.0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0.0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.02;
  }
  return sum / norm;
}

// Evaluates the pre-baked 360-deg distant mountain heightfield in normalized ring space [-1, +1]^2
// Coordinate mapping matches Three.js horizontal plane:
//   wx = East (+X), wz = South (+Z), so North (dead ahead behind village & pond) = wz < 0!
export function sampleDistantMountainField(wx, wz) {
  const r = Math.hypot(wx, wz);
  // Keep inner playable island hollow so rays travel cleanly out to the surrounding mountain ring
  const innerMask = smoothstep(0.20, 0.34, r);
  const outerMask = 1.0 - smoothstep(0.86, 0.99, r);
  const ringMask = innerMask * outerMask;
  if (ringMask <= 0.0001) {
    return { height: 0.0, rockiness: 0.0, snow: 0.0, layer: 0.0 };
  }

  // Sharp ridged noise for faceted rock faces + soft macro FBM for rolling green foothills
  const ridgeBroad = ridgedNoise(wx * 4.4 + 2.7, wz * 4.4 - 1.9, 4);
  const ridgeSharp = ridgedNoise(wx * 9.2 - 5.1, wz * 9.2 + 3.6, 3);
  const softRoll = smoothFbm(wx * 3.1 + 1.4, wz * 3.1 + 4.8, 3);

  // North factor: 1.0 in North (-Z), tapering cleanly around East/West toward open Southern sea (+Z)
  const northBias = smoothstep(0.35, -0.35, wz / Math.max(r, 0.001));

  // --- Layer 1: Rolling layered lush green mountain foothills (nearer ring r ~ 0.36..0.60) ---
  const footEnv =
    Math.exp(-Math.pow((r - 0.44) / 0.14, 2.0)) *
    (0.30 + 0.70 * northBias);
  // Subtle flanking foothill swells leaving a scenic saddle directly in front of the central alpine peak!
  const saddleDip = 1.0 - 0.36 * gauss2(wx, wz + 0.44, 0.18, 0.16);
  const foothillH =
    footEnv *
    saddleDip *
    (0.052 + softRoll * 0.046 + ridgeBroad * 0.026);

  // --- Layer 2: Dramatic flanking alpine mountain ridges (mid-far ring r ~ 0.58..0.82) ---
  const leftRange =
    gauss2(wx + 0.42, wz + 0.52, 0.30, 0.18) * (0.095 + ridgeBroad * 0.088 + ridgeSharp * 0.026);
  const rightRange =
    gauss2(wx - 0.44, wz + 0.50, 0.32, 0.18) * (0.090 + ridgeBroad * 0.085 + ridgeSharp * 0.024);
  const eastCoastRange =
    gauss2(wx - 0.64, wz - 0.04, 0.22, 0.36) * (0.055 + ridgeBroad * 0.052);
  const westCoastRange =
    gauss2(wx + 0.64, wz - 0.02, 0.22, 0.36) * (0.058 + ridgeBroad * 0.054);

  // --- Layer 3: Iconic Central Sharp-Faceted Snow-Capped Alpine Peak (broad sculptural shoulders + sharp arêtes!) ---
  const dPeak = Math.hypot((wx - 0.0) / 0.27, (wz + 0.68) / 0.20);
  const peakCore = Math.pow(Math.max(0.0, 1.0 - dPeak), 1.32);
  // Strong sculptural diagonal ridges radiating across the peak so sunlit vs shadowed faces pop crisply!
  const spineWave = 1.0 - Math.abs(Math.sin(wx * 14.0 + wz * 9.0)) * 0.22;
  const areteFactor = (0.64 + 0.56 * ridgeBroad + 0.26 * ridgeSharp) * spineWave;
  const centralPeakH = peakCore * 0.265 * areteFactor;

  // Secondary sharp alpine crags flanking the central peak (broad dramatic alpine range silhouette!)
  const dSubL = Math.hypot((wx + 0.17) / 0.17, (wz + 0.66) / 0.15);
  const subLeftH = Math.pow(Math.max(0.0, 1.0 - dSubL), 1.38) * 0.168 * (0.70 + 0.46 * ridgeBroad);

  const dSubR = Math.hypot((wx - 0.24) / 0.18, (wz + 0.66) / 0.15);
  const subRightH = Math.pow(Math.max(0.0, 1.0 - dSubR), 1.40) * 0.158 * (0.68 + 0.48 * ridgeBroad);

  // Subtle distant misty archipelago mountain islands far across the Southern turquoise sea (+Z)
  const southArch =
    (gauss2(wx - 0.36, wz - 0.72, 0.16, 0.11) + gauss2(wx + 0.44, wz - 0.70, 0.18, 0.11)) *
    (0.044 + ridgeBroad * 0.028);

  const alpineH = Math.max(centralPeakH, subLeftH, subRightH, leftRange, rightRange, eastCoastRange, westCoastRange, southArch);
  const height = Math.max(foothillH, alpineH) * ringMask;

  // Material zoning encoded cleanly:
  // rockiness: 0 = lush green foothill slopes, 1 = sharp faceted alpine rock
  const rockiness = clamp(
    smoothstep(0.072, 0.145, height + (ridgeBroad - 0.45) * 0.05) +
      smoothstep(0.56, 0.80, r) * 0.35 * smoothstep(0.04, 0.10, height),
    0.0,
    1.0
  );
  // Crisp snowline hugging the upper faceted ridges of the central peak & high alpine arêtes
  const snow = clamp(
    smoothstep(0.148, 0.215, height + (ridgeBroad - 0.42) * 0.058 + (ridgeSharp - 0.5) * 0.022),
    0.0,
    1.0
  );
  // Layer depth index (0 near green hills -> 1 distant alpine peaks)
  const layer = clamp(smoothstep(0.32, 0.78, r), 0.0, 1.0);

  return { height, rockiness, snow, layer };
}

// Pre-bakes the 512x512 mountain heightfield & surface-zone DataTexture (Float32 RGBA)
export function buildMountainHeightmapArray(size = HEIGHTMAP_SIZE) {
  const data = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    const wz = -1.0 + (2.0 * j) / (size - 1);
    for (let i = 0; i < size; i++) {
      const wx = -1.0 + (2.0 * i) / (size - 1);
      const s = sampleDistantMountainField(wx, wz);
      const idx = (j * size + i) * 4;
      data[idx + 0] = s.height;
      data[idx + 1] = s.rockiness;
      data[idx + 2] = s.snow;
      data[idx + 3] = s.layer;
    }
  }
  return data;
}

export function createMountainHeightmapTexture(size = HEIGHTMAP_SIZE) {
  const data = buildMountainHeightmapArray(size);
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // NearestFilter + manual bilinear interpolation in GLSL for 100% WebGL2 compatibility!
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// One-shot GPU Raymarching Baker:
// Raymarches the pre-baked heightmap + analytical sharp ridged-noise faceting across 360 deg x [-2.3°, +25.2°]
// into 3 synchronized 2048x512 RGBA strips (litTex, darkTex, lightTex) via WebGL2 MRT in ONE draw call!
export function bakeMountainPanoramaStrips(renderer, width = PANO_WIDTH, height = PANO_HEIGHT) {
  const heightTex = createMountainHeightmapTexture(HEIGHTMAP_SIZE);

  // WebGL2 Multi-Render-Target (3 color attachments baked simultaneously in a single raymarch pass!)
  const rt = new THREE.WebGLRenderTarget(width, height, {
    count: 3,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false
  });

  const bakeScene = new THREE.Scene();
  const bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const bakeMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uHeightMap: { value: heightTex },
      uHmSize: { value: HEIGHTMAP_SIZE },
      uElevMin: { value: PANO_ELEV_MIN },
      uElevMax: { value: PANO_ELEV_MAX }
    },
    vertexShader: `
      precision highp float;
      in vec3 position;
      in vec2 uv;
      out vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;

      uniform sampler2D uHeightMap;
      uniform float uHmSize;
      uniform float uElevMin;
      uniform float uElevMax;

      in vec2 vUv;

      layout(location = 0) out vec4 outLit;   // RGB = 亮色 (Lit Color), A = Silhouette Mask
      layout(location = 1) out vec4 outDark;  // RGB = 暗色 (Dark Color), A = 雾度 (Fog Amount)
      layout(location = 2) out vec4 outLight; // RGB = 锐利分面法线 (N*0.5+0.5), A = 基准受光 (Lit Weight)

      // Manual 4-tap bilinear lookup on Float32 heightmap (works on 100% of WebGL2 drivers!)
      vec4 sampleHmBilinear(vec2 wPos) {
        vec2 uv = wPos * 0.5 + 0.5;
        vec2 texel = uv * (uHmSize - 1.0);
        vec2 i0 = floor(texel);
        vec2 f = clamp(texel - i0, 0.0, 1.0);
        vec2 i1 = min(i0 + 1.0, vec2(uHmSize - 1.0));
        i0 = clamp(i0, vec2(0.0), vec2(uHmSize - 1.0));
        vec2 inv = vec2(1.0 / uHmSize);
        vec4 c00 = texture(uHeightMap, (i0 + 0.5) * inv);
        vec4 c10 = texture(uHeightMap, (vec2(i1.x, i0.y) + 0.5) * inv);
        vec4 c01 = texture(uHeightMap, (vec2(i0.x, i1.y) + 0.5) * inv);
        vec4 c11 = texture(uHeightMap, (i1 + 0.5) * inv);
        return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
      }

      // Crisp ridged noise layered onto the pre-baked heightmap for razor-sharp faceted alpine crags!
      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      // Linear (non-quintic) triangular lattice interpolation enhances crisp faceted Ghibli mountain planes!
      float facetNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float ridgedFacet(vec2 p) {
        float sum = 0.0;
        float amp = 0.58;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          float n = facetNoise(p);
          float r = 1.0 - abs(n * 2.0 - 1.0);
          sum += (r * r) * amp;
          p = rot * p * 2.05;
          amp *= 0.48;
        }
        return sum;
      }

      // Combined pre-baked heightmap + bold sharp ridged-noise alpine facets
      vec4 evalField(vec2 wPos) {
        vec4 hm = sampleHmBilinear(wPos);
        if (hm.r <= 0.0005) return vec4(0.0);
        float rfMacro = ridgedFacet(wPos * 10.5 + vec2(1.8, -1.3));
        float rfCrisp = ridgedFacet(wPos * 22.0 - vec2(4.2, 2.7));
        float rf = rfMacro * 0.68 + rfCrisp * 0.32;
        // Bold crystalline rock/snow faceting on alpine peaks, clean sculpted ridges on rolling green hills!
        float facetAmp = mix(0.011, 0.040, hm.g);
        float h = hm.r + (rf - 0.44) * facetAmp * smoothstep(0.012, 0.075, hm.r);
        // Sculpted snow streaks hugging sunlit upper ridges while steep rock gullies stay exposed slate!
        float snow = clamp(hm.b + (rfMacro - 0.46) * 0.62 * smoothstep(0.08, 0.17, h), 0.0, 1.0);
        return vec4(h, hm.g, snow, hm.a);
      }

      vec3 calcFacetNormal(vec2 wPos) {
        float eps = 0.0020;
        float hL = evalField(wPos - vec2(eps, 0.0)).r;
        float hR = evalField(wPos + vec2(eps, 0.0)).r;
        float hD = evalField(wPos - vec2(0.0, eps)).r;
        float hU = evalField(wPos + vec2(0.0, eps)).r;
        // Exaggerate horizontal facet slope slightly so sharp Ghibli ridge planes catch bold directional light!
        return normalize(vec3((hL - hR) * 1.45, 2.0 * eps, (hD - hU) * 1.45));
      }

      void main() {
        // Azimuth angle 0..2PI (0 = North -Z, PI/2 = East +X, PI = South +Z, 3PI/2 = West -X)
        float az = vUv.x * 6.28318530718;
        float elev = mix(uElevMin, uElevMax, vUv.y);
        float cosE = cos(elev);
        vec3 rayDir = vec3(sin(az) * cosE, sin(elev), -cos(az) * cosE);

        // Camera origin sits at the valley floor looking out across the 360-deg mountain ring
        vec3 rayOrigin = vec3(0.0, 0.014, 0.0);

        float t = 0.18;
        float tMax = 0.985;
        float dt = 0.0068;
        bool hit = false;
        float tPrev = t;

        // Primary raymarch through pre-baked heightmap + sharp ridged noise
        for (int i = 0; i < 128; i++) {
          vec3 p = rayOrigin + rayDir * t;
          float fH = evalField(p.xz).r;
          if (p.y <= fH && fH > 0.001) {
            hit = true;
            break;
          }
          tPrev = t;
          // Adaptive step: slightly tighter when close to terrain surface, wider high in the sky
          float gap = max(0.004, p.y - fH);
          t += min(dt + t * 0.004, max(0.0042, gap * 0.42));
          if (t > tMax) break;
        }

        if (!hit) {
          outLit = vec4(0.0, 0.0, 0.0, 0.0);
          outDark = vec4(0.0, 0.0, 0.0, 0.0);
          outLight = vec4(0.5, 1.0, 0.5, 0.0);
          return;
        }

        // 8-step binary refinement for razor-sharp alpine ridge silhouette!
        float lo = tPrev;
        float hi = t;
        for (int b = 0; b < 8; b++) {
          float mid = 0.5 * (lo + hi);
          vec3 pm = rayOrigin + rayDir * mid;
          if (pm.y <= evalField(pm.xz).r) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        float tHit = hi;
        vec3 hitP = rayOrigin + rayDir * tHit;
        vec4 field = evalField(hitP.xz);
        vec3 n = calcFacetNormal(hitP.xz);

        // High-contrast crisp faceted material palettes stored directly in Lit & Dark panorama strips:
        //   1. Rolling lush green mountain hills (vibrant sunlit sage vs deep cool forest shade)
        //   2. Sharp faceted slate-blue alpine crags (warm sunlit rock vs deep cool shadowed clefts)
        //   3. Bright sunlit alpine snow ridges (crisp pure white vs cool periwinkle snow shadow)
        vec3 grassLit  = vec3(0.47, 0.78, 0.37);
        vec3 grassDark = vec3(0.18, 0.44, 0.32);

        vec3 rockLit   = vec3(0.58, 0.65, 0.72);
        vec3 rockDark  = vec3(0.22, 0.31, 0.44);

        vec3 snowLit   = vec3(0.98, 0.99, 1.00);
        vec3 snowDark  = vec3(0.46, 0.59, 0.76);

        // Crisp angular facet transitions so snow ridges & rocky rock-faces read like painted alpine art!
        float rockMask = smoothstep(0.28, 0.54, field.g + (1.0 - n.y) * 0.62);
        float snowMask = smoothstep(0.44, 0.60, field.b + (n.y - 0.50) * 0.44);

        vec3 litCol  = mix(grassLit, rockLit, rockMask);
        vec3 darkCol = mix(grassDark, rockDark, rockMask);
        litCol  = mix(litCol, snowLit, snowMask);
        darkCol = mix(darkCol, snowDark, snowMask);

        // Balanced distance & valley mist fog baked cleanly into Dark.A (keeps alpine facets crisp & readable!)
        float distFog = smoothstep(0.32, 0.92, tHit);
        float valleyMist = (1.0 - smoothstep(0.02, 0.13, hitP.y)) * 0.40;
        float fogAmt = clamp(distFog * 0.54 + valleyMist * (0.42 + 0.58 * distFog), 0.06, 0.74);

        // Sharp ridge exposure baked into Light.A (boosts crisp relit arêtes on sunset & morning!)
        float ridgeExp = clamp(0.28 + n.y * 0.46 + field.b * 0.20 + (1.0 - valleyMist) * 0.10, 0.0, 1.0);

        outLit   = vec4(litCol, 1.0);
        outDark  = vec4(darkCol, fogAmt);
        outLight = vec4(n * 0.5 + 0.5, ridgeExp);
      }
    `
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bakeMat);
  bakeScene.add(quad);

  const prevTarget = renderer.getRenderTarget();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(bakeScene, bakeCam);
  renderer.setRenderTarget(prevTarget);
  renderer.autoClear = prevAutoClear;

  // Dispose temporary baking resources (keep the 3 baked 2048x512 panorama textures live!)
  quad.geometry.dispose();
  bakeMat.dispose();
  heightTex.dispose();

  return {
    renderTarget: rt,
    litTex: rt.textures[0],
    darkTex: rt.textures[1],
    lightTex: rt.textures[2],
    width,
    height,
    elevMin: PANO_ELEV_MIN,
    elevMax: PANO_ELEV_MAX
  };
}
