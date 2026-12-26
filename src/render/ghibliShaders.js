import * as THREE from 'three';
import { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE } from '../world/terrainMath.js';

// Studio Ghibli Complete Linear-Space Stylized Shaders (Summer Ocean + Valley + Clouds + Distant Backdrop):
//   - Zero external photo textures, zero PBR EnvMaps, zero ACES (Painter's Tone Curve runs once in postProcess.js!)
//   - Alpha Channel Material ID Encoding (zero extra MRT overhead):
//       < 0.23       : Hero Wanderer parts -> Depth-Aware Warm Ink Outline + Skip Kuwahara blur
//                      (0.03 Cape, 0.06 Hat, 0.085 HatBand, 0.11 Skin, 0.13 Hair, 0.15 Pants, 0.18 Tunic, 0.21 Boots)
//       0.25 .. 0.59 : Protected sharp silhouettes (Skip Kuwahara & Skip hero ink):
//                      0.35 Sky/Clouds, 0.38 Lighthouse/Village, 0.42 Distant Mountains/Headlands,
//                      0.45 Shoreline Foam & Water Glints, 0.48 Foliage/Trees, 0.50 Props, 0.56 Wildflowers
//       0.60 .. 0.84 : Open Mid-Sea Water Surface (0.72) -> Subtle painterly mid-sea Kuwahara brushwork!
//       >= 0.85      : Meadow Grass & Terrain (1.00) -> Full mid-distance Kuwahara gouache brushwork!

export const ALPHA_IDS = {
  // Hero Wanderer unique part IDs (< 0.23)
  CAPE: 0.03,
  HAT: 0.06,
  HAT_BAND: 0.085,
  SKIN: 0.11,
  HAIR: 0.13,
  PANTS: 0.15,
  TUNIC: 0.18,
  BOOTS: 0.21,
  // Protected midground & backdrop IDs (0.25..0.59 — skip Kuwahara & skip hero outline)
  SKY: 0.35,
  VILLAGE: 0.38,     // Also used by distant coastal lighthouse so silhouette stays razor-crisp!
  MOUNTAIN: 0.42,
  WATER: 0.45,       // Shoreline foam, wave lines, glints & pond -> skip blur for crisp edges!
  FOLIAGE: 0.48,
  PROP: 0.50,
  FLOWER: 0.56,
  // Open mid-sea painterly touch (0.60..0.84 -> gentle Kuwahara brushwork!)
  SEA_KUWAHARA: 0.72,
  // Gouache meadow & terrain (>= 0.85 -> full mid-distance Kuwahara brushstroke pass)
  GRASS_TERRAIN: 1.00
};

// 4 Hand-Crafted Linear Time-of-Day Studio Ghibli Palettes (with smooth real-time interpolation!):
//   0: 12:30 正午 (Noon)      — Crisp midsummer cobalt sky + creamy white cumulus + clear emerald-azure sea
//   1: 15:30 午后 (Afternoon) — Gently warm mint sea + luminous golden glints + warm cream cloud crowns
//   2: 19:00 黄金 (Golden)    — Tangerine-gold ocean + warm amber cloud rims + sweeping golden glitter path
//   3: 20:15 日落 (Sunset)    — Rose-violet twilight sky + rose-gold sea sparkles + deep ultramarine far ocean
export const SKY_PRESETS = [
  {
    id: 'noon',
    timeCode: '12:30',
    shortLabel: '正午',
    label: '12:30 正午',
    skyTop: 0x2f7dd4,
    skyMid: 0x67bae8,
    skyHorizon: 0xd8eff5,
    fogColor: 0xc8e8f0,
    fogDensity: 0.0025,
    sunColor: 0xfff9ea,
    sunDir: new THREE.Vector3(0.36, 0.78, 0.51).normalize(),
    hemiSky: 0xace0ff,
    hemiGround: 0x5c9a52,
    sunIntensity: 2.10,
    hemiIntensity: 1.12,
    shadowTint: new THREE.Color(0.65, 0.80, 0.92),
    // 4 hard cumulus cel bands (bottom heavy blue-grey -> shadow lavender-blue -> mid bright grey-white -> warm cream crown)
    cloudBands: [
      new THREE.Color(0x708bb4),
      new THREE.Color(0xadc3e0),
      new THREE.Color(0xeef2f5),
      new THREE.Color(0xfffdf6)
    ],
    cloudRimColor: new THREE.Color(0xfff7da),
    mtnSunTint: new THREE.Color(0xfffcf2),
    mtnShadowTint: new THREE.Color(0x88acd6),
    mtnRimTint: new THREE.Color(0xfff9e2),
    mtnFogColor: new THREE.Color(0xc5e7f0),
    mtnFogStrength: 0.38,
    paperTint: new THREE.Color(1.02, 1.01, 0.97),
    inkShadowBias: new THREE.Color(-0.008, 0.004, 0.022),
    // 4-tier ocean & pond depth palette
    waterShallow: new THREE.Color(0x64e6d2),
    waterMid: new THREE.Color(0x28b6dc),
    waterDeep: new THREE.Color(0x1656a2),
    pondShallow: new THREE.Color(0x7ce6d8),
    pondMid: new THREE.Color(0x46c0dc),
    pondDeep: new THREE.Color(0x2878b2),
    waterFoamColor: new THREE.Color(0xffffff),
    waterGlintCore: new THREE.Color(0xffffff),
    waterGlintWarm: new THREE.Color(0xfff3c8)
  },
  {
    id: 'afternoon',
    timeCode: '15:30',
    shortLabel: '午后',
    label: '15:30 午后',
    skyTop: 0x438cd4,
    skyMid: 0x77bee8,
    skyHorizon: 0xd8ecec,
    fogColor: 0xc2e2ea,
    fogDensity: 0.0028,
    sunColor: 0xfff3d4,
    sunDir: new THREE.Vector3(0.58, 0.56, 0.59).normalize(),
    hemiSky: 0x9cd8ff,
    hemiGround: 0x5c9652,
    sunIntensity: 2.05,
    hemiIntensity: 1.05,
    shadowTint: new THREE.Color(0.66, 0.79, 0.89),
    cloudBands: [
      new THREE.Color(0x7892b8),
      new THREE.Color(0xb2c7e0),
      new THREE.Color(0xf2efe2),
      new THREE.Color(0xffffff)
    ],
    cloudRimColor: new THREE.Color(0xffe8a8),
    mtnSunTint: new THREE.Color(0xfff8e6),
    mtnShadowTint: new THREE.Color(0x8faed4),
    mtnRimTint: new THREE.Color(0xfff2cc),
    mtnFogColor: new THREE.Color(0xc2e2ea),
    mtnFogStrength: 0.41,
    paperTint: new THREE.Color(1.035, 1.012, 0.955),
    inkShadowBias: new THREE.Color(-0.008, 0.004, 0.022),
    waterShallow: new THREE.Color(0x6ee4cb),
    waterMid: new THREE.Color(0x36b8d2),
    waterDeep: new THREE.Color(0x1d5ca2),
    pondShallow: new THREE.Color(0x82e2d0),
    pondMid: new THREE.Color(0x4ebcd4),
    pondDeep: new THREE.Color(0x2d78ad),
    waterFoamColor: new THREE.Color(0xfffdf6),
    waterGlintCore: new THREE.Color(0xfffbe4),
    waterGlintWarm: new THREE.Color(0xffdc88)
  },
  {
    id: 'golden',
    timeCode: '19:00',
    shortLabel: '黄金',
    label: '19:00 黄金',
    skyTop: 0x4569ad,
    skyMid: 0xd89672,
    skyHorizon: 0xffd288,
    fogColor: 0xf4c288,
    fogDensity: 0.0030,
    sunColor: 0xffc670,
    sunDir: new THREE.Vector3(-0.62, 0.34, 0.71).normalize(),
    hemiSky: 0xffd49e,
    hemiGround: 0x627050,
    sunIntensity: 2.25,
    hemiIntensity: 0.96,
    shadowTint: new THREE.Color(0.62, 0.62, 0.80),
    cloudBands: [
      new THREE.Color(0x76709a),
      new THREE.Color(0xb896a4),
      new THREE.Color(0xf8c890),
      new THREE.Color(0xfff0c2)
    ],
    cloudRimColor: new THREE.Color(0xffb454),
    mtnSunTint: new THREE.Color(0xffcb82),
    mtnShadowTint: new THREE.Color(0x7c74a4),
    mtnRimTint: new THREE.Color(0xffe092),
    mtnFogColor: new THREE.Color(0xf0bc86),
    mtnFogStrength: 0.45,
    paperTint: new THREE.Color(1.055, 1.005, 0.91),
    inkShadowBias: new THREE.Color(0.004, 0.000, 0.020),
    // Tangerine-gold golden hour sea!
    waterShallow: new THREE.Color(0x98cbb4),
    waterMid: new THREE.Color(0x5a98ae),
    waterDeep: new THREE.Color(0x2c4e82),
    pondShallow: new THREE.Color(0xa6ccba),
    pondMid: new THREE.Color(0x6da0b6),
    pondDeep: new THREE.Color(0x3a6090),
    waterFoamColor: new THREE.Color(0xfff5e0),
    waterGlintCore: new THREE.Color(0xfff0b2),
    waterGlintWarm: new THREE.Color(0xffa452)
  },
  {
    id: 'sunset',
    timeCode: '20:15',
    shortLabel: '日落',
    label: '20:15 日落',
    skyTop: 0x3a4388,
    skyMid: 0xc27086,
    skyHorizon: 0xfab28a,
    fogColor: 0xe6a28c,
    fogDensity: 0.0033,
    sunColor: 0xffa472,
    sunDir: new THREE.Vector3(-0.74, 0.22, 0.64).normalize(),
    hemiSky: 0xf4b29e,
    hemiGround: 0x4c5460,
    sunIntensity: 2.15,
    hemiIntensity: 0.88,
    shadowTint: new THREE.Color(0.54, 0.52, 0.78),
    cloudBands: [
      new THREE.Color(0x5c5386),
      new THREE.Color(0x9b79a4),
      new THREE.Color(0xeeaa92),
      new THREE.Color(0xffe0ba)
    ],
    cloudRimColor: new THREE.Color(0xff9874),
    mtnSunTint: new THREE.Color(0xffae82),
    mtnShadowTint: new THREE.Color(0x645698),
    mtnRimTint: new THREE.Color(0xffc694),
    mtnFogColor: new THREE.Color(0xe29c8a),
    mtnFogStrength: 0.48,
    paperTint: new THREE.Color(1.05, 0.985, 0.915),
    inkShadowBias: new THREE.Color(0.008, -0.003, 0.026),
    // Rose-pink twilight reflections over deep ultramarine ocean!
    waterShallow: new THREE.Color(0x88aab2),
    waterMid: new THREE.Color(0x4a709e),
    waterDeep: new THREE.Color(0x1f3068),
    pondShallow: new THREE.Color(0x94b0ba),
    pondMid: new THREE.Color(0x5c80a8),
    pondDeep: new THREE.Color(0x304278),
    waterFoamColor: new THREE.Color(0xffece0),
    waterGlintCore: new THREE.Color(0xffe4b0),
    waterGlintWarm: new THREE.Color(0xff8488)
  }
];

