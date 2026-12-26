import * as THREE from 'three';
import { WORLD_HALF_SIZE } from '../world/terrainMath.js';

// 02 / 06 · 4-Ring Camera-Following World-Hashed Instanced Grass Clipmap (~66k instances, 60 FPS):
//   - Near (5cm):  8-segment fine curved tapered grass blades (0..16m)
//   - Mid  (9cm):  4-segment mid-ground curved blades (13.5..34m)
//   - Wide (20cm): 2-segment wide grass strips for smooth density transition (30..64m)
//   - Far  (62cm): 1-segment 3-blade fan clusters (三叶簇) covering cleanly out to 120m!
// Every blade's position, yaw, scale & lean is locked permanently to its integer world grid cell (ix, iz)
// via hash24 so walking away and returning always yields the exact same blade in the exact same place.
// Grass reads color directly from the 512px ground elliptical brushstroke texture, renders in linear RGB
// for the final Painter's Tone Curve post-pass, and writes Alpha = 1.0 (>= 0.60) to activate mid-distance
// Kuwahara gouache brushwork while preserving crisp depth-aware foreground occlusion over the hero's legs!

export const GRASS_RING_SPECS = [
  {
    id: 'ring0_near_5cm_8seg',
    label: 'Near (5cm)',
    rMin: 0.0,
    rMax: 16.0,
    fadeInStart: 0.0,
    fadeInEnd: 0.0,
    fadeOutStart: 13.5,
    fadeOutEnd: 16.0,
    cellSize: 0.24,
    segments: 8,
    kind: 'blade',
    baseWidth: 0.055, // 5cm fine 8-seg grass blade
    baseHeight: 0.66,
    camber: 0.20
  },
  {
    id: 'ring1_mid_9cm_4seg',
    label: 'Mid (9cm)',
    rMin: 13.5,
    rMax: 34.0,
    fadeInStart: 13.5,
    fadeInEnd: 16.2,
    fadeOutStart: 30.0,
    fadeOutEnd: 34.0,
    cellSize: 0.44,
    segments: 4,
    kind: 'blade',
    baseWidth: 0.095, // 9cm mid 4-seg grass blade
    baseHeight: 0.76,
    camber: 0.22
  },
  {
    id: 'ring2_wide_20cm_2seg',
    label: 'Wide (20cm)',
    rMin: 30.0,
    rMax: 64.0,
    fadeInStart: 30.0,
    fadeInEnd: 34.5,
    fadeOutStart: 58.0,
    fadeOutEnd: 64.0,
    cellSize: 0.78,
    segments: 2,
    kind: 'wide',
    baseWidth: 0.20, // 20cm wide grass strip transition
    baseHeight: 0.88,
    camber: 0.24
  },
  {
    id: 'ring3_far_62cm_triclump',
    label: 'Far (62cm)',
    rMin: 58.0,
    rMax: 124.0,
    fadeInStart: 58.0,
    fadeInEnd: 65.0,
    fadeOutStart: 112.0,
    fadeOutEnd: 124.0,
    cellSize: 1.48,
    segments: 1,
    kind: 'tri_clump', // 62cm 3-blade fan cluster (三叶簇) covering 120m!
    baseWidth: 0.62,
    baseHeight: 1.06,
    camber: 0.20
  }
];

function fract(x) {
  return x - Math.floor(x);
}

// Pure JS mirror of the GLSL Dave Hoskins hash24(worldCell) for deterministic testing & verification.
export function computeWorldCellHash(ix, iz) {
  let x = fract(ix * 0.1031);
  let y = fract(iz * 0.1030);
  let z = fract(ix * 0.0973);
  let w = fract(iz * 0.1099);
  const d = x * (w + 33.33) + y * (z + 33.33) + z * (x + 33.33) + w * (y + 33.33);
  x += d;
  y += d;
  z += d;
  w += d;
  return [
    fract((x + y) * z),
    fract((x + z) * y),
    fract((y + z) * w),
    fract((z + w) * x)
  ];
}

