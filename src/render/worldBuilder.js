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
  ALPHA_IDS,
  upgradeToGhibliToon,
  createProceduralVillageMaterial,
  createPropCelMaterial,
  createPainterlyTerrainMaterial,
  createAnimeWaterMaterial
} from './ghibliShaders.js';

// Loads all 8 pure-nature/coastal Blender GLBs, generates procedural zero-photo textures,
// builds the Gerstner summer ocean + inland mirror pond, adds the pure-code red-roofed coastal
// lighthouse on the green sea islet (Alpha ID = 0.38 -> razor-sharp silhouette, skips Kuwahara!),
// and mounts the sunlit valley groves & coastal cove landmarks.

export const MODEL_FILES = [
  'hero_traveler.glb',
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

export function buildSmoothTerrainMesh(brushTex, terrainDataObj, skyPreset = SKY_PRESETS[1]) {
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

// Pure-code procedural Studio Ghibli Red-Roof Coastal Lighthouse for the distant green sea islet!
// Uses fwidth()-antialiased procedural stripe/windows & Alpha ID = 0.38 so its distant silhouette skips Kuwahara blur!
export function createCoastalLighthouse(skyPreset, trackedMaterialsOut = null) {
  const group = new THREE.Group();
  group.name = 'GhibliCoastalLighthouse';

  const matWall = createProceduralVillageMaterial(new THREE.Color(0xf7f4ec), 'lighthouse_wall', skyPreset);
  const matRoof = createProceduralVillageMaterial(new THREE.Color(0xde4e38), 'roof', skyPreset);
  const matLantern = createProceduralVillageMaterial(new THREE.Color(0xffe7a2), 'lantern', skyPreset);
  const matTrim = createPropCelMaterial(new THREE.Color(0x4c4846), ALPHA_IDS.VILLAGE, skyPreset);

  if (trackedMaterialsOut) {
    trackedMaterialsOut.push(matWall, matRoof, matLantern, matTrim);
  }

  // Tapered white stucco lighthouse tower with procedural red maritime stripe (y = 0..8.6m)
  const towerGeo = new THREE.CylinderGeometry(1.18, 1.82, 8.6, 16);
  towerGeo.translate(0, 4.3, 0);
  const tower = new THREE.Mesh(towerGeo, matWall);
  group.add(tower);

  // Gallery deck + dark iron railing ring
  const galleryGeo = new THREE.CylinderGeometry(1.76, 1.54, 0.42, 16);
  galleryGeo.translate(0, 8.78, 0);
  group.add(new THREE.Mesh(galleryGeo, matTrim));

  const railGeo = new THREE.CylinderGeometry(1.72, 1.72, 0.56, 16, 1, true);
  railGeo.translate(0, 9.26, 0);
  const matRail = createPropCelMaterial(new THREE.Color(0x3a3e46), ALPHA_IDS.VILLAGE, skyPreset, true);
  if (trackedMaterialsOut) trackedMaterialsOut.push(matRail);
  group.add(new THREE.Mesh(railGeo, matRail));

  // Glowing warm beacon lantern room (automatically brightens at 19:00 Golden & 20:15 Sunset!)
  const lanternGeo = new THREE.CylinderGeometry(1.06, 1.10, 1.85, 14);
  lanternGeo.translate(0, 9.85, 0);
  group.add(new THREE.Mesh(lanternGeo, matLantern));

  // Iconic crimson-red Ghibli conical cap + brass finial
  const roofGeo = new THREE.ConeGeometry(1.48, 2.35, 16);
  roofGeo.translate(0, 11.90, 0);
  group.add(new THREE.Mesh(roofGeo, matRoof));

  const finialGeo = new THREE.SphereGeometry(0.24, 10, 8);
  finialGeo.translate(0, 13.15, 0);
  group.add(new THREE.Mesh(finialGeo, matTrim));

  // Small attached red-roof keeper's shed hugging the base of the tower for storybook silhouette
  const shedWallGeo = new THREE.BoxGeometry(3.4, 2.5, 2.8);
  shedWallGeo.translate(2.35, 1.25, 0.2);
  const matShedWall = createPropCelMaterial(new THREE.Color(0xf4efe2), ALPHA_IDS.VILLAGE, skyPreset);
  if (trackedMaterialsOut) trackedMaterialsOut.push(matShedWall);
  group.add(new THREE.Mesh(shedWallGeo, matShedWall));

  const shedRoofGeo = new THREE.ConeGeometry(2.65, 1.55, 4);
  shedRoofGeo.rotateY(Math.PI / 4);
  shedRoofGeo.scale(1.12, 1.0, 0.92);
  shedRoofGeo.translate(2.35, 3.22, 0.2);
  group.add(new THREE.Mesh(shedRoofGeo, matRoof));

  return group;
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

export async function loadGhibliWorld(scene, skyPreset = SKY_PRESETS[1]) {
  const gltfLoader = new GLTFLoader();
  const loaded = {};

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

  const { mesh: terrainMesh, mat: terrainMat } = buildSmoothTerrainMesh(brushTex, terrainDataObj, skyPreset);
  scene.add(terrainMesh);

  // Submerged cove obstacles (wooden pier pilings, sailboat hull & coastal boulders) for stylized contact foam!
  const pierC = Math.cos(0.05);
  const pierS = Math.sin(0.05);
  const oceanObstacles = [];
  for (const lz of [0.6, 5.2, 10.0, 15.6]) {
    for (const lx of [-1.65, 1.65]) {
      oceanObstacles.push({
        x: 6.0 + lx * pierC + lz * pierS,
        z: 96.5 - lx * pierS + lz * pierC,
        r: 0.45
      });
    }
  }
  oceanObstacles.push({ x: 18.0, z: 112.0, r: 2.35 });
  oceanObstacles.push({ x: -34.0, z: 84.0, r: 1.9 });
  oceanObstacles.push({ x: 32.0, z: 88.0, r: 2.1 });

  // High-resolution Gerstner-swell summer ocean mesh (160x160 grid for silky sweeping waves!)
  const oceanMat = createAnimeWaterMaterial(false, skyPreset, terrainDataObj, cloudCubeTex, oceanObstacles);
  const oceanGeo = new THREE.PlaneGeometry(1400, 1400, 160, 160);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = SEA_LEVEL;
  scene.add(ocean);

  const pondMat = createAnimeWaterMaterial(true, skyPreset, terrainDataObj, cloudCubeTex, []);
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

  // Pure untouched Studio Ghibli inland valley: radial-normal broadleaf groves & hedgerow bushes (no valley houses or windmill!)
  let seed = 2026;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const broadSpots = [
    [-52, 8, 1.35], [-45, -2, 1.15], [-38, -12, 1.05], [-56, 26, 1.4],
    [-34, 10, 0.95], [-18, 4, 0.88], [-62, -14, 1.3], [-44, -28, 1.12],
    [-30, 24, 1.25], [-42, 22, 1.12], [-20, 28, 1.08],
    [54, 4, 1.25], [48, -10, 1.15], [60, -18, 1.3], [36, -24, 1.0],
    [38, 18, 1.22], [24, 22, 1.05],
    [68, 22, 1.35], [12, 34, 1.05], [-4, 38, 1.15]
  ];
  for (const [bx, by, bs] of broadSpots) {
    placeModel('tree_broadleaf.glb', bx, by, bs, rand() * Math.PI * 2, 0.75);
  }

  const bushSpots = [
    [-16, -24, 1.3], [-11, -28, 1.0], [14, -26, 1.25], [26, -18, 1.15],
    [-24, -12, 1.2], [4, -12, 0.95], [-36, 16, 1.1], [46, 8, 1.2],
    [32, 6, 1.0], [-20, 12, 1.05], [52, -24, 1.35], [-30, -34, 1.1],
    [-26, 22, 1.2], [33, 14, 1.15], [16, 20, 1.05]
  ];
  for (const [bx, by, bs] of bushSpots) {
    placeModel('bush.glb', bx, by, bs, rand() * Math.PI * 2);
  }

  // Airy, organically clustered spruce/pine groves framing the valley wings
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

  // Coastal cove palms, wooden pier, moored sailboat, shoreline rocks & iconic sea-islet red-roof lighthouse!
  const palmSpots = [
    [-18, -82, 1.05], [-26, -86, 1.2], [16, -84, 1.1],
    [26, -80, 0.95], [58, -122, 0.95], [-68, -118, 1.0]
  ];
  for (const [px, py, ps] of palmSpots) {
    placeModel('tree_palm.glb', px, py, ps, rand() * Math.PI * 2, 0.5);
  }
  placeModel('pier.glb', 6.0, -96.5, 1.0, 0.05, 0, SEA_LEVEL + 0.15);
  const sailboat = placeModel('sailboat.glb', 18.0, -112.0, 1.0, 0.85, 0, SEA_LEVEL - 0.12);

  // Layer 4 · Iconic Ghibli red-roofed coastal lighthouse standing atop the western green ocean islet!
  // Alpha ID = 0.38 ensures its distant silhouette skips Kuwahara blur and stays razor crisp!
  const lighthouse = createCoastalLighthouse(skyPreset, trackedMaterials);
  const lhX = -75.0;
  const lhZ = 121.0; // Blender yB = -121.0
  lighthouse.position.set(lhX, getTerrainHeight(lhX, lhZ) - 0.65, lhZ);
  lighthouse.rotation.y = 0.55;
  scene.add(lighthouse);

  // Coastal cove & sea-islet reef boulders
  const rockSpots = [
    [-34, -84, 1.4], [32, -88, 1.6], [-12, -14, 0.75], [30, -15, 0.85],
    [-58, -116, 2.2], [52, -124, 2.0], [74, -122, 2.4]
  ];
  for (const [rx, ry, rs] of rockSpots) {
    placeModel('rock.glb', rx, ry, rs, rand() * Math.PI * 2, 0.9);
  }

  // Rigged Hero Straw-Hat Wanderer (faces -Z / North at rotation.y = 0)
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
    lighthouse,
    sailboat,
    heroRoot,
    heroMixer,
    heroActions,
    solidColliders
  };
}