// Creates a mutable interpolated sky-state snapshot matching SKY_PRESETS structure for silky transitions!
export function cloneSkyPresetState(preset) {
  return {
    id: preset.id,
    timeCode: preset.timeCode,
    shortLabel: preset.shortLabel,
    label: preset.label,
    skyTop: new THREE.Color(preset.skyTop),
    skyMid: new THREE.Color(preset.skyMid),
    skyHorizon: new THREE.Color(preset.skyHorizon),
    fogColor: new THREE.Color(preset.fogColor),
    fogDensity: preset.fogDensity,
    sunColor: new THREE.Color(preset.sunColor),
    sunDir: preset.sunDir.clone(),
    shadowTint: preset.shadowTint.clone(),
    cloudBands: preset.cloudBands.map((c) => c.clone()),
    cloudRimColor: preset.cloudRimColor.clone(),
    mtnSunTint: preset.mtnSunTint.clone(),
    mtnShadowTint: preset.mtnShadowTint.clone(),
    mtnRimTint: preset.mtnRimTint.clone(),
    mtnFogColor: preset.mtnFogColor.clone(),
    mtnFogStrength: preset.mtnFogStrength,
    paperTint: preset.paperTint.clone(),
    inkShadowBias: preset.inkShadowBias.clone(),
    waterShallow: preset.waterShallow.clone(),
    waterMid: preset.waterMid.clone(),
    waterDeep: preset.waterDeep.clone(),
    pondShallow: preset.pondShallow.clone(),
    pondMid: preset.pondMid.clone(),
    pondDeep: preset.pondDeep.clone(),
    waterFoamColor: preset.waterFoamColor.clone(),
    waterGlintCore: preset.waterGlintCore.clone(),
    waterGlintWarm: preset.waterGlintWarm.clone()
  };
}

const _tmpColor = new THREE.Color();
function lerpHexOrColor(out, a, b, t) {
  out.copy(a instanceof THREE.Color ? a : _tmpColor.setHex(a));
  const target = b instanceof THREE.Color ? b : _tmpColor.setHex(b);
  out.lerp(target, t);
}

// Smoothly interpolates `out` between presets `from` and `to` with factor `t` in [0, 1]
export function lerpSkyPresetState(out, from, to, t) {
  const k = Math.max(0, Math.min(1, t));
  lerpHexOrColor(out.skyTop, from.skyTop, to.skyTop, k);
  lerpHexOrColor(out.skyMid, from.skyMid, to.skyMid, k);
  lerpHexOrColor(out.skyHorizon, from.skyHorizon, to.skyHorizon, k);
  lerpHexOrColor(out.fogColor, from.fogColor, to.fogColor, k);
  out.fogDensity = from.fogDensity + (to.fogDensity - from.fogDensity) * k;
  lerpHexOrColor(out.sunColor, from.sunColor, to.sunColor, k);
  out.sunDir.copy(from.sunDir).lerp(to.sunDir, k).normalize();
  out.shadowTint.copy(from.shadowTint).lerp(to.shadowTint, k);
  for (let i = 0; i < 4; i++) {
    out.cloudBands[i].copy(from.cloudBands[i]).lerp(to.cloudBands[i], k);
  }
  out.cloudRimColor.copy(from.cloudRimColor).lerp(to.cloudRimColor, k);
  out.mtnSunTint.copy(from.mtnSunTint).lerp(to.mtnSunTint, k);
  out.mtnShadowTint.copy(from.mtnShadowTint).lerp(to.mtnShadowTint, k);
  out.mtnRimTint.copy(from.mtnRimTint).lerp(to.mtnRimTint, k);
  out.mtnFogColor.copy(from.mtnFogColor).lerp(to.mtnFogColor, k);
  out.mtnFogStrength = from.mtnFogStrength + (to.mtnFogStrength - from.mtnFogStrength) * k;
  out.paperTint.copy(from.paperTint).lerp(to.paperTint, k);
  out.inkShadowBias.copy(from.inkShadowBias).lerp(to.inkShadowBias, k);
  out.waterShallow.copy(from.waterShallow).lerp(to.waterShallow, k);
  out.waterMid.copy(from.waterMid).lerp(to.waterMid, k);
  out.waterDeep.copy(from.waterDeep).lerp(to.waterDeep, k);
  out.pondShallow.copy(from.pondShallow).lerp(to.pondShallow, k);
  out.pondMid.copy(from.pondMid).lerp(to.pondMid, k);
  out.pondDeep.copy(from.pondDeep).lerp(to.pondDeep, k);
  out.waterFoamColor.copy(from.waterFoamColor).lerp(to.waterFoamColor, k);
  out.waterGlintCore.copy(from.waterGlintCore).lerp(to.waterGlintCore, k);
  out.waterGlintWarm.copy(from.waterGlintWarm).lerp(to.waterGlintWarm, k);
  return out;
}

