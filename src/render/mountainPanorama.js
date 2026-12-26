import * as THREE from 'three';
import { clamp, smoothstep, gauss2 } from '../world/terrainMath.js';

// Pre-baked Distant Mountain Heightmap + Sharp Ridged-Noise Raymarching -> 4K 360-deg Panorama Strip.
// Sculpted for authentic Studio Ghibli / Japanese Alps hand-painted mountain linework:
//   - Range 1 (near-mid, r ~ 0.36..0.52): Balanced, continuous sweeping green foothill range framing left & right
//     valley wings with crisp sunlit diagonal spurs & cool blue-green shadow hollows.
//   - Range 2 (mid-far, r ~ 0.56..0.72): Soft atmospheric sage-blue mountain ridge flowing smoothly behind saddles.
//   - Range 3 (iconic, r ~ 0.78..0.88): Sharp, noble concave alpine snow-and-rock massif with radial arête ribs
//     and a dramatic sunlit-right vs cool-slate-left summit ridge spine (ZERO blunt mounds or detached cupcakes!).
// Baked ONCE on GPU via WebGL2 MRT into 3 synchronized 4096x1024 RGBA strips:
//   - litTex:   RGB = 亮色 (Lit Albedo), A = Silhouette Mask
//   - darkTex:  RGB = 暗色 (Shadow Albedo), A = 雾度 (Atmospheric Distance & Layer Depth)
//   - lightTex: RGB = 锐利分面世界法线 (N*0.5+0.5), A = 基准受光/脊线高光 (Lit Weight)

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

// Sharp ridged multifractal noise (1 - |2n - 1|)^2 for crisp faceted alpine arêtes & clean sunlit ridges
export function ridgedNoise(x, y, octaves = 4) {
  let sum = 0.0;
  let amp = 0.56;
  let freq = 1.0;
  let weight = 1.0;
  let norm = 0.0;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoise(px * freq, py * freq);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r;
    r *= weight;
    weight = clamp(r * 1.80, 0.28, 1.0);
    sum += r * amp;
    norm += amp;
    const nx = px * 0.80 - py * 0.60;
    const ny = px * 0.60 + py * 0.80;
    px = nx;
    py = ny;
    freq *= 2.04;
    amp *= 0.46;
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
    freq *= 2.0;
  }
  return sum / norm;
}

// Sharp sculptural alpine pyramid with graceful concave sweeping flanks & radial arête ribs!
function sculptedAlpinePeak(wx, wz, cx, cz, rx, rz, power = 1.62) {
  const dx = wx - cx;
  const dz = wz - cz;
  const d = Math.hypot(dx / rx, dz / rz);
  if (d >= 1.0) return 0.0;

  // Radial arêtes (crisp dramatic granite ribs sweeping down from summit -> left ridge, right ridge, front spine!)
  const ang = Math.atan2(dz, dx);
  // 5 major radiating alpine ribs slightly curved by radial distance for authentic geologic flow!
  const ribPhase = ang * 4.0 + d * 1.8 - 0.55;
  const areteRibs = 1.0 - Math.abs(Math.sin(ribPhase));
  // Sharp main front-facing central ridge spine descending slightly diagonally so right=lit, left=shadow!
  const spineDist = Math.abs(dx - dz * 0.16);
  const centralSpine = Math.exp(-Math.pow(spineDist / (0.042 + d * 0.055), 2.0)) * smoothstep(0.0, 0.35, Math.max(0.0, dz));

  const concaveProfile = Math.pow(1.0 - d, power);
  const ribMod = 0.86 + 0.18 * areteRibs * smoothstep(0.08, 0.55, d) + 0.14 * centralSpine * (1.0 - d);
  return concaveProfile * ribMod;
}

