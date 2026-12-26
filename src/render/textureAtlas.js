// Procedural 16x16 pixel texture atlas (256x256 = 16x16 grid of tiles)
// Pure JS pixel painter: works in browser Canvas AND exposes pure tile layout metadata for Node unit tests.

export const ATLAS_GRID = 16;
export const TILE_PX = 16;
export const ATLAS_SIZE = ATLAS_GRID * TILE_PX; // 256

export const TILE_NAMES = [
  'sand', 'wet_sand', 'grass_top', 'grass_side',
  'dirt', 'stone', 'cobblestone', 'gravel',
  'clay', 'coral_red', 'coral_teal', 'coral_gold',
  'basalt_top', 'basalt_side', 'coal_ore', 'iron_ore',

  'gold_ore', 'bedrock', 'palm_log_top', 'palm_log_side',
  'palm_leaves', 'coconut', 'oak_log_top', 'oak_log_side',
  'jungle_leaves', 'tall_grass', 'berry_bush_ripe', 'berry_bush_empty',
  'farmland_dry', 'farmland_wet', 'wheat_0', 'wheat_1',

  'wheat_2', 'wheat_3', 'palm_sapling', 'sugarcane',
  'planks', 'stone_bricks', 'thatch', 'glass',
  'workbench_top', 'workbench_side', 'campfire_log', 'campfire_ember',
  'campfire_flame', 'furnace_top', 'furnace_front', 'chest_top',

  'chest_front', 'torch', 'door_wood', 'bed_top',
  'bed_side', 'collector_top', 'collector_side', 'treasure_top',
  'treasure_front', 'water', 'freshwater', 'crack_1',
  'crack_2', 'crack_3', 'crack_4', 'reserved'
];

export const TILE_INDEX = new Map(TILE_NAMES.map((name, idx) => [name, idx]));

// Inset half-pixel + tiny margin to eliminate texture bleeding on WebGL GPUs
export function getTileUV(name) {
  const idx = TILE_INDEX.has(name) ? TILE_INDEX.get(name) : 0;
  const col = idx % ATLAS_GRID;
  const row = Math.floor(idx / ATLAS_GRID);
  const pad = 0.0012;
  const u0 = col / ATLAS_GRID + pad;
  const u1 = (col + 1) / ATLAS_GRID - pad;
  // WebGL flipY=true maps canvas top row 0 to v near 1.0
  const v1 = 1 - row / ATLAS_GRID - pad;
  const v0 = 1 - (row + 1) / ATLAS_GRID + pad;
  return { u0, v0, u1, v1 };
}