// Maps Hero Wanderer glTF material names to exact unique Alpha IDs (< 0.23)
export function getHeroPartAlphaId(matName = '') {
  if (matName.includes('Cape')) return ALPHA_IDS.CAPE;
  if (matName.includes('HatBand')) return ALPHA_IDS.HAT_BAND;
  if (matName.includes('StrawHat') || matName.includes('Hat')) return ALPHA_IDS.HAT;
  if (matName.includes('Skin')) return ALPHA_IDS.SKIN;
  if (matName.includes('Hair')) return ALPHA_IDS.HAIR;
  if (matName.includes('Pants')) return ALPHA_IDS.PANTS;
  if (matName.includes('Tunic')) return ALPHA_IDS.TUNIC;
  if (matName.includes('Boots')) return ALPHA_IDS.BOOTS;
  return ALPHA_IDS.TUNIC;
}

// 赛璐璐主角三阶平涂 Shader (亮面色 + 独立偏冷暗面 + 褶皱深阴影 + 唯一 Alpha ID!)
export function createHeroCelMaterial(baseColor, partId, skyPreset) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: baseColor.clone() },
      uPartId: { value: partId },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uShadowTint: { value: skyPreset.shadowTint.clone() },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vWorldNormal;
      varying float vFogDepth;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>

        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform float uPartId;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec3 n = normalize(vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));

        vec3 colLit  = uBaseColor * vec3(1.10, 1.08, 1.02) + vec3(0.015, 0.012, 0.005);
        vec3 colCool = uBaseColor * mix(vec3(0.46, 0.56, 0.72), uShadowTint * 0.72, 0.45);
        vec3 colDeep = uBaseColor * vec3(0.24, 0.30, 0.44);

        float bandMid = smoothstep(-0.24, -0.18, ndl);
        float bandLit = smoothstep(0.16, 0.22, ndl);

        vec3 col = mix(colDeep, colCool, bandMid);
        col = mix(col, colLit, bandLit);
        col *= mix(vec3(1.0), uSunTint, 0.22);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, uPartId);
      }
    `
  });
}

// Coastal Lighthouse & Architectural Procedural Shader with fwidth() anti-flicker fade (Alpha ID = 0.38 -> skip blur!)
export function createProceduralVillageMaterial(baseColor, role, skyPreset, isDouble = false) {
  const roleCode =
    role === 'roof' ? 1.0 :
    role === 'lighthouse_wall' ? 3.0 :
    role === 'lantern' ? 5.0 : 0.0;

  return new THREE.ShaderMaterial({
    side: isDouble ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: baseColor.clone() },
      uRole: { value: roleCode },
      uAlphaId: { value: ALPHA_IDS.VILLAGE },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uShadowTint: { value: skyPreset.shadowTint.clone() },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying float vFogDepth;
      void main() {
        vLocalPos = position;
        vLocalNormal = normalize(normal);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform float uRole;
      uniform float uAlphaId;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vLocalPos;
      varying vec3 vLocalNormal;
      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));

        vec3 albedo = uBaseColor;
        float eaveShadow = 1.0;
        float emissiveGlow = 0.0;

        // Red-roof lighthouse dome: subtle roof seam bands fading cleanly via fwidth()
        if (abs(uRole - 1.0) < 0.2) {
          float ang = atan(vLocalPos.x, vLocalPos.z) * 2.55;
          float fw = max(fwidth(ang), 0.0001);
          float vis = 1.0 - smoothstep(0.35, 0.90, fw);
          float rib = smoothstep(0.05, 0.14 + fw * 0.5, abs(fract(ang) - 0.5));
          albedo *= mix(1.0, mix(0.86, 1.05, rib), vis);
        }

        // White coastal lighthouse tower: crimson stripe band + crisp gallery eaves shadow + small porthole windows!
        if (abs(uRole - 3.0) < 0.2) {
          float y = vLocalPos.y;
          // Crisp balcony overhang shadow under lantern gallery
          float topEave = smoothstep(7.8, 8.6, y);
          eaveShadow = mix(1.0, 0.68, topEave);

          // Classic Studio Ghibli red maritime stripe around upper-mid tower (fwidth-smoothed!)
          float fwY = max(fwidth(y), 0.005);
          float stripe = smoothstep(5.4 - fwY, 5.4 + fwY, y) * (1.0 - smoothstep(6.7 - fwY, 6.7 + fwY, y));
          albedo = mix(albedo, vec3(0.76, 0.16, 0.10), stripe * 0.92);

          // Stone base plinth
          float plinth = 1.0 - smoothstep(0.95 - fwY, 0.95 + fwY, y);
          albedo = mix(albedo, vec3(0.42, 0.44, 0.44), plinth * 0.78);

          // Small vertical staircase windows faded cleanly at long horizon distances via fwidth()
          float angW = atan(vLocalPos.x, vLocalPos.z) * 1.2732;
          vec2 wCoord = vec2(angW, (y - 2.2) * 0.45);
          float fwW = max(max(fwidth(wCoord.x), fwidth(wCoord.y)), 0.0001);
          float wVis = 1.0 - smoothstep(0.28, 0.72, fwW);
          vec2 wc = fract(wCoord) - 0.5;
          float hOk = smoothstep(2.0, 2.3, y) * (1.0 - smoothstep(7.2, 7.5, y));
          float win = step(abs(wc.x), 0.10) * step(abs(wc.y), 0.16) * hOk * wVis;
          albedo = mix(albedo, vec3(0.16, 0.20, 0.28), win);
        }

        // Warm lighthouse lantern beacon (brightens naturally as the sun lowers toward golden hour & sunset!)
        if (abs(uRole - 5.0) < 0.2) {
          float duskBoost = 1.0 - smoothstep(0.22, 0.60, normalize(uSunDir).y);
          emissiveGlow = 0.55 + duskBoost * 1.15;
        }

        float bandMid = smoothstep(-0.08, 0.02, ndl);
        float bandLit = smoothstep(0.45, 0.55, ndl);

        vec3 colShadow = albedo * mix(vec3(0.48, 0.60, 0.76), uShadowTint * 0.80, 0.50);
        vec3 colMid    = albedo * vec3(0.94, 0.96, 0.95);
        vec3 colLit    = albedo * vec3(1.08, 1.06, 0.99);

        vec3 col = mix(colShadow, colMid, bandMid);
        col = mix(col, colLit, bandLit);
        col *= eaveShadow * mix(vec3(1.0), uSunTint, 0.24);
        col += vec3(1.0, 0.84, 0.46) * emissiveGlow;

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity * 0.75, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 0.76));

        gl_FragColor = vec4(col, uAlphaId);
      }
    `
  });
}

