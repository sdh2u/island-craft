import { BLOCK } from '../data/blocks.js';
import { WORLD_SIZE, CHUNK_SIZE, CHUNK_HEIGHT, CHUNKS_PER_AXIS, ISLAND_SEED, SEA_LEVEL } from './constants.js';
import { packLight, relightAround } from './lighting.js';

export function coordKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function chunkKey(cx, cz) {
  return cz * CHUNKS_PER_AXIS + cx;
}

export class World {
  constructor(seed = ISLAND_SEED) {
    this.seed = seed;
    this.size = WORLD_SIZE;
    this.chunkSize = CHUNK_SIZE;
    this.height = CHUNK_HEIGHT;
    this.chunksPerAxis = CHUNKS_PER_AXIS;
    this.seaLevel = SEA_LEVEL;

    this.chunks = new Array(CHUNKS_PER_AXIS * CHUNKS_PER_AXIS);
    for (let cz = 0; cz < CHUNKS_PER_AXIS; cz++) {
      for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
        const vol = CHUNK_SIZE * CHUNK_SIZE * CHUNK_HEIGHT;
        this.chunks[chunkKey(cx, cz)] = {
          cx,
          cz,
          blocks: new Uint8Array(vol),
          meta: new Uint8Array(vol),
          light: new Uint8Array(vol),
          dirty: true
        };
      }
    }

    // Sparse delta map: key "x,y,z" -> [blockId, meta]
    this.deltas = new Map();
    this.recordDeltas = false;

    // Block entity maps
    this.chests = new Map();       // coordKey -> Array<null | {item, count, durability?}> (18 slots)
    this.stations = new Map();     // coordKey -> { type: 'campfire'|'furnace', recipeId, remaining, total, outputQueue: [] }
    this.collectors = new Map();   // coordKey -> { water: 0..4 }
    this.crops = new Map();        // coordKey -> { type: 'wheat'|'berry'|'sapling', stage: 0..3, timer: 0 }
    this.rafts = [];               // [{ id, x, y, z, yaw }]
    this.exploredChunks = new Set();

    // Default spawn point (set accurately by generator)
    this.spawn = { x: 160.5, y: 23, z: 205.5 };
    this.bedSpawn = null;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.size && y >= 0 && y < this.height && z >= 0 && z < this.size;
  }

  getChunk(cx, cz) {
    if (cx < 0 || cx >= CHUNKS_PER_AXIS || cz < 0 || cz >= CHUNKS_PER_AXIS) return null;
    return this.chunks[chunkKey(cx, cz)];
  }

  localIndex(lx, y, lz) {
    return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
  }

  getBlock(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) {
      return iy < 0 ? BLOCK.BEDROCK : BLOCK.AIR;
    }
    const cx = ix >> 4;
    const cz = iz >> 4;
    const chunk = this.chunks[chunkKey(cx, cz)];
    return chunk.blocks[this.localIndex(ix & 15, iy, iz & 15)];
  }

  getMeta(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) return 0;
    const chunk = this.chunks[chunkKey(ix >> 4, iz >> 4)];
    return chunk.meta[this.localIndex(ix & 15, iy, iz & 15)];
  }

  getLightPacked(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) {
      return iy >= this.height ? packLight(15, 0) : packLight(0, 0);
    }
    const chunk = this.chunks[chunkKey(ix >> 4, iz >> 4)];
    return chunk.light[this.localIndex(ix & 15, iy, iz & 15)];
  }

  setLightPacked(x, y, z, packed) {
    if (!this.inBounds(x, y, z)) return;
    const chunk = this.chunks[chunkKey(x >> 4, z >> 4)];
    chunk.light[this.localIndex(x & 15, y, z & 15)] = packed;
  }

  // Raw setter used during generation (no delta recording, no relight)
  setBlockRaw(x, y, z, blockId, meta = 0) {
    if (!this.inBounds(x, y, z)) return;
    const chunk = this.chunks[chunkKey(x >> 4, z >> 4)];
    const idx = this.localIndex(x & 15, y, z & 15);
    chunk.blocks[idx] = blockId;
    chunk.meta[idx] = meta;
    chunk.dirty = true;
  }

  setMeta(x, y, z, meta, relight = false) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) return;
    const chunk = this.chunks[chunkKey(ix >> 4, iz >> 4)];
    const idx = this.localIndex(ix & 15, iy, iz & 15);
    chunk.meta[idx] = meta;
    const blockId = chunk.blocks[idx];
    if (this.recordDeltas) {
      this.deltas.set(coordKey(ix, iy, iz), [blockId, meta]);
    }
    this.markDirtyAt(ix, iz);
    if (relight) relightAround(this, ix, iy, iz, 8);
  }

  setBlock(x, y, z, blockId, meta = 0, options = {}) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.inBounds(ix, iy, iz)) return false;

    const { relight = true, record = this.recordDeltas } = options;
    const chunk = this.chunks[chunkKey(ix >> 4, iz >> 4)];
    const idx = this.localIndex(ix & 15, iy, iz & 15);
    const prev = chunk.blocks[idx];
    chunk.blocks[idx] = blockId;
    chunk.meta[idx] = meta;

    if (record) {
      this.deltas.set(coordKey(ix, iy, iz), [blockId, meta]);
    }

    const key = coordKey(ix, iy, iz);
    if (prev !== blockId) {
      this.chests.delete(key);
      this.stations.delete(key);
      this.collectors.delete(key);
      this.crops.delete(key);
      if (blockId === BLOCK.CHEST || blockId === BLOCK.TREASURE_CHEST) {
        this.chests.set(key, new Array(18).fill(null));
      } else if (blockId === BLOCK.CAMPFIRE || blockId === BLOCK.FURNACE) {
        this.stations.set(key, {
          type: blockId === BLOCK.CAMPFIRE ? 'campfire' : 'furnace',
          recipeId: null,
          remaining: 0,
          total: 0,
          outputQueue: []
        });
      } else if (blockId === BLOCK.RAIN_COLLECTOR) {
        this.collectors.set(key, { water: 0 });
      } else if (blockId === BLOCK.WHEAT_CROP) {
        this.crops.set(key, { type: 'wheat', stage: meta & 3, timer: 0 });
      } else if (blockId === BLOCK.BERRY_BUSH) {
        this.crops.set(key, { type: 'berry', stage: meta & 1 ? 1 : 0, timer: 0 });
      } else if (blockId === BLOCK.PALM_SAPLING) {
        this.crops.set(key, { type: 'sapling', stage: 0, timer: 0 });
      }
    }

    this.markDirtyAt(ix, iz);
    if (relight) {
      relightAround(this, ix, iy, iz, 15);
    }
    return true;
  }

  markDirtyAt(x, z) {
    const cx = x >> 4;
    const cz = z >> 4;
    const c = this.getChunk(cx, cz);
    if (c) c.dirty = true;
    const lx = x & 15;
    const lz = z & 15;
    if (lx === 0 && cx > 0) this.getChunk(cx - 1, cz).dirty = true;
    if (lx === 15 && cx < CHUNKS_PER_AXIS - 1) this.getChunk(cx + 1, cz).dirty = true;
    if (lz === 0 && cz > 0) this.getChunk(cx, cz - 1).dirty = true;
    if (lz === 15 && cz < CHUNKS_PER_AXIS - 1) this.getChunk(cx, cz + 1).dirty = true;
  }

  markAllDirty() {
    for (const chunk of this.chunks) {
      chunk.dirty = true;
    }
  }

  getSurfaceHeight(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= this.size || iz < 0 || iz >= this.size) return this.seaLevel;
    for (let y = this.height - 1; y >= 0; y--) {
      const id = this.getBlock(ix, y, iz);
      if (id !== BLOCK.AIR && id !== BLOCK.PALM_LEAVES && id !== BLOCK.JUNGLE_LEAVES && id !== BLOCK.COCONUT && id !== BLOCK.TALL_GRASS) {
        return y;
      }
    }
    return 0;
  }

  getHighestSolidY(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = this.height - 1; y >= 0; y--) {
      const id = this.getBlock(ix, y, iz);
      if (id !== BLOCK.AIR && id !== BLOCK.WATER && id !== BLOCK.FRESHWATER) {
        return y;
      }
    }
    return 0;
  }

  markExploredAround(wx, wz, radiusChunks = 2) {
    const ccx = Math.floor(wx / CHUNK_SIZE);
    const ccz = Math.floor(wz / CHUNK_SIZE);
    for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
      for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
        const cx = ccx + dx;
        const cz = ccz + dz;
        if (cx >= 0 && cx < CHUNKS_PER_AXIS && cz >= 0 && cz < CHUNKS_PER_AXIS) {
          this.exploredChunks.add(chunkKey(cx, cz));
        }
      }
    }
  }

  exportState() {
    const deltas = [];
    for (const [key, pair] of this.deltas.entries()) {
      deltas.push([key, pair[0], pair[1]]);
    }
    const chests = {};
    for (const [k, slots] of this.chests.entries()) {
      chests[k] = slots;
    }
    const stations = {};
    for (const [k, st] of this.stations.entries()) {
      stations[k] = st;
    }
    const collectors = {};
    for (const [k, col] of this.collectors.entries()) {
      collectors[k] = col;
    }
    const crops = {};
    for (const [k, cr] of this.crops.entries()) {
      crops[k] = cr;
    }
    return {
      deltas,
      chests,
      stations,
      collectors,
      crops,
      rafts: this.rafts.map((r) => ({ ...r })),
      exploredChunks: Array.from(this.exploredChunks),
      bedSpawn: this.bedSpawn ? { ...this.bedSpawn } : null
    };
  }

  applyState(state) {
    if (!state) return;
    const prevRecord = this.recordDeltas;
    this.recordDeltas = false;

    if (Array.isArray(state.deltas)) {
      for (const entry of state.deltas) {
        const [key, blockId, meta] = entry;
        const parts = key.split(',').map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
        const [x, y, z] = parts;
        this.setBlockRaw(x, y, z, blockId, meta || 0);
        this.deltas.set(key, [blockId, meta || 0]);
      }
    }

    if (state.chests && typeof state.chests === 'object') {
      for (const [k, slots] of Object.entries(state.chests)) {
        if (Array.isArray(slots)) {
          this.chests.set(k, slots.slice(0, 18).map((s) => (s ? { ...s } : null)));
        }
      }
    }
    if (state.stations && typeof state.stations === 'object') {
      for (const [k, st] of Object.entries(state.stations)) {
        this.stations.set(k, { ...st, outputQueue: Array.isArray(st.outputQueue) ? [...st.outputQueue] : [] });
      }
    }
    if (state.collectors && typeof state.collectors === 'object') {
      for (const [k, col] of Object.entries(state.collectors)) {
        this.collectors.set(k, { water: Number(col.water) || 0 });
      }
    }
    if (state.crops && typeof state.crops === 'object') {
      for (const [k, cr] of Object.entries(state.crops)) {
        this.crops.set(k, { ...cr });
      }
    }
    if (Array.isArray(state.rafts)) {
      this.rafts = state.rafts.map((r) => ({ ...r }));
    }
    if (Array.isArray(state.exploredChunks)) {
      this.exploredChunks = new Set(state.exploredChunks);
    }
    if (state.bedSpawn) {
      this.bedSpawn = { ...state.bedSpawn };
    }

    this.recordDeltas = prevRecord;
    this.markAllDirty();
  }
}
