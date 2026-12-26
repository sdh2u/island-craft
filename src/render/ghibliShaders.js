import * as THREE from 'three';
import { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE } from '../world/terrainMath.js';

// Studio Ghibli Complete 6-Stage Linear-Space Stylized Shaders (01/06 -> 06/06):
//   - EVERY shader outputs LINEAR RGB + exact Alpha Material ID for the final Post-Processing Pass
//     (zero inline ACES tonemapping — final Painter's Tone Curve + Warm Paper/Blue-Ink runs once in postProcess.js!)
//   - Alpha Channel Material ID Encoding (05/06 spec — zero extra MRT overhead!):
//       < 0.23       : Hero Wanderer parts -> Depth-Aware Warm Ink Outline + Skip Kuwahara blur
//                      (0.03 Cape, 0.06 Hat, 0.085 HatBand, 0.11 Skin, 0.13 Hair, 0.15 Pants, 0.18 Tunic, 0.21 Boots)
//       0.25 .. 0.59 : Sky/Clouds (0.35), Procedural Village/Windmill (0.38), Distant Mountains (0.42),
//                      Radial-Normal Foliage/Trees (0.48), Props (0.50), Water (0.55), Wildflowers (0.56)
//                      -> Skip Kuwahara blur & skip hero outline to preserve crisp painted detail!
//       >= 0.60      : Grass & Terrain (1.00) -> Distance-Aware Kuwahara Gouache Brushwork Pass!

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
  VILLAGE: 0.38,
  MOUNTAIN: 0.42,
  WATER: 0.45,
  FOLIAGE: 0.48,
  PROP: 0.50,
  FLOWER: 0.56,
  // Gouache meadow & terrain (>= 0.60 — enables mid-distance Kuwahara brushstroke pass)
  GRASS_TERRAIN: 1.00
};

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
    mtnFogStrength: 0.40,
    // Painterly grading accents for post-processing (warm paper lift & cool ink shadow)
    paperTint: new THREE.Color(1.03, 1.01, 0.96),
    inkShadowBias: new THREE.Color(-0.008, 0.004, 0.022),
    // 6-Layer Ghibli Cel Water 3-band linear depth ramp (shallow mint-aqua -> mid sky-emerald -> deep ultramarine-cobalt)
    waterShallow: new THREE.Color(0x68e2cf),
    waterMid: new THREE.Color(0x34b8d6),
    waterDeep: new THREE.Color(0x1b5ca4),
    pondShallow: new THREE.Color(0x7ee0d4),
    pondMid: new THREE.Color(0x4ebcd6),
    pondDeep: new THREE.Color(0x2d78ad),
    waterFoamColor: new THREE.Color(0xfcfdf8),
    waterGlintCore: new THREE.Color(0xfffdf0),
    waterGlintWarm: new THREE.Color(0xffe19c)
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
    mtnFogStrength: 0.48,
    paperTint: new THREE.Color(1.04, 1.02, 0.96),
    inkShadowBias: new THREE.Color(-0.006, 0.008, 0.024),
    waterShallow: new THREE.Color(0x7ae8d8),
    waterMid: new THREE.Color(0x49c6de),
    waterDeep: new THREE.Color(0x2770b4),
    pondShallow: new THREE.Color(0x8ce6dc),
    pondMid: new THREE.Color(0x60c8de),
    pondDeep: new THREE.Color(0x3b88b8),
    waterFoamColor: new THREE.Color(0xfffef8),
    waterGlintCore: new THREE.Color(0xfffef4),
    waterGlintWarm: new THREE.Color(0xffe4a8)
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
    mtnFogStrength: 0.46,
    paperTint: new THREE.Color(1.05, 0.99, 0.91),
    inkShadowBias: new THREE.Color(0.006, -0.002, 0.024),
    // Sunset: warm amber-mint shallows -> luminous teal-lavender mid -> calm indigo-cobalt deep + golden-peach shimmer!
    waterShallow: new THREE.Color(0x8cb8b6),
    waterMid: new THREE.Color(0x5282a8),
    waterDeep: new THREE.Color(0x2b3f74),
    pondShallow: new THREE.Color(0x98baba),
    pondMid: new THREE.Color(0x648eb0),
    pondDeep: new THREE.Color(0x3b5084),
    waterFoamColor: new THREE.Color(0xfff1dc),
    waterGlintCore: new THREE.Color(0xffe49c),
    waterGlintWarm: new THREE.Color(0xff967e)
  }
];

// Maps Hero Wanderer glTF material names to exact unique Alpha IDs (< 0.23) per 05/06 spec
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

