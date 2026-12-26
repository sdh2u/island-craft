// Exact shared Ghibli highland island heightfield math (matches blender/terrain_math.py).
// Smooth Quintic C2 FBM + Gaussian slope envelopes for open sunlit valley & winding dirt road.
// Strictly zero high-frequency realistic noise!
//
// Coordinate mapping:
//   Blender (x, y_b, z_b) -> Three.js glTF +Y Up (x, z_b, -y_b)
// So in Three.js: North (village/windmill/snow peak) = -Z, South (cove/ocean) = +Z.

export const WORLD_HALF_SIZE = 180;
export const SEA_LEVEL = 0.0;
export const POND_LEVEL = 7.2;
export const POND_SURFACE_Y = POND_LEVEL - 0.58; // Exact rendered pond mesh height (6.62m)
export const MAX_WADE_DEPTH = 0.46; // Ankle-deep shallow wading allowed; deeper pond/ocean water blocks walking!

export const POND_CENTER = { x: 18.0, yB: -8.0, rx: 16.5, ry: 6.8 };

export const LANDMARKS = {
  heroSpawn: { x: -1.2, yB: -49.5, name: '野花草海起点' },
  village: { x: -26.0, yB: 24.0, name: '红顶海岛村落' },
  windmill: { x: 36.0, yB: 16.0, name: '白帆高地风车' },
  pond: { x: 18.0, yB: -8.0, name: '镜面淡水池' },
  cove: { x: 0.0, yB: -90.0, name: '金沙海湾' },
  pier: { x: 6.0, yB: -102.0, name: '海湾木栈道' },
  snowPeak: { x: 0.0, yB: 138.0, name: '云雾雪顶主峰' }
};

// Building pads where meadow grass clears neatly around cottage & windmill foundations
export const CLEAR_PADS = [
  { x: -22.0, yB: 22.0, r: 5.8 },
  { x: -30.5, yB: 25.5, r: 6.5 },
  { x: -39.0, yB: 20.5, r: 5.5 },
  { x: -14.5, yB: 28.0, r: 5.5 },
  { x: -46.0, yB: 29.0, r: 5.8 },
  { x: -25.5, yB: 29.5, r: 4.5 },
  { x: 18.0, yB: 20.0, r: 5.4 },
  { x: 25.5, yB: 15.0, r: 5.4 },
  { x: 36.0, yB: 16.0, r: 6.2 }
];

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