// Computes world XZ position for a given cellSize & integer cell (ix, iz) — invariant to camera motion!
export function getLockedWorldGrassPos(ix, iz, cellSize) {
  const h = computeWorldCellHash(ix, iz);
  return {
    x: (ix + 0.5 + (h[0] - 0.5) * 0.84) * cellSize,
    z: (iz + 0.5 + (h[1] - 0.5) * 0.84) * cellSize,
    yaw: h[2] * Math.PI * 2,
    scale: 0.72 + h[3] * 0.62
  };
}

// Enumerate integer relative cell offsets covering an annular ring [rMin, rMax]
export function buildRingCellOffsets(spec) {
  const maxCells = Math.ceil((spec.rMax + spec.cellSize) / spec.cellSize);
  const minR = Math.max(0, spec.rMin - spec.cellSize * 1.25);
  const maxR = spec.rMax + spec.cellSize * 1.25;
  const minR2 = minR * minR;
  const maxR2 = maxR * maxR;
  const offsets = [];

  for (let oz = -maxCells; oz <= maxCells; oz++) {
    for (let ox = -maxCells; ox <= maxCells; ox++) {
      const dx = ox * spec.cellSize;
      const dz = oz * spec.cellSize;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minR2 && d2 <= maxR2) {
        offsets.push(ox, oz);
      }
    }
  }
  return new Float32Array(offsets);
}

