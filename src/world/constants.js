// Single fixed golden-seed constants for IslandCraft.
export const ISLAND_SEED = 20261226;
export const WORLD_SIZE = 320;
export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 64;
export const CHUNKS_PER_AXIS = WORLD_SIZE / CHUNK_SIZE; // 20
export const SEA_LEVEL = 20;

export const LANDMARKS = [
  {
    id: 'main_island',
    name: '绿松石主岛',
    subtitle: '沙滩 · 淡水池 · 椰林 · 矿洞',
    x: 160,
    z: 160,
    radius: 56,
    color: '#56c26e'
  },
  {
    id: 'coral_atoll',
    name: '珊瑚环礁岛',
    subtitle: '三色珊瑚 · 浅海黏土',
    x: 248,
    z: 242,
    radius: 34,
    color: '#f27266'
  },
  {
    id: 'volcano_island',
    name: '火山矿石岛',
    subtitle: '玄武岩 · 富铁金矿',
    x: 250,
    z: 76,
    radius: 38,
    color: '#8f6b5d'
  },
  {
    id: 'shipwreck_island',
    name: '沉船遗迹岛',
    subtitle: '木质残骸 · 宝藏箱',
    x: 74,
    z: 242,
    radius: 34,
    color: '#d9a44a'
  },
  {
    id: 'orchard_island',
    name: '丰饶果林岛',
    subtitle: '浆果丛 · 野生小麦 · 甘蔗',
    x: 72,
    z: 78,
    radius: 36,
    color: '#88d45a'
  }
];