function hashPx(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clampByte(n) {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

function makePainter(ctx, ox, oy) {
  return {
    px(x, y, color, alpha = 1) {
      if (x < 0 || x >= 16 || y < 0 || y >= 16) return;
      ctx.fillStyle = alpha < 1 ? rgbaStr(color, alpha) : color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    },
    rect(x, y, w, h, color, alpha = 1) {
      ctx.fillStyle = alpha < 1 ? rgbaStr(color, alpha) : color;
      ctx.fillRect(ox + x, oy + y, w, h);
    },
    clear() {
      ctx.clearRect(ox, oy, 16, 16);
    },
    noisy(baseHex, variance, seed) {
      const [r, g, b] = hexToRgb(baseHex);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = (hashPx(x, y, seed) - 0.5) * 2 * variance;
          ctx.fillStyle = `rgb(${clampByte(r + n)},${clampByte(g + n)},${clampByte(b + n)})`;
          ctx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  };
}

function rgbaStr(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function drawTile(p, name) {
  switch (name) {
    case 'sand':
      p.noisy('#eed69a', 15, 11);
      for (let i = 0; i < 20; i++) {
        const x = Math.floor(hashPx(i, 1, 21) * 16);
        const y = Math.floor(hashPx(i, 2, 21) * 16);
        p.px(x, y, i % 2 === 0 ? '#f8e6b4' : '#d8ba76');
      }
      break;
    case 'wet_sand':
      p.noisy('#c6ad75', 14, 12);
      for (let i = 0; i < 14; i++) {
        const x = Math.floor(hashPx(i, 3, 22) * 16);
        const y = Math.floor(hashPx(i, 4, 22) * 16);
        p.px(x, y, '#b29760');
      }
      break;
    case 'grass_top':
      p.noisy('#5cb94f', 20, 13);
      for (let i = 0; i < 24; i++) {
        const x = Math.floor(hashPx(i, 1, 31) * 16);
        const y = Math.floor(hashPx(i, 2, 31) * 16);
        p.px(x, y, i % 3 === 0 ? '#78d45f' : '#459a3d');
      }
      break;
    case 'dirt':
      p.noisy('#8c613f', 16, 14);
      for (let i = 0; i < 18; i++) {
        p.px(Math.floor(hashPx(i, 2, 41) * 16), Math.floor(hashPx(i, 5, 41) * 16), i % 2 ? '#6e492c' : '#a47650');
      }
      break;
    case 'grass_side':
      p.noisy('#8c613f', 15, 14);
      for (let x = 0; x < 16; x++) {
        const drip = 3 + Math.floor(hashPx(x, 0, 55) * 3);
        for (let y = 0; y < drip; y++) {
          p.px(x, y, y === drip - 1 ? '#459a3d' : hashPx(x, y, 56) > 0.5 ? '#66c954' : '#53ab47');
        }
      }
      break;
    case 'stone':
      p.noisy('#8e969e', 16, 15);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) {
          if (hashPx(x, y, 61) > 0.55) p.px(x, y, '#767f87');
        }
      }
      break;
    case 'cobblestone':
      p.noisy('#6f777f', 10, 16);
      for (let by = 0; by < 4; by++) {
        const rowOff = (by % 2) * 2;
        for (let bx = 0; bx < 4; bx++) {
          const rx = (bx * 4 + rowOff) % 16;
          const ry = by * 4;
          p.rect(rx, ry, 3, 3, (bx + by) % 2 === 0 ? '#97a0a8' : '#808890');
          p.px(rx, ry, '#aeb6be');
        }
      }
      break;
    case 'gravel':
      p.noisy('#9e9a93', 28, 17);
      break;
    case 'clay':
      p.noisy('#96a0ad', 12, 18);
      for (let y = 2; y < 15; y += 5) p.rect(1, y, 14, 1, '#a9b3bf');
      break;
    case 'coral_red':
      p.noisy('#df5452', 24, 19);
      for (let i = 0; i < 20; i++) p.px(Math.floor(hashPx(i, 1, 71) * 16), Math.floor(hashPx(i, 2, 71) * 16), i % 2 ? '#ff8b80' : '#b23236');
      break;
    case 'coral_teal':
      p.noisy('#2bb6aa', 24, 20);
      for (let i = 0; i < 20; i++) p.px(Math.floor(hashPx(i, 1, 72) * 16), Math.floor(hashPx(i, 2, 72) * 16), i % 2 ? '#7ceae0' : '#197c74');
      break;
    case 'coral_gold':
      p.noisy('#e7b63a', 24, 21);
      for (let i = 0; i < 20; i++) p.px(Math.floor(hashPx(i, 1, 73) * 16), Math.floor(hashPx(i, 2, 73) * 16), i % 2 ? '#ffe47a' : '#b9831a');
      break;
    case 'basalt_top':
      p.noisy('#4d4b52', 14, 22);
      p.rect(2, 2, 12, 12, '#5a5860');
      p.rect(4, 4, 8, 8, '#46444b');
      break;
    case 'basalt_side':
      p.noisy('#46444b', 12, 23);
      for (let x = 0; x < 16; x += 4) p.rect(x, 0, 1, 16, '#343238');
      break;
    case 'coal_ore':
      p.noisy('#8e969e', 14, 15);
      drawOreSpots(p, '#23262c', '#14161a', 81);
      break;
    case 'iron_ore':
      p.noisy('#8e969e', 14, 15);
      drawOreSpots(p, '#d3aa84', '#9e7351', 82);
      break;
    case 'gold_ore':
      p.noisy('#8e969e', 14, 15);
      drawOreSpots(p, '#f7d24a', '#c9941e', 83);
      break;
    case 'bedrock':
      p.noisy('#3a3b40', 30, 24);
      break;
    case 'palm_log_top':
      p.noisy('#c69f6e', 12, 25);
      p.rect(1, 1, 14, 14, '#7d5733');
      p.rect(2, 2, 12, 12, '#c89e68');
      p.rect(4, 4, 8, 8, '#b48752');
      p.rect(6, 6, 4, 4, '#9a6e3f');
      break;
    case 'palm_log_side':
      p.noisy('#9b7348', 14, 26);
      for (let y = 0; y < 16; y += 3) {
        p.rect(0, y, 16, 1, '#795532');
        p.rect(0, y + 1, 16, 1, '#b58a59');
      }
      break;
    case 'palm_leaves':
      p.clear();
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (hashPx(x, y, 91) > 0.2) {
            p.px(x, y, hashPx(x, y, 92) > 0.5 ? '#4cb83d' : '#338c2b');
          }
        }
      }
      break;
    case 'coconut':
      p.noisy('#784824', 14, 27);
      p.rect(0, 0, 16, 2, '#613819');
      p.rect(0, 14, 16, 2, '#5c3417');
      p.px(6, 4, '#a66d3e'); p.px(7, 4, '#a66d3e');
      p.px(6, 11, '#3a210f'); p.px(9, 11, '#3a210f'); p.px(7, 9, '#3a210f');
      break;
    case 'oak_log_top':
      p.rect(0, 0, 16, 16, '#5c3c22');
      p.rect(2, 2, 12, 12, '#b68956');
      p.rect(4, 4, 8, 8, '#966b3c');
      p.rect(6, 6, 4, 4, '#7a522a');
      break;
    case 'oak_log_side':
      p.noisy('#6a472a', 14, 28);
      for (let x = 1; x < 16; x += 3) p.rect(x, 0, 1, 16, '#52341d');
      break;
    case 'jungle_leaves':
      p.clear();
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (hashPx(x, y, 95) > 0.16) {
            p.px(x, y, hashPx(x, y, 96) > 0.45 ? '#3da035' : '#256e23');
          }
        }
      }
      break;
    case 'tall_grass':
      p.clear();
      for (const bx of [2, 5, 8, 11, 13]) {
        const h = 5 + Math.floor(hashPx(bx, 1, 101) * 7);
        for (let y = 15; y >= 15 - h; y--) {
          const sway = y < 10 ? (bx % 2 === 0 ? 1 : -1) : 0;
          p.px(bx + sway, y, y < 11 ? '#72cf4f' : '#3d8f34');
        }
      }
      break;
    case 'berry_bush_ripe':
    case 'berry_bush_empty':
      p.clear();
      for (let y = 4; y < 16; y++) {
        for (let x = 2; x < 14; x++) {
          const dx = x - 7.5, dy = y - 10;
          if (dx * dx + dy * dy < 32 && hashPx(x, y, 105) > 0.18) {
            p.px(x, y, hashPx(x, y, 106) > 0.45 ? '#3e9637' : '#286b25');
          }
        }
      }
      if (name === 'berry_bush_ripe') {
        for (const [bx, by] of [[4, 9], [6, 12], [9, 8], [11, 11], [7, 7], [10, 13]]) {
          p.px(bx, by, '#ee3b55');
          p.px(bx + 1, by, '#c9233c');
          p.px(bx, by + 1, '#c9233c');
        }
      }
      break;
    case 'farmland_dry':
      p.noisy('#9b6c40', 12, 111);
      for (let y = 2; y < 16; y += 4) p.rect(0, y, 16, 1, '#6c4928');
      break;
    case 'farmland_wet':
      p.noisy('#56381e', 10, 112);
      for (let y = 2; y < 16; y += 4) p.rect(0, y, 16, 1, '#392311');
      break;
    case 'wheat_0':
    case 'wheat_1':
    case 'wheat_2':
    case 'wheat_3': {
      p.clear();
      const stage = Number(name.split('_')[1]);
      const h = 4 + stage * 3;
      const col = stage >= 3 ? '#e8c243' : stage === 2 ? '#b4c947' : '#64b848';
      const tip = stage >= 3 ? '#ffd95e' : '#85d65c';
      for (const bx of [3, 6, 9, 12]) {
        for (let y = 15; y >= 15 - h; y--) {
          p.px(bx, y, y <= 16 - h ? tip : col);
          if (stage >= 2 && y <= 15 - h + 3) p.px(bx + 1, y, tip);
        }
      }
      break;
    }
    case 'palm_sapling':
      p.clear();
      p.rect(7, 8, 2, 8, '#8a5d32');
      p.rect(4, 6, 4, 2, '#58c042');
      p.rect(8, 5, 4, 2, '#62cc4b');
      p.rect(6, 4, 4, 2, '#499f37');
      break;
    case 'sugarcane':
      p.clear();
      for (const bx of [4, 8, 12]) {
        p.rect(bx, 2, 2, 14, '#7ac94d');
        p.rect(bx, 5, 2, 1, '#4f9130');
        p.rect(bx, 10, 2, 1, '#4f9130');
      }
      break;
    case 'planks':
      p.noisy('#c69255', 10, 120);
      for (let y = 0; y < 16; y += 4) p.rect(0, y, 16, 1, '#8d6232');
      p.rect(7, 1, 1, 3, '#8d6232');
      p.rect(12, 5, 1, 3, '#8d6232');
      p.rect(4, 9, 1, 3, '#8d6232');
      p.rect(10, 13, 1, 3, '#8d6232');
      break;
    case 'stone_bricks':
      p.noisy('#9ba2a8', 10, 121);
      p.rect(0, 0, 16, 1, '#686f75');
      p.rect(0, 8, 16, 1, '#686f75');
      p.rect(7, 0, 1, 8, '#686f75');
      p.rect(15, 0, 1, 8, '#686f75');
      p.rect(3, 8, 1, 8, '#686f75');
      p.rect(11, 8, 1, 8, '#686f75');
      break;
    case 'thatch':
      p.noisy('#d5ae52', 18, 122);
      for (let y = 0; y < 16; y += 2) {
        for (let x = 0; x < 16; x += 3) {
          p.px((x + (y % 4)) % 16, y, '#b5892f');
        }
      }
      break;
    case 'glass':
      p.clear();
      p.rect(0, 0, 16, 16, '#aee6f2', 0.28);
      p.rect(0, 0, 16, 1, '#e8fbff', 0.9);
      p.rect(0, 15, 16, 1, '#e8fbff', 0.9);
      p.rect(0, 0, 1, 16, '#e8fbff', 0.9);
      p.rect(15, 0, 1, 16, '#e8fbff', 0.9);
      p.px(3, 3, '#ffffff', 0.85);
      p.px(4, 3, '#ffffff', 0.7);
      p.px(3, 4, '#ffffff', 0.7);
      p.px(11, 11, '#ffffff', 0.6);
      break;
    case 'workbench_top':
      p.noisy('#c69255', 10, 130);
      p.rect(0, 0, 16, 1, '#6c4824');
      p.rect(0, 15, 16, 1, '#6c4824');
      p.rect(0, 0, 1, 16, '#6c4824');
      p.rect(15, 0, 1, 16, '#6c4824');
      p.rect(5, 1, 1, 14, '#7a522a');
      p.rect(10, 1, 1, 14, '#7a522a');
      p.rect(1, 5, 14, 1, '#7a522a');
      p.rect(1, 10, 14, 1, '#7a522a');
      break;
    case 'workbench_side':
      p.noisy('#a87442', 10, 131);
      p.rect(0, 0, 16, 3, '#d4a062');
      p.rect(2, 5, 3, 6, '#5c6670');
      p.rect(10, 5, 4, 2, '#6c4824');
      p.rect(11, 7, 2, 5, '#cfd6de');
      break;
    case 'campfire_log':
      p.noisy('#6f4726', 14, 132);
      break;
    case 'campfire_ember':
      p.noisy('#4d2e1e', 16, 133);
      p.rect(4, 4, 8, 8, '#e86a24');
      p.rect(6, 6, 4, 4, '#ffd452');
      break;
    case 'campfire_flame':
      p.clear();
      p.rect(5, 7, 6, 8, '#e85d1a');
      p.rect(6, 4, 4, 10, '#ff982b');
      p.rect(7, 2, 2, 8, '#ffe266');
      p.px(4, 11, '#ff7d26');
      p.px(11, 10, '#ff7d26');
      break;
    case 'furnace_top':
      p.noisy('#7c848c', 14, 134);
      p.rect(2, 2, 12, 12, '#616870');
      break;
    case 'furnace_front':
      p.noisy('#7c848c', 14, 135);
      p.rect(3, 3, 10, 4, '#24272b');
      p.rect(4, 9, 8, 5, '#2b2220');
      p.rect(5, 11, 6, 3, '#ef6c24');
      p.rect(6, 12, 4, 2, '#ffcf52');
      break;
    case 'chest_top':
      p.noisy('#b88246', 12, 136);
      p.rect(0, 0, 16, 1, '#5e3c1f');
      p.rect(0, 15, 16, 1, '#5e3c1f');
      p.rect(0, 0, 1, 16, '#5e3c1f');
      p.rect(15, 0, 1, 16, '#5e3c1f');
      break;
    case 'chest_front':
      p.noisy('#b88246', 12, 137);
      p.rect(0, 0, 16, 1, '#5e3c1f');
      p.rect(0, 6, 16, 1, '#4d3018');
      p.rect(0, 15, 16, 1, '#5e3c1f');
      p.rect(0, 0, 1, 16, '#5e3c1f');
      p.rect(15, 0, 1, 16, '#5e3c1f');
      p.rect(6, 5, 4, 4, '#e6c24a');
      p.rect(7, 6, 2, 2, '#9e741c');
      break;
    case 'treasure_top':
      p.noisy('#8e5a2b', 12, 138);
      p.rect(0, 0, 16, 2, '#e2be47');
      p.rect(0, 14, 16, 2, '#e2be47');
      break;
    case 'treasure_front':
      p.noisy('#8e5a2b', 12, 139);
      p.rect(0, 0, 16, 2, '#e2be47');
      p.rect(0, 14, 16, 2, '#e2be47');
      p.rect(0, 0, 2, 16, '#e2be47');
      p.rect(14, 0, 2, 16, '#e2be47');
      p.rect(0, 6, 16, 1, '#3d2511');
      p.rect(6, 5, 4, 4, '#ffe169');
      break;
    case 'torch':
      p.clear();
      p.rect(7, 6, 2, 10, '#8c5e30');
      p.rect(6, 2, 4, 4, '#ff982b');
      p.rect(7, 1, 2, 4, '#ffe97a');
      break;
    case 'door_wood':
      p.noisy('#ab7840', 10, 140);
      p.rect(0, 0, 16, 1, '#5e3c1f');
      p.rect(0, 15, 16, 1, '#5e3c1f');
      p.rect(0, 0, 1, 16, '#5e3c1f');
      p.rect(15, 0, 1, 16, '#5e3c1f');
      p.rect(3, 2, 10, 5, '#c4eef7', 0.65);
      p.rect(3, 9, 10, 5, '#8c5e30');
      p.rect(12, 7, 2, 2, '#e5c148');
      break;
    case 'bed_top':
      p.rect(0, 0, 16, 5, '#f4efe6');
      p.rect(0, 5, 16, 11, '#df4e43');
      p.rect(0, 5, 16, 2, '#f06e64');
      p.rect(1, 1, 14, 3, '#fff9ee');
      break;
    case 'bed_side':
      p.rect(0, 0, 16, 6, '#df4e43');
      p.rect(0, 6, 16, 10, '#a67442');
      p.rect(2, 10, 12, 6, '#784e28');
      break;
    case 'collector_top':
      p.rect(0, 0, 16, 16, '#a67442');
      p.rect(2, 2, 12, 12, '#3cbbe8');
      p.rect(4, 4, 4, 2, '#8fe2ff');
      break;
    case 'collector_side':
      p.noisy('#a67442', 12, 145);
      p.rect(0, 3, 16, 2, '#5c6670');
      p.rect(0, 11, 16, 2, '#5c6670');
      break;
    case 'water':
      p.noisy('#20b7bd', 16, 150);
      for (let y = 2; y < 16; y += 5) {
        p.rect(1, y, 5, 1, '#5de6e0');
        p.rect(9, y + 2, 5, 1, '#4ad6d4');
      }
      break;
    case 'freshwater':
      p.noisy('#31b8e8', 14, 151);
      for (let y = 2; y < 16; y += 5) {
        p.rect(2, y, 5, 1, '#8be4ff');
        p.rect(9, y + 2, 4, 1, '#71d6fc');
      }
      break;
    case 'crack_1':
    case 'crack_2':
    case 'crack_3':
    case 'crack_4': {
      p.clear();
      const stage = Number(name.split('_')[1]);
      for (let i = 0; i < stage * 7; i++) {
        const cx = 8 + Math.floor((hashPx(i, 1, 200 + stage) - 0.5) * (4 + stage * 3));
        const cy = 8 + Math.floor((hashPx(i, 2, 200 + stage) - 0.5) * (4 + stage * 3));
        p.px(cx, cy, '#111111', 0.72);
      }
      break;
    }
    default:
      p.noisy('#ff00ff', 10, 999);
      break;
  }
}

