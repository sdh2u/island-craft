import * as THREE from 'three';
import { clamp, smoothstep, gauss2 } from '../world/terrainMath.js';

// Pre-baked Distant Mountain Heightmap + Sharp Ridged-Noise Raymarching -> 4K 360-deg Panorama Strip.
// Calibrated to Studio Ghibli layered alpine vista proportions:
//   - Layer 1 (near-mid): Sculpted undulating sunlit/shaded green mountain ridges right behind the dark pine belt
//   - Layer 2 (mid-far):  Atmospheric pastel blue-green secondary mountain range + rocky flanking peaks
//   - Layer 3 (iconic):   Broad sculptural triangular alpine snow-and-rock massif rising behind a bright cloud collar!
// Baked ONCE on GPU via WebGL2 MRT into 3 synchronized 4096x1024 RGBA strips:
//   - litTex:   RGB = 亮色 (Lit Albedo), A = Silhouette Mask
//   - darkTex:  RGB = 暗色 (Shadow Albedo), A = 雾度 (Atmospheric Distance & Layer Depth)
//   - lightTex: RGB = 锐利分面世界法线 (N*0.5+0.5), A = 基准受光/脊线高光 (Lit Weight)
// Switching Afternoon / Morning / Sunset (T key) relights the entire 360-deg horizon in real time with ZERO re-baking!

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

// Sharp ridged multifractal noise (1 - |2n - 1|)^2 for crisp faceted alpine mountain arêtes & sunlit ridges!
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
    r = r * r;
    r *= weight;
    weight = clamp(r * 1.85, 0.25, 1.0);
    sum += r * amp;
    norm += amp;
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