// Clean linear-space 3-band cel material for natural props (tree trunks, coastal rocks, pier, sailboat, palms)
export function createPropCelMaterial(baseColor, alphaId, skyPreset, isDouble = false) {
  return new THREE.ShaderMaterial({
    side: isDouble ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uBaseColor: { value: baseColor.clone() },
      uAlphaId: { value: alphaId },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunTint: { value: new THREE.Color(skyPreset.sunColor) },
      uShadowTint: { value: skyPreset.shadowTint.clone() },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity }
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying float vFogDepth;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform float uAlphaId;
      uniform vec3 uSunDir;
      uniform vec3 uSunTint;
      uniform vec3 uShadowTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldNormal;
      varying float vFogDepth;

      void main() {
        vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));

        float bandMid = smoothstep(-0.08, 0.02, ndl);
        float bandLit = smoothstep(0.46, 0.56, ndl);

        vec3 colShadow = uBaseColor * mix(vec3(0.48, 0.60, 0.72), uShadowTint * 0.78, 0.50);
        vec3 colMid    = uBaseColor * vec3(0.95, 0.97, 0.95);
        vec3 colLit    = uBaseColor * vec3(1.10, 1.08, 0.98);

        vec3 col = mix(colShadow, colMid, bandMid);
        col = mix(col, colLit, bandLit);
        col *= mix(vec3(1.0), uSunTint, 0.22);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, uAlphaId);
      }
    `
  });
}

// 球团树冠与外层叶卡 Shader：强制保留 Blender 导出的叶团球心法线（绝不在背面翻转 vWorldNormal）
export function createFoliageCelMaterial(baseColor, leafCardTex, isCard, skyPreset) {
  return new THREE.ShaderMaterial({
    side: isCard ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: baseColor.clone() },
      uLeafTex: { value: leafCardTex },
      uUseCardMask: { value: isCard ? 1.0 : 0.0 },
      uAlphaId: { value: ALPHA_IDS.FOLIAGE },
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
        vWorldNormal = normalize(mat3(modelMatrix) * normal);

        vec4 wp = modelMatrix * vec4(position, 1.0);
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
      uniform float uAlphaId;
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

        vec3 n = normalize(vWorldNormal);
        float ndl = dot(n, normalize(uSunDir));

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

        gl_FragColor = vec4(col, uAlphaId);
      }
    `
  });
}

export function upgradeToGhibliToon(
  root,
  leafCardTex = null,
  foliageMaterialsOut = null,
  skyPreset = SKY_PRESETS[0],
  options = {}
) {
  const { isHero = false, trackedMaterialsOut = null } = options;

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];

    const newMats = oldMats.map((m) => {
      if (!m) return m;
      const mName = m.name || '';
      const baseCol = m.color ? m.color.clone() : new THREE.Color(0xffffff);

      let outMat = null;

      if (isHero) {
        const partId = getHeroPartAlphaId(mName);
        outMat = createHeroCelMaterial(baseCol, partId, skyPreset);
      } else if (leafCardTex && (mName.includes('FoliageLeafCard') || mName.includes('FoliageCore') || mName.includes('PineGreen'))) {
        const isCard = mName.includes('FoliageLeafCard');
        outMat = createFoliageCelMaterial(baseCol, leafCardTex, isCard, skyPreset);
        if (foliageMaterialsOut) foliageMaterialsOut.push(outMat);
      } else {
        const isDouble = mName.includes('Sail') || mName.includes('Palm');
        const alphaId = (mName.includes('Tree') || mName.includes('Palm')) ? ALPHA_IDS.FOLIAGE : ALPHA_IDS.PROP;
        outMat = createPropCelMaterial(baseCol, alphaId, skyPreset, isDouble);
      }

      outMat.name = mName;
      if (trackedMaterialsOut) trackedMaterialsOut.push(outMat);
      return outMat;
    });

    obj.material = Array.isArray(obj.material) ? newMats : newMats[0];
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
}

// Layer 3 & Layer 4 · Sky Dome + 4-Band Offline-Baked Cumulonimbus Cubemap (with Sun-Facing Warm Golden Rim Light!)
// + 4K 360-deg Relightable Distant Mountain & Coastal Headland Backdrop Strip + Thin Horizon Sea-Mist Ribbon!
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
      uCloudRimColor: { value: skyPreset.cloudRimColor.clone() },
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
      uniform vec3 uCloudRimColor;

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

      float cirrusStreaks(vec2 p) {
        float n1 = skyNoise(p * vec2(1.6, 5.2));
        float n2 = skyNoise(p * vec2(3.4, 9.8) + vec2(4.1, -1.9));
        return n1 * 0.65 + n2 * 0.35;
      }

      void main() {
        vec3 d = normalize(vDir);
        vec3 sunDir = normalize(uSunDir);
        float h = clamp(d.y, 0.0, 1.0);

        // 1. Hand-tuned 3-stop Ghibli sky gradient + clean Mie-like sun halo (luminous without blowing out!)
        vec3 skyCol = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        skyCol = mix(skyCol, uTopColor, smoothstep(0.20, 0.78, h));
        float sunDot = max(dot(d, sunDir), 0.0);
        // Clean Mie solar glow + crisp anime solar disc
        skyCol += uSunColor * smoothstep(0.9965, 0.9990, sunDot) * 0.75;
        skyCol += uSunColor * pow(sunDot, 22.0) * 0.28;
        skyCol += uSunColor * pow(sunDot, 4.5) * 0.12;

        vec3 col = skyCol;
        float outAlphaId = ${ALPHA_IDS.SKY.toFixed(2)};

        // 2a. Seamless 3D high-altitude cirrus wisps drifting faster in parallax (zero atan seam!)
        if (d.y > 0.22) {
          vec2 domeP = d.xz / (d.y + 0.38);
          vec2 cUv = vec2(domeP.x * 1.15 - uTime * 0.024, domeP.y * 1.15 + uTime * 0.004);
          float cVal = cirrusStreaks(cUv);
          float altFade = smoothstep(0.22, 0.34, d.y) * (1.0 - smoothstep(0.54, 0.78, d.y));
          float streakMask = smoothstep(0.765, 0.790, cVal) * altFade;
          if (streakMask > 0.001) {
            col = mix(col, mix(uBand3, uCloudRimColor, 0.25), streakMask * 0.55);
          }
        }

        // 2b. Offline-baked 4-Hard-Band Cumulonimbus Cubemap + Sun-Facing Warm Golden Rim Light!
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

            // Sun-facing warm golden rim glow along outer cloud edges (1 extra cubemap tap shifted toward sun!)
            vec3 sunInCube = vec3(sunDir.x * c - sunDir.z * s, sunDir.y, sunDir.x * s + sunDir.z * c);
            float alphaTowardSun = textureCube(uCloudCube, normalize(sampleDir + sunInCube * 0.015)).a;
            float sunFacingEdge = clamp((tex.a - alphaTowardSun) * 2.8, 0.0, 1.0);
            float rimWeight = sunFacingEdge * (0.38 + 0.62 * pow(sunDot, 2.2));
            cCol = mix(cCol, uCloudRimColor * 1.18, clamp(rimWeight * 0.85, 0.0, 0.85));

            float horizonSoft = smoothstep(-0.02, 0.06, d.y);
            cCol = mix(uHorizonColor, cCol, mix(0.62, 1.0, horizonSoft));
            col = mix(col, cCol, cloudAlpha);
          }
        }

        // 3. Layer 4 · 4K 360-deg Pre-Baked Relightable Distant Mountain & Coastal Headland Panorama Strip!
        //    Stores ONLY (Lit / Dark / Faceted Normal+Light / Fog) -> real-time relit smoothly across all 4 moods!
        if (uHasPano > 0.5) {
          float elev = asin(clamp(d.y, -1.0, 1.0));
          if (elev >= uPanoElevMin && elev <= uPanoElevMax) {
            float az = atan(d.x, -d.z);
            float u = fract(az / 6.28318530718);
            float v = (elev - uPanoElevMin) / (uPanoElevMax - uPanoElevMin);
            vec2 pUv = vec2(u, v);

            vec4 pLit = texture2D(uPanoLit, pUv);
            // fwidth()-adaptive silhouette edge smoothing so distant ridges never shimmer!
            float fwEdge = clamp(fwidth(pLit.a) * 0.75, 0.04, 0.22);
            float mtnAlpha = smoothstep(0.50 - fwEdge, 0.50 + fwEdge, pLit.a);
            if (mtnAlpha > 0.001) {
              vec4 pDark  = texture2D(uPanoDark, pUv);
              vec4 pLight = texture2D(uPanoLight, pUv);

              vec3 litCol  = srgbToLin(pLit.rgb)  * uMtnSunTint;
              vec3 darkCol = srgbToLin(pDark.rgb) * uMtnShadowTint;
              vec3 mNorm   = normalize(pLight.rgb * 2.0 - 1.0);
              float baseLit = pLight.a;
              float fogAmt  = pDark.a;

              float ndl = dot(mNorm, sunDir);
              float relit = ndl * 0.96 + (baseLit - 0.44) * 0.30;

              float midBand = smoothstep(-0.06, 0.01, relit);
              float litBand = smoothstep(0.18, 0.26, relit);
              float rimBand = smoothstep(0.56, 0.68, relit);

              vec3 midCol = mix(darkCol, litCol, 0.50);
              vec3 mtnCol = mix(darkCol, midCol, midBand);
              mtnCol = mix(mtnCol, litCol, litBand);
              mtnCol += uMtnRimTint * rimBand * 0.14;

              // Strong clean aerial perspective fog pulling distant silhouettes smoothly into horizon sky
              float baseTroughMist = smoothstep(0.54, 0.64, fogAmt) * (1.0 - smoothstep(0.04, 0.125, elev)) * 0.42;
              float fogMix = clamp(fogAmt * uMtnFogStrength + baseTroughMist, 0.0, 0.74);
              mtnCol = mix(mtnCol, uMtnFogColor, fogMix);

              // Thin luminous white sea-vapor ribbon hugging the waterline base of distant coastal headlands!
              float seaVapor = (1.0 - smoothstep(0.002, 0.028, elev)) * smoothstep(-0.015, 0.004, elev);
              vec3 vaporCol = mix(uHorizonColor, vec3(0.98, 0.99, 1.0), 0.45);
              mtnCol = mix(mtnCol, vaporCol, seaVapor * 0.68);

              col = mix(col, mtnCol, mtnAlpha);
              if (mtnAlpha > 0.5) outAlphaId = ${ALPHA_IDS.MOUNTAIN.toFixed(2)};
            }
          }
        }

        // Subtle horizon sea-vapor glow ribbon where open sky meets distant ocean horizon
        float openVapor = (1.0 - smoothstep(0.0, 0.032, abs(d.y - 0.004))) * 0.24;
        col = mix(col, mix(uHorizonColor, uBand3, 0.35), openVapor);

        gl_FragColor = vec4(col, outAlphaId);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), mat);
  mesh.name = 'GhibliCubemapSkyDome';
  return mesh;
}

