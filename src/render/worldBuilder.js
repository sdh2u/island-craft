import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  sampleTerrain,
  getTerrainHeight,
  WORLD_HALF_SIZE,
  SEA_LEVEL,
  POND_LEVEL,
  POND_CENTER
} from '../world/terrainMath.js';
import {
  createSeamlessBrushTexture,
  createPainterlyLeafCardTexture,
  createTerrainDataTexture
} from './brushTexture.js';
import {
  SKY_PRESETS,
  upgradeToGhibliToon,
  createPainterlyTerrainMaterial,
  createAnimeWaterMaterial
} from './ghibliShaders.js';

// Loads all 12 Blender-authored GLBs (grounded hero, procedural-shader village & spinning windmill,
// radial-normal broadleaf/pine/bush foliage, coastal palms/pier/sailboat/rocks),
// loads the 6-face offline-baked 4-band cumulonimbus Cubemap, generates the 512px seamless
// brushstroke texture + 512px terrain height/mask texture, and mounts the full Ghibli world!

export const MODEL_FILES = [
  'hero_traveler.glb',
  'cottage_a.glb',
  'cottage_b.glb',
  'bell_tower.glb',
  'windmill.glb',
  'tree_broadleaf.glb',
  'tree_pine.glb',
  'tree_palm.glb',
  'bush.glb',
  'rock.glb',
  'pier.glb',
  'sailboat.glb'
];

export const CUBEMAP_FACES = [
  'cubemap_px.png',
  'cubemap_nx.png',
  'cubemap_py.png',
  'cubemap_ny.png',
  'cubemap_pz.png',
  'cubemap_nz.png'
];

const VILLAGE_FILES = new Set(['cottage_a.glb', 'cottage_b.glb', 'bell_tower.glb', 'windmill.glb']);

export function buildSmoothTerrainMesh(brushTex, terrainDataObj, skyPreset = SKY_PRESETS[0]) {
  const segs = 220;
  const size = WORLD_HALF_SIZE * 2;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const zThree = pos.getZ(i);
    pos.setY(i, sampleTerrain(x, zThree).height);
  }
  geo.computeVertexNormals();

  const mat = createPainterlyTerrainMaterial(brushTex, terrainDataObj, skyPreset);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'GhibliPainterlyTerrain';
  mesh.receiveShadow = true;
  return { mesh, mat };
}

export function loadCloudCubemap() {
  return new Promise((resolve, reject) => {
    const loader = new THREE.CubeTextureLoader();
    loader.setPath('./assets/sky/');
    loader.load(
      CUBEMAP_FACES,
      (cubeTex) => {
        cubeTex.colorSpace = THREE.SRGBColorSpace;
        cubeTex.minFilter = THREE.LinearFilter;
        cubeTex.magFilter = THREE.LinearFilter;
        cubeTex.generateMipmaps = false;
        cubeTex.needsUpdate = true;
        resolve(cubeTex);
      },
      undefined,
      (err) => reject(new Error(`Failed to load 4-band cumulonimbus cubemap: ${err?.message || err}`))
    );
  });
}