// Evaluates the pre-baked 360-deg layered Studio Ghibli mountain field in normalized ring space [-1, +1]^2
// North (hero forward view) = wz < 0, East = +wx, West = -wx, South (open cove sea) = wz > 0
export function sampleDistantMountainField(wx, wz) {
  const r = Math.hypot(wx, wz);
  const innerMask = smoothstep(0.20, 0.32, r);
  const outerMask = 1.0 - smoothstep(0.88, 0.99, r);
  const ringMask = innerMask * outerMask;
  if (ringMask <= 0.0001) {
    return { height: 0.0, rockiness: 0.0, snow: 0.0, layer: 0.0 };
  }

  const ridgeBroad = ridgedNoise(wx * 4.6 + 2.3, wz * 4.6 - 1.7, 4);
  const ridgeSharp = ridgedNoise(wx * 9.8 - 4.9, wz * 9.8 + 3.2, 3);
  const hillFold = ridgedNoise(wx * 3.8 - 1.2, wz * 3.8 + 2.6, 3);
  const softRoll = smoothFbm(wx * 2.8 + 1.4, wz * 2.8 + 4.8, 3);

  const northBias = smoothstep(0.32, -0.30, wz / Math.max(r, 0.001));

  // --- LAYER 1 (Near-Mid, r ~ 0.34..0.52): Sculpted undulating sunlit/shaded green mountain ridges! ---
  // Notice: strong ridge folds + undulating crests (~5°..10° elevation) instead of bald uniform green blobs!
  const nearRingEnv = Math.exp(-Math.pow((r - 0.42) / 0.11, 2.0)) * (0.28 + 0.72 * northBias);
  // Broad rhythmic wave of distinct green hills flanking left & right with a lower panoramic pass in front of the snow peak
  const hillCrests =
    0.72 +
    0.34 * Math.sin(wx * 7.8 + 1.1) +
    0.22 * Math.cos(wx * 13.5 - 0.6);
  const centerPass = 1.0 - 0.30 * gauss2(wx + 0.02, wz + 0.42, 0.16, 0.15);
  const nearGreenH =
    nearRingEnv *
    centerPass *
    clamp(hillCrests, 0.52, 1.32) *
    (0.036 + hillFold * 0.044 + softRoll * 0.024);

  // --- LAYER 2 (Mid-Far, r ~ 0.54..0.72): Secondary misty pastel blue-green mountain range + flanking rocky crags! ---
  const midRingEnv = Math.exp(-Math.pow((r - 0.62) / 0.12, 2.0)) * (0.22 + 0.78 * northBias);
  const midRangeH =
    midRingEnv *
    (0.064 + ridgeBroad * 0.072 + ridgeSharp * 0.018) *
    (0.76 + 0.36 * Math.cos(wx * 6.4 - 0.9));

  // Flanking scenic East/West green coastal ranges + low Southern archipelago horizon islands
  const eastCoastH = gauss2(wx - 0.62, wz + 0.04, 0.24, 0.38) * (0.046 + ridgeBroad * 0.048);
  const westCoastH = gauss2(wx + 0.62, wz + 0.02, 0.24, 0.38) * (0.048 + ridgeBroad * 0.050);
  const southArchH =
    (gauss2(wx - 0.38, wz - 0.74, 0.18, 0.11) + gauss2(wx + 0.44, wz - 0.72, 0.19, 0.11)) *
    (0.038 + ridgeBroad * 0.026);

  // --- LAYER 3 (Distant Iconic Alpine Massif, r ~ 0.76): Broad sculptural triangular snow-and-rock peak! ---
  // Broad majestic base (rx = 0.34!) + sharp triangular crest (pow 1.12 -> crisp alpine triangle, NOT a narrow thumb!)
  const dPeak = Math.hypot((wx + 0.015) / 0.34, (wz + 0.76) / 0.22);
  const triCore = Math.pow(Math.max(0.0, 1.0 - dPeak), 1.14);
  // Asymmetric jagged alpine ridges & left shoulder spur matching the Ghibli reference mountain!
  const spurLeft = Math.pow(Math.max(0.0, 1.0 - Math.hypot((wx + 0.18) / 0.20, (wz + 0.74) / 0.16)), 1.22) * 0.175;
  const spurRight = Math.pow(Math.max(0.0, 1.0 - Math.hypot((wx - 0.16) / 0.18, (wz + 0.75) / 0.15)), 1.25) * 0.155;
  // Crisp flanking rocky alpine peaks visible in the distance on right-center & far-left!
  const distantCragR = Math.pow(Math.max(0.0, 1.0 - Math.hypot((wx - 0.36) / 0.18, (wz + 0.72) / 0.15)), 1.20) * 0.158 * (0.72 + 0.44 * ridgeBroad);
  const distantCragL = Math.pow(Math.max(0.0, 1.0 - Math.hypot((wx + 0.42) / 0.20, (wz + 0.70) / 0.16)), 1.22) * 0.152 * (0.72 + 0.44 * ridgeBroad);

  const centralMassifH = Math.max(
    triCore * 0.258 * (0.74 + 0.38 * ridgeBroad + 0.16 * ridgeSharp),
    spurLeft * (0.76 + 0.38 * ridgeBroad),
    spurRight * (0.76 + 0.38 * ridgeBroad)
  );

  const distantAlpineH = Math.max(centralMassifH, distantCragR, distantCragL, midRangeH, eastCoastH, westCoastH, southArchH);
  const height = Math.max(nearGreenH, distantAlpineH) * ringMask;

  // Separate nearer green mountain ridges (rockiness ~ 0) from crisp faceted alpine massifs (rockiness -> 1)!
  const isNearGreen = nearGreenH >= distantAlpineH * 0.98;
  const rockiness = isNearGreen
    ? clamp((hillFold - 0.65) * 0.35, 0.0, 0.22)
    : clamp(
        smoothstep(0.092, 0.158, height + (ridgeBroad - 0.46) * 0.055) +
          smoothstep(0.66, 0.80, r) * 0.42 * smoothstep(0.08, 0.14, height),
        0.0,
        1.0
      );

  // Patchy alpine snow clinging to high ridges & faces of the central massif (leaving dramatic dark rock gullies!)
  const peakProximity = smoothstep(0.36, 0.08, Math.abs(wx + 0.015)) * smoothstep(-0.52, -0.68, wz);
  const snow = isNearGreen
    ? 0.0
    : clamp(
        smoothstep(0.145, 0.205, height + (ridgeBroad - 0.44) * 0.068 + (ridgeSharp - 0.48) * 0.032) *
          (0.35 + 0.65 * peakProximity),
        0.0,
        1.0
      );

  // Layer depth (0 = near green ridge -> 0.5 = mid pastel range -> 1.0 = distant snow peak behind cloud collar)
  const layer = clamp(smoothstep(0.34, 0.78, r), 0.0, 1.0);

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

      float ridgedFacet(vec2 p) {
        float sum = 0.0;
        float amp = 0.56;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          float n = facetNoise(p);
          float r = 1.0 - abs(n * 2.0 - 1.0);
          sum += (r * r) * amp;
          p = rot * p * 2.06;
          amp *= 0.48;
        }
        return sum;
      }

      vec4 evalField(vec2 wPos) {
        vec4 hm = sampleHmBilinear(wPos);
        if (hm.r <= 0.0005) return vec4(0.0);
        float rfMacro = ridgedFacet(wPos * 11.5 + vec2(1.6, -1.2));
        float rfCrisp = ridgedFacet(wPos * 23.0 - vec2(4.1, 2.5));
        float rf = rfMacro * 0.66 + rfCrisp * 0.34;
        // Sculpted crisp ridges on both rolling green hills AND dramatic rocky alpine peaks!
        float facetAmp = mix(0.014, 0.044, hm.g);
        float h = hm.r + (rf - 0.44) * facetAmp * smoothstep(0.010, 0.070, hm.r);
        // Sculptural patchy alpine snow streaks along sunlit upper ridges (exposing dark alpine crags!)
        float snow = clamp(hm.b + (rfMacro - 0.48) * 0.72 * smoothstep(0.08, 0.16, h), 0.0, 1.0);
        return vec4(h, hm.g, snow, hm.a);
      }

      vec3 calcFacetNormal(vec2 wPos) {
        float eps = 0.0019;
        float hL = evalField(wPos - vec2(eps, 0.0)).r;
        float hR = evalField(wPos + vec2(eps, 0.0)).r;
        float hD = evalField(wPos - vec2(0.0, eps)).r;
        float hU = evalField(wPos + vec2(0.0, eps)).r;
        return normalize(vec3((hL - hR) * 1.65, 2.0 * eps, (hD - hU) * 1.65));
      }

      void main() {
        float az = vUv.x * 6.28318530718;
        float elev = mix(uElevMin, uElevMax, vUv.y);
        float cosE = cos(elev);
        vec3 rayDir = vec3(sin(az) * cosE, sin(elev), -cos(az) * cosE);
        vec3 rayOrigin = vec3(0.0, 0.012, 0.0);

        float t = 0.18;
        float tMax = 0.99;
        float dt = 0.0062;
        bool hit = false;
        float tPrev = t;

        for (int i = 0; i < 136; i++) {
          vec3 p = rayOrigin + rayDir * t;
          float fH = evalField(p.xz).r;
          if (p.y <= fH && fH > 0.001) {
            hit = true;
            break;
          }
          tPrev = t;
          float gap = max(0.0035, p.y - fH);
          t += min(dt + t * 0.0035, max(0.0038, gap * 0.40));
          if (t > tMax) break;
        }

        if (!hit) {
          outLit = vec4(0.0, 0.0, 0.0, 0.0);
          outDark = vec4(0.0, 0.0, 0.0, 0.0);
          outLight = vec4(0.5, 1.0, 0.5, 0.0);
          return;
        }

        // 8-step binary refinement for razor-sharp ridge silhouettes!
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

        // Authentic Studio Ghibli multi-layered mountain palette (rich sunlit vs cool blue-green shadow folds!):
        //   Near rolling green foothills -> Pastel mid-range ridges -> Crisp dark-slate & bright-snow alpine massif
        vec3 nearGrassLit  = vec3(0.54, 0.79, 0.48);
        vec3 nearGrassDark = vec3(0.24, 0.52, 0.42);

        vec3 farHillLit    = vec3(0.58, 0.78, 0.64);
        vec3 farHillDark   = vec3(0.32, 0.54, 0.58);

        vec3 rockLit       = vec3(0.60, 0.66, 0.72);
        vec3 rockDark      = vec3(0.26, 0.34, 0.46);

        vec3 snowLit       = vec3(0.99, 0.99, 1.00);
        vec3 snowDark      = vec3(0.52, 0.63, 0.78);

        float layerBlend = smoothstep(0.22, 0.62, field.a);
        vec3 hillLit  = mix(nearGrassLit, farHillLit, layerBlend);
        vec3 hillDark = mix(nearGrassDark, farHillDark, layerBlend);

        float rockMask = smoothstep(0.26, 0.54, field.g + (1.0 - n.y) * 0.58);
        float snowMask = smoothstep(0.40, 0.58, field.b + (n.y - 0.46) * 0.42);

        vec3 litCol  = mix(hillLit, rockLit, rockMask);
        vec3 darkCol = mix(hillDark, rockDark, rockMask);
        litCol  = mix(litCol, snowLit, snowMask);
        darkCol = mix(darkCol, snowDark, snowMask);

        // Clean atmospheric distance & layer depth encoded in Dark.A (also drives the cloud-collar layering!)
        // Near green foothills: ~0.18..0.38 | Mid pastel range: ~0.42..0.58 | Distant snow massif: ~0.62..0.82
        float distFog = smoothstep(0.28, 0.88, tHit);
        float valleyMist = (1.0 - smoothstep(0.015, 0.11, hitP.y)) * 0.32;
        float fogAmt = clamp(distFog * 0.74 + valleyMist * 0.24, 0.12, 0.86);

        // Crisp directional ridge crest highlight weight baked into Light.A
        float ridgeExp = clamp(0.24 + n.y * 0.48 + field.b * 0.22, 0.0, 1.0);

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