// Painterly multi-scale 512px brushstroke terrain shader (Alpha ID = 1.00 -> full mid-distance Kuwahara!)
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

        vec3 bMacro = texture2D(uBrushTex, wxz * 0.015).rgb;
        vec3 bMid   = texture2D(uBrushTex, wxz * 0.068 + vec2(0.37, 0.19)).rgb;
        vec3 groundBrush = mix(bMacro, bMid, 0.44);
        float brushLuma = dot(groundBrush, vec3(0.299, 0.587, 0.114));

        vec4 td = sampleTerrainBilinear(wxz);
        float pathW = td.b;
        float snowW = td.a;

        vec3 col = groundBrush;

        vec3 hillGreen = vec3(0.18, 0.44, 0.22) * mix(0.88, 1.14, brushLuma * 2.2);
        col = mix(col, hillGreen, smoothstep(17.5, 31.0, h));

        vec3 alpineRock = vec3(0.24, 0.34, 0.44) * mix(0.92, 1.10, brushLuma * 2.0);
        float rockMask = smoothstep(32.0, 46.0, h) * smoothstep(0.96, 0.72, n.y);
        col = mix(col, alpineRock, clamp(rockMask + smoothstep(38.0, 52.0, h) * 0.72, 0.0, 1.0));

        vec3 snowCol = vec3(0.88, 0.93, 0.98);
        float snowStep = smoothstep(0.28, 0.44, snowW + (n.y - 0.62) * 0.35);
        col = mix(col, snowCol, snowStep);

        vec3 dirtRoad = vec3(0.76, 0.62, 0.38) * mix(0.93, 1.07, bMacro.r * 1.4);
        col = mix(col, dirtRoad, smoothstep(0.10, 0.68, pathW) * 0.94);

        vec3 sandCol = vec3(0.88, 0.76, 0.44) * mix(0.95, 1.05, bMacro.g * 1.3);
        float beachMask = smoothstep(3.5, 0.6, h) * (1.0 - smoothstep(-1.4, -4.2, h));
        col = mix(col, sandCol, beachMask);

        vec3 seabedCol = vec3(0.08, 0.30, 0.40);
        col = mix(col, seabedCol, smoothstep(-0.4, -4.5, h));

        float ndl = dot(n, normalize(uSunDir));
        float celMid = smoothstep(0.18, 0.28, ndl);
        float celHi  = smoothstep(0.68, 0.78, ndl);

        vec3 shadeFactor = mix(uShadowTint * 0.88, vec3(0.98, 1.00, 0.97), celMid);
        shadeFactor = mix(shadeFactor, vec3(1.06, 1.05, 0.99), celHi);
        col *= shadeFactor * mix(vec3(1.0), uSunTint, 0.22);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, ${ALPHA_IDS.GRASS_TERRAIN.toFixed(2)});
      }
    `
  });
}

// Complete Stylized Studio Ghibli Summer Ocean & Pond Shader (Layers 2, 3, 4 & 5):
//   - 4 Low-Frequency Long-Wavelength 3D Gerstner Swells in vertex shader (with analytical normal & crest height!)
//   - 4-Tier Sea Depth + Distance Color Ramp (Shallow mint-aqua -> Near sky-azure -> Far ultramarine -> Smooth horizon sky melt!)
//   - Soft Drifting Cloud Shadow Patches projected across open sea surface
//   - Counter-Scrolling Dual 2D Simplex Shoreline/Obstacle Foam + 2-3 Inward Surf Lines + Open-Sea Gerstner Wave-Crest Whitecaps!
//   - Flat-Elliptical Hard-Cut Cel Sun Glitter Path + fwidth() Anti-Flicker Horizon Fade
//   - Shallow Voronoi Caustics Web + 3-Tier Quantized Fresnel Sky/Cloud Reflection (zero planar mirror!)
//   - Dual Alpha ID Output: 0.45 on foam/glints/pond (razor sharp, skip Kuwahara) vs 0.72 on open mid-sea (gentle painterly Kuwahara!)
const MAX_WATER_OBSTACLES = 12;

export function createAnimeWaterMaterial(
  isPond = false,
  skyPreset = SKY_PRESETS[0],
  terrainDataObj = null,
  cloudCubeTex = null,
  obstacles = []
) {
  const obsVecs = [];
  for (let i = 0; i < MAX_WATER_OBSTACLES; i++) {
    const o = obstacles[i];
    obsVecs.push(o ? new THREE.Vector4(o.x, o.z, o.r, 1.0) : new THREE.Vector4(0, 0, 0, 0));
  }

  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uIsPond: { value: isPond ? 1.0 : 0.0 },
      uShallowColor: { value: (isPond ? skyPreset.pondShallow : skyPreset.waterShallow).clone() },
      uMidColor: { value: (isPond ? skyPreset.pondMid : skyPreset.waterMid).clone() },
      uDeepColor: { value: (isPond ? skyPreset.pondDeep : skyPreset.waterDeep).clone() },
      uFoamColor: { value: skyPreset.waterFoamColor.clone() },
      uGlintCore: { value: skyPreset.waterGlintCore.clone() },
      uGlintWarm: { value: skyPreset.waterGlintWarm.clone() },
      uSkyTop: { value: new THREE.Color(skyPreset.skyTop) },
      uSkyMid: { value: new THREE.Color(skyPreset.skyMid) },
      uSkyHorizon: { value: new THREE.Color(skyPreset.skyHorizon) },
      uCloudReflCol: { value: skyPreset.cloudBands[2].clone() },
      uCloudReflHi: { value: skyPreset.cloudBands[3].clone() },
      uCloudCube: { value: cloudCubeTex },
      uHasCube: { value: cloudCubeTex ? 1.0 : 0.0 },
      uCloudYaw: { value: 0.0 },
      uTerrainData: { value: terrainDataObj ? terrainDataObj.texture : null },
      uTerrainSize: { value: terrainDataObj ? terrainDataObj.size : 512 },
      uHasTerrainData: { value: terrainDataObj ? 1.0 : 0.0 },
      uWorldHalfSize: { value: WORLD_HALF_SIZE },
      uObstacles: { value: obsVecs },
      uObstacleCount: { value: Math.min(obstacles.length, MAX_WATER_OBSTACLES) },
      uFogColor: { value: new THREE.Color(skyPreset.fogColor) },
      uFogDensity: { value: skyPreset.fogDensity },
      uSunDir: { value: skyPreset.sunDir.clone() },
      uSunColor: { value: new THREE.Color(skyPreset.sunColor) }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uIsPond;
      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;
      varying float vFogDepth;

      // Single low-frequency, long-wavelength 3D Gerstner ocean swell (accumulates displacement + tangent/binormal!)
      void addGerstnerWave(
        vec2 dir, float wavelength, float amp, float steep, float speed,
        vec2 baseXZ, float t,
        inout vec3 disp, inout vec3 tangent, inout vec3 binormal
      ) {
        vec2 d = normalize(dir);
        float k = 6.2831853 / wavelength;
        float phase = k * dot(d, baseXZ) - t * speed;
        float s = sin(phase);
        float c = cos(phase);
        float qa = steep * amp;

        disp.x += d.x * qa * c;
        disp.z += d.y * qa * c;
        disp.y += amp * s;

        float wa = k * amp;
        tangent  += vec3(-d.x * d.x * steep * wa * s, d.x * wa * c, -d.x * d.y * steep * wa * s);
        binormal += vec3(-d.x * d.y * steep * wa * s, d.y * wa * c, -d.y * d.y * steep * wa * s);
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 disp = vec3(0.0);
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);

        if (uIsPond < 0.5) {
          // 4 broad, slow, long-wavelength summer Gerstner swells (calm & sweeping — zero sharp choppy peaks!)
          // Gently damped right along the sandy shoreline (radius < 98m) so cove water stays serene!
          float openSeaEnv = smoothstep(82.0, 145.0, length(wp.xz));
          float env = mix(0.26, 1.0, openSeaEnv);
          addGerstnerWave(vec2( 0.72,  0.69), 48.0, 0.24 * env, 0.22, 0.78, wp.xz, uTime, disp, tangent, binormal);
          addGerstnerWave(vec2(-0.54,  0.84), 35.0, 0.17 * env, 0.20, 0.64, wp.xz, uTime, disp, tangent, binormal);
          addGerstnerWave(vec2( 0.24,  0.97), 26.0, 0.12 * env, 0.18, 0.86, wp.xz, uTime, disp, tangent, binormal);
          addGerstnerWave(vec2(-0.85,  0.52), 19.5, 0.08 * env, 0.16, 0.72, wp.xz, uTime, disp, tangent, binormal);
        } else {
          // Ultra-gentle low-frequency swell on the inland mirror pond
          float sw = sin(wp.x * 0.06 + uTime * 0.62) * 0.008 + cos(wp.z * 0.05 + uTime * 0.48) * 0.007;
          disp.y = sw;
        }

        wp.xyz += disp;
        vWorldPos = wp.xyz;
        vWaveNormal = normalize(cross(binormal, tangent));
        vCrest = clamp(disp.y * 2.2 + 0.35, 0.0, 1.0);

        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIsPond;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uGlintCore;
      uniform vec3 uGlintWarm;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uCloudReflCol;
      uniform vec3 uCloudReflHi;
      uniform samplerCube uCloudCube;
      uniform float uHasCube;
      uniform float uCloudYaw;
      uniform sampler2D uTerrainData;
      uniform float uTerrainSize;
      uniform float uHasTerrainData;
      uniform float uWorldHalfSize;
      uniform vec4 uObstacles[${MAX_WATER_OBSTACLES}];
      uniform int uObstacleCount;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vCrest;
      varying float vFogDepth;

      float wHash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec2 wHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float wNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        return mix(
          mix(wHash21(i), wHash21(i + vec2(1.0, 0.0)), u.x),
          mix(wHash21(i + vec2(0.0, 1.0)), wHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      // True 2D Simplex Noise (-1..+1) for round hand-painted anime shoreline foam, whitecaps & surf lines
      vec3 permute3(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      float snoise2D(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
        vec2 i  = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod(i, 289.0);
        vec3 p = permute3(permute3(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x) - 0.5;
        vec3 ox = floor(x + 0.5);
        vec3 a0 = x - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
        vec3 g;
        g.x  = a0.x  * x0.x  + h.x  * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }

      float sampleBedHeight(vec2 worldXZ) {
        vec2 uv = (worldXZ + uWorldHalfSize) / (uWorldHalfSize * 2.0);
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return -6.0;
        vec2 texel = uv * (uTerrainSize - 1.0);
        vec2 i0 = floor(texel);
        vec2 f = clamp(texel - i0, 0.0, 1.0);
        vec2 i1 = min(i0 + 1.0, vec2(uTerrainSize - 1.0));
        i0 = clamp(i0, vec2(0.0), vec2(uTerrainSize - 1.0));
        vec2 inv = vec2(1.0 / uTerrainSize);
        float h00 = texture2D(uTerrainData, (i0 + 0.5) * inv).r;
        float h10 = texture2D(uTerrainData, (vec2(i1.x, i0.y) + 0.5) * inv).r;
        float h01 = texture2D(uTerrainData, (vec2(i0.x, i1.y) + 0.5) * inv).r;
        float h11 = texture2D(uTerrainData, (i1 + 0.5) * inv).r;
        return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
      }

      float voronoiCausticsEdge(vec2 p, float t) {
        vec2 n = floor(p);
        vec2 f = fract(p);
        float d1 = 8.0;
        float d2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = wHash22(n + g);
            o = 0.5 + 0.42 * sin(t * 0.85 + 6.28318 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        return sqrt(d2) - sqrt(d1);
      }

      float dualRippleHeight(vec2 xz, float t) {
        vec2 uvA = xz * 0.115 + vec2(t * 0.22, -t * 0.15);
        vec2 uvB = xz * 0.082 + vec2(-t * 0.16, t * 0.20) + vec2(7.3, -4.1);
        return wNoise(uvA) * 0.56 + wNoise(uvB) * 0.44;
      }

      void main() {
        vec3 sunDir = normalize(uSunDir);
        vec3 viewVec = cameraPosition - vWorldPos;
        float viewDist = length(viewVec);
        vec3 vDir = viewVec / max(viewDist, 0.0001);

        // 1. Combine analytical Gerstner swell normal + dual low-frequency scrolling ripple normal
        float hC = dualRippleHeight(vWorldPos.xz, uTime);
        float eps = 0.28;
        float hX = dualRippleHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
        float hZ = dualRippleHeight(vWorldPos.xz + vec2(0.0, eps), uTime);
        float slopeAmp = mix(0.40, 0.26, uIsPond);
        vec3 rippleN = normalize(vec3((hC - hX) * slopeAmp, 1.0, (hC - hZ) * slopeAmp));
        vec3 n = normalize(mix(rippleN, normalize(vWaveNormal), mix(0.42, 0.05, uIsPond)));
        float ndv = clamp(dot(n, vDir), 0.0, 1.0);

        // 2. 4-Tier Sea Depth + Distance Color Ramp:
        //    Tier 1 Shallow mint-aqua -> Tier 2 Near sky-azure -> Tier 3 Deep ultramarine -> Tier 4 Horizon sky melt!
        float waterDepth = 4.5;
        if (uHasTerrainData > 0.5) {
          float bedY = sampleBedHeight(vWorldPos.xz);
          waterDepth = max(0.0, vWorldPos.y - bedY);
        } else {
          waterDepth = (uIsPond > 0.5) ? 0.9 : mix(0.4, 5.5, clamp(smoothstep(76.0, 210.0, length(vWorldPos.xz)), 0.0, 1.0));
        }

        float midCut  = mix(1.05, 0.52, uIsPond);
        float deepCut = mix(2.85, 1.15, uIsPond);
        float distDeep = (uIsPond > 0.5) ? 0.0 : smoothstep(75.0, 215.0, viewDist) * 0.55;
        float bandMid  = smoothstep(midCut * 0.55, midCut * 1.25, waterDepth);
        float bandDeep = clamp(smoothstep(deepCut * 0.72, deepCut * 1.38, waterDepth) + distDeep, 0.0, 1.0);

        vec3 base = mix(uShallowColor, uMidColor, bandMid);
        base = mix(base, uDeepColor, bandDeep);

        // Warm sand see-through tint in shallow water when looking steeper down
        float maxShallow = mix(3.2, 1.55, uIsPond);
        vec3 bedTint = mix(vec3(0.78, 0.69, 0.44), vec3(0.42, 0.64, 0.52), uIsPond);
        float seeThrough = (1.0 - smoothstep(0.04, maxShallow * 0.68, waterDepth)) * smoothstep(0.16, 0.76, ndv);
        base = mix(base, mix(base, bedTint, 0.44), seeThrough);

        // Soft cel swell highlight on sunlit Gerstner wave crests
        float celPatch = smoothstep(0.54, 0.60, hC * 0.65 + vCrest * 0.40);
        base = mix(base, base * vec3(1.07, 1.08, 1.04) + vec3(0.010, 0.018, 0.020), celPatch * 0.38);

        // 3. Soft Drifting Cloud Shadows projected onto the open ocean surface (Layer 3!)
        float cloudShadow = 0.0;
        if (uIsPond < 0.5) {
          vec2 cShUv = vWorldPos.xz * 0.0085 + vec2(-uTime * 0.018, uTime * 0.005);
          float cShN = wNoise(cShUv) * 0.68 + wNoise(cShUv * 2.1 + vec2(3.4, -2.2)) * 0.32;
          float openSeaMask = smoothstep(1.2, 3.2, waterDepth) * (1.0 - smoothstep(260.0, 440.0, viewDist));
          cloudShadow = smoothstep(0.56, 0.72, cShN) * openSeaMask;
          // Shift shaded sea gently darker & cooler ultramarine (classic Ghibli summer cloud shadows on water!)
          base = mix(base, base * vec3(0.66, 0.74, 0.88), cloudShadow * 0.52);
        }

        // 4. Shallow-Water Procedural Voronoi Caustics Web (warm-white / pale-gold, fading smoothly with depth)
        float shallowMask = (1.0 - smoothstep(0.18, maxShallow * 0.90, waterDepth)) * smoothstep(0.01, 0.14, waterDepth);
        if (shallowMask > 0.005) {
          float cFreq = mix(0.62, 0.95, uIsPond);
          vec2 caustUv = vWorldPos.xz * cFreq + n.xz * 0.45;
          vec2 fwC = max(fwidth(caustUv), vec2(0.0001));
          float fwCMax = max(fwC.x, fwC.y);
          float caustVis = 1.0 - smoothstep(0.28, 0.85, fwCMax);

          if (caustVis > 0.005) {
            float e1 = voronoiCausticsEdge(caustUv + vec2(uTime * 0.08, -uTime * 0.06), uTime);
            float e2 = voronoiCausticsEdge(caustUv * 1.18 + vec2(-uTime * 0.07, uTime * 0.09) + vec2(4.2, -3.1), uTime * 0.85);
            float webEdge = min(e1, e2);
            float webWidth = 0.085 + clamp(fwCMax * 0.12, 0.0, 0.06);
            float causticNet = 1.0 - smoothstep(webWidth * 0.45, webWidth, webEdge);

            vec3 causticCol = mix(vec3(0.99, 0.95, 0.78), uGlintCore, 0.35) * mix(vec3(1.0), uSunColor, 0.35);
            float depthOpacity = shallowMask * mix(0.30, 0.76, smoothstep(0.12, 0.72, ndv)) * caustVis * (1.0 - cloudShadow * 0.5);
            base = mix(base, base + causticCol * 0.62, causticNet * depthOpacity);
          }
        }

        // 5. Quantized Fresnel Sky & Drifting Cloud Silhouette Reflection (3-step cel Fresnel, zero planar mirror!)
        vec3 reflDir = reflect(-vDir, n);
        reflDir.y = max(reflDir.y, 0.02);
        vec3 skyRefl = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.28, reflDir.y));
        skyRefl = mix(skyRefl, uSkyTop, smoothstep(0.22, 0.76, reflDir.y));

        if (uHasCube > 0.5) {
          float c = cos(uCloudYaw);
          float s = sin(uCloudYaw);
          vec3 cDir = vec3(reflDir.x * c - reflDir.z * s, reflDir.y, reflDir.x * s + reflDir.z * c);
          vec4 cTex = textureCube(uCloudCube, cDir);
          float cMask = smoothstep(0.42, 0.56, cTex.a);
          if (cMask > 0.001) {
            float cLuma = dot(cTex.rgb, vec3(0.299, 0.587, 0.114));
            vec3 cSilhouette = mix(uCloudReflCol, uCloudReflHi, step(0.76, cLuma));
            skyRefl = mix(skyRefl, cSilhouette, cMask * 0.76);
          }
        }

        float fresnelRaw = pow(1.0 - ndv, 3.0);
        float fStep1 = smoothstep(0.16, 0.21, fresnelRaw);
        float fStep2 = smoothstep(0.46, 0.52, fresnelRaw);
        float quantFresnel = fStep1 * 0.24 + fStep2 * 0.34;
        vec3 grazingSky = skyRefl * (1.0 + fStep2 * 0.08);
        base = mix(base, grazingSky, quantFresnel);

        // 6. Stylized Shoreline/Obstacle Foam + 2-3 Inward Hand-Drawn Surf Lines + Open-Sea Wave-Crest Whitecaps!
        float foamDepth = waterDepth;
        if (uIsPond < 0.5) {
          for (int i = 0; i < ${MAX_WATER_OBSTACLES}; i++) {
            if (i >= uObstacleCount) break;
            vec4 ob = uObstacles[i];
            if (ob.w > 0.5) {
              float dObs = max(0.0, length(vWorldPos.xz - ob.xy) - ob.z);
              foamDepth = min(foamDepth, dObs * 0.58);
            }
          }
        }

        float fScale = mix(0.34, 0.62, uIsPond);
        vec2 fUvA = vWorldPos.xz * fScale + vec2(uTime * 0.15, uTime * 0.11);
        vec2 fUvB = vWorldPos.xz * (fScale * 0.84) + vec2(-uTime * 0.13, -uTime * 0.10) + vec2(5.2, -3.7);
        float snA = snoise2D(fUvA);
        float snB = snoise2D(fUvB);
        float foamNoise = snA * 0.56 + snB * 0.44;
        float foamVis = 1.0 - smoothstep(0.32, 0.90, max(fwidth(fUvA.x), fwidth(fUvA.y)));

        float totalFoam = 0.0;
        float foamZoneMax = mix(2.15, 0.85, uIsPond);
        if (foamDepth < foamZoneMax) {
          float fwFoam = max(fwidth(foamDepth), 0.008);
          float foamThreshold = mix(0.34, 0.16, uIsPond);
          float edgeAA = clamp(fwFoam * 1.15, 0.012, 0.055);
          float foamBody = 1.0 - smoothstep(
            foamThreshold - edgeAA,
            foamThreshold + edgeAA,
            foamDepth + foamNoise * mix(0.18, 0.09, uIsPond)
          );

          // 2-3 periodic thin hand-drawn surf ripple lines pushing INWARD toward shore with noise-varied thickness
          float surfFreq = mix(1.95, 3.60, uIsPond);
          float wavePhase = foamDepth * surfFreq + uTime * mix(0.78, 0.52, uIsPond) + foamNoise * 0.52;
          float fwWave = max(fwidth(wavePhase), 0.015);
          float waveCycle = fract(wavePhase);
          float strokeHalfW = (0.068 + 0.042 * (snA * 0.5 + 0.5)) * mix(1.0, 0.72, uIsPond);
          float waveAA = clamp(fwWave * 1.1, 0.014, 0.09);
          float thinWaveLine = 1.0 - smoothstep(strokeHalfW - waveAA, strokeHalfW + waveAA, abs(waveCycle - 0.5));
          float surfEnvelope =
            smoothstep(foamThreshold * 0.65, foamThreshold * 1.35, foamDepth) *
            (1.0 - smoothstep(foamZoneMax * 0.58, foamZoneMax * 0.96, foamDepth));
          float lineBreakup = smoothstep(-0.35, 0.05, snB + 0.35);
          float rippleLines = thinWaveLine * surfEnvelope * lineBreakup * foamVis * mix(0.86, 0.52, uIsPond);

          totalFoam = clamp(max(foamBody * mix(0.92, 0.62, uIsPond), rippleLines), 0.0, 0.95);
        }

        // Open-sea Gerstner wave-crest hand-painted whitecaps (rounded cel foam patches on high swells!)
        if (uIsPond < 0.5 && waterDepth > 2.2) {
          float crestField = vCrest + foamNoise * 0.24;
          float whitecap = smoothstep(0.76, 0.80, crestField) * foamVis * (1.0 - smoothstep(140.0, 260.0, viewDist));
          totalFoam = max(totalFoam, whitecap * 0.76);
        }

        base = mix(base, uFoamColor, totalFoam);

        // 7. Flat-Elliptical Hard-Cut Cel Sun Glitter Path (suppressed inside foam & cloud shadows + fwidth fade!)
        float openWaterMask = smoothstep(0.24, 0.68, waterDepth) * (1.0 - totalFoam * 0.92) * (1.0 - cloudShadow * 0.75);
        vec2 sunXZ = normalize(sunDir.xz + vec2(0.0001, 0.0));
        vec2 sunRight = vec2(-sunXZ.y, sunXZ.x);

        float scaleFreq = mix(0.36, 0.62, uIsPond);
        vec2 ellipCoord = vec2(
          dot(vWorldPos.xz, sunRight) * scaleFreq,
          dot(vWorldPos.xz, sunXZ) * (scaleFreq * 3.35)
        );

        vec2 fwEllip = max(fwidth(ellipCoord), vec2(0.0001));
        float fwMax = max(fwEllip.x, fwEllip.y);
        float detailVis = 1.0 - smoothstep(0.30, 0.92, fwMax);
        float aaEdge = clamp(fwMax * 0.14, 0.008, 0.06);

        float dabA = wNoise(ellipCoord + vec2(uTime * 0.18, -uTime * 0.34));
        float dabB = wNoise(ellipCoord * 1.65 + vec2(-uTime * 0.24, uTime * 0.28) + vec2(11.4, -6.2));
        float dabField = dabA * 0.62 + dabB * 0.38;

        float specAlign = max(dot(reflDir, sunDir), 0.0);
        vec2 viewFlat = normalize(vec2(-vDir.x, -vDir.z) + vec2(0.0001, 0.0));
        float backlit = max(dot(viewFlat, sunXZ), 0.0);
        float sunsetFac = 1.0 - smoothstep(0.20, 0.56, sunDir.y);

        float sunRoad = pow(backlit, mix(11.0, 5.2, sunsetFac)) * smoothstep(0.01, 0.24, 1.0 - vDir.y);
        float glintEnv = clamp(pow(specAlign, mix(18.0, 9.0, sunsetFac)) * 1.45 + sunRoad * 0.95, 0.0, 1.0);

        float outerDab = smoothstep(0.60 - aaEdge, 0.60 + aaEdge, dabField + glintEnv * 0.28 - 0.12) * step(0.10, glintEnv);
        float coreDab  = smoothstep(0.71 - aaEdge, 0.71 + aaEdge, dabField + glintEnv * 0.32 - 0.10) * step(0.26, glintEnv);

        vec2 dashUv = ellipCoord * vec2(0.82, 1.45) + vec2(uTime * 0.14, -uTime * 0.42);
        float fwDash = max(max(fwidth(dashUv.x), fwidth(dashUv.y)), 0.0001);
        float dashVis = 1.0 - smoothstep(0.28, 0.88, fwDash);
        float dashN = wNoise(dashUv) * 0.58 + wNoise(dashUv * 1.85 + vec2(-uTime * 0.20, uTime * 0.24)) * 0.42;
        float dashCut = smoothstep(0.56 - aaEdge, 0.56 + aaEdge, dashN + sunRoad * 0.26) * smoothstep(0.18, 0.55, sunRoad);

        float warmShift = clamp(sunsetFac * 0.85 + smoothstep(0.55, 0.92, backlit) * 0.65, 0.0, 1.0);
        vec3 outerGlintCol = mix(uGlintCore * 0.94, uGlintWarm, 0.45 + 0.55 * warmShift);
        vec3 coreGlintCol  = mix(uGlintCore, mix(uGlintCore, uGlintWarm, 0.35), warmShift);

        float glintStrength = clamp(outerDab * detailVis * 0.68 + dashCut * dashVis * 0.78, 0.0, 0.88) * openWaterMask;
        float coreStrength  = clamp(coreDab * detailVis * 0.92, 0.0, 0.96) * openWaterMask;
        base = mix(base, outerGlintCol, glintStrength);
        base = mix(base, coreGlintCol, coreStrength);

        float steadyHorizonBand = sunRoad * (1.0 - detailVis) * (0.36 + 0.24 * sunsetFac) * openWaterMask;
        base = mix(base, mix(outerGlintCol, coreGlintCol, 0.42), clamp(steadyHorizonBand, 0.0, 0.58));

        // 8. Tier 4 · Smooth Sea-to-Horizon Sky Melt (eliminates any harsh dark sea-sky seam!)
        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        float horizonMelt = (uIsPond > 0.5) ? 0.0 : smoothstep(210.0, 520.0, viewDist);
        vec3 horizonTarget = mix(uFogColor, uSkyHorizon, 0.72);
        base = mix(base, horizonTarget, clamp(max(fogF, horizonMelt), 0.0, 1.0));

        // 9. Post-Processing Alpha ID Routing:
        //    - Shoreline foam / bright glints / shallow caustics / pond -> 0.45 (SKIP Kuwahara blur, stay razor-crisp!)
        //    - Open calm mid-sea surface -> 0.72 (gentle painterly Kuwahara gouache brushwork!)
        float keepSharp = step(0.16, totalFoam) + step(0.16, glintStrength + coreStrength) + step(0.5, uIsPond) + step(0.35, shallowMask);
        float waterAlpha = (keepSharp > 0.5) ? ${ALPHA_IDS.WATER.toFixed(2)} : ${ALPHA_IDS.SEA_KUWAHARA.toFixed(2)};
        gl_FragColor = vec4(base, waterAlpha);
      }
    `
  });
}

export { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE };
