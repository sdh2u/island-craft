import { BLOCK, getBlockDef, isOpaqueBlock, isLiquidBlock } from '../data/blocks.js';
import { CHUNK_SIZE, CHUNK_HEIGHT } from '../world/constants.js';
import { getSkyLight, getBlockLight } from '../world/lighting.js';
import { getTileUV } from './textureAtlas.js';

// Pure data-returning chunk mesher (no Three.js import required -> unit-testable in Node!).
// Outputs { opaque, cutout, water } where each has typed arrays: positions, normals, uvs, colors, indices.

const FACES = [
  // +X (East)
  {
    dir: [1, 0, 0],
    norm: [1, 0, 0],
    tex: 'side',
    shade: 0.84,
    corners: [
      { pos: [1, 0, 1], uv: [0, 0], ao: [[1, -1, 0], [1, 0, 1], [1, -1, 1]] },
      { pos: [1, 0, 0], uv: [1, 0], ao: [[1, -1, 0], [1, 0, -1], [1, -1, -1]] },
      { pos: [1, 1, 0], uv: [1, 1], ao: [[1, 1, 0], [1, 0, -1], [1, 1, -1]] },
      { pos: [1, 1, 1], uv: [0, 1], ao: [[1, 1, 0], [1, 0, 1], [1, 1, 1]] }
    ]
  },
  // -X (West)
  {
    dir: [-1, 0, 0],
    norm: [-1, 0, 0],
    tex: 'side',
    shade: 0.84,
    corners: [
      { pos: [0, 0, 0], uv: [0, 0], ao: [[-1, -1, 0], [-1, 0, -1], [-1, -1, -1]] },
      { pos: [0, 0, 1], uv: [1, 0], ao: [[-1, -1, 0], [-1, 0, 1], [-1, -1, 1]] },
      { pos: [0, 1, 1], uv: [1, 1], ao: [[-1, 1, 0], [-1, 0, 1], [-1, 1, 1]] },
      { pos: [0, 1, 0], uv: [0, 1], ao: [[-1, 1, 0], [-1, 0, -1], [-1, 1, -1]] }
    ]
  },
  // +Y (Top)
  {
    dir: [0, 1, 0],
    norm: [0, 1, 0],
    tex: 'top',
    shade: 1.0,
    corners: [
      { pos: [0, 1, 1], uv: [0, 0], ao: [[-1, 1, 0], [0, 1, 1], [-1, 1, 1]] },
      { pos: [1, 1, 1], uv: [1, 0], ao: [[1, 1, 0], [0, 1, 1], [1, 1, 1]] },
      { pos: [1, 1, 0], uv: [1, 1], ao: [[1, 1, 0], [0, 1, -1], [1, 1, -1]] },
      { pos: [0, 1, 0], uv: [0, 1], ao: [[-1, 1, 0], [0, 1, -1], [-1, 1, -1]] }
    ]
  },
  // -Y (Bottom)
  {
    dir: [0, -1, 0],
    norm: [0, -1, 0],
    tex: 'bottom',
    shade: 0.62,
    corners: [
      { pos: [0, 0, 0], uv: [0, 0], ao: [[-1, -1, 0], [0, -1, -1], [-1, -1, -1]] },
      { pos: [1, 0, 0], uv: [1, 0], ao: [[1, -1, 0], [0, -1, -1], [1, -1, -1]] },
      { pos: [1, 0, 1], uv: [1, 1], ao: [[1, -1, 0], [0, -1, 1], [1, -1, 1]] },
      { pos: [0, 0, 1], uv: [0, 1], ao: [[-1, -1, 0], [0, -1, 1], [-1, -1, 1]] }
    ]
  },
  // +Z (South)
  {
    dir: [0, 0, 1],
    norm: [0, 0, 1],
    tex: 'side',
    shade: 0.92,
    corners: [
      { pos: [0, 0, 1], uv: [0, 0], ao: [[-1, 0, 1], [0, -1, 1], [-1, -1, 1]] },
      { pos: [1, 0, 1], uv: [1, 0], ao: [[1, 0, 1], [0, -1, 1], [1, -1, 1]] },
      { pos: [1, 1, 1], uv: [1, 1], ao: [[1, 0, 1], [0, 1, 1], [1, 1, 1]] },
      { pos: [0, 1, 1], uv: [0, 1], ao: [[-1, 0, 1], [0, 1, 1], [-1, 1, 1]] }
    ]
  },
  // -Z (North)
  {
    dir: [0, 0, -1],
    norm: [0, 0, -1],
    tex: 'side',
    shade: 0.78,
    corners: [
      { pos: [1, 0, 0], uv: [0, 0], ao: [[1, 0, -1], [0, -1, -1], [1, -1, -1]] },
      { pos: [0, 0, 0], uv: [1, 0], ao: [[-1, 0, -1], [0, -1, -1], [-1, -1, -1]] },
      { pos: [0, 1, 0], uv: [1, 1], ao: [[-1, 0, -1], [0, 1, -1], [-1, 1, -1]] },
      { pos: [1, 1, 0], uv: [0, 1], ao: [[1, 0, -1], [0, 1, -1], [1, 1, -1]] }
    ]
  }
];

function createBuilder() {
  return {
    pos: [],
    norm: [],
    uv: [],
    col: [],
    idx: [],
    count: 0
  };
}

function finalizeBuilder(b) {
  return {
    positions: new Float32Array(b.pos),
    normals: new Float32Array(b.norm),
    uvs: new Float32Array(b.uv),
    colors: new Float32Array(b.col),
    indices: new Uint32Array(b.idx),
    vertexCount: b.count
  };
}

function aoLevel(side1, side2, corner) {
  if (side1 && side2) return 0;
  return 3 - (side1 + side2 + corner);
}

const AO_CURVE = [0.48, 0.68, 0.85, 1.0];

function computeLightColor(packedLight, shade, aoMult, outColor) {
  const sky = getSkyLight(packedLight) / 15;
  const blk = getBlockLight(packedLight) / 15;
  const baseSky = 0.22 + sky * 0.78;
  // Blend warm orange-amber torch/campfire light over skylight
  const r = Math.min(1, Math.max(baseSky, blk * 1.05)) * shade * aoMult;
  const g = Math.min(1, Math.max(baseSky * 0.99, blk * 0.82)) * shade * aoMult;
  const b = Math.min(1, Math.max(baseSky * 1.02, blk * 0.48)) * shade * aoMult;
  outColor[0] = r;
  outColor[1] = g;
  outColor[2] = b;
}

function pushQuad(builder, p0, p1, p2, p3, normal, uvTile, c0, c1, c2, c3, flipDiag = false) {
  const base = builder.count;
  builder.pos.push(
    p0[0], p0[1], p0[2],
    p1[0], p1[1], p1[2],
    p2[0], p2[1], p2[2],
    p3[0], p3[1], p3[2]
  );
  for (let i = 0; i < 4; i++) {
    builder.norm.push(normal[0], normal[1], normal[2]);
  }
  builder.uv.push(
    uvTile.u0, uvTile.v0,
    uvTile.u1, uvTile.v0,
    uvTile.u1, uvTile.v1,
    uvTile.u0, uvTile.v1
  );
  builder.col.push(
    c0[0], c0[1], c0[2],
    c1[0], c1[1], c1[2],
    c2[0], c2[1], c2[2],
    c3[0], c3[1], c3[2]
  );
  if (flipDiag) {
    builder.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
  } else {
    builder.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  builder.count += 4;
}

function pushBox(builder, wx, wy, wz, x0, y0, z0, x1, y1, z1, texObj, packedLight) {
  const c = [1, 1, 1];
  const faces = [
    { pts: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], n: [1, 0, 0], t: texObj.side, s: 0.85 },
    { pts: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], n: [-1, 0, 0], t: texObj.side, s: 0.85 },
    { pts: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], n: [0, 1, 0], t: texObj.top, s: 1.0 },
    { pts: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], n: [0, -1, 0], t: texObj.bottom, s: 0.65 },
    { pts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1], t: texObj.side, s: 0.92 },
    { pts: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], n: [0, 0, -1], t: texObj.side, s: 0.78 }
  ];
  for (const f of faces) {
    computeLightColor(packedLight, f.s, 1.0, c);
    const uv = getTileUV(f.t);
    pushQuad(
      builder,
      [wx + f.pts[0][0], wy + f.pts[0][1], wz + f.pts[0][2]],
      [wx + f.pts[1][0], wy + f.pts[1][1], wz + f.pts[1][2]],
      [wx + f.pts[2][0], wy + f.pts[2][1], wz + f.pts[2][2]],
      [wx + f.pts[3][0], wy + f.pts[3][1], wz + f.pts[3][2]],
      f.n,
      uv,
      c, c, c, c
    );
  }
}

