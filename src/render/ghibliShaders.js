import * as THREE from 'three';
import { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE } from '../world/terrainMath.js';

// Studio Ghibli stylized real-time shaders:
//   - 4-hard-band offline-baked cumulonimbus Cubemap skybox with real-time T-key 4-band palette remapping
//   - Multi-scale 512px seamless elliptical brushstroke painterly terrain (zero photo textures / zero gritty noise)
//   - Foliage core + outer painterly leaf-card cel shader preserving cluster-center outward radial normals
//     (explicitly skips backface normal flipping so clusters render as clean sculptural cel masses!)
//   - Clean anime water with subtle cel crest bands

export const SKY_PRESETS = [
  {
    id: 'afternoon',
    label: '午后晴空',
    skyTop: 0x438cd4,
    skyMid: 0x77bee8,
    skyHorizon: 0xd0e9f2,
    fogColor: 0xbde0ea,
    fogDensity: 0.0029,
    sunColor: 0xfff4da,
    sunDir: new THREE.Vector3(0.58, 0.62, 0.52).normalize(),
    hemiSky: 0x9cd8ff,
    hemiGround: 0x5c9652,
    sunIntensity: 2.05,
    hemiIntensity: 1.05,
    shadowTint: new THREE.Color(0.66, 0.79, 0.89),
    // 4 hard cumulonimbus tonal bands (Band 0 deep shade -> Band 3 bright sunlit crown)
    cloudBands: [
      new THREE.Color(0x7892b8),
      new THREE.Color(0xb2c7e0),
      new THREE.Color(0xf2efe2),
      new THREE.Color(0xffffff)
    ],
    // Real-time relighting tints for the pre-baked 360-deg mountain panorama strip (zero re-bake!)
    mtnSunTint: new THREE.Color(0xfff9ea),
    mtnShadowTint: new THREE.Color(0x8faed4),
    mtnRimTint: new THREE.Color(0xfff6da),
    mtnFogColor: new THREE.Color(0xbce0ea),
    mtnFogStrength: 0.40
  },
  {
    id: 'morning',
    label: '柔和清晨',
    skyTop: 0x559ed8,
    skyMid: 0x97d6ec,
    skyHorizon: 0xedf4ea,
    fogColor: 0xd8ebe6,
    fogDensity: 0.0033,
    sunColor: 0xfff1d0,
    sunDir: new THREE.Vector3(0.76, 0.42, -0.35).normalize(),
    hemiSky: 0xc2ecff,
    hemiGround: 0x6ea86a,
    sunIntensity: 1.85,
    hemiIntensity: 1.12,
    shadowTint: new THREE.Color(0.71, 0.83, 0.92),
    cloudBands: [
      new THREE.Color(0x8aa3c4),
      new THREE.Color(0xc2d7ea),
      new THREE.Color(0xf8f5ea),
      new THREE.Color(0xfffef8)
    ],
    mtnSunTint: new THREE.Color(0xfff4d8),
    mtnShadowTint: new THREE.Color(0x99bcd8),
    mtnRimTint: new THREE.Color(0xfff6dc),
    mtnFogColor: new THREE.Color(0xd5eae6),
    mtnFogStrength: 0.48
  },
  {
    id: 'sunset',
    label: '金色黄昏',
    skyTop: 0x455594,
    skyMid: 0xc77d7d,
    skyHorizon: 0xfac78c,
    fogColor: 0xe9b48a,
    fogDensity: 0.0033,
    sunColor: 0xffb46e,
    sunDir: new THREE.Vector3(-0.74, 0.28, 0.55).normalize(),
    hemiSky: 0xffc699,
    hemiGround: 0x586258,
    sunIntensity: 2.2,
    hemiIntensity: 0.92,
    shadowTint: new THREE.Color(0.58, 0.56, 0.78),
    cloudBands: [
      new THREE.Color(0x6d618f),
      new THREE.Color(0xa985a8),
      new THREE.Color(0xf4b68c),
      new THREE.Color(0xffe7b8)
    ],
    mtnSunTint: new THREE.Color(0xffb878),
    mtnShadowTint: new THREE.Color(0x705e9c),
    mtnRimTint: new THREE.Color(0xffd28a),
    mtnFogColor: new THREE.Color(0xe6a886),
    mtnFogStrength: 0.46
  }
];

