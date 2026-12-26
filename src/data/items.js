import { BLOCK } from './blocks.js';

// Item definitions for IslandCraft.
// Categories: 'block' | 'material' | 'food' | 'drink' | 'tool' | 'seed' | 'special'

export const ITEM_DEFS = {
  // === Placeable Block Items ===
  sand: { id: 'sand', name: '海沙', category: 'block', stackSize: 64, placeBlock: BLOCK.SAND, icon: { type: 'block', tex: 'sand' } },
  dirt: { id: 'dirt', name: '沃土', category: 'block', stackSize: 64, placeBlock: BLOCK.DIRT, icon: { type: 'block', tex: 'dirt' } },
  cobblestone: { id: 'cobblestone', name: '圆石', category: 'block', stackSize: 64, placeBlock: BLOCK.COBBLESTONE, icon: { type: 'block', tex: 'cobblestone' } },
  gravel: { id: 'gravel', name: '砾石', category: 'block', stackSize: 64, placeBlock: BLOCK.GRAVEL, icon: { type: 'block', tex: 'gravel' } },
  basalt: { id: 'basalt', name: '火山玄武岩', category: 'block', stackSize: 64, placeBlock: BLOCK.BASALT, icon: { type: 'block', tex: 'basalt_side' } },
  coral_red: { id: 'coral_red', name: '红珊瑚礁', category: 'block', stackSize: 64, placeBlock: BLOCK.CORAL_RED, icon: { type: 'block', tex: 'coral_red' } },
  coral_teal: { id: 'coral_teal', name: '青珊瑚礁', category: 'block', stackSize: 64, placeBlock: BLOCK.CORAL_TEAL, icon: { type: 'block', tex: 'coral_teal' } },
  coral_gold: { id: 'coral_gold', name: '金珊瑚礁', category: 'block', stackSize: 64, placeBlock: BLOCK.CORAL_GOLD, icon: { type: 'block', tex: 'coral_gold' } },
  palm_log: { id: 'palm_log', name: '椰树干', category: 'block', stackSize: 64, placeBlock: BLOCK.PALM_LOG, icon: { type: 'block', tex: 'palm_log_side' } },
  oak_log: { id: 'oak_log', name: '雨林木', category: 'block', stackSize: 64, placeBlock: BLOCK.OAK_LOG, icon: { type: 'block', tex: 'oak_log_side' } },
  planks: { id: 'planks', name: '木板', category: 'block', stackSize: 64, placeBlock: BLOCK.PLANKS, icon: { type: 'block', tex: 'planks' } },
  stone_bricks: { id: 'stone_bricks', name: '石砖', category: 'block', stackSize: 64, placeBlock: BLOCK.STONE_BRICKS, icon: { type: 'block', tex: 'stone_bricks' } },
  thatch: { id: 'thatch', name: '茅草顶', category: 'block', stackSize: 64, placeBlock: BLOCK.THATCH, icon: { type: 'block', tex: 'thatch' } },
  glass: { id: 'glass', name: '海晶玻璃', category: 'block', stackSize: 64, placeBlock: BLOCK.GLASS, icon: { type: 'block', tex: 'glass' } },
  workbench: { id: 'workbench', name: '工作台', category: 'block', stackSize: 16, placeBlock: BLOCK.WORKBENCH, icon: { type: 'block', tex: 'workbench_side' } },
  campfire: { id: 'campfire', name: '篝火', category: 'block', stackSize: 16, placeBlock: BLOCK.CAMPFIRE, icon: { type: 'sprite', color: '#e86a2c', shape: 'campfire' } },
  furnace: { id: 'furnace', name: '熔炉', category: 'block', stackSize: 16, placeBlock: BLOCK.FURNACE, icon: { type: 'block', tex: 'furnace_front' } },
  chest: { id: 'chest', name: '储物箱', category: 'block', stackSize: 16, placeBlock: BLOCK.CHEST, icon: { type: 'block', tex: 'chest_front' } },
  torch: { id: 'torch', name: '火把', category: 'block', stackSize: 64, placeBlock: BLOCK.TORCH, icon: { type: 'sprite', color: '#ffb84d', shape: 'torch' } },
  door_wood: { id: 'door_wood', name: '木门', category: 'block', stackSize: 16, placeBlock: BLOCK.DOOR_WOOD, icon: { type: 'block', tex: 'door_wood' } },
  stairs_wood: { id: 'stairs_wood', name: '木楼梯', category: 'block', stackSize: 64, placeBlock: BLOCK.STAIRS_WOOD, icon: { type: 'sprite', color: '#c48f52', shape: 'stair' } },
  fence_wood: { id: 'fence_wood', name: '木栅栏', category: 'block', stackSize: 64, placeBlock: BLOCK.FENCE_WOOD, icon: { type: 'sprite', color: '#b57f44', shape: 'fence' } },
  bed: { id: 'bed', name: '木床', category: 'block', stackSize: 4, placeBlock: BLOCK.BED, icon: { type: 'sprite', color: '#e05347', shape: 'bed' } },
  rain_collector: { id: 'rain_collector', name: '雨水收集器', category: 'block', stackSize: 8, placeBlock: BLOCK.RAIN_COLLECTOR, icon: { type: 'block', tex: 'collector_side' } },

  // === Materials ===
  stick: { id: 'stick', name: '木棍', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#9c6b39', shape: 'stick' } },
  fiber: { id: 'fiber', name: '植物纤维', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#7cb548', shape: 'fiber' } },
  palm_frond: { id: 'palm_frond', name: '椰叶', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#4f9d3a', shape: 'leaf' } },
  coal: { id: 'coal', name: '煤炭', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#2b2d34', shape: 'lump' } },
  iron_ore_raw: { id: 'iron_ore_raw', name: '粗铁矿', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#b68a6b', shape: 'lump' } },
  gold_ore_raw: { id: 'gold_ore_raw', name: '粗金矿', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#e9c144', shape: 'lump' } },
  iron_ingot: { id: 'iron_ingot', name: '铁锭', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#cfd6de', shape: 'ingot' } },
  gold_ingot: { id: 'gold_ingot', name: '金锭', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#f6d04d', shape: 'ingot' } },
  clay_ball: { id: 'clay_ball', name: '黏土团', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#8f98a6', shape: 'round' } },
  wheat: { id: 'wheat', name: '小麦', category: 'material', stackSize: 64, icon: { type: 'sprite', color: '#e6c34d', shape: 'wheat' } },
  coconut_item: { id: 'coconut_item', name: '完整椰子', category: 'food', stackSize: 32, food: { hunger: 12, thirst: 26, health: 4 }, icon: { type: 'sprite', color: '#7a4b26', shape: 'coconut' } },

  // === Seeds & Saplings ===
  wheat_seeds: { id: 'wheat_seeds', name: '小麦种子', category: 'seed', stackSize: 64, plantBlock: BLOCK.WHEAT_CROP, icon: { type: 'sprite', color: '#9cc44a', shape: 'seeds' } },
  berry_seeds: { id: 'berry_seeds', name: '浆果种子', category: 'seed', stackSize: 64, plantBlock: BLOCK.BERRY_BUSH, icon: { type: 'sprite', color: '#d84b68', shape: 'seeds' } },
  palm_sapling: { id: 'palm_sapling', name: '椰子树苗', category: 'seed', stackSize: 32, plantBlock: BLOCK.PALM_SAPLING, icon: { type: 'sprite', color: '#58b347', shape: 'sapling' } },

  // === Food & Drink ===
  coconut_drink: { id: 'coconut_drink', name: '椰子水', category: 'drink', stackSize: 16, food: { hunger: 8, thirst: 42, health: 6 }, icon: { type: 'sprite', color: '#e5f3f7', shape: 'bottle' } },
  berries: { id: 'berries', name: '热带浆果', category: 'food', stackSize: 32, food: { hunger: 12, thirst: 10, health: 4 }, icon: { type: 'sprite', color: '#df3f5a', shape: 'berries' } },
  raw_fish: { id: 'raw_fish', name: '生海鱼', category: 'food', stackSize: 32, food: { hunger: 12, thirst: 0, health: 2 }, icon: { type: 'sprite', color: '#5c9bc4', shape: 'fish' } },
  cooked_fish: { id: 'cooked_fish', name: '烤海鱼', category: 'food', stackSize: 32, food: { hunger: 34, thirst: 0, health: 14 }, icon: { type: 'sprite', color: '#d38742', shape: 'fish' } },
  tropical_fish: { id: 'tropical_fish', name: '生热带鱼', category: 'food', stackSize: 32, food: { hunger: 14, thirst: 0, health: 4 }, icon: { type: 'sprite', color: '#f38c2c', shape: 'fish' } },
  cooked_tropical_fish: { id: 'cooked_tropical_fish', name: '烤热带鱼', category: 'food', stackSize: 32, food: { hunger: 40, thirst: 0, health: 18 }, icon: { type: 'sprite', color: '#e8a238', shape: 'fish' } },
  raw_crab: { id: 'raw_crab', name: '生蟹肉', category: 'food', stackSize: 32, food: { hunger: 14, thirst: 0, health: 2 }, icon: { type: 'sprite', color: '#e0583c', shape: 'meat' } },
  cooked_crab: { id: 'cooked_crab', name: '烤蟹肉', category: 'food', stackSize: 32, food: { hunger: 36, thirst: 0, health: 16 }, icon: { type: 'sprite', color: '#f27c44', shape: 'meat' } },
  raw_meat: { id: 'raw_meat', name: '生鲜肉', category: 'food', stackSize: 32, food: { hunger: 16, thirst: 0, health: 2 }, icon: { type: 'sprite', color: '#c85a62', shape: 'meat' } },
  cooked_meat: { id: 'cooked_meat', name: '烤肉排', category: 'food', stackSize: 32, food: { hunger: 44, thirst: 0, health: 22 }, icon: { type: 'sprite', color: '#8f4c2c', shape: 'meat' } },
  bread: { id: 'bread', name: '烤面包', category: 'food', stackSize: 32, food: { hunger: 36, thirst: -4, health: 14 }, icon: { type: 'sprite', color: '#d7a252', shape: 'bread' } },
  island_stew: { id: 'island_stew', name: '海岛鲜炖汤', category: 'food', stackSize: 16, food: { hunger: 56, thirst: 36, health: 32, warmth: 35 }, icon: { type: 'sprite', color: '#f2b144', shape: 'bowl' } },
  glass_bottle: { id: 'glass_bottle', name: '空玻璃瓶', category: 'special', stackSize: 16, container: 'empty', icon: { type: 'sprite', color: '#b7e7f2', shape: 'bottle' } },
  saltwater_bottle: { id: 'saltwater_bottle', name: '海水瓶', category: 'special', stackSize: 16, container: 'saltwater', icon: { type: 'sprite', color: '#2ea0b8', shape: 'bottle' } },
  fresh_water: { id: 'fresh_water', name: '淡水瓶', category: 'drink', stackSize: 16, food: { hunger: 0, thirst: 48, health: 6 }, returnItem: 'glass_bottle', icon: { type: 'sprite', color: '#5ecbff', shape: 'bottle' } },

  // === Buckets ===
  wooden_bucket: { id: 'wooden_bucket', name: '空木桶', category: 'special', stackSize: 8, container: 'empty', icon: { type: 'sprite', color: '#a87442', shape: 'bucket' } },
  water_bucket: { id: 'water_bucket', name: '淡水木桶', category: 'special', stackSize: 4, container: 'freshwater', icon: { type: 'sprite', color: '#47b8f0', shape: 'bucket' } },
  iron_bucket: { id: 'iron_bucket', name: '铁桶', category: 'special', stackSize: 8, container: 'empty', icon: { type: 'sprite', color: '#c4cdd6', shape: 'bucket' } },

  // === Wood Tools (tier 1) ===
  wood_axe: { id: 'wood_axe', name: '木斧', category: 'tool', stackSize: 1, toolType: 'axe', tier: 1, speed: 2.2, durability: 65, damage: 4, icon: { type: 'sprite', color: '#b3824c', shape: 'axe' } },
  wood_pickaxe: { id: 'wood_pickaxe', name: '木镐', category: 'tool', stackSize: 1, toolType: 'pickaxe', tier: 1, speed: 2.2, durability: 65, damage: 3, icon: { type: 'sprite', color: '#b3824c', shape: 'pickaxe' } },
  wood_shovel: { id: 'wood_shovel', name: '木锹', category: 'tool', stackSize: 1, toolType: 'shovel', tier: 1, speed: 2.3, durability: 65, damage: 3, icon: { type: 'sprite', color: '#b3824c', shape: 'shovel' } },
  wood_hoe: { id: 'wood_hoe', name: '木锄', category: 'tool', stackSize: 1, toolType: 'hoe', tier: 1, speed: 1.5, durability: 60, damage: 2, icon: { type: 'sprite', color: '#b3824c', shape: 'hoe' } },

  // === Stone Tools (tier 2) ===
  stone_axe: { id: 'stone_axe', name: '石斧', category: 'tool', stackSize: 1, toolType: 'axe', tier: 2, speed: 3.4, durability: 140, damage: 6, icon: { type: 'sprite', color: '#8f969e', shape: 'axe' } },
  stone_pickaxe: { id: 'stone_pickaxe', name: '石镐', category: 'tool', stackSize: 1, toolType: 'pickaxe', tier: 2, speed: 3.5, durability: 140, damage: 5, icon: { type: 'sprite', color: '#8f969e', shape: 'pickaxe' } },
  stone_shovel: { id: 'stone_shovel', name: '石锹', category: 'tool', stackSize: 1, toolType: 'shovel', tier: 2, speed: 3.6, durability: 140, damage: 4, icon: { type: 'sprite', color: '#8f969e', shape: 'shovel' } },
  stone_hoe: { id: 'stone_hoe', name: '石锄', category: 'tool', stackSize: 1, toolType: 'hoe', tier: 2, speed: 2.0, durability: 130, damage: 3, icon: { type: 'sprite', color: '#8f969e', shape: 'hoe' } },

  // === Iron Tools (tier 3) ===
  iron_axe: { id: 'iron_axe', name: '铁斧', category: 'tool', stackSize: 1, toolType: 'axe', tier: 3, speed: 5.2, durability: 280, damage: 8, icon: { type: 'sprite', color: '#dce4ec', shape: 'axe' } },
  iron_pickaxe: { id: 'iron_pickaxe', name: '铁镐', category: 'tool', stackSize: 1, toolType: 'pickaxe', tier: 3, speed: 5.4, durability: 280, damage: 7, icon: { type: 'sprite', color: '#dce4ec', shape: 'pickaxe' } },
  iron_shovel: { id: 'iron_shovel', name: '铁锹', category: 'tool', stackSize: 1, toolType: 'shovel', tier: 3, speed: 5.5, durability: 280, damage: 6, icon: { type: 'sprite', color: '#dce4ec', shape: 'shovel' } },
  iron_hoe: { id: 'iron_hoe', name: '铁锄', category: 'tool', stackSize: 1, toolType: 'hoe', tier: 3, speed: 2.8, durability: 240, damage: 4, icon: { type: 'sprite', color: '#dce4ec', shape: 'hoe' } },

  // === Special Exploration & Fishing ===
  fishing_rod: { id: 'fishing_rod', name: '海岛鱼竿', category: 'special', stackSize: 1, toolType: 'rod', durability: 80, icon: { type: 'sprite', color: '#b5844d', shape: 'rod' } },
  wooden_raft: { id: 'wooden_raft', name: '木筏', category: 'special', stackSize: 4, deployable: 'raft', icon: { type: 'sprite', color: '#c48f52', shape: 'raft' } },
  compass: { id: 'compass', name: '探险指南针', category: 'special', stackSize: 1, icon: { type: 'sprite', color: '#e25c4b', shape: 'compass' } }
};

export function getItemDef(id) {
  return ITEM_DEFS[id] || null;
}

export function isConsumable(id) {
  const def = getItemDef(id);
  return Boolean(def && def.food);
}

export function isPlaceable(id) {
  const def = getItemDef(id);
  return Boolean(def && typeof def.placeBlock === 'number');
}

export function isPlantable(id) {
  const def = getItemDef(id);
  return Boolean(def && typeof def.plantBlock === 'number');
}