function drawOreSpots(p, bright, dark, seed) {
  for (let i = 0; i < 6; i++) {
    const ox = 2 + Math.floor(hashPx(i, 1, seed) * 11);
    const oy = 2 + Math.floor(hashPx(i, 2, seed) * 11);
    p.rect(ox, oy, 2, 2, dark);
    p.px(ox, oy, bright);
  }
}

let cachedAtlasCanvas = null;
const itemIconCache = new Map();

export function buildTextureAtlasCanvas() {
  if (cachedAtlasCanvas) return cachedAtlasCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let i = 0; i < TILE_NAMES.length; i++) {
    const col = i % ATLAS_GRID;
    const row = Math.floor(i / ATLAS_GRID);
    const painter = makePainter(ctx, col * TILE_PX, row * TILE_PX);
    drawTile(painter, TILE_NAMES[i]);
  }
  cachedAtlasCanvas = canvas;
  return canvas;
}

export function getTileDataURL(name) {
  const key = `tile:${name}`;
  if (itemIconCache.has(key)) return itemIconCache.get(key);
  const atlas = buildTextureAtlasCanvas();
  const idx = TILE_INDEX.has(name) ? TILE_INDEX.get(name) : 0;
  const col = idx % ATLAS_GRID;
  const row = Math.floor(idx / ATLAS_GRID);
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(atlas, col * 16, row * 16, 16, 16, 0, 0, 32, 32);
  const url = c.toDataURL('image/png');
  itemIconCache.set(key, url);
  return url;
}