// 05 / 06 · 赛璐璐主角三阶平涂 Shader (亮面色 + 独立偏冷暗面 + 褶皱深阴影 + 唯一 Alpha ID!)
// Full skeletal skinning support for rigged hero_traveler.glb!
export function createHeroCelMaterial(baseColor, partId, skyPreset, isSkinned = false) {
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

        // 05 / 06 · Strict 3-band Cel Flat Shading:
        //   Band 2 (Lit)        : crisp sunlit gouache color
        //   Band 1 (Cool Shadow): independent cool cerulean-shifted shadow tone (never muddy grey!)
        //   Band 0 (Deep Crease): rich deep shadow fold accent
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

        // Linear RGB + exact Hero Part Alpha ID (< 0.23 -> Depth-Aware Warm Ink Outline + skip Kuwahara!)
        gl_FragColor = vec4(col, uPartId);
      }
    `
  });
}

// 04 / 06 · 红顶村庄与风车局部坐标程序 Shader：
//   - 按物体局部坐标 (vLocalPos, vLocalNormal) 绘制层叠红陶瓦片、屋檐阴影、木梁与暖光小窗
//   - 用 fwidth() 自动消隐高频细节，远处自动融合成干净大色块，绝不闪烁!
//   - 输出 Alpha ID = 0.38 (0.25..0.59 -> 跳过 Kuwahara 模糊，保住精细建筑笔触!)
export function createProceduralVillageMaterial(baseColor, role, skyPreset, isDouble = false) {
  const roleCode =
    role === 'roof' ? 1.0 :
    role === 'wall' ? 2.0 :
    role === 'windmill_wall' ? 3.0 :
    role === 'sail' ? 4.0 :
    role === 'window' ? 5.0 : 0.0;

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

      float hash21v(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec3 n = normalize(gl_FrontFacing ? vWorldNormal : -vWorldNormal);
        vec3 ln = normalize(vLocalNormal);
        float ndl = dot(n, normalize(uSunDir));

        vec3 albedo = uBaseColor;
        float eaveShadow = 1.0;
        float emissiveWindow = 0.0;

        // --- ROLE 1: TERRACOTTA ROOF TILES (局部坐标瓦片 + fwidth() 远距自动消隐防闪烁!) ---
        if (abs(uRole - 1.0) < 0.2) {
          // Project roof tiles along slope using local Y (row height) & horizontal perimeter coordinate
          float horiz = (abs(ln.x) > abs(ln.z)) ? vLocalPos.z : vLocalPos.x;
          vec2 tileCoord = vec2(horiz * 2.45, vLocalPos.y * 3.25);
          // Automatic screen-space frequency fade via fwidth(): completely eliminates distant moiré/shimmer!
          vec2 fw = max(fwidth(tileCoord), vec2(0.0001));
          float detailVis = 1.0 - smoothstep(0.36, 0.96, max(fw.x, fw.y));

          vec2 cellId = floor(tileCoord);
          // Offset odd tile rows by half a tile for authentic Mediterranean/Ghibli barrel-tile stagger
          float stagger = mod(cellId.y, 2.0) * 0.5;
          vec2 tileUv = fract(vec2(tileCoord.x + stagger, tileCoord.y));
          float rndTile = hash21v(vec2(floor(tileCoord.x + stagger), cellId.y));

          // Crisp horizontal overlap shadow at bottom of each tile course + subtle curved scallop crease
          float rowLine = smoothstep(0.0, 0.14 + fw.y * 0.7, tileUv.y);
          float colGroove = smoothstep(0.0, 0.12 + fw.x * 0.7, min(tileUv.x, 1.0 - tileUv.x));
          float tileShade = mix(0.76, 1.06, rowLine * (0.86 + 0.14 * colGroove));
          vec3 warmVar = mix(vec3(0.92, 0.88, 0.85), vec3(1.10, 1.04, 0.95), rndTile);

          vec3 detailedRoof = albedo * warmVar * tileShade;
          albedo = mix(albedo, detailedRoof, detailVis);
        }

        // --- ROLE 2: COTTAGE / TOWER WHITE PLASTER WALLS (檐影 + 程序小窗 + 木梁 + fwidth() 消隐!) ---
        if (abs(uRole - 2.0) < 0.2) {
          float isWallSide = smoothstep(0.35, 0.75, 1.0 - abs(ln.y));
          float wallU = (abs(ln.x) > abs(ln.z)) ? vLocalPos.z : vLocalPos.x;
          float wallY = vLocalPos.y;

          // 1. Crisp soft eaves overhang drop shadow (檐影!) right under cottage/tower roofs (y ~ 3.0..3.65 & 3.8..4.45)
          float eaveLow  = smoothstep(2.95, 3.48, wallY) * (1.0 - smoothstep(3.65, 3.85, wallY));
          float eaveHigh = smoothstep(3.75, 4.30, wallY) * (1.0 - smoothstep(4.55, 4.80, wallY));
          float eaveTower = smoothstep(9.55, 10.35, wallY);
          float eaveMask = max(max(eaveLow, eaveHigh), eaveTower) * isWallSide;
          eaveShadow = mix(1.0, 0.68, eaveMask * 0.85);

          // 2. Warm stone foundation plinth near ground (y < 0.55)
          float plinth = (1.0 - smoothstep(0.42, 0.52, wallY)) * isWallSide;
          albedo = mix(albedo, vec3(0.46, 0.45, 0.41), plinth * 0.78);

          // 3. Procedural local-space cottage windows (小窗) on side/upper walls with fwidth() anti-flicker fade!
          vec2 winGrid = vec2(wallU * 0.48 + 0.5, (wallY - 1.35) * 0.55);
          vec2 fwW = max(fwidth(winGrid), vec2(0.0001));
          float winDetailVis = 1.0 - smoothstep(0.28, 0.72, max(fwW.x, fwW.y));

          // Restrict procedural windows strictly to side elevations (|ln.x| > 0.7) & valid wall heights
          float sideMask = smoothstep(0.65, 0.90, abs(ln.x)) * smoothstep(1.25, 1.45, wallY) * (1.0 - smoothstep(2.75, 3.05, wallY));
          vec2 wCell = fract(winGrid) - 0.5;
          // Frame + warm glowing glass + crisp wooden cross mullions
          float inFrame = step(abs(wCell.x), 0.16) * step(abs(wCell.y), 0.24) * sideMask;
          float inGlass = step(abs(wCell.x), 0.12) * step(abs(wCell.y), 0.19) * sideMask;
          float mullion = max(
            1.0 - smoothstep(0.014, 0.014 + fwW.x, abs(wCell.x)),
            1.0 - smoothstep(0.018, 0.018 + fwW.y, abs(wCell.y))
          ) * inGlass;

          vec3 woodCol  = vec3(0.24, 0.12, 0.05);
          vec3 glassCol = vec3(0.92, 0.74, 0.34);
          vec3 winCol = mix(woodCol, glassCol, inGlass * (1.0 - mullion));
          albedo = mix(albedo, winCol, inFrame * winDetailVis);
          emissiveWindow = inGlass * (1.0 - mullion) * winDetailVis * 0.38;
        }

        // --- ROLE 3: WINDMILL WHITE SHAFT (塔檐阴影 + 环形石基 + 塔身小圆窗 + fwidth() 消隐!) ---
        if (abs(uRole - 3.0) < 0.2) {
          float y = vLocalPos.y;
          // Crisp cap overhang eaves shadow near top of tower (y ~ 10.6..11.4) + balcony shadow (y ~ 2.1..2.8)
          float topEave = smoothstep(10.35, 11.25, y);
          float balcEave = smoothstep(2.05, 2.72, y) * (1.0 - smoothstep(2.82, 3.0, y));
          eaveShadow = mix(1.0, 0.66, max(topEave, balcEave * 0.85));

          // Ground stone ring base
          float stoneBase = 1.0 - smoothstep(0.75, 0.92, y);
          albedo = mix(albedo, vec3(0.46, 0.45, 0.42), stoneBase * 0.72);

          // Procedural arched mid-tower lookout windows around circumference with fwidth() fade
          float ang = atan(vLocalPos.x, vLocalPos.z);
          vec2 mWin = vec2(ang * 1.2732, (y - 5.2) * 0.38);
          vec2 fwM = max(fwidth(mWin), vec2(0.0001));
          float mVis = 1.0 - smoothstep(0.25, 0.68, max(fwM.x, fwM.y));
          vec2 mc = fract(mWin) - 0.5;
          float hBand = smoothstep(4.9, 5.1, y) * (1.0 - smoothstep(8.2, 8.5, y));
          float mFrame = step(abs(mc.x), 0.11) * step(abs(mc.y), 0.18) * hBand;
          float mGlass = step(abs(mc.x), 0.08) * step(abs(mc.y), 0.13) * hBand;
          albedo = mix(albedo, mix(vec3(0.22, 0.11, 0.05), vec3(0.90, 0.72, 0.32), mGlass), mFrame * mVis);
          emissiveWindow = mGlass * mVis * 0.32;
        }

        // --- ROLE 4: WINDMILL LINEN SAIL LATTICE (局部格栅风帆 + fwidth() 远距消隐!) ---
        if (abs(uRole - 4.0) < 0.2) {
          vec2 grid = vLocalPos.xy * 1.55;
          vec2 fwS = max(fwidth(grid), vec2(0.0001));
          float sVis = 1.0 - smoothstep(0.32, 0.85, max(fwS.x, fwS.y));
          vec2 gf = abs(fract(grid) - 0.5);
          float bar = max(
            1.0 - smoothstep(0.04, 0.04 + fwS.x, 0.5 - gf.x),
            1.0 - smoothstep(0.04, 0.04 + fwS.y, 0.5 - gf.y)
          );
          albedo = mix(albedo, vec3(0.36, 0.22, 0.11), bar * sVis * 0.65);
        }

        // --- ROLE 5: EXPLICIT WARM WINDOW GLASS ---
        if (abs(uRole - 5.0) < 0.2) {
          emissiveWindow = 0.42;
        }

        // Clean 3-band Ghibli architectural cel shading with cool shadow tones
        float bandMid = smoothstep(-0.08, 0.02, ndl);
        float bandLit = smoothstep(0.45, 0.55, ndl);

        vec3 colShadow = albedo * mix(vec3(0.50, 0.62, 0.76), uShadowTint * 0.80, 0.50);
        vec3 colMid    = albedo * vec3(0.94, 0.96, 0.95);
        vec3 colLit    = albedo * vec3(1.08, 1.06, 0.99);

        vec3 col = mix(colShadow, colMid, bandMid);
        col = mix(col, colLit, bandLit);
        col *= eaveShadow * mix(vec3(1.0), uSunTint, 0.24);
        col += vec3(0.95, 0.74, 0.34) * emissiveWindow;

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        // Linear RGB + Alpha ID = 0.38 (Village/Windmill -> skip Kuwahara blur, preserve sharp tiles & eaves!)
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

// 04 / 06 · 球团树冠与外层叶卡 Shader：
//   - 强制保留 Blender 导出的叶团球心法线（绝不在背面翻转 vWorldNormal），形成干净动画明暗团块
//   - 输出 Linear RGB + Alpha ID = 0.48 (跳过 Kuwahara 模糊，保持云团剪影锐利!)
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

        // Linear RGB + Alpha ID = 0.48 (Foliage -> skip Kuwahara blur!)
        gl_FragColor = vec4(col, uAlphaId);
      }
    `
  });
}