export async function loadGhibliWorld(scene, skyPreset = SKY_PRESETS[0]) {
  const gltfLoader = new GLTFLoader();
  const loaded = {};

  // Generate procedural zero-photo textures on Canvas (512px seamless brush, 256px leaf cluster mask, 512px terrain data)
  const brushTex = createSeamlessBrushTexture(512);
  const leafCardTex = createPainterlyLeafCardTexture(256);
  const terrainDataObj = createTerrainDataTexture(512);
  const foliageMaterials = [];
  const trackedMaterials = [];

  const [cloudCubeTex] = await Promise.all([
    loadCloudCubemap(),
    ...MODEL_FILES.map((file) =>
      new Promise((resolve, reject) => {
        gltfLoader.load(
          `./assets/models/${file}`,
          (gltf) => {
            upgradeToGhibliToon(gltf.scene, leafCardTex, foliageMaterials, skyPreset, {
              isHero: file === 'hero_traveler.glb',
              isVillage: VILLAGE_FILES.has(file),
              trackedMaterialsOut: trackedMaterials
            });
            loaded[file] = gltf;
            resolve();
          },
          undefined,
          (err) => reject(new Error(`Failed to load ./assets/models/${file}: ${err?.message || err}`))
        );
      })
    )
  ]);

  // Smooth Quintic FBM + Gaussian slope terrain with multi-scale 512px brushstroke shader
  const { mesh: terrainMesh, mat: terrainMat } = buildSmoothTerrainMesh(brushTex, terrainDataObj, skyPreset);
  scene.add(terrainMesh);

  // Opaque anime turquoise ocean & calm mirror freshwater pond (clean Alpha ID = 0.55)
  const oceanMat = createAnimeWaterMaterial(false, skyPreset);
  const oceanGeo = new THREE.PlaneGeometry(1400, 1400, 64, 64);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = SEA_LEVEL;
  scene.add(ocean);

  const pondMat = createAnimeWaterMaterial(true, skyPreset);
  const pondGeo = new THREE.CircleGeometry(1, 36);
  pondGeo.rotateX(-Math.PI / 2);
  const pond = new THREE.Mesh(pondGeo, pondMat);
  pond.position.set(POND_CENTER.x, POND_LEVEL - 0.58, -POND_CENTER.yB);
  pond.scale.set(POND_CENTER.rx * 0.96, 1, POND_CENTER.ry * 0.94);
  scene.add(pond);

  const solidColliders = []; // [{ x, z, r }] in Three.js coordinates

  function placeModel(key, x, yB, scale = 1.0, rotY = 0.0, collideRadius = 0, yOverride = null) {
    const zThree = -yB;
    const obj = loaded[key].scene.clone(true);
    const y = yOverride !== null ? yOverride : getTerrainHeight(x, zThree);
    obj.position.set(x, y, zThree);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    scene.add(obj);
    if (collideRadius > 0) solidColliders.push({ x, z: zThree, r: collideRadius * scale });
    return obj;
  }

  // 04 / 06 · Red-Roof Studio Ghibli Village Cluster & Bell Tower (local-space procedural tiles, eaves & fwidth() fade!)
  placeModel('cottage_a.glb', -22.0, 22.0, 1.0, 0.25, 3.4);
  placeModel('cottage_b.glb', -30.5, 25.5, 1.05, -0.15, 4.0);
  placeModel('cottage_a.glb', -39.0, 20.5, 0.92, 0.55, 3.2);
  placeModel('cottage_a.glb', -14.5, 28.0, 0.95, -0.45, 3.2);
  placeModel('cottage_b.glb', -46.0, 29.0, 0.90, 0.18, 3.6);
  placeModel('bell_tower.glb', -25.5, 29.5, 1.0, 0.12, 2.4);

  // Eastern scenic cottages nestled near the hilltop path
  placeModel('cottage_a.glb', 18.0, 20.0, 0.94, -0.35, 3.2);
  placeModel('cottage_b.glb', 25.5, 15.0, 0.78, 0.40, 3.0);

  // Iconic spinning white Ghibli windmill on the sunlit right midground knoll
  const windmill = placeModel('windmill.glb', 36.0, 16.0, 1.0, 0.22, 3.6);
  let windmillBlades = null;
  windmill.traverse((c) => {
    if (c.name && c.name.includes('WindmillBlades')) windmillBlades = c;
  });

  // Broadleaf cloud-canopy groves (with forced cluster-center outward radial normals!) framing the valley
  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const broadSpots = [
    [-52, 8, 1.35], [-45, -2, 1.15], [-38, -12, 1.05], [-56, 26, 1.4],
    [-34, 10, 0.95], [-18, 4, 0.88], [-62, -14, 1.3], [-44, -28, 1.12],
    [54, 4, 1.25], [48, -10, 1.15], [60, -18, 1.3], [36, -24, 1.0],
    [68, 22, 1.35], [12, 34, 1.05], [-4, 38, 1.15]
  ];
  for (const [bx, by, bs] of broadSpots) {
    placeModel('tree_broadleaf.glb', bx, by, bs, rand() * Math.PI * 2, 0.75);
  }

  // Lush roadside & meadow hedgerow bushes (radial-normal foliage clusters)
  const bushSpots = [
    [-16, -24, 1.3], [-11, -28, 1.0], [14, -26, 1.25], [26, -18, 1.15],
    [-24, -12, 1.2], [4, -12, 0.95], [-36, 16, 1.1], [46, 8, 1.2],
    [32, 6, 1.0], [-20, 12, 1.05], [52, -24, 1.35], [-30, -34, 1.1]
  ];
  for (const [bx, by, bs] of bushSpots) {
    placeModel('bush.glb', bx, by, bs, rand() * Math.PI * 2);
  }

  // Airy, organically clustered spruce/pine groves framing the valley wings (NO dense picket-fence wall!)
  const pineGroves = [
    { cx: -78, cy: 52, rx: 18, ry: 9, count: 16 },
    { cx: -46, cy: 54, rx: 14, ry: 8, count: 12 },
    { cx: -26, cy: 57, rx: 8,  ry: 5, count: 5 },
    { cx: 34,  cy: 55, rx: 10, ry: 6, count: 6 },
    { cx: 60,  cy: 53, rx: 16, ry: 8, count: 14 },
    { cx: 88,  cy: 50, rx: 16, ry: 9, count: 13 },
    { cx: -64, cy: 36, rx: 8,  ry: 5, count: 4 },
    { cx: 68,  cy: 34, rx: 8,  ry: 5, count: 4 }
  ];
  const placedPines = [];
  for (const grove of pineGroves) {
    let placed = 0;
    for (let attempt = 0; attempt < grove.count * 5 && placed < grove.count; attempt++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * (0.45 + rand() * 0.55);
      const px = grove.cx + Math.cos(ang) * grove.rx * rad;
      const py = grove.cy + Math.sin(ang) * grove.ry * rad;
      const ph = getTerrainHeight(px, -py);
      if (ph <= 6.8 || ph >= 22.0) continue;
      if (placedPines.some(([ox, oy]) => Math.hypot(px - ox, py - oy) < 4.4)) continue;
      placedPines.push([px, py]);
      const sc = 0.78 + rand() * 0.54;
      const pine = placeModel('tree_pine.glb', px, py, sc, rand() * Math.PI * 2, 0.45);
      pine.rotation.x = (rand() - 0.5) * 0.07;
      pine.rotation.z = (rand() - 0.5) * 0.07;
      placed++;
    }
  }

  // Coastal palms, wooden pier, sailboat & rocks along southern golden cove
  const palmSpots = [
    [-18, -82, 1.05], [-26, -86, 1.2], [16, -84, 1.1],
    [26, -80, 0.95], [58, -122, 0.95], [-68, -118, 1.0]
  ];
  for (const [px, py, ps] of palmSpots) {
    placeModel('tree_palm.glb', px, py, ps, rand() * Math.PI * 2, 0.5);
  }
  placeModel('pier.glb', 6.0, -96.5, 1.0, 0.05, 0, SEA_LEVEL + 0.15);
  const sailboat = placeModel('sailboat.glb', 18.0, -112.0, 1.0, 0.85, 0, SEA_LEVEL - 0.12);

  for (const [rx, ry, rs] of [[-34, -84, 1.4], [32, -88, 1.6], [-12, -14, 0.75], [30, -15, 0.85]]) {
    placeModel('rock.glb', rx, ry, rs, rand() * Math.PI * 2, 0.9);
  }

  // Rigged Hero Straw-Hat Wanderer (faces -Z / North at rotation.y = 0; real-time Verlet cape attaches separately!)
  const heroGltf = loaded['hero_traveler.glb'];
  const heroRoot = heroGltf.scene;
  scene.add(heroRoot);

  const heroMixer = new THREE.AnimationMixer(heroRoot);
  const heroActions = {};
  for (const clip of heroGltf.animations) {
    heroActions[clip.name] = heroMixer.clipAction(clip);
  }
  const activeName = heroActions.Run ? 'Run' : Object.keys(heroActions)[0];
  if (activeName) {
    heroActions[activeName].play();
  }

  return {
    cloudCubeTex,
    brushTex,
    terrainDataObj,
    terrainMesh,
    terrainMat,
    foliageMaterials,
    trackedMaterials,
    oceanMat,
    pondMat,
    windmillBlades,
    sailboat,
    heroRoot,
    heroMixer,
    heroActions,
    solidColliders
  };
}