export function getItemIconURL(itemDef) {
  if (!itemDef || !itemDef.icon) return '';
  const cacheKey = `item:${itemDef.id}`;
  if (itemIconCache.has(cacheKey)) return itemIconCache.get(cacheKey);
  if (itemDef.icon.type === 'block') {
    const url = getTileDataURL(itemDef.icon.tex);
    itemIconCache.set(cacheKey, url);
    return url;
  }

  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const col = itemDef.icon.color || '#ffffff';
  const s = itemDef.icon.shape;

  const r = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * 2, y * 2, w * 2, h * 2);
  };

  if (s === 'axe') {
    r(7, 6, 2, 9, '#8c5e30');
    r(4, 2, 6, 4, col);
    r(3, 3, 2, 3, col);
  } else if (s === 'pickaxe') {
    r(7, 5, 2, 10, '#8c5e30');
    r(3, 2, 10, 2, col);
    r(2, 3, 2, 3, col);
    r(12, 3, 2, 3, col);
  } else if (s === 'shovel') {
    r(7, 6, 2, 9, '#8c5e30');
    r(5, 2, 6, 5, col);
    r(6, 1, 4, 1, col);
  } else if (s === 'hoe') {
    r(7, 5, 2, 10, '#8c5e30');
    r(3, 2, 7, 2, col);
    r(3, 4, 2, 2, col);
  } else if (s === 'rod') {
    r(3, 12, 2, 3, '#704723');
    r(5, 9, 2, 3, col);
    r(7, 6, 2, 3, col);
    r(9, 3, 2, 3, col);
    r(11, 2, 2, 2, col);
    r(12, 4, 1, 7, '#e2eef5');
    r(11, 11, 3, 2, '#f04e42');
  } else if (s === 'stick') {
    r(4, 11, 2, 2, col); r(6, 9, 2, 2, col); r(8, 7, 2, 2, col); r(10, 5, 2, 2, col);
  } else if (s === 'fiber' || s === 'leaf') {
    r(4, 10, 3, 4, '#458f34'); r(7, 4, 3, 8, col); r(10, 6, 3, 6, '#58c042');
  } else if (s === 'lump') {
    r(4, 5, 8, 7, col); r(5, 4, 6, 9, col); r(5, 5, 2, 2, 'rgba(255,255,255,0.28)');
  } else if (s === 'ingot') {
    r(2, 7, 12, 5, col); r(4, 5, 8, 3, col); r(5, 6, 4, 1, 'rgba(255,255,255,0.45)');
  } else if (s === 'round' || s === 'coconut') {
    r(4, 4, 8, 8, col); r(5, 3, 6, 10, col); r(3, 5, 10, 6, col);
    r(6, 5, 2, 2, 'rgba(255,255,255,0.25)');
  } else if (s === 'wheat') {
    r(4, 5, 2, 9, '#c9a035'); r(7, 2, 2, 12, col); r(10, 5, 2, 9, '#e0ba45');
  } else if (s === 'seeds') {
    r(4, 9, 3, 3, col); r(9, 7, 3, 3, col); r(6, 4, 3, 3, col);
  } else if (s === 'sapling') {
    r(7, 8, 2, 7, '#8a5d32'); r(4, 5, 4, 3, col); r(8, 4, 4, 3, '#6fd455');
  } else if (s === 'bottle') {
    r(6, 2, 4, 3, '#d7eef5'); r(4, 5, 8, 9, '#d7eef5'); r(5, 7, 6, 6, col); r(6, 1, 4, 1, '#9c6e42');
  } else if (s === 'bucket') {
    r(3, 5, 10, 8, '#8a5e34'); r(4, 6, 8, 6, col); r(4, 3, 8, 2, '#5c6670');
  } else if (s === 'berries') {
    r(4, 7, 4, 4, col); r(8, 5, 4, 4, col); r(6, 9, 4, 4, '#b8253d'); r(5, 4, 5, 2, '#4ba83a');
  } else if (s === 'fish') {
    r(3, 6, 8, 5, col); r(11, 5, 2, 7, col); r(5, 7, 1, 1, '#111111');
  } else if (s === 'meat') {
    r(3, 5, 10, 7, col); r(4, 4, 8, 9, col); r(9, 7, 3, 3, '#f2e8dc');
  } else if (s === 'bread') {
    r(2, 6, 12, 6, '#9c6828'); r(3, 5, 10, 6, col); r(5, 6, 6, 1, '#f3ca78');
  } else if (s === 'bowl') {
    r(2, 8, 12, 5, '#8c5e30'); r(3, 6, 10, 3, col); r(5, 3, 1, 3, '#ffffff'); r(9, 2, 1, 4, '#ffffff');
  } else if (s === 'torch') {
    r(7, 6, 2, 9, '#8c5e30'); r(6, 2, 4, 4, '#ff982b'); r(7, 1, 2, 3, '#ffe97a');
  } else if (s === 'campfire') {
    r(2, 11, 12, 3, '#734a27'); r(5, 6, 6, 6, '#e85d1a'); r(6, 3, 4, 7, '#ffcf48');
  } else if (s === 'stair') {
    r(2, 9, 12, 5, col); r(8, 3, 6, 6, col);
  } else if (s === 'fence') {
    r(3, 2, 3, 12, col); r(10, 2, 3, 12, col); r(2, 5, 12, 2, col); r(2, 10, 12, 2, col);
  } else if (s === 'bed') {
    r(2, 8, 12, 5, '#8c5e30'); r(2, 6, 12, 3, col); r(2, 4, 4, 3, '#fff6ea');
  } else if (s === 'raft') {
    r(2, 9, 12, 4, col); r(7, 3, 2, 7, '#754e29'); r(8, 3, 5, 4, '#f4ede0');
  } else if (s === 'compass') {
    r(4, 3, 8, 10, '#cfd6de'); r(3, 4, 10, 8, '#cfd6de'); r(5, 5, 6, 6, '#f6f2e8'); r(7, 5, 2, 3, col); r(7, 8, 2, 3, '#2d4b6e');
  } else {
    r(3, 3, 10, 10, col);
  }

  const url = c.toDataURL('image/png');
  itemIconCache.set(cacheKey, url);
  return url;
}