function pushCross(builder, wx, wy, wz, texName, packedLight, height = 0.95, inset = 0.12) {
  const uv = getTileUV(texName);
  const c = [1, 1, 1];
  computeLightColor(packedLight, 0.96, 1.0, c);
  const a = inset;
  const b = 1 - inset;
  // Two diagonal crossed planes (double-sided so visible from all angles)
  pushQuad(builder, [wx + a, wy, wz + a], [wx + b, wy, wz + b], [wx + b, wy + height, wz + b], [wx + a, wy + height, wz + a], [0, 1, 0], uv, c, c, c, c);
  pushQuad(builder, [wx + b, wy, wz + b], [wx + a, wy, wz + a], [wx + a, wy + height, wz + a], [wx + b, wy + height, wz + b], [0, 1, 0], uv, c, c, c, c);
  pushQuad(builder, [wx + a, wy, wz + b], [wx + b, wy, wz + a], [wx + b, wy + height, wz + a], [wx + a, wy + height, wz + b], [0, 1, 0], uv, c, c, c, c);
  pushQuad(builder, [wx + b, wy, wz + a], [wx + a, wy, wz + b], [wx + a, wy + height, wz + b], [wx + b, wy + height, wz + a], [0, 1, 0], uv, c, c, c, c);
}

export function buildChunkMeshData(world, cx, cz) {
  const chunk = world.getChunk(cx, cz);
  const opaque = createBuilder();
  const cutout = createBuilder();
  const water = createBuilder();

  if (!chunk) {
    return {
      opaque: finalizeBuilder(opaque),
      cutout: finalizeBuilder(cutout),
      water: finalizeBuilder(water)
    };
  }

  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const tmpColor = [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1]
  ];

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = z0 + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const idx = (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
        const id = chunk.blocks[idx];
        if (id === BLOCK.AIR) continue;
        const wx = x0 + lx;
        const meta = chunk.meta[idx];
        const def = getBlockDef(id);

        if (def.shape === 'water') {
          const above = world.getBlock(wx, y + 1, wz);
          if (!isLiquidBlock(above)) {
            const packed = Math.max(chunk.light[idx], world.getLightPacked(wx, y + 1, wz));
            const drop = 0.14;
            const uv = getTileUV(id === BLOCK.FRESHWATER ? 'freshwater' : 'water');
            const c = [1, 1, 1];
            computeLightColor(packed, 1.0, 1.0, c);
            // Slightly brighter fresh water tint vs turquoise sea water
            if (id === BLOCK.FRESHWATER) {
              c[0] *= 0.85;
              c[1] *= 1.0;
              c[2] *= 1.08;
            }
            pushQuad(
              water,
              [lx, y + 1 - drop, lz + 1],
              [lx + 1, y + 1 - drop, lz + 1],
              [lx + 1, y + 1 - drop, lz],
              [lx, y + 1 - drop, lz],
              [0, 1, 0],
              uv,
              c, c, c, c
            );
          }
          continue;
        }

        const localLight = chunk.light[idx];

        if (def.shape === 'cross') {
          let tex = def.textures.all;
          let h = 0.92;
          if (id === BLOCK.BERRY_BUSH) {
            tex = (meta & 1) ? 'berry_bush_ripe' : 'berry_bush_empty';
            h = 0.86;
          } else if (id === BLOCK.WHEAT_CROP) {
            const st = meta & 3;
            tex = `wheat_${st}`;
            h = 0.45 + st * 0.18;
          }
          pushCross(cutout, lx, y, lz, tex, localLight, h, 0.12);
          continue;
        }

        if (def.shape === 'coconut') {
          pushBox(opaque, lx, y, lz, 0.24, 0.0, 0.24, 0.76, 0.56, 0.76, def.textures, localLight);
          continue;
        }

        if (def.shape === 'torch') {
          const full = Math.max(localLight, 0x0e);
          pushBox(cutout, lx, y, lz, 0.43, 0.0, 0.43, 0.57, 0.62, 0.57, { top: 'torch', bottom: 'campfire_log', side: 'torch' }, full);
          continue;
        }

        if (def.shape === 'campfire') {
          const full = Math.max(localLight, 0x0f);
          pushBox(cutout, lx, y, lz, 0.12, 0.0, 0.22, 0.88, 0.22, 0.42, { top: 'campfire_ember', bottom: 'campfire_log', side: 'campfire_log' }, full);
          pushBox(cutout, lx, y, lz, 0.12, 0.0, 0.58, 0.88, 0.22, 0.78, { top: 'campfire_ember', bottom: 'campfire_log', side: 'campfire_log' }, full);
          pushBox(cutout, lx, y, lz, 0.22, 0.14, 0.12, 0.42, 0.34, 0.88, { top: 'campfire_ember', bottom: 'campfire_log', side: 'campfire_log' }, full);
          pushCross(cutout, lx, y + 0.18, lz, 'campfire_flame', 0xff, 0.72, 0.22);
          continue;
        }

        if (def.shape === 'stair') {
          pushBox(opaque, lx, y, lz, 0.0, 0.0, 0.0, 1.0, 0.5, 1.0, def.textures, Math.max(localLight, world.getLightPacked(wx, y + 1, wz)));
          pushBox(opaque, lx, y, lz, 0.0, 0.5, 0.0, 1.0, 1.0, 0.5, def.textures, Math.max(localLight, world.getLightPacked(wx, y + 1, wz)));
          continue;
        }

        if (def.shape === 'fence') {
          const pl = Math.max(localLight, world.getLightPacked(wx, y + 1, wz));
          pushBox(opaque, lx, y, lz, 0.36, 0.0, 0.36, 0.64, 1.0, 0.64, def.textures, pl);
          pushBox(opaque, lx, y, lz, 0.0, 0.68, 0.42, 1.0, 0.84, 0.58, def.textures, pl);
          pushBox(opaque, lx, y, lz, 0.0, 0.25, 0.42, 1.0, 0.41, 0.58, def.textures, pl);
          continue;
        }

        if (def.shape === 'door') {
          const isOpen = (meta & 4) !== 0;
          const pl = Math.max(localLight, world.getLightPacked(wx, y + 1, wz));
          if (isOpen) {
            pushBox(cutout, lx, y, lz, 0.0, 0.0, 0.0, 0.18, 1.0, 1.0, def.textures, pl);
          } else {
            pushBox(cutout, lx, y, lz, 0.0, 0.0, 0.41, 1.0, 1.0, 0.59, def.textures, pl);
          }
          continue;
        }

        if (def.shape === 'bed') {
          const pl = Math.max(localLight, world.getLightPacked(wx, y + 1, wz));
          pushBox(opaque, lx, y, lz, 0.05, 0.0, 0.0, 0.95, 0.52, 1.0, def.textures, pl);
          pushBox(opaque, lx, y, lz, 0.05, 0.52, 0.0, 0.95, 0.66, 0.28, { top: 'bed_top', bottom: 'planks', side: 'bed_top' }, pl);
          continue;
        }

        if (def.shape === 'collector') {
          const pl = Math.max(localLight, world.getLightPacked(wx, y + 1, wz));
          pushBox(opaque, lx, y, lz, 0.08, 0.0, 0.08, 0.92, 0.92, 0.92, def.textures, pl);
          continue;
        }

        // Standard cube with neighbor culling & 4-corner Ambient Occlusion
        const target = def.transparent ? cutout : opaque;
        for (let fi = 0; fi < FACES.length; fi++) {
          const f = FACES[fi];
          const nx = wx + f.dir[0];
          const ny = y + f.dir[1];
          const nz = wz + f.dir[2];
          const neighbor = world.getBlock(nx, ny, nz);

          // Cull opaque neighbors, and avoid z-fighting between identical transparent blocks like glass
          if (isOpaqueBlock(neighbor)) continue;
          if (def.transparent && neighbor === id && id === BLOCK.GLASS) continue;

          const neighborLight = world.getLightPacked(nx, ny, nz);
          const aos = [3, 3, 3, 3];
          for (let ci = 0; ci < 4; ci++) {
            const corner = f.corners[ci];
            const s1 = isOpaqueBlock(world.getBlock(wx + corner.ao[0][0], y + corner.ao[0][1], wz + corner.ao[0][2])) ? 1 : 0;
            const s2 = isOpaqueBlock(world.getBlock(wx + corner.ao[1][0], y + corner.ao[1][1], wz + corner.ao[1][2])) ? 1 : 0;
            const cr = isOpaqueBlock(world.getBlock(wx + corner.ao[2][0], y + corner.ao[2][1], wz + corner.ao[2][2])) ? 1 : 0;
            const lv = def.transparent ? 3 : aoLevel(s1, s2, cr);
            aos[ci] = lv;
            computeLightColor(neighborLight, f.shade, AO_CURVE[lv], tmpColor[ci]);
          }

          const texName = def.textures[f.tex] || def.textures.all;
          const uv = getTileUV(texName);
          const flip = (aos[0] + aos[2]) < (aos[1] + aos[3]);
          pushQuad(
            target,
            [lx + f.corners[0].pos[0], y + f.corners[0].pos[1], lz + f.corners[0].pos[2]],
            [lx + f.corners[1].pos[0], y + f.corners[1].pos[1], lz + f.corners[1].pos[2]],
            [lx + f.corners[2].pos[0], y + f.corners[2].pos[1], lz + f.corners[2].pos[2]],
            [lx + f.corners[3].pos[0], y + f.corners[3].pos[1], lz + f.corners[3].pos[2]],
            f.norm,
            uv,
            tmpColor[0], tmpColor[1], tmpColor[2], tmpColor[3],
            flip
          );
        }
      }
    }
  }

  return {
    opaque: finalizeBuilder(opaque),
    cutout: finalizeBuilder(cutout),
    water: finalizeBuilder(water)
  };
}
