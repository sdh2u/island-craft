import * as THREE from 'three';
import { sampleTerrain, WORLD_HALF_SIZE, clamp } from '../world/terrainMath.js';

// Pure deterministic PRNG (Mulberry32) so painterly brushstrokes stay 100% identical across sessions
export function createSeededRng(seed = 20261226) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Compute all 3x3 toroidal wrap offsets needed so an ellipse of maxRadius stays 100% seamless across [0, size)
export function getToroidalWrapPositions(cx, cy, maxRadius, size = 512) {
  const xs = [cx];
  const ys = [cy];
  if (cx - maxRadius < 0) xs.push(cx + size);
  if (cx + maxRadius > size) xs.push(cx - size);
  if (cy - maxRadius < 0) ys.push(cy + size);
  if (cy + maxRadius > size) ys.push(cy - size);

  const positions = [];
  for (let i = 0; i < xs.length; i++) {
    for (let j = 0; j < ys.length; j++) {
      positions.push([xs[i], ys[j]]);
    }
  }
  return positions;
}

export const BRUSH_TEXTURE_SIZE = 512;

// Procedural 512x512 seamless elliptical gouache/oil brushstroke texture painted on HTML5 Canvas.
// Strictly zero photo textures and zero high-frequency realistic noise: only clean broad painterly
// color blocks and consistent wind-swept elliptical strokes wrapped seamlessly across all 4 edges.
export function createSeamlessBrushTexture(size = BRUSH_TEXTURE_SIZE, seed = 20260418) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rand = createSeededRng(seed);

  // Clean sunlit Ghibli meadow gouache base coat
  ctx.fillStyle = '#6BBE51';
  ctx.fillRect(0, 0, size, size);

  // Palette strictly curated for clean painterly Studio Ghibli color blocks (no muddy greys or noisy grain)
  const layers = [
    {
      // Broad sweeping background gouache patches
      count: 230,
      rxMin: 34,
      rxMax: 64,
      ryMin: 15,
      ryMax: 28,
      baseAngle: 0.28,
      angleSpread: 0.24,
      alphaMin: 0.58,
      alphaMax: 0.85,
      palette: ['#7ACC57', '#62B64C', '#86D65E', '#51A349', '#6FC052']
    },
    {
      // Medium expressive oil brushstrokes defining painterly green mass
      count: 420,
      rxMin: 17,
      rxMax: 34,
      ryMin: 7.5,
      ryMax: 14.5,
      baseAngle: 0.30,
      angleSpread: 0.30,
      alphaMin: 0.52,
      alphaMax: 0.82,
      palette: ['#8FD95E', '#74C754', '#58AE4B', '#489947', '#A4E26A', '#68BC4F']
    },
    {
      // Crisp sunlit highlight & cool shadow elliptical accents
      count: 240,
      rxMin: 10,
      rxMax: 19,
      ryMin: 4.5,
      ryMax: 8.5,
      baseAngle: 0.32,
      angleSpread: 0.34,
      alphaMin: 0.45,
      alphaMax: 0.74,
      palette: ['#ACE670', '#83D25B', '#4A9C48', '#B8EB7A', '#60B34D']
    }
  ];

  for (const layer of layers) {
    for (let i = 0; i < layer.count; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = layer.rxMin + rand() * (layer.rxMax - layer.rxMin);
      const ry = layer.ryMin + rand() * (layer.ryMax - layer.ryMin);
      const angle = layer.baseAngle + (rand() - 0.5) * 2.0 * layer.angleSpread;
      const color = layer.palette[Math.floor(rand() * layer.palette.length)];
      const alpha = layer.alphaMin + rand() * (layer.alphaMax - layer.alphaMin);

      const wraps = getToroidalWrapPositions(cx, cy, rx + 2, size);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      for (let w = 0; w < wraps.length; w++) {
        const [wx, wy] = wraps[w];
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx, ry, angle, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// Procedural clean hand-painted 5-lobe leaf cluster silhouette mask for outer foliage cards.
// Pure opaque gouache-like rounded leaf petals (zero photographic leaf veins or gritty noise).
export function createPainterlyLeafCardTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  // Softly grouped rounded leaf silhouettes forming a crisp Studio Ghibli foliage tuft
  const lobes = [
    { x: 0.0, y: 0.0, rx: 0.28, ry: 0.25, a: 0.0, c: '#ECECEC' },
    { x: -0.22, y: -0.10, rx: 0.21, ry: 0.16, a: -0.45, c: '#F8F8F8' },
    { x: 0.23, y: -0.12, rx: 0.21, ry: 0.15, a: 0.48, c: '#FFFFFF' },
    { x: -0.19, y: 0.17, rx: 0.20, ry: 0.16, a: 0.35, c: '#DFDFDF' },
    { x: 0.19, y: 0.16, rx: 0.21, ry: 0.16, a: -0.35, c: '#E6E6E6' },
    { x: 0.01, y: -0.27, rx: 0.19, ry: 0.16, a: 0.08, c: '#FFFFFF' },
    { x: -0.02, y: 0.26, rx: 0.18, ry: 0.14, a: -0.06, c: '#D8D8D8' }
  ];

  for (const l of lobes) {
    ctx.fillStyle = l.c;
    ctx.beginPath();
    ctx.ellipse(
      cx + l.x * size,
      cy + l.y * size,
      l.rx * size,
      l.ry * size,
      l.a,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Pre-samples exact terrain height, grassMask, pathWeight & snowWeight across [-WORLD_HALF_SIZE, +WORLD_HALF_SIZE]
// into a Float32 RGBA DataTexture (uses NearestFilter + manual bilinear in GLSL for 100% WebGL2 GPU compatibility!).
export function buildTerrainDataArray(size = 512) {
  const data = new Float32Array(size * size * 4);
  const span = WORLD_HALF_SIZE * 2.0;

  for (let j = 0; j < size; j++) {
    const v = j / (size - 1);
    const zThree = -WORLD_HALF_SIZE + v * span;
    for (let i = 0; i < size; i++) {
      const u = i / (size - 1);
      const x = -WORLD_HALF_SIZE + u * span;
      const s = sampleTerrain(x, zThree);
      const idx = (j * size + i) * 4;
      data[idx + 0] = s.height;
      data[idx + 1] = clamp(s.grassMask, 0.0, 1.0);
      data[idx + 2] = clamp(s.pathWeight, 0.0, 1.0);
      data[idx + 3] = clamp(s.snowWeight, 0.0, 1.0);
    }
  }
  return data;
}

export function createTerrainDataTexture(size = 512) {
  const data = buildTerrainDataArray(size);
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // NearestFilter paired with 4-tap manual bilinear interpolation in GLSL works on 100% of WebGL2 GPUs!
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { texture: tex, size };
}