// Builds curved tapered grass geometry per LOD ring:
// - kind 'blade':     gracefully curved tapered ribbon (8-seg Near 5cm or 4-seg Mid 9cm)
// - kind 'wide':      2-segment wide crossed grass blades (20cm Wide transition)
// - kind 'tri_clump': true 3-blade fan tuft (三叶簇 at 0 / 60 / 120 deg, 62cm width covering 120m!)
export function buildGrassGeometry(spec) {
  const positions = [];
  const uvs = [];
  const indices = [];
  let vertCursor = 0;

  function addRibbon(segments, baseWidth, height, camber, yawAngle, xShift = 0, zShift = 0) {
    const cosA = Math.cos(yawAngle);
    const sinA = Math.sin(yawAngle);
    const baseIndex = vertCursor;

    for (let s = 0; s < segments; s++) {
      const t = s / segments;
      const halfW = baseWidth * 0.5 * Math.pow(1.0 - t, 0.72);
      const y = t * height;
      const bend = camber * t * t * height;

      const lx = -halfW;
      const rx = halfW;
      const lz = bend;

      positions.push(
        lx * cosA - lz * sinA + xShift, y, lx * sinA + lz * cosA + zShift,
        rx * cosA - lz * sinA + xShift, y, rx * sinA + lz * cosA + zShift
      );
      uvs.push(0.0, t, 1.0, t);
      vertCursor += 2;
    }

    // Pointed blade tip vertex
    const tipBend = camber * height;
    positions.push(
      -tipBend * sinA + xShift, height, tipBend * cosA + zShift
    );
    uvs.push(0.5, 1.0);
    const tipIndex = vertCursor;
    vertCursor += 1;

    for (let s = 0; s < segments - 1; s++) {
      const i0 = baseIndex + s * 2;
      const i1 = i0 + 1;
      const i2 = i0 + 2;
      const i3 = i0 + 3;
      indices.push(i0, i1, i3, i0, i3, i2);
    }
    const lastL = baseIndex + (segments - 1) * 2;
    const lastR = lastL + 1;
    indices.push(lastL, lastR, tipIndex);
  }

  if (spec.kind === 'blade') {
    addRibbon(spec.segments, spec.baseWidth, spec.baseHeight, spec.camber, 0.0);
  } else if (spec.kind === 'wide') {
    addRibbon(spec.segments, spec.baseWidth, spec.baseHeight, spec.camber, 0.18, -0.04, 0.0);
    addRibbon(spec.segments, spec.baseWidth * 0.90, spec.baseHeight * 0.92, spec.camber * 1.08, 1.75, 0.05, 0.03);
  } else {
    // True 3-blade fan cluster (三叶簇) at 0 / 60 / 120 deg covering up to 120m seamlessly!
    addRibbon(spec.segments, spec.baseWidth, spec.baseHeight, spec.camber, 0.0, 0.0, 0.0);
    addRibbon(spec.segments, spec.baseWidth * 0.94, spec.baseHeight * 0.94, spec.camber * 1.05, Math.PI / 3.0, 0.08, -0.04);
    addRibbon(spec.segments, spec.baseWidth * 0.92, spec.baseHeight * 0.88, spec.camber * 1.08, (2.0 * Math.PI) / 3.0, -0.07, 0.06);
  }

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const SHARED_TERRAIN_LOOKUP_GLSL = `
  uniform sampler2D uTerrainData;
  uniform float uTerrainSize;
  uniform float uWorldHalfSize;

  vec4 hash24(vec2 p) {
    vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
    p4 += dot(p4, p4.wzxy + 33.33);
    return fract((p4.xxyz + p4.yzzw) * p4.zywx);
  }

  vec4 sampleTerrainBilinear(vec2 worldXZ) {
    vec2 uv = (worldXZ + uWorldHalfSize) / (uWorldHalfSize * 2.0);
    vec2 texel = uv * (uTerrainSize - 1.0);
    vec2 i0 = floor(texel);
    vec2 f = clamp(texel - i0, 0.0, 1.0);
    vec2 i1 = min(i0 + 1.0, vec2(uTerrainSize - 1.0));
    i0 = clamp(i0, vec2(0.0), vec2(uTerrainSize - 1.0));
    vec2 inv = vec2(1.0 / uTerrainSize);
    vec4 c00 = texture2D(uTerrainData, (i0 + 0.5) * inv);
    vec4 c10 = texture2D(uTerrainData, (vec2(i1.x, i0.y) + 0.5) * inv);
    vec4 c01 = texture2D(uTerrainData, (vec2(i0.x, i1.y) + 0.5) * inv);
    vec4 c11 = texture2D(uTerrainData, (i1 + 0.5) * inv);
    return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
  }
`;

const SHARED_WIND_GLSL = `
  uniform float uTime;

  // Sweeping Ghibli valley wind wave (primary broad rolling gust + subtle cross ripple)
  float computeWindWave(vec2 worldXZ, float t) {
    vec2 windDir = normalize(vec2(0.84, -0.54));
    float p1 = dot(worldXZ, windDir) * 0.068 - t * 2.15;
    float p2 = dot(worldXZ, vec2(-0.42, 0.91)) * 0.125 - t * 1.55;
    float swell = sin(p1 + sin(p2) * 0.65) * 0.5 + 0.5;
    float ripple = sin(worldXZ.x * 0.24 - worldXZ.y * 0.18 - t * 3.1) * 0.5 + 0.5;
    return clamp(swell * 0.80 + ripple * 0.20, 0.0, 1.0);
  }
`;

function createGrassRingMaterial(spec, brushTex, terrainDataObj, skyPreset) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 12, 50) },
      uSnapCell: { value: new THREE.Vector2(0, 0) },
      uCellSize: { value: spec.cellSize },
      uFadeIn: { value: new THREE.Vector2(spec.fadeInStart, spec.fadeInEnd) },
      uFadeOut: { value: new THREE.Vector2(spec.fadeOutStart, spec.fadeOutEnd) },
      uBrushTex: { value: brushTex },
      uTerrainData: { value: terrainDataObj.texture },
      uTerrainSize: { value: terrainDataObj.size },
      uWorldHalfSize: { value: WORLD_HALF_SIZE },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uShadowTint: { value: skyPreset.shadowTint.clone() },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      attribute vec2 aCellOffset;
      uniform vec3 uCamPos;
      uniform vec2 uSnapCell;
      uniform float uCellSize;
      uniform vec2 uFadeIn;
      uniform vec2 uFadeOut;

      varying float vTip;
      varying float vWindWave;
      varying float vFogDepth;
      varying vec2 vWorldXZ;
      varying float vShade;

      ${SHARED_TERRAIN_LOOKUP_GLSL}
      ${SHARED_WIND_GLSL}

      void main() {
        vec2 worldCell = uSnapCell + aCellOffset;
        vec4 h = hash24(worldCell);

        // World-grid locked position (100% invariant when player leaves and comes back!)
        vec2 worldXZ = (worldCell + 0.5 + (h.xy - 0.5) * 0.84) * uCellSize;

        // Cull cleanly outside island world bounds
        float inBounds = step(abs(worldXZ.x), uWorldHalfSize - 4.0) * step(abs(worldXZ.y), uWorldHalfSize - 4.0);

        // Smooth annular ring fade relative to camera XZ so adjacent rings merge seamlessly without popping
        float dist = length(worldXZ - uCamPos.xz);
        float fadeIn = (uFadeIn.y > uFadeIn.x) ? smoothstep(uFadeIn.x, uFadeIn.y, dist) : 1.0;
        float fadeOut = 1.0 - smoothstep(uFadeOut.x, uFadeOut.y, dist);

        vec4 td = sampleTerrainBilinear(worldXZ);
        float groundY = td.r;
        float grassMask = td.g;

        float scaleMask = inBounds * fadeIn * fadeOut * grassMask;

        // Deterministic blade orientation & proportions locked to worldCell
        float yaw = h.z * 6.2831853;
        float hScale = (0.74 + h.w * 0.58) * scaleMask;
        float wScale = (0.86 + fract(h.z * 17.3) * 0.34) * step(0.03, scaleMask);

        float tip = uv.y;
        float wave = computeWindWave(worldXZ, uTime);
        vec2 windDir = normalize(vec2(0.84, -0.54));

        // Rotate local curved blade geometry around Y by locked world hash yaw
        float cy = cos(yaw);
        float sy = sin(yaw);
        vec3 localP = vec3(position.x * wScale, position.y * hScale, position.z * wScale);
        vec3 rotP = vec3(
          localP.x * cy - localP.z * sy,
          localP.y,
          localP.x * sy + localP.z * cy
        );

        // Smooth arc-preserving directional wind bend (produces sweeping Ghibli oil-painting green waves!)
        float bendPower = (0.14 + wave * 0.62) * tip * tip * hScale;
        rotP.x += windDir.x * bendPower;
        rotP.z += windDir.y * bendPower;
        rotP.y -= bendPower * 0.30 * tip;

        vec3 worldPos = vec3(worldXZ.x + rotP.x, groundY - 0.04 + rotP.y, worldXZ.y + rotP.z);

        // Gentle terrain slope shading approximation from world height neighborhood
        float hR = sampleTerrainBilinear(worldXZ + vec2(1.4, 0.0)).r;
        float hF = sampleTerrainBilinear(worldXZ + vec2(0.0, 1.4)).r;
        vec3 tNorm = normalize(vec3(groundY - hR, 1.4, groundY - hF));
        vShade = clamp(dot(tNorm, normalize(vec3(0.58, 0.62, 0.52))) * 0.5 + 0.5, 0.0, 1.0);

        vTip = tip;
        vWindWave = wave;
        vWorldXZ = worldXZ;

        vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uBrushTex;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vTip;
      varying float vWindWave;
      varying float vFogDepth;
      varying vec2 vWorldXZ;
      varying float vShade;

      void main() {
        // Directly read the EXACT same multi-scale 512px seamless elliptical brushstroke texture as the ground!
        vec3 bMacro = texture2D(uBrushTex, vWorldXZ * 0.015).rgb;
        vec3 bMid   = texture2D(uBrushTex, vWorldXZ * 0.068 + vec2(0.37, 0.19)).rgb;
        vec3 groundBrush = mix(bMacro, bMid, 0.44);

        // Seamless root-to-ground color matching + luminous sunlit tip lift
        vec3 rootCol = groundBrush * 0.94;
        vec3 tipCol  = groundBrush * vec3(1.13, 1.16, 0.94) + vec3(0.03, 0.05, 0.0);
        vec3 col = mix(rootCol, tipCol, smoothstep(0.04, 0.94, vTip));

        // Clean 2-band directional Ghibli valley slope shading (no noisy specular grain)
        float celLight = smoothstep(0.42, 0.54, vShade);
        col *= mix(uShadowTint * 0.96, vec3(1.03, 1.02, 0.98), celLight);

        // Sweeping oil-painting green wave crest highlight carried across the meadow by wind!
        float waveCrest = smoothstep(0.38, 0.76, vWindWave);
        vec3 crestCol = groundBrush * vec3(1.24, 1.28, 0.90) + vec3(0.07, 0.09, 0.01);
        col = mix(col, crestCol, waveCrest * (0.24 + 0.52 * vTip));

        // Subtle sky mood sunlight tint
        col *= mix(vec3(1.0), uSunTint, 0.22);

        // Clean atmospheric distance perspective fog matching the terrain & skybox
        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        // Linear RGB output + Alpha = 1.0 (>= 0.60 -> activates mid-distance Kuwahara gouache brushwork!)
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

// World-hashed Ring 0 wildflowers (dainty 5-petal white daisies with golden centers & yellow buttercups!)
function createHashedWildflowerRing(terrainDataObj, skyPreset) {
  const flowerSpec = { rMin: 0.0, rMax: 27.0, cellSize: 0.78 };
  const offsets = buildRingCellOffsets(flowerSpec);

  const baseGeo = new THREE.PlaneGeometry(0.24, 0.24, 1, 1);
  baseGeo.rotateX(-Math.PI * 0.44);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseGeo.index;
  geo.attributes.position = baseGeo.attributes.position;
  geo.attributes.uv = baseGeo.attributes.uv;
  geo.setAttribute('aCellOffset', new THREE.InstancedBufferAttribute(offsets, 2));
  geo.instanceCount = offsets.length / 2;

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 12, 50) },
      uSnapCell: { value: new THREE.Vector2(0, 0) },
      uCellSize: { value: flowerSpec.cellSize },
      uTerrainData: { value: terrainDataObj.texture },
      uTerrainSize: { value: terrainDataObj.size },
      uWorldHalfSize: { value: WORLD_HALF_SIZE },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      attribute vec2 aCellOffset;
      uniform vec3 uCamPos;
      uniform vec2 uSnapCell;
      uniform float uCellSize;

      varying vec2 vUv;
      varying float vIsYellow;
      varying float vFogDepth;

      ${SHARED_TERRAIN_LOOKUP_GLSL}
      ${SHARED_WIND_GLSL}

      void main() {
        vec2 worldCell = uSnapCell + aCellOffset;
        vec4 h = hash24(worldCell + vec2(91.0, 47.0));
        vec2 worldXZ = (worldCell + 0.5 + (h.xy - 0.5) * 0.84) * uCellSize;

        // Only ~26% of hashed cells bloom into daisies/buttercups, permanently locked to worldCell!
        float bloom = step(0.74, h.z);
        float dist = length(worldXZ - uCamPos.xz);
        float fadeOut = 1.0 - smoothstep(20.0, 27.0, dist);
        vec4 td = sampleTerrainBilinear(worldXZ);
        float sc = bloom * fadeOut * smoothstep(0.38, 0.78, td.g) * (0.68 + h.w * 0.58);

        float wave = computeWindWave(worldXZ, uTime);
        vec2 windDir = normalize(vec2(0.84, -0.54));
        float stalkH = (0.30 + h.w * 0.22) * step(0.02, sc);

        float yaw = fract(h.w * 13.7) * 6.2831853;
        float cy = cos(yaw);
        float sy = sin(yaw);
        vec3 p = position * sc;
        vec3 rp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy);

        vec3 worldPos = vec3(
          worldXZ.x + rp.x + windDir.x * (0.14 + wave * 0.36) * stalkH,
          td.r + stalkH + rp.y,
          worldXZ.y + rp.z + windDir.y * (0.14 + wave * 0.36) * stalkH
        );

        vUv = uv;
        vIsYellow = step(0.72, fract(h.z * 31.7));
        vec4 mvPos = viewMatrix * vec4(worldPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vIsYellow;
      varying float vFogDepth;
      void main() {
        // Crisp hand-painted 5-petal wildflower silhouette + warm golden center (zero photo noise!)
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float petalEdge = 0.74 + 0.22 * cos(ang * 5.0);
        if (r > petalEdge) discard;

        vec3 daisyPetal = vec3(0.95, 0.94, 0.88);
        vec3 buttercupPetal = vec3(0.96, 0.80, 0.16);
        vec3 centerCol = mix(vec3(0.92, 0.64, 0.08), vec3(0.78, 0.38, 0.04), vIsYellow);
        vec3 petalCol = mix(daisyPetal, buttercupPetal, vIsYellow);
        vec3 col = mix(centerCol, petalCol, step(0.30, r)) * mix(vec3(1.0), uSunTint, 0.24);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        // Alpha = 0.56 (0.25..0.59) -> preserves crisp 5-petal silhouettes & skips Kuwahara blur!
        gl_FragColor = vec4(col, 0.56);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat, cellSize: flowerSpec.cellSize, slotCount: geo.instanceCount };
}

export function createFourRingGrassSystem(brushTex, terrainDataObj, skyPreset) {
  const group = new THREE.Group();
  const rings = [];
  let totalGrassInstances = 0;

  for (const spec of GRASS_RING_SPECS) {
    const geo = buildGrassGeometry(spec);
    const offsets = buildRingCellOffsets(spec);
    geo.setAttribute('aCellOffset', new THREE.InstancedBufferAttribute(offsets, 2));
    const count = offsets.length / 2;
    geo.instanceCount = count;
    totalGrassInstances += count;

    const mat = createGrassRingMaterial(spec, brushTex, terrainDataObj, skyPreset);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `Grass_${spec.id}`;
    mesh.frustumCulled = false;
    group.add(mesh);
    rings.push({ id: spec.id, segments: spec.segments, cellSize: spec.cellSize, count, mesh, mat });
  }

  const flowers = createHashedWildflowerRing(terrainDataObj, skyPreset);
  flowers.mesh.name = 'Wildflowers_Ring0';
  group.add(flowers.mesh);

  return {
    group,
    rings,
    flowers,
    totalGrassInstances,
    flowerSlots: flowers.slotCount,
    update(time, cameraPos) {
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.mat.uniforms.uTime.value = time;
        r.mat.uniforms.uCamPos.value.copy(cameraPos);
        r.mat.uniforms.uSnapCell.value.set(
          Math.floor(cameraPos.x / r.cellSize),
          Math.floor(cameraPos.z / r.cellSize)
        );
      }
      flowers.mat.uniforms.uTime.value = time;
      flowers.mat.uniforms.uCamPos.value.copy(cameraPos);
      flowers.mat.uniforms.uSnapCell.value.set(
        Math.floor(cameraPos.x / flowers.cellSize),
        Math.floor(cameraPos.z / flowers.cellSize)
      );
    },
    applySkyPreset(p) {
      const setColor = (target, v) => (v instanceof THREE.Color ? target.copy(v) : target.setHex(v));
      for (let i = 0; i < rings.length; i++) {
        const u = rings[i].mat.uniforms;
        u.uSunDir.value.copy(p.sunDir);
        setColor(u.uSunTint.value, p.sunColor);
        u.uShadowTint.value.copy(p.shadowTint);
        setColor(u.uFogColor.value, p.fogColor);
        u.uFogDensity.value = p.fogDensity;
      }
      setColor(flowers.mat.uniforms.uSunTint.value, p.sunColor);
      setColor(flowers.mat.uniforms.uFogColor.value, p.fogColor);
      flowers.mat.uniforms.uFogDensity.value = p.fogDensity;
    }
  };
}