// Evaluates the pre-baked 360-deg layered Studio Ghibli mountain field in normalized ring space [-1, +1]^2
// North (hero forward view) = wz < 0, East = +wx, West = -wx, South (open cove sea) = wz > 0
export function sampleDistantMountainField(wx, wz) {
  const r = Math.hypot(wx, wz);
  const innerMask = smoothstep(0.22, 0.34, r);
  const outerMask = 1.0 - smoothstep(0.89, 0.99, r);
  const ringMask = innerMask * outerMask;
  if (ringMask <= 0.0001) {
    return { height: 0.0, rockiness: 0.0, snow: 0.0, layer: 0.0 };
  }

  // Azimuth around horizon: 0 = North (-Z), +PI/2 = East (+X), -PI/2 = West (-X)
  const az = Math.atan2(wx, -wz);
  const northArc = smoothstep(2.38, 0.62, Math.abs(az));

  const ridgeBroad = ridgedNoise(wx * 3.6 + 1.9, wz * 3.6 - 1.4, 3);
  const ridgeCrisp = ridgedNoise(wx * 7.6 - 3.6, wz * 7.6 + 2.3, 3);
  const spurFolds  = ridgedNoise(wx * 4.8 + wz * 1.8 + 0.5, wz * 4.8 - wx * 1.8 - 1.1, 3);
  const gentleRoll = smoothFbm(wx * 2.2 + 1.2, wz * 2.2 + 4.1, 2);

  // --- RANGE 1 (Near-Mid, r ~ 0.36..0.52): Balanced flowing green foothill range cradling left & right valley wings! ---
  const nearEnv = Math.exp(-Math.pow((r - 0.44) / 0.105, 2.0)) * (0.28 + 0.72 * northArc);
  // Symmetric yet organic valley saddle right in front of the central alpine peak, rising gracefully on BOTH left & right!
  const leftWing  = 0.38 * Math.exp(-Math.pow((az + 0.46) / 0.34, 2.0));
  const rightWing = 0.42 * Math.exp(-Math.pow((az - 0.44) / 0.34, 2.0));
  const centerDip = 1.0 - 0.28 * Math.exp(-Math.pow((az + 0.01) / 0.26, 2.0));
  const hillRhythm = 0.78 + leftWing + rightWing + 0.16 * Math.sin(az * 5.0 + 0.8) + 0.10 * Math.cos(az * 8.0 - 0.4);
  const nearGreenH =
    nearEnv *
    centerDip *
    clamp(hillRhythm, 0.56, 1.36) *
    (0.036 + spurFolds * 0.034 + gentleRoll * 0.016);

  // --- RANGE 2 (Mid-Far, r ~ 0.56..0.72): Graceful sweeping atmospheric sage-blue secondary range ---
  const midEnv = Math.exp(-Math.pow((r - 0.64) / 0.115, 2.0)) * (0.34 + 0.66 * northArc);
  const midSweep =
    0.84 +
    0.26 * Math.sin(az * 3.0 - 0.8) +
    0.16 * Math.cos(az * 5.0 + 0.9);
  const massifClear = 1.0 - 0.34 * Math.exp(-Math.pow((az + 0.01) / 0.26, 2.0));
  const midRangeH =
    midEnv *
    massifClear *
    clamp(midSweep, 0.52, 1.22) *
    (0.058 + ridgeBroad * 0.046 + gentleRoll * 0.012);

  // --- SOUTHERN OCEAN LAYERED HORIZON BACKDROP (Layer 4 · Mid-distance coastal headlands + Far pale-blue mountain silhouettes!) ---
  // Mid-distance sweeping green-topped sea cliffs/headlands flanking SE & SW ocean vistas (r ~ 0.56..0.72)
  const southHeadlandSE =
    gauss2(wx - 0.34, wz - 0.58, 0.22, 0.10) * (0.044 + spurFolds * 0.032);
  const southHeadlandSW =
    gauss2(wx + 0.40, wz - 0.56, 0.24, 0.11) * (0.048 + spurFolds * 0.034);
  const southCliffCapes = Math.max(southHeadlandSE, southHeadlandSW);

  // Far-distance pale-blue misty archipelago mountain silhouettes behind the coastal headlands (r ~ 0.74..0.88)
  const southFarPeakC =
    sculptedAlpinePeak(wx, wz, 0.04, 0.80, 0.24, 0.14, 1.48) * (0.095 + ridgeBroad * 0.032);
  const southFarPeakE =
    gauss2(wx - 0.44, wz - 0.78, 0.24, 0.11) * (0.068 + ridgeBroad * 0.032);
  const southFarPeakW =
    gauss2(wx + 0.46, wz - 0.77, 0.24, 0.11) * (0.072 + ridgeBroad * 0.032);
  const southArchH = Math.max(southCliffCapes, southFarPeakC, southFarPeakE, southFarPeakW);

  // --- RANGE 3 (Iconic Distant Alpine Massif, r ~ 0.77..0.85): Crisp, noble, sharp concave alpine pyramid! ---
  // Notice: sleek sharp Matterhorn/Ghibli silhouette (rx = 0.23, power = 1.62) tapering gracefully into connected shoulders!
  // ZERO detached mini-cupcake peaks on the sides!
  const mainPeak =
    sculptedAlpinePeak(wx, wz, -0.015, -0.76, 0.25, 0.19, 1.56) *
    0.292 *
    (0.78 + 0.26 * ridgeBroad + 0.12 * ridgeCrisp);

  // Smoothly merged sweeping west & east descending ridge arms (seamlessly attached to the main peak base!)
  const westArm =
    sculptedAlpinePeak(wx, wz, -0.14, -0.76, 0.19, 0.15, 1.65) *
    0.155 *
    (0.80 + 0.28 * ridgeBroad);
  const eastArm =
    sculptedAlpinePeak(wx, wz, 0.12, -0.77, 0.18, 0.15, 1.65) *
    0.148 *
    (0.80 + 0.28 * ridgeBroad);

  const centralMassifH = Math.max(mainPeak, westArm, eastArm);

  const farH = Math.max(centralMassifH, midRangeH, southArchH);
  const height = Math.max(nearGreenH, farH) * ringMask;

  // Clean layer classification:
  const isNearGreen = nearGreenH >= farH * 0.99;
  const isMassif = !isNearGreen && centralMassifH >= midRangeH * 0.96;

  let rockiness = 0.0;
  if (isMassif) {
    rockiness = clamp(smoothstep(0.075, 0.135, height + (ridgeBroad - 0.46) * 0.038), 0.28, 1.0);
  } else if (!isNearGreen) {
    rockiness = clamp(smoothstep(0.118, 0.165, height + (ridgeBroad - 0.50) * 0.025), 0.0, 0.26);
  }

  // Dramatic alpine snow crowning upper peak facets while exposing bold dark granite arêtes & shadowed rock faces!
  const massifCore = smoothstep(0.24, 0.04, Math.abs(wx + 0.015)) * smoothstep(-0.58, -0.70, wz);
  const snow = isMassif
    ? clamp(
        smoothstep(0.128, 0.198, height + (ridgeBroad - 0.44) * 0.056 + (ridgeCrisp - 0.48) * 0.024) *
          (0.45 + 0.55 * massifCore),
        0.0,
        1.0
      )
    : 0.0;

  // Depth layer (0 = near green foothills, 0.5 = mid headlands/range, 0.95 = distant snow/sea-horizon mountains)
  const isFarSouthMtn = !isNearGreen && !isMassif && Math.max(southFarPeakC, southFarPeakE, southFarPeakW) > southCliffCapes * 1.05 && wz > 0.45;
  const layer = isNearGreen
    ? 0.08
    : (isMassif || isFarSouthMtn)
      ? 0.94
      : clamp(smoothstep(0.46, 0.72, r) * 0.65, 0.35, 0.65);

  return { height, rockiness, snow, layer };
}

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
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// One-shot GPU Raymarching Baker -> 3 synchronized 4096x1024 RGBA 360-deg panorama strips (Lit / Dark+Fog / FacetNormal+Light)
export function bakeMountainPanoramaStrips(renderer, width = PANO_WIDTH, height = PANO_HEIGHT) {
  const heightTex = createMountainHeightmapTexture(HEIGHTMAP_SIZE);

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

      layout(location = 0) out vec4 outLit;   // RGB = 亮色 (Lit Albedo), A = Silhouette Mask
      layout(location = 1) out vec4 outDark;  // RGB = 暗色 (Shadow Albedo), A = 雾度 (Fog / Depth Layer)
      layout(location = 2) out vec4 outLight; // RGB = 锐利分面法线 (N*0.5+0.5), A = 基准受光 (Lit Weight)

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

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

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

      // Clean bold anisotropic mountain ridges stretched along slope direction (crisp diagonal alpine facets!)
      float ridgedFacet(vec2 p) {
        float sum = 0.0;
        float amp = 0.66;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 2; i++) {
          float n = facetNoise(p);
          float r = 1.0 - abs(n * 2.0 - 1.0);
          sum += (r * r) * amp;
          p = rot * p * 2.02;
          amp *= 0.40;
        }
        return sum;
      }

      vec4 evalField(vec2 wPos) {
        vec4 hm = sampleHmBilinear(wPos);
        if (hm.r <= 0.0005) return vec4(0.0);
        // Stretch ridge lookup slightly along X vs Z so vertical/diagonal alpine arêtes read razor-clean!
        float rfBroad = ridgedFacet(wPos * vec2(8.6, 5.4) + vec2(1.4, -1.1));
        float rfMid   = ridgedFacet(wPos * vec2(15.5, 10.5) - vec2(3.2, 2.1));
        float rf = rfBroad * 0.74 + rfMid * 0.26;

        float facetAmp = mix(0.009, 0.026, hm.g);
        float h = hm.r + (rf - 0.45) * facetAmp * smoothstep(0.012, 0.068, hm.r);

        // Bold patchy alpine snow clinging to sunlit arêtes while leaving steep dark granite faces exposed!
        float snow = clamp(hm.b + (rfBroad - 0.46) * 0.58 * smoothstep(0.09, 0.16, h), 0.0, 1.0);
        return vec4(h, hm.g, snow, hm.a);
      }

      vec3 calcFacetNormal(vec2 wPos) {
        float eps = 0.0022;
        float hL = evalField(wPos - vec2(eps, 0.0)).r;
        float hR = evalField(wPos + vec2(eps, 0.0)).r;
        float hD = evalField(wPos - vec2(0.0, eps)).r;
        float hU = evalField(wPos + vec2(0.0, eps)).r;
        // Bold lateral gradient gives crisp vertical/diagonal light-vs-shadow alpine planes!
        return normalize(vec3((hL - hR) * 2.55, 2.0 * eps, (hD - hU) * 1.95));
      }

      void main() {
        float az = vUv.x * 6.28318530718;
        float elev = mix(uElevMin, uElevMax, vUv.y);
        float cosE = cos(elev);
        vec3 rayDir = vec3(sin(az) * cosE, sin(elev), -cos(az) * cosE);
        vec3 rayOrigin = vec3(0.0, 0.012, 0.0);

        float t = 0.20;
        float tMax = 0.99;
        float dt = 0.0054;
        bool hit = false;
        float tPrev = t;

        for (int i = 0; i < 152; i++) {
          vec3 p = rayOrigin + rayDir * t;
          float fH = evalField(p.xz).r;
          if (p.y <= fH && fH > 0.001) {
            hit = true;
            break;
          }
          tPrev = t;
          float gap = max(0.0028, p.y - fH);
          t += min(dt + t * 0.0028, max(0.0030, gap * 0.36));
          if (t > tMax) break;
        }

        if (!hit) {
          outLit = vec4(0.0, 0.0, 0.0, 0.0);
          outDark = vec4(0.0, 0.0, 0.0, 0.0);
          outLight = vec4(0.5, 1.0, 0.5, 0.0);
          return;
        }

        // 9-step binary refinement for silky razor-sharp anime ridge silhouettes
        float lo = tPrev;
        float hi = t;
        for (int b = 0; b < 9; b++) {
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

        // Studio Ghibli multi-layered gouache mountain palettes (rich sunlit planes vs crisp cool shaded planes!):
        vec3 nearGrassLit  = vec3(0.50, 0.77, 0.44);
        vec3 nearGrassDark = vec3(0.22, 0.49, 0.39);

        vec3 midRangeLit   = vec3(0.49, 0.70, 0.62);
        vec3 midRangeDark  = vec3(0.25, 0.46, 0.56);

        // Rich alpine rock contrast so sunlit snow & shadowed granite ribs read with sharp clarity!
        vec3 rockLit       = vec3(0.54, 0.61, 0.70);
        vec3 rockDark      = vec3(0.22, 0.32, 0.47);

        vec3 snowLit       = vec3(0.99, 0.99, 1.00);
        vec3 snowDark      = vec3(0.50, 0.63, 0.80);

        float isMidOrFar = smoothstep(0.20, 0.48, field.a);
        vec3 hillLit  = mix(nearGrassLit, midRangeLit, isMidOrFar);
        vec3 hillDark = mix(nearGrassDark, midRangeDark, isMidOrFar);

        float rockMask = smoothstep(0.24, 0.50, field.g + (1.0 - n.y) * 0.46 * isMidOrFar);
        // Snow clings strongly to gentler sunlit shelves & ridges, revealing steep dark rock faces on vertical cliffs!
        float snowMask = smoothstep(0.38, 0.56, field.b + (n.y - 0.50) * 0.42);

        vec3 litCol  = mix(hillLit, rockLit, rockMask);
        vec3 darkCol = mix(hillDark, rockDark, rockMask);
        litCol  = mix(litCol, snowLit, snowMask);
        darkCol = mix(darkCol, snowDark, snowMask);

        // Clean atmospheric distance & layer depth encoded cleanly into Dark.A
        float distFog = smoothstep(0.26, 0.88, tHit);
        float layerFog = mix(0.16, 0.72, field.a);
        float valleyMist = (1.0 - smoothstep(0.015, 0.080, hitP.y)) * 0.14;
        float fogAmt = clamp(mix(distFog, layerFog, 0.62) + valleyMist, 0.12, 0.82);

        // Crisp sunlit ridge-crest exposure weight
        float ridgeExp = clamp(0.20 + n.y * 0.46 + field.b * 0.24, 0.0, 1.0);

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