// Upgrades EVERY imported glTF mesh into our unified Linear-RGB + Alpha-ID Ghibli shader suite:
//   - Hero Wanderer parts -> 3-band Cel Shader with unique part Alpha IDs (< 0.23)
//   - Village & Windmill  -> Procedural local-space Tile/Eave/Window Shader with fwidth() fade (Alpha 0.38)
//   - Broadleaf/Pine/Bush -> Radial-Normal Foliage Cel Shader (Alpha 0.48)
//   - Natural coastal props -> 3-band Prop Cel Shader (Alpha 0.50)
// Every generated material is pushed into `trackedMaterialsOut` for instant live T-key mood updates!
export function upgradeToGhibliToon(
  root,
  leafCardTex = null,
  foliageMaterialsOut = null,
  skyPreset = SKY_PRESETS[0],
  options = {}
) {
  const { isHero = false, isVillage = false, trackedMaterialsOut = null } = options;

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const isSkinned = Boolean(obj.isSkinnedMesh);
    const oldMats = Array.isArray(obj.material) ? obj.material : [obj.material];

    const newMats = oldMats.map((m) => {
      if (!m) return m;
      const mName = m.name || '';
      const baseCol = m.color ? m.color.clone() : new THREE.Color(0xffffff);

      let outMat = null;

      if (isHero) {
        const partId = getHeroPartAlphaId(mName);
        outMat = createHeroCelMaterial(baseCol, partId, skyPreset, isSkinned);
      } else if (leafCardTex && (mName.includes('FoliageLeafCard') || mName.includes('FoliageCore') || mName.includes('PineGreen'))) {
        const isCard = mName.includes('FoliageLeafCard');
        outMat = createFoliageCelMaterial(baseCol, leafCardTex, isCard, skyPreset);
        if (foliageMaterialsOut) foliageMaterialsOut.push(outMat);
      } else if (isVillage || mName.includes('Terracotta') || mName.includes('Plaster') || mName.includes('Windmill')) {
        const isDouble = mName.includes('Sail');
        let role = 'other';
        if (mName.includes('Terracotta')) role = 'roof';
        else if (mName.includes('WindmillWhite')) role = 'windmill_wall';
        else if (mName.includes('WhitePlaster')) role = 'wall';
        else if (mName.includes('WindmillSail')) role = 'sail';
        else if (mName.includes('WarmWindow')) role = 'window';
        outMat = createProceduralVillageMaterial(baseCol, role, skyPreset, isDouble);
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

// 03 / 06 · Offline-baked 4-hard-band Cumulonimbus Cubemap Skybox + 4K 360-deg Raymarched Mountain Panorama Strip!
// Outputs Linear RGB + Alpha ID (0.35 Sky/Clouds, 0.42 Distant Mountains — both skip Kuwahara & hero outlines!).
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

      // Crisp thin elongated high-altitude anime cirrus streaks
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
        float outAlphaId = ${ALPHA_IDS.SKY.toFixed(2)};

        // 2a. Delicate thin high-altitude cirrus wisps drifting smoothly left-to-right (seamless 3D projection, ZERO atan seam!)
        if (d.y > 0.22) {
          vec2 domeP = d.xz / (d.y + 0.38);
          vec2 cUv = vec2(domeP.x * 1.15 - uTime * 0.024, domeP.y * 1.15 + uTime * 0.004);
          float cVal = cirrusStreaks(cUv);
          float altFade = smoothstep(0.22, 0.34, d.y) * (1.0 - smoothstep(0.54, 0.78, d.y));
          float streakMask = smoothstep(0.765, 0.790, cVal) * altFade;
          if (streakMask > 0.001) {
            col = mix(col, uBand3, streakMask * 0.55);
          }
        }

        // 2b. Offline-baked 4-hard-band Cumulonimbus Cubemap drifting calmly left-to-right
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

        // 3. Pre-baked 4K 360-deg Ridged-Noise Raymarched Distant Mountain Panorama Strip!
        //    Stores (Lit / Dark / Faceted Normal+Light / Fog) -> real-time relit on T-key with ZERO re-bake!
        if (uHasPano > 0.5) {
          float elev = asin(clamp(d.y, -1.0, 1.0));
          if (elev >= uPanoElevMin && elev <= uPanoElevMax) {
            float az = atan(d.x, -d.z);
            float u = fract(az / 6.28318530718);
            float v = (elev - uPanoElevMin) / (uPanoElevMax - uPanoElevMin);
            vec2 pUv = vec2(u, v);

            vec4 pLit = texture2D(uPanoLit, pUv);
            float mtnAlpha = smoothstep(0.28, 0.72, pLit.a);
            if (mtnAlpha > 0.001) {
              vec4 pDark  = texture2D(uPanoDark, pUv);
              vec4 pLight = texture2D(uPanoLight, pUv);

              vec3 litCol  = srgbToLin(pLit.rgb)  * uMtnSunTint;
              vec3 darkCol = srgbToLin(pDark.rgb) * uMtnShadowTint;
              vec3 mNorm   = normalize(pLight.rgb * 2.0 - 1.0);
              float baseLit = pLight.a;
              float fogAmt  = pDark.a;

              float ndl = dot(mNorm, normalize(uSunDir));
              float relit = ndl * 0.96 + (baseLit - 0.44) * 0.30;

              float midBand = smoothstep(-0.06, 0.01, relit);
              float litBand = smoothstep(0.18, 0.26, relit);
              float rimBand = smoothstep(0.56, 0.68, relit);

              vec3 midCol = mix(darkCol, litCol, 0.50);
              vec3 mtnCol = mix(darkCol, midCol, midBand);
              mtnCol = mix(mtnCol, litCol, litBand);
              mtnCol += uMtnRimTint * rimBand * 0.14;

              float baseTroughMist = smoothstep(0.54, 0.64, fogAmt) * (1.0 - smoothstep(0.04, 0.125, elev)) * 0.42;
              float fogMix = clamp(fogAmt * uMtnFogStrength + baseTroughMist, 0.0, 0.66);
              mtnCol = mix(mtnCol, uMtnFogColor, fogMix);

              col = mix(col, mtnCol, mtnAlpha);
              if (mtnAlpha > 0.5) outAlphaId = ${ALPHA_IDS.MOUNTAIN.toFixed(2)};
            }
          }
        }

        // Linear RGB + Alpha ID (0.35 Sky / 0.42 Mountains -> skip Kuwahara blur!)
        gl_FragColor = vec4(col, outAlphaId);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(560, 40, 24), mat);
  mesh.name = 'GhibliCubemapSkyDome';
  return mesh;
}

// 01 / 06 · Painterly multi-scale 512px brushstroke terrain shader (matches 4-ring grass lookup 1:1!).
// Outputs Linear RGB + Alpha ID = 1.00 (>= 0.60 -> enables mid-distance Kuwahara gouache brushwork!).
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

        vec3 col = groundBrush;

        // Sweeping deeper green & pastel sage rolling hills above valley floor
        vec3 hillGreen = vec3(0.18, 0.44, 0.22) * mix(0.88, 1.14, brushLuma * 2.2);
        col = mix(col, hillGreen, smoothstep(17.5, 31.0, h));

        // Crisp anime slate-blue alpine mountain rock on steep upper peak slopes
        vec3 alpineRock = vec3(0.24, 0.34, 0.44) * mix(0.92, 1.10, brushLuma * 2.0);
        float rockMask = smoothstep(32.0, 46.0, h) * smoothstep(0.96, 0.72, n.y);
        col = mix(col, alpineRock, clamp(rockMask + smoothstep(38.0, 52.0, h) * 0.72, 0.0, 1.0));

        // Hard painterly snow cap silhouette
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

        // Clean 3-band directional Ghibli cel lighting
        float ndl = dot(n, normalize(uSunDir));
        float celMid = smoothstep(0.18, 0.28, ndl);
        float celHi  = smoothstep(0.68, 0.78, ndl);

        vec3 shadeFactor = mix(uShadowTint * 0.88, vec3(0.98, 1.00, 0.97), celMid);
        shadeFactor = mix(shadeFactor, vec3(1.06, 1.05, 0.99), celHi);
        col *= shadeFactor * mix(vec3(1.0), uSunTint, 0.22);

        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        // Linear RGB + Alpha ID = 1.00 (>= 0.60 -> mid-distance Kuwahara gouache pass!)
        gl_FragColor = vec4(col, ${ALPHA_IDS.GRASS_TERRAIN.toFixed(2)});
      }
    `
  });
}

// Complete 6-Layer Studio Ghibli Anime Water Shader (Zero photo textures / Zero PBR EnvMap / Zero gritty ripples!):
//   Layer 1 · Hand-painted gouache/cel color blocks only.
//   Layer 2 · 3-Band Depth-based Color Ramp (Shallow mint-aqua -> Mid Ghibli sky-emerald -> Deep ultramarine-cobalt)
//             computed from exact terrain heightfield depth (waterLevel - terrainHeight), synced to sky mood!
//   Layer 3 · Stylized Shoreline & Obstacle Foam: counter-scrolling dual low-frequency 2D Simplex noise hard-cut
//             via smoothstep around shorelines, coastal rocks, wooden pier pilings & sailboat hull + 2-3 periodic
//             inward-pushing hand-drawn thin ripple rings with noise-varied stroke thickness!
//   Layer 4 · Cel Specular & Ripples: ultra-gentle low-frequency broad vertex swell + dual scrolling normal ripples
//             + hard-cut flat-elliptical hand-painted glints + backlit/sunset warm-gold & peach-pink shimmer ribbon
//             + fwidth() automatic high-frequency horizon fade (zero distant flicker!).
//   Layer 5 · Procedural Shallow Voronoi Caustics (warm-white/pale-gold net fading with water depth) + 3-tier
//             Quantized Fresnel mixing sky gradient & drifting 4-band anime cloud silhouettes (zero planar mirror!).
//   Layer 6 · Alpha Channel ID = 0.45 (skips Kuwahara blur & hero ink outline; inherits Painter Tone Curve + warm paper!).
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
      varying float vSwell;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Layer 4 · Ultra-gentle low-frequency broad swell ONLY (zero sharp or choppy waves!)
        float sw1 = sin(wp.x * 0.028 + wp.z * 0.016 + uTime * 0.62);
        float sw2 = cos(wp.z * 0.024 - wp.x * 0.014 + uTime * 0.48);
        float swell = sw1 * 0.55 + sw2 * 0.45;
        float amp = mix(0.065, 0.010, uIsPond);
        wp.y += swell * amp;
        vSwell = swell;
        vWorldPos = wp.xyz;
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
      varying float vSwell;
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

      // Smooth C2 quintic value noise (clean broad painterly waves, zero gritty grain)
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

      // True 2D Simplex Noise (-1..+1) for smooth, round hand-painted anime shoreline foam & wave lines!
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

      // Bilinear terrain height lookup for exact physical water depth (waterLevel - terrainHeight)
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

      // Procedural animated Voronoi cell-edge caustics web (F2 - F1 crisp glowing filaments!)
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

      // Dual-layer low-frequency scrolling wave field for calm normal perturbation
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

        // 1. Dual-layer low-frequency scrolling noise -> calm perturbed surface normal
        float hC = dualRippleHeight(vWorldPos.xz, uTime);
        float eps = 0.28;
        float hX = dualRippleHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
        float hZ = dualRippleHeight(vWorldPos.xz + vec2(0.0, eps), uTime);
        float slopeAmp = mix(0.42, 0.28, uIsPond);
        vec3 n = normalize(vec3((hC - hX) * slopeAmp, 1.0, (hC - hZ) * slopeAmp));
        float ndv = clamp(dot(n, vDir), 0.0, 1.0);

        // 2. LAYER 2 · 3-Band Depth-Based Color Ramp (Shallow mint-aqua -> Mid sky-emerald -> Deep ultramarine-cobalt!)
        float waterDepth = 4.5;
        if (uHasTerrainData > 0.5) {
          float bedY = sampleBedHeight(vWorldPos.xz);
          waterDepth = max(0.0, vWorldPos.y - bedY);
        } else {
          waterDepth = (uIsPond > 0.5) ? 0.9 : mix(0.4, 5.5, clamp(smoothstep(76.0, 210.0, length(vWorldPos.xz)), 0.0, 1.0));
        }

        // Exact 3 clear yet gracefully blended linear Ghibli depth color steps
        float midCut  = mix(1.05, 0.52, uIsPond);
        float deepCut = mix(2.85, 1.15, uIsPond);
        float bandMid  = smoothstep(midCut * 0.55, midCut * 1.25, waterDepth);
        float bandDeep = smoothstep(deepCut * 0.72, deepCut * 1.38, waterDepth);

        vec3 base = mix(uShallowColor, uMidColor, bandMid);
        base = mix(base, uDeepColor, bandDeep);

        // Subtle warm seabed sand / earth see-through tint in shallow water when looking steeper down
        float maxShallow = mix(3.2, 1.55, uIsPond);
        vec3 bedTint = mix(vec3(0.76, 0.68, 0.42), vec3(0.42, 0.64, 0.52), uIsPond);
        float seeThrough = (1.0 - smoothstep(0.04, maxShallow * 0.68, waterDepth)) * smoothstep(0.16, 0.76, ndv);
        base = mix(base, mix(base, bedTint, 0.44), seeThrough);

        // Subtle hand-painted cel ripple patch modulation
        float celPatch = smoothstep(0.56, 0.60, hC + vSwell * 0.06);
        base = mix(base, base * vec3(1.07, 1.08, 1.04) + vec3(0.010, 0.018, 0.020), celPatch * 0.38);

        // 3. LAYER 5a · Shallow-Water Procedural Voronoi Caustics Web (暖白/淡金焦散网纹，透明度随水深衰减!)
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
            float depthOpacity = shallowMask * mix(0.30, 0.76, smoothstep(0.12, 0.72, ndv)) * caustVis;
            base = mix(base, base + causticCol * 0.62, causticNet * depthOpacity);
          }
        }

        // 4. LAYER 5b · Quantized Fresnel Sky & Drifting Cloud Silhouette Reflection (阶梯化菲涅耳，零平面镜反射!)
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
            skyRefl = mix(skyRefl, cSilhouette, cMask * 0.78);
          }
        }

        // Strict 3-tier Quantized Cel Fresnel (0.0 top-down see-through -> 0.24 mid -> 0.58 bright grazing reflection!)
        // Keeps the 3-band turquoise-to-cobalt water depth colors rich while brightening grazing reflections cleanly!
        float fresnelRaw = pow(1.0 - ndv, 3.0);
        float fStep1 = smoothstep(0.16, 0.21, fresnelRaw);
        float fStep2 = smoothstep(0.46, 0.52, fresnelRaw);
        float quantFresnel = fStep1 * 0.24 + fStep2 * 0.34;
        vec3 grazingSky = skyRefl * (1.0 + fStep2 * 0.08);
        base = mix(base, grazingSky, quantFresnel);

        // 5. LAYER 3 · Stylized Shoreline & Obstacle Foam + 2-3 Periodic Inward Hand-Drawn Wave Lines!
        //    Combines shoreline depth AND submerged pier pilings / coastal rocks / sailboat hull proximity!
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

        float totalFoam = 0.0;
        float foamZoneMax = mix(2.15, 0.85, uIsPond);
        if (foamDepth < foamZoneMax) {
          // Two counter-scrolling low-frequency 2D Simplex noise layers (反向缓慢移动!)
          float fScale = mix(0.34, 0.62, uIsPond);
          vec2 fUvA = vWorldPos.xz * fScale + vec2(uTime * 0.15, uTime * 0.11);
          vec2 fUvB = vWorldPos.xz * (fScale * 0.84) + vec2(-uTime * 0.13, -uTime * 0.10) + vec2(5.2, -3.7);
          float snA = snoise2D(fUvA);
          float snB = snoise2D(fUvB);
          float foamNoise = snA * 0.56 + snB * 0.44; // -1..+1 smooth organic round lobes

          float fwFoam = max(fwidth(foamDepth), 0.008);
          float foamVis = 1.0 - smoothstep(0.32, 0.90, max(fwidth(fUvA.x), fwidth(fUvA.y)));

          // 3a. Crisp hand-painted round shoreline & obstacle foam collar (hard smoothstep edge — NEVER fuzzy!)
          float foamThreshold = mix(0.34, 0.16, uIsPond);
          float edgeAA = clamp(fwFoam * 1.15, 0.012, 0.055);
          float foamBody = 1.0 - smoothstep(
            foamThreshold - edgeAA,
            foamThreshold + edgeAA,
            foamDepth + foamNoise * mix(0.18, 0.09, uIsPond)
          );

          // 3b. 2-3 periodic thin hand-drawn surf ripple lines gently pushing INWARD toward the shore!
          float surfFreq = mix(1.95, 3.60, uIsPond);
          float wavePhase = foamDepth * surfFreq + uTime * mix(0.78, 0.52, uIsPond) + foamNoise * 0.52;
          float fwWave = max(fwidth(wavePhase), 0.015);
          float waveCycle = fract(wavePhase);
          // Hand-drawn variable stroke thickness modulated softly by Simplex noise!
          float strokeHalfW = (0.068 + 0.042 * (snA * 0.5 + 0.5)) * mix(1.0, 0.72, uIsPond);
          float waveAA = clamp(fwWave * 1.1, 0.014, 0.09);
          float distToLine = abs(waveCycle - 0.5);
          float thinWaveLine = 1.0 - smoothstep(strokeHalfW - waveAA, strokeHalfW + waveAA, distToLine);
          // Confine strictly to 2-3 neat lines in the shallow surf apron & taper cleanly before deep sea!
          float surfEnvelope =
            smoothstep(foamThreshold * 0.65, foamThreshold * 1.35, foamDepth) *
            (1.0 - smoothstep(foamZoneMax * 0.58, foamZoneMax * 0.96, foamDepth));
          // Slight noise breakup along lines so ripples look hand-inked instead of mechanical rings
          float lineBreakup = smoothstep(-0.35, 0.05, snB + 0.35);
          float rippleLines = thinWaveLine * surfEnvelope * lineBreakup * foamVis * mix(0.86, 0.52, uIsPond);

          totalFoam = clamp(max(foamBody * mix(0.92, 0.62, uIsPond), rippleLines), 0.0, 0.95);
          base = mix(base, uFoamColor, totalFoam);
        }

        // 6. LAYER 4 · Hand-painted Flat-Elliptical Cel Specular Glints (片状、扁椭圆反光斑 + 逆光暖金橘粉碎光带 + fwidth 消隐!)
        //    Cleanly masked off the shoreline foam collar & ultra-shallow wet sand edge!
        float openWaterMask = smoothstep(0.24, 0.68, waterDepth) * (1.0 - totalFoam * 0.92);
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
        float sunsetFac = 1.0 - smoothstep(0.24, 0.56, sunDir.y);

        float sunRoad = pow(backlit, mix(11.0, 5.5, sunsetFac)) * smoothstep(0.01, 0.24, 1.0 - vDir.y);
        float glintEnv = clamp(pow(specAlign, mix(18.0, 9.0, sunsetFac)) * 1.45 + sunRoad * 0.95, 0.0, 1.0);

        // Hard cel-cut flat elliptical hand-painted sparkles (ZERO continuous Phong glow!)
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

        base = mix(base, outerGlintCol, clamp(outerDab * detailVis * 0.68 + dashCut * dashVis * 0.78, 0.0, 0.88) * openWaterMask);
        base = mix(base, coreGlintCol, clamp(coreDab * detailVis * 0.92, 0.0, 0.96) * openWaterMask);

        float steadyHorizonBand = sunRoad * (1.0 - detailVis) * (0.34 + 0.24 * sunsetFac) * openWaterMask;
        base = mix(base, mix(outerGlintCol, coreGlintCol, 0.42), clamp(steadyHorizonBand, 0.0, 0.56));

        // 7. Clean atmospheric distance perspective fog matching sky & distant mountain strip
        float fogF = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        base = mix(base, uFogColor, clamp(fogF, 0.0, 1.0));

        // LAYER 6 · Linear RGB + Independent Alpha ID = 0.45 (skips Kuwahara blur & hero ink, keeps warm paper + painter tone!)
        gl_FragColor = vec4(base, ${ALPHA_IDS.WATER.toFixed(2)});
      }
    `
  });
}

export { POND_LEVEL, SEA_LEVEL, WORLD_HALF_SIZE };