// C2-continuous quintic interpolation for silky, crease-free Ghibli slopes
function quintic(t) {
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

export function gauss2(dx, dy, sx, sy) {
  const ux = dx / sx;
  const uy = dy / sy;
  return Math.exp(-(ux * ux + uy * uy));
}

function hash2(ix, iy) {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = quintic(fx);
  const uy = quintic(fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

// Smooth low-frequency FBM only (max 3 broad octaves, no gritty high-frequency octaves)
export function fbm(x, y, octaves = 3) {
  let val = 0.0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0.0;
  for (let i = 0; i < octaves; i++) {
    val += valueNoise(x * freq, y * freq) * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 1.98;
  }
  return val / norm;
}

// Smooth winding dirt road using Gaussian cross-sections + gentle S-curve centerline:
// snakes past hero's right foot toward the midground red-roof village, with a soft branch to the windmill.
export function getPathWeight(x, yB) {
  const gentleWobble = (fbm(x * 0.022 + 1.3, yB * 0.022 - 2.1, 2) - 0.5) * 1.15;

  // Main winding valley trail: curves slightly right in foreground (-50..-20), then sweeps left into village (+24)
  const mainCenter =
    Math.sin((yB + 50.0) * 0.052) * 8.2 +
    Math.sin((yB + 22.0) * 0.024) * 3.8 -
    smoothstep(-26.0, 26.0, yB) * 18.5 +
    gentleWobble;
  const dMain = Math.abs(x - mainCenter);
  const widthMain = 1.85 + smoothstep(-58.0, -34.0, yB) * 0.35;
  const gMain = Math.exp(-Math.pow(dMain / widthMain, 2.0));
  const mainExtent = smoothstep(-88.0, -74.0, yB) * (1.0 - smoothstep(23.0, 34.0, yB));
  const wMain = smoothstep(0.18, 0.72, gMain) * mainExtent;

  // Scenic branch trail splitting around (x=1, yB=-18) toward white windmill (x=36, yB=15)
  const t = clamp((x - 1.0) / 35.0, 0.0, 1.0);
  const branchY = -18.0 + t * 33.0 - Math.sin(t * Math.PI) * 5.0 + gentleWobble * 0.7;
  const dBranch = Math.abs(yB - branchY);
  const gBranch = Math.exp(-Math.pow(dBranch / 1.55, 2.0));
  const branchExtent = smoothstep(-1.0, 4.0, x) * (1.0 - smoothstep(32.0, 37.5, x));
  const wBranch = smoothstep(0.20, 0.74, gBranch) * branchExtent;

  return Math.max(wMain, wBranch * 0.90);
}

// Samples terrain height & surface masks using Blender coordinates (x, yB)
export function sampleTerrainBlender(x, yB) {
  const nMacro = fbm(x * 0.0082 + 3.1, yB * 0.0082 + 7.4, 3);
  const nGentle = fbm(x * 0.0185 - 4.7, yB * 0.0185 + 2.3, 2);

  // Island outer coastal envelope (broad East-West highland, northern alpine ridge)
  const rx = x / 142.0;
  const ry = (yB - 14.0) / 144.0;
  const radial = Math.hypot(rx, ry) + (nMacro - 0.5) * 0.12;
  const islandMask = 1.0 - smoothstep(0.68, 1.02, radial);

  // Clean broad meadow base with silky low-frequency FBM undulations
  let z = -5.8 + islandMask * (15.2 + (nMacro - 0.5) * 4.4 + (nGentle - 0.5) * 1.6);

  // Wide Gaussian central valley depression -> spacious open vista between hero and village/windmill
  z -= 3.1 * gauss2(x - 1.0, yB + 4.0, 68.0, 38.0);

  // Gentle foreground Gaussian knoll overlooking the valley (hero spawn sits on the sunlit downward slope)
  z += 3.5 * gauss2(x, yB + 56.0, 62.0, 25.0);

  // Soft flanking grassy valley wings (framing left & right midground like a Ghibli painted bowl)
  z += 3.2 * gauss2(x + 76.0, yB + 10.0, 36.0, 48.0);
  z += 3.0 * gauss2(x - 82.0, yB + 12.0, 38.0, 48.0);

  // Levelled Gaussian village terrace (left midground)
  const vilPad = gauss2(x + 28.0, yB - 24.0, 22.0, 16.0);
  z = z * (1.0 - vilPad * 0.65) + 11.4 * (vilPad * 0.65);

  // Gentle Gaussian windmill knoll (right midground)
  const wmPad = gauss2(x - 36.0, yB - 16.0, 15.0, 14.0);
  z = z * (1.0 - wmPad * 0.72) + 13.6 * (wmPad * 0.72);

  // Keep northern playable meadow gently open right up to the pine treeline (no bulky green bumps blocking the 4K alpine vista!)
  const treelineBerms =
    1.8 * gauss2(x + 76.0, yB - 70.0, 52.0, 22.0) +
    1.6 * gauss2(x - 78.0, yB - 70.0, 52.0, 22.0);
  z += treelineBerms * (0.88 + nMacro * 0.24) * smoothstep(0.12, 0.55, islandMask);

  // Golden sandy southern cove (smooth Gaussian carving down to calm turquoise sea)
  const coveFactor = gauss2(x - 2.0, yB + 96.0, 38.0, 28.0) * smoothstep(-64.0, -86.0, yB);
  const beachTarget = -1.4 + smoothstep(-110.0, -74.0, yB) * 5.4;
  z = z * (1.0 - coveFactor * 0.88) + beachTarget * (coveFactor * 0.88);

  // Two picturesque southern horizon islets
  const dIsleA = Math.hypot((x - 66.0) / 18.0, (yB + 128.0) / 14.0);
  if (dIsleA < 1.2) {
    const hA = -2.0 + Math.pow(Math.max(0.0, 1.0 - dIsleA), 1.15) * (10.5 + nGentle * 2.4);
    if (hA > z) z = hA;
  }
  const dIsleB = Math.hypot((x + 76.0) / 22.0, (yB + 122.0) / 16.0);
  if (dIsleB < 1.2) {
    const hB = -2.0 + Math.pow(Math.max(0.0, 1.0 - dIsleB), 1.2) * (13.0 + nGentle * 2.8);
    if (hB > z) z = hB;
  }

  // Calm inland mirror freshwater pond nestled cleanly in the right valley meadow
  const pDist = Math.hypot((x - POND_CENTER.x) / POND_CENTER.rx, (yB - POND_CENTER.yB) / POND_CENTER.ry);
  let isPond = false;
  if (pDist < 1.32) {
    const dip = 1.0 - smoothstep(0.42, 1.28, pDist);
    z = z * (1.0 - dip) + 5.4 * dip;
    if (pDist < 1.02 && z < POND_LEVEL + 0.05) {
      isPond = true;
    }
  }

  const pathWeight = (z > SEA_LEVEL + 2.4 && !isPond) ? getPathWeight(x, yB) : 0.0;
  const beachWeight = clamp(
    smoothstep(3.4, 0.2, z) * (1.0 - smoothstep(-1.8, -4.5, z)),
    0.0,
    1.0
  );
  const cliffWeight = clamp(
    smoothstep(4.2, 10.5, z) * smoothstep(-60.0, -90.0, yB) * (1.0 - coveFactor * 0.72),
    0.0,
    1.0
  );
  const snowWeight = clamp(smoothstep(46.0, 58.0, z + (nGentle - 0.5) * 7.0), 0.0, 1.0);

  // Smooth mask telling GPU grass rings where meadow grass grows (0 on roads, ponds, beaches, cliffs, building pads, alpine peaks)
  let grassMask =
    smoothstep(3.2, 5.2, z) *
    (1.0 - smoothstep(23.5, 31.0, z)) *
    (1.0 - smoothstep(0.24, 0.62, pathWeight)) *
    (1.0 - smoothstep(0.18, 0.45, beachWeight)) *
    (1.0 - smoothstep(0.25, 0.6, cliffWeight));

  if (pDist < 1.24) {
    grassMask *= smoothstep(0.98, 1.22, pDist);
  }
  if (isPond || z < SEA_LEVEL + 1.5) {
    grassMask = 0.0;
  }
  for (let i = 0; i < CLEAR_PADS.length; i++) {
    const pad = CLEAR_PADS[i];
    const pd = Math.hypot(x - pad.x, yB - pad.yB);
    if (pd < pad.r) {
      grassMask *= smoothstep(pad.r * 0.65, pad.r, pd);
    }
  }

  return {
    height: z,
    pathWeight,
    beachWeight,
    cliffWeight,
    snowWeight,
    grassMask: clamp(grassMask, 0.0, 1.0),
    isPond,
    isOcean: z < SEA_LEVEL
  };
}

// Three.js coordinate wrapper (x, z_three) -> y_blender = -z_three
export function sampleTerrain(x, zThree) {
  return sampleTerrainBlender(x, -zThree);
}

export function getTerrainHeight(x, zThree) {
  return sampleTerrainBlender(x, -zThree).height;
}

// Wooden pier deck walkable footprint (pier.glb placed at x=6.0, yB=-96.5 -> zThree=96.5..114.0, rotY=0.05)
export function getPierDeckHeight(x, zThree) {
  const dx = x - 6.0;
  const dz = zThree - 96.5;
  // Transform into pier local coordinates (rotY = 0.05)
  const c = Math.cos(-0.05);
  const s = Math.sin(-0.05);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  if (Math.abs(lx) <= 1.85 && lz >= -0.4 && lz <= 17.4) {
    return SEA_LEVEL + 1.28;
  }
  return null;
}

// Returns physical water & solid-floor state at (x, zThree):
// - Never pretends water is a solid floor!
// - Allows ankle-deep wading (depth <= MAX_WADE_DEPTH) on the true submerged bed,
//   and flags deep pond/ocean water (depth > MAX_WADE_DEPTH) so the player smoothly slides along shorelines!
export function getWaterInfo(x, zThree) {
  const pierY = getPierDeckHeight(x, zThree);
  const s = sampleTerrain(x, zThree);
  if (pierY !== null && pierY >= s.height) {
    return {
      floorY: pierY,
      waterSurfaceY: SEA_LEVEL,
      waterDepth: 0.0,
      isWading: false,
      isDeepWater: false,
      onPier: true
    };
  }

  let waterSurfaceY = -Infinity;
  const pDist = Math.hypot((x - POND_CENTER.x) / (POND_CENTER.rx * 0.98), (-zThree - POND_CENTER.yB) / (POND_CENTER.ry * 0.96));
  if (s.isPond || (pDist < 1.0 && s.height < POND_SURFACE_Y)) {
    waterSurfaceY = POND_SURFACE_Y;
  } else if (s.height < SEA_LEVEL) {
    waterSurfaceY = SEA_LEVEL;
  }

  const waterDepth = waterSurfaceY > s.height ? (waterSurfaceY - s.height) : 0.0;
  return {
    floorY: s.height,
    waterSurfaceY,
    waterDepth,
    isWading: waterDepth > 0.04 && waterDepth <= MAX_WADE_DEPTH,
    isDeepWater: waterDepth > MAX_WADE_DEPTH,
    onPier: false
  };
}

// Physical solid ground height under the traveler's boots (real terrain bed or wooden pier deck; NEVER water top!)
export function getWalkableHeight(x, zThree) {
  return getWaterInfo(x, zThree).floorY;
}

// Surface clearance height for the chase camera (keeps camera cleanly above both terrain hills AND water surfaces)
export function getCameraGroundHeight(x, zThree) {
  const info = getWaterInfo(x, zThree);
  return Math.max(info.floorY, Number.isFinite(info.waterSurfaceY) ? info.waterSurfaceY : -Infinity);
}

export function getTerrainNormal(x, zThree, eps = 0.8) {
  const hL = getTerrainHeight(x - eps, zThree);
  const hR = getTerrainHeight(x + eps, zThree);
  const hD = getTerrainHeight(x, zThree + eps);
  const hU = getTerrainHeight(x, zThree - eps);
  const nx = hL - hR;
  const ny = 2.0 * eps;
  const nz = hU - hD;
  const len = Math.hypot(nx, ny, nz) || 1.0;
  return { x: nx / len, y: ny / len, z: nz / len };
}