let cachedToonRamp = null;
export function getToonGradientMap() {
  if (cachedToonRamp) return cachedToonRamp;
  // Clean 3-band anime cel ramp (crisp shadow / midtone / sunlit highlight)
  const data = new Uint8Array([
    146, 146, 146, 255,
    206, 206, 206, 255,
    252, 252, 252, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp = tex;
  return tex;
}

// Custom 3-band cel material for foliage cores & outer painterly leaf cards.
// Preserves Blender's forced cluster-center outward radial normals verbatim (never flips backface normal!).
export function createFoliageCelMaterial(baseColor, leafCardTex, isCard, skyPreset) {
  return new THREE.ShaderMaterial({
    side: isCard ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: baseColor.clone() },
      uLeafTex: { value: leafCardTex },
      uUseCardMask: { value: isCard ? 1.0 : 0.0 },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uShadowTint: { value: skyPreset.shadowTint.clone() },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uUseCardMask;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vFogDepth;
      void main() {
        vUv = uv;
        // Preserve cluster-center radial normal transformed cleanly into world space!
        vWorldNormal = normalize(mat3(modelMatrix) * normal);

        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Gentle anime breeze sway on outer leaf cards (does not distort cluster lighting normal!)
        if (uUseCardMask > 0.5) {
          float sway = sin(wp.x * 0.45 + wp.z * 0.35 + uTime * 2.1) * 0.075;
          float flutter = cos(wp.y * 0.9 - wp.x * 0.5 + uTime * 2.8) * 0.035;
          wp.x += sway;
          wp.z += flutter;
        }

        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform sampler2D uLeafTex;
      uniform float uUseCardMask;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        float cardTone = 1.0;
        if (uUseCardMask > 0.5) {
          vec4 mask = texture2D(uLeafTex, vUv);
          if (mask.a < 0.46) discard;
          cardTone = mix(0.92, 1.05, mask.r);
        }

        // CRITICAL: Never flip vWorldNormal on backfaces! Keeps cluster-center radial lighting masses 100% clean!
        vec3 n = normalize(vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));

        // 3 clean Studio Ghibli foliage tonal masses (cool shadow / lush emerald mid / sunlit yellow-green crown)
        float bandMid = smoothstep(-0.02, 0.05, ndl);
        float bandLit = smoothstep(0.48, 0.56, ndl);

        vec3 colShadow = uBaseColor * mix(vec3(0.50, 0.66, 0.72), uShadowTint * 0.84, 0.55);
        vec3 colMid    = uBaseColor * vec3(0.96, 1.02, 0.94);
        vec3 colLit    = uBaseColor * vec3(1.24, 1.28, 0.88) + vec3(0.03, 0.04, 0.0);

        vec3 col = mix(colShadow, colMid, bandMid);
        col = mix(col, colLit, bandLit);
        col *= cardTone * mix(vec3(1.0), uSunTint, 0.24);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

// Upgrades imported glTF materials to clean Studio Ghibli cel shading:
// - Foliage cores & outer painterly leaf cards -> custom radial-normal Foliage Cel Shader (tracked for wind & sky updates)
// - Architectural / character / prop meshes -> clean 3-band MeshToonMaterial (zero photo noise)
export function upgradeToGhibliToon(root, leafCardTex = null, foliageMaterialsOut = null, skyPreset = SKY_PRESETS[0]) {
  const ramp = getToonGradientMap();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const newMats = oldMats.map((m) => {
      if (!m) return m;
      const mName = m.name || '';
      const baseCol = m.color ? m.color.clone() : new THREE.Color(0xffffff);

      if (leafCardTex && (mName.includes('FoliageLeafCard') || mName.includes('FoliageCore') || mName.includes('PineGreen'))) {
        const isCard = mName.includes('FoliageLeafCard');
        const fMat = createFoliageCelMaterial(baseCol, leafCardTex, isCard, skyPreset);
        fMat.name = mName;
        if (foliageMaterialsOut) foliageMaterialsOut.push(fMat);
        return fMat;
      }

      const isDouble = mName.includes('Sail') || mName.includes('Cape') || mName.includes('Palm');
      return new THREE.MeshToonMaterial({
        name: mName,
        color: baseCol,
        map: m.map || null,
        gradientMap: ramp,
        emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
        emissiveIntensity: m.emissiveIntensity ?? 0.0,
        vertexColors: Boolean(obj.geometry?.attributes?.color),
        side: isDouble ? THREE.DoubleSide : THREE.FrontSide
      });
    });
    obj.material = Array.isArray(obj.material) ? newMats : newMats[0];
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
}

// Offline-baked 4-hard-band Cumulonimbus Cubemap Skybox + Pre-baked 360-deg Raymarched Distant Mountain Panorama Strip!
// Both clouds (4-band palette remap) and faceted distant mountains (Lit / Dark / Normal-Light / Fog real-time relighting)
// adapt instantaneously on T-key (Afternoon / Morning / Sunset) with ZERO re-baking!
export function createCubemapSkyDome(cloudCubeTex = null, skyPreset = SKY_PRESETS[0]) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0.0 },
      uCloudCube: { value: cloudCubeTex },
      uHasCube: { value: cloudCubeTex ? 1.0 : 0.0 },
      uCloudYaw: { value: 0.0 },
      uTopColor: { value: new THREE.Color(skyPreset.skyTop) },
      uMidColor: { value: new THREE.Color(skyPreset.skyMid) },
      uHorizonColor: { value: new THREE.Color(skyPreset.skyHorizon) },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunColor: { value: new THREE.Color(skyPreset.sunColor) },
      uBand0: { value: skyPreset.cloudBands[0].clone() },
      uBand1: { value: skyPreset.cloudBands[1].clone() },
      uBand2: { value: skyPreset.cloudBands[2].clone() },
      uBand3: { value: skyPreset.cloudBands[3].clone() },
      // Pre-baked 360-deg Raymarched Mountain Panorama Strip (Lit / Dark / Facet Normal+Lit / Fog)
      uHasPano: { value: 0.0 },
      uPanoLit: { value: null },
      uPanoDark: { value: null },
      uPanoLight: { value: null },
      uPanoElevMin: { value: -0.04 },
      uPanoElevMax: { value: 0.44 },
      uMtnSunTint: { value: skyPreset.mtnSunTint.clone() },
      uMtnShadowTint: { value: skyPreset.mtnShadowTint.clone() },
      uMtnRimTint: { value: skyPreset.mtnRimTint.clone() },
      uMtnFogColor: { value: skyPreset.mtnFogColor.clone() },
      uMtnFogStrength: { value: skyPreset.mtnFogStrength }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform samplerCube uCloudCube;
      uniform float uHasCube;
      uniform float uCloudYaw;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uBand0;
      uniform vec3 uBand1;
      uniform vec3 uBand2;
      uniform vec3 uBand3;

      uniform float uHasPano;
      uniform sampler2D uPanoLit;
      uniform sampler2D uPanoDark;
      uniform sampler2D uPanoLight;
      uniform float uPanoElevMin;
      uniform float uPanoElevMax;
      uniform vec3 uMtnSunTint;
      uniform vec3 uMtnShadowTint;
      uniform vec3 uMtnRimTint;
      uniform vec3 uMtnFogColor;
      uniform float uMtnFogStrength;

      varying vec3 vDir;

      // Convert sRGB color stored in UnsignedByte panorama buffer into linear space cleanly
      vec3 srgbToLin(vec3 c) {
        return pow(max(c, vec3(0.0)), vec3(2.2));
      }

      float skyHash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(skyHash21(i), skyHash21(i + vec2(1.0, 0.0)), u.x),
          mix(skyHash21(i + vec2(0.0, 1.0)), skyHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      // Crisp thin elongated high-altitude anime cirrus streaks (clean wind-aligned wisps, NEVER huge blobs!)
      float cirrusStreaks(vec2 p) {
        float n1 = skyNoise(p * vec2(1.6, 5.2));
        float n2 = skyNoise(p * vec2(3.4, 9.8) + vec2(4.1, -1.9));
        return n1 * 0.65 + n2 * 0.35;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // 1. Clean Studio Ghibli 3-stop sky gradient + crisp sun aura
        vec3 skyCol = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        skyCol = mix(skyCol, uTopColor, smoothstep(0.20, 0.78, h));
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        skyCol += uSunColor * pow(sunDot, 140.0) * 0.85;
        skyCol += uSunColor * pow(sunDot, 8.0) * 0.16;

        vec3 col = skyCol;

        // 2a. Delicate thin high-altitude cirrus wisps drifting smoothly in the EXACT SAME left-to-right wind!
        if (d.y > 0.22) {
          float azSky = atan(d.x, -d.z);
          // Drift left-to-right cleanly matching uCloudYaw = -uTime * 0.0085 (with 1.45x high-altitude parallax!)
          vec2 cUv = vec2(azSky * 2.2 - uTime * 0.028, d.y * 5.8);
          float cVal = cirrusStreaks(cUv);
          float altFade = smoothstep(0.22, 0.34, d.y) * (1.0 - smoothstep(0.54, 0.76, d.y));
          float streakMask = smoothstep(0.765, 0.790, cVal) * altFade;
          if (streakMask > 0.001) {
            col = mix(col, uBand3, streakMask * 0.55);
          }
        }

        // 2b. Offline-baked 4-hard-band Cumulonimbus Cubemap drifting calmly left-to-right across the open sky!
        if (uHasCube > 0.5) {
          float c = cos(uCloudYaw);
          float s = sin(uCloudYaw);
          vec3 sampleDir = vec3(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
          vec4 tex = textureCube(uCloudCube, sampleDir);

          float cloudAlpha = smoothstep(0.36, 0.58, tex.a);
          if (cloudAlpha > 0.001) {
            float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
            vec3 cCol = uBand0;
            cCol = mix(cCol, uBand1, step(0.42, luma));
            cCol = mix(cCol, uBand2, step(0.70, luma));
            cCol = mix(cCol, uBand3, step(0.92, luma));

            float horizonSoft = smoothstep(-0.02, 0.06, d.y);
            cCol = mix(uHorizonColor, cCol, mix(0.62, 1.0, horizonSoft));
            col = mix(col, cCol, cloudAlpha);
          }
        }

        // 3. Pre-baked 360-deg Ridged-Noise Raymarched Distant Mountain Panorama Strip!
        //    Stores (Lit Color / Dark Color / Faceted Normal+Light / Fog) -> real-time relit on T-key without re-baking!
        if (uHasPano > 0.5) {
          float elev = asin(clamp(d.y, -1.0, 1.0));
          if (elev >= uPanoElevMin && elev <= uPanoElevMax) {
            float az = atan(d.x, -d.z);
            float u = fract(az / 6.28318530718);
            float v = (elev - uPanoElevMin) / (uPanoElevMax - uPanoElevMin);
            vec2 pUv = vec2(u, v);

            vec4 pLit   = texture2D(uPanoLit, pUv);
            float mtnAlpha = smoothstep(0.28, 0.72, pLit.a);
            if (mtnAlpha > 0.001) {
              vec4 pDark  = texture2D(uPanoDark, pUv);
              vec4 pLight = texture2D(uPanoLight, pUv);

              vec3 litCol  = srgbToLin(pLit.rgb)  * uMtnSunTint;
              vec3 darkCol = srgbToLin(pDark.rgb) * uMtnShadowTint;
              vec3 mNorm   = normalize(pLight.rgb * 2.0 - 1.0);
              float baseLit = pLight.a;
              float fogAmt  = pDark.a;

              // Live directional relighting against active uSunDir (Afternoon / Morning / Sunset!)
              float ndl = dot(mNorm, normalize(uSunDir));
              float relit = ndl * 0.96 + (baseLit - 0.44) * 0.30;

              // Crisp 3-plane Studio Ghibli faceted mountain shading (shadow / clean mid slope / sunlit ridge plane)
              float midBand = smoothstep(-0.06, 0.01, relit);
              float litBand = smoothstep(0.18, 0.26, relit);
              float rimBand = smoothstep(0.56, 0.68, relit);

              vec3 midCol = mix(darkCol, litCol, 0.50);
              vec3 mtnCol = mix(darkCol, midCol, midBand);
              mtnCol = mix(mtnCol, litCol, litBand);
              mtnCol += uMtnRimTint * rimBand * 0.14;

              // Clean atmospheric perspective using pre-baked fog channel + gentle valley-trough mist behind foothills
              // (ZERO artificial white cake-stripe slicing across the snow peak!)
              float baseTroughMist = smoothstep(0.54, 0.64, fogAmt) * (1.0 - smoothstep(0.04, 0.125, elev)) * 0.42;
              float fogMix = clamp(fogAmt * uMtnFogStrength + baseTroughMist, 0.0, 0.66);
              mtnCol = mix(mtnCol, uMtnFogColor, fogMix);

              col = mix(col, mtnCol, mtnAlpha);
            }
          }
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), mat);
  mesh.name = 'GhibliCubemapSkyDome';
  return mesh;
}

// Painterly multi-scale 512px brushstroke terrain shader (matches the 4-ring grass brush lookup 1:1!).
// Zero photo textures, zero high-frequency gritty noise: only clean gouache color blocks + crisp cel shadows.
export function createPainterlyTerrainMaterial(brushTex, terrainDataObj, skyPreset = SKY_PRESETS[0]) {
  return new THREE.ShaderMaterial({
    uniforms: {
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
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * wp;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uBrushTex;
      uniform sampler2D uTerrainData;
      uniform float uTerrainSize;
      uniform float uWorldHalfSize;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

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

      void main() {
        vec2 wxz = vWorldPos.xz;
        float h = vWorldPos.y;
        vec3 n = normalize(vWorldNormal);

        // Multi-scale 512px seamless elliptical brushstroke lookup (IDENTICAL to 4-ring grass shader!)
        vec3 bMacro = texture2D(uBrushTex, wxz * 0.015).rgb;
        vec3 bMid   = texture2D(uBrushTex, wxz * 0.068 + vec2(0.37, 0.19)).rgb;
        vec3 groundBrush = mix(bMacro, bMid, 0.44);
        float brushLuma = dot(groundBrush, vec3(0.299, 0.587, 0.114));

        vec4 td = sampleTerrainBilinear(wxz);
        float pathW = td.b;
        float snowW = td.a;

        // Clean bold Studio Ghibli gouache surface zones (zero noisy grit!)
        vec3 col = groundBrush;

        // Sweeping deeper green & pastel sage rolling hills above valley floor
        vec3 hillGreen = vec3(0.18, 0.44, 0.22) * mix(0.88, 1.14, brushLuma * 2.2);
        col = mix(col, hillGreen, smoothstep(17.5, 31.0, h));

        // Crisp anime slate-blue alpine mountain rock on steep upper peak slopes
        vec3 alpineRock = vec3(0.24, 0.34, 0.44) * mix(0.92, 1.10, brushLuma * 2.0);
        float rockMask = smoothstep(32.0, 46.0, h) * smoothstep(0.96, 0.72, n.y);
        col = mix(col, alpineRock, clamp(rockMask + smoothstep(38.0, 52.0, h) * 0.72, 0.0, 1.0));

        // Hard painterly snow cap silhouette on the central alpine peak!
        vec3 snowCol = vec3(0.88, 0.93, 0.98);
        float snowStep = smoothstep(0.28, 0.44, snowW + (n.y - 0.62) * 0.35);
        col = mix(col, snowCol, snowStep);

        // Winding ochre dirt road (clean hand-painted color block tinted subtly by macro brushstroke)
        vec3 dirtRoad = vec3(0.76, 0.62, 0.38) * mix(0.93, 1.07, bMacro.r * 1.4);
        col = mix(col, dirtRoad, smoothstep(0.10, 0.68, pathW) * 0.94);

        // Golden coastal cove sand & turquoise shallow seabed
        vec3 sandCol = vec3(0.88, 0.76, 0.44) * mix(0.95, 1.05, bMacro.g * 1.3);
        float beachMask = smoothstep(3.5, 0.6, h) * (1.0 - smoothstep(-1.4, -4.2, h));
        col = mix(col, sandCol, beachMask);

        vec3 seabedCol = vec3(0.08, 0.30, 0.40);
        col = mix(col, seabedCol, smoothstep(-0.4, -4.5, h));

        // Clean 3-band directional Ghibli cel lighting (cool anime shadows, warm sunlit slopes)
        float ndl = dot(n, normalize(uSunDir));
        float celMid = smoothstep(0.18, 0.28, ndl);
        float celHi  = smoothstep(0.68, 0.78, ndl);

        vec3 shadeFactor = mix(uShadowTint * 0.88, vec3(0.98, 1.00, 0.97), celMid);
        shadeFactor = mix(shadeFactor, vec3(1.06, 1.05, 0.99), celHi);
        col *= shadeFactor * mix(vec3(1.0), uSunTint, 0.22);

        // Atmospheric horizon perspective fog
        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

// Anime turquoise water shader with crisp cel wave bands & subtle sun shimmer
export function createAnimeWaterMaterial(isPond = false, skyPreset = SKY_PRESETS[0]) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(isPond ? 0x76cde0 : 0x4cc4cf) },
      uDeepColor: { value: new THREE.Color(isPond ? 0x4f9cc0 : 0x2284ae) },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunColor: { value: new THREE.Color(skyPreset.sunColor) }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w = sin(wp.x * 0.12 + uTime * 1.35) * 0.12 + cos(wp.z * 0.11 + uTime * 1.05) * 0.10;
        wp.y += w * ${isPond ? '0.12' : '1.0'};
        vWave = w;
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vFogDepth;
      void main() {
        float distFromCenter = length(vWorldPos.xz) / 148.0;
        vec3 base = mix(uShallowColor, uDeepColor, clamp(${isPond ? '0.32 + vWave * 0.35' : 'distFromCenter'}, 0.0, 1.0));
        // Clean hard anime foam crest band
        float crest = smoothstep(0.13, 0.18, vWave + sin(vWorldPos.x * 0.07 + uTime) * 0.04);
        base = mix(base, vec3(0.92, 0.98, 1.0), crest * ${isPond ? '0.14' : '0.34'});
        // Crisp anime specular glint
        vec3 vDir = normalize(cameraPosition - vWorldPos);
        vec3 h = normalize(normalize(uSunDir) + vDir);
        float spec = smoothstep(0.96, 0.985, max(h.y, 0.0));
        base += uSunColor * spec * 0.42;
        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        base = mix(base, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(base, ${isPond ? '0.88' : '0.90'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

export { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE };
