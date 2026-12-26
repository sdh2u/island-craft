// Categorized one-click crafting & station-cooking recipes.
// Stations: 'hand' | 'workbench' | 'campfire' | 'furnace'

export const RECIPE_CATEGORIES = [
  { id: 'basics', label: '基础' },
  { id: 'tools', label: '工具' },
  { id: 'building', label: '建筑' },
  { id: 'farming_fishing', label: '农渔探险' },
  { id: 'cooking', label: '烹饪冶炼' }
];

export const STATION_LABELS = {
  hand: '随身制作',
  workbench: '工作台',
  campfire: '篝火',
  furnace: '熔炉'
};

export const RECIPES = [
  // === Basics (hand) ===
  {
    id: 'planks_from_palm',
    category: 'basics',
    station: 'hand',
    name: '木板（椰木）',
    inputs: [{ item: 'palm_log', count: 1 }],
    output: { item: 'planks', count: 4 }
  },
  {
    id: 'planks_from_oak',
    category: 'basics',
    station: 'hand',
    name: '木板（雨林木）',
    inputs: [{ item: 'oak_log', count: 1 }],
    output: { item: 'planks', count: 4 }
  },
  {
    id: 'sticks',
    category: 'basics',
    station: 'hand',
    name: '木棍',
    inputs: [{ item: 'planks', count: 2 }],
    output: { item: 'stick', count: 4 }
  },
  {
    id: 'coconut_drink',
    category: 'basics',
    station: 'hand',
    name: '椰子水',
    inputs: [{ item: 'coconut_item', count: 1 }],
    output: { item: 'coconut_drink', count: 1 }
  },
  {
    id: 'workbench',
    category: 'basics',
    station: 'hand',
    name: '工作台',
    inputs: [{ item: 'planks', count: 4 }],
    output: { item: 'workbench', count: 1 }
  },
  {
    id: 'torch',
    category: 'basics',
    station: 'hand',
    name: '火把',
    inputs: [
      { item: 'stick', count: 1 },
      { item: 'fiber', count: 1 }
    ],
    output: { item: 'torch', count: 4 }
  },
  {
    id: 'torch_coal',
    category: 'basics',
    station: 'hand',
    name: '火把（煤炭）',
    inputs: [
      { item: 'stick', count: 1 },
      { item: 'coal', count: 1 }
    ],
    output: { item: 'torch', count: 6 }
  },
  {
    id: 'campfire',
    category: 'basics',
    station: 'hand',
    name: '篝火',
    inputs: [
      { item: 'stick', count: 3 },
      { item: 'planks', count: 2 },
      { item: 'fiber', count: 2 }
    ],
    output: { item: 'campfire', count: 1 }
  },

  // === Tools (workbench) ===
  {
    id: 'wood_axe',
    category: 'tools',
    station: 'workbench',
    name: '木斧',
    inputs: [
      { item: 'planks', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'wood_axe', count: 1 }
  },
  {
    id: 'wood_pickaxe',
    category: 'tools',
    station: 'workbench',
    name: '木镐',
    inputs: [
      { item: 'planks', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'wood_pickaxe', count: 1 }
  },
  {
    id: 'wood_shovel',
    category: 'tools',
    station: 'workbench',
    name: '木锹',
    inputs: [
      { item: 'planks', count: 1 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'wood_shovel', count: 1 }
  },
  {
    id: 'wood_hoe',
    category: 'tools',
    station: 'workbench',
    name: '木锄',
    inputs: [
      { item: 'planks', count: 2 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'wood_hoe', count: 1 }
  },
  {
    id: 'stone_axe',
    category: 'tools',
    station: 'workbench',
    name: '石斧',
    inputs: [
      { item: 'cobblestone', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'stone_axe', count: 1 }
  },
  {
    id: 'stone_pickaxe',
    category: 'tools',
    station: 'workbench',
    name: '石镐',
    inputs: [
      { item: 'cobblestone', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'stone_pickaxe', count: 1 }
  },
  {
    id: 'stone_shovel',
    category: 'tools',
    station: 'workbench',
    name: '石锹',
    inputs: [
      { item: 'cobblestone', count: 1 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'stone_shovel', count: 1 }
  },
  {
    id: 'stone_hoe',
    category: 'tools',
    station: 'workbench',
    name: '石锄',
    inputs: [
      { item: 'cobblestone', count: 2 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'stone_hoe', count: 1 }
  },
  {
    id: 'iron_axe',
    category: 'tools',
    station: 'workbench',
    name: '铁斧',
    inputs: [
      { item: 'iron_ingot', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'iron_axe', count: 1 }
  },
  {
    id: 'iron_pickaxe',
    category: 'tools',
    station: 'workbench',
    name: '铁镐',
    inputs: [
      { item: 'iron_ingot', count: 3 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'iron_pickaxe', count: 1 }
  },
  {
    id: 'iron_shovel',
    category: 'tools',
    station: 'workbench',
    name: '铁锹',
    inputs: [
      { item: 'iron_ingot', count: 1 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'iron_shovel', count: 1 }
  },
  {
    id: 'iron_hoe',
    category: 'tools',
    station: 'workbench',
    name: '铁锄',
    inputs: [
      { item: 'iron_ingot', count: 2 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'iron_hoe', count: 1 }
  },

  // === Building ===
  {
    id: 'stone_bricks',
    category: 'building',
    station: 'workbench',
    name: '石砖',
    inputs: [{ item: 'cobblestone', count: 4 }],
    output: { item: 'stone_bricks', count: 4 }
  },
  {
    id: 'thatch',
    category: 'building',
    station: 'hand',
    name: '茅草顶',
    inputs: [{ item: 'palm_frond', count: 2 }],
    output: { item: 'thatch', count: 4 }
  },
  {
    id: 'thatch_fiber',
    category: 'building',
    station: 'hand',
    name: '茅草顶（纤维）',
    inputs: [{ item: 'fiber', count: 3 }],
    output: { item: 'thatch', count: 4 }
  },
  {
    id: 'furnace',
    category: 'building',
    station: 'workbench',
    name: '熔炉',
    inputs: [{ item: 'cobblestone', count: 8 }],
    output: { item: 'furnace', count: 1 }
  },
  {
    id: 'chest',
    category: 'building',
    station: 'workbench',
    name: '储物箱',
    inputs: [{ item: 'planks', count: 6 }],
    output: { item: 'chest', count: 1 }
  },
  {
    id: 'door_wood',
    category: 'building',
    station: 'workbench',
    name: '木门',
    inputs: [{ item: 'planks', count: 4 }],
    output: { item: 'door_wood', count: 2 }
  },
  {
    id: 'stairs_wood',
    category: 'building',
    station: 'workbench',
    name: '木楼梯',
    inputs: [{ item: 'planks', count: 4 }],
    output: { item: 'stairs_wood', count: 4 }
  },
  {
    id: 'fence_wood',
    category: 'building',
    station: 'workbench',
    name: '木栅栏',
    inputs: [
      { item: 'planks', count: 2 },
      { item: 'stick', count: 2 }
    ],
    output: { item: 'fence_wood', count: 4 }
  },
  {
    id: 'bed',
    category: 'building',
    station: 'workbench',
    name: '木床（设重生点/跳黑夜）',
    inputs: [
      { item: 'planks', count: 4 },
      { item: 'fiber', count: 4 }
    ],
    output: { item: 'bed', count: 1 }
  },
  {
    id: 'rain_collector',
    category: 'building',
    station: 'workbench',
    name: '雨水收集器',
    inputs: [
      { item: 'planks', count: 4 },
      { item: 'palm_frond', count: 3 }
    ],
    output: { item: 'rain_collector', count: 1 }
  },

  // === Farming, Fishing & Exploration ===
  {
    id: 'fishing_rod',
    category: 'farming_fishing',
    station: 'workbench',
    name: '海岛鱼竿',
    inputs: [
      { item: 'stick', count: 3 },
      { item: 'fiber', count: 2 }
    ],
    output: { item: 'fishing_rod', count: 1 }
  },
  {
    id: 'wooden_bucket',
    category: 'farming_fishing',
    station: 'workbench',
    name: '空木桶',
    inputs: [{ item: 'planks', count: 3 }],
    output: { item: 'wooden_bucket', count: 1 }
  },
  {
    id: 'iron_bucket',
    category: 'farming_fishing',
    station: 'workbench',
    name: '铁桶',
    inputs: [{ item: 'iron_ingot', count: 3 }],
    output: { item: 'iron_bucket', count: 1 }
  },
  {
    id: 'wooden_raft',
    category: 'farming_fishing',
    station: 'workbench',
    name: '可驾驶木筏',
    inputs: [
      { item: 'planks', count: 6 },
      { item: 'palm_frond', count: 2 },
      { item: 'fiber', count: 3 }
    ],
    output: { item: 'wooden_raft', count: 1 }
  },
  {
    id: 'compass',
    category: 'farming_fishing',
    station: 'workbench',
    name: '探险指南针',
    inputs: [
      { item: 'iron_ingot', count: 2 },
      { item: 'gold_ingot', count: 1 }
    ],
    output: { item: 'compass', count: 1 }
  },
  {
    id: 'glass_bottle',
    category: 'farming_fishing',
    station: 'workbench',
    name: '空玻璃瓶',
    inputs: [{ item: 'glass', count: 2 }],
    output: { item: 'glass_bottle', count: 3 }
  },

  // === Cooking (campfire) & Smelting (furnace) ===
  {
    id: 'cook_fish',
    category: 'cooking',
    station: 'campfire',
    name: '烤海鱼',
    cookTimeSec: 4,
    inputs: [{ item: 'raw_fish', count: 1 }],
    output: { item: 'cooked_fish', count: 1 }
  },
  {
    id: 'cook_tropical_fish',
    category: 'cooking',
    station: 'campfire',
    name: '烤热带鱼',
    cookTimeSec: 4,
    inputs: [{ item: 'tropical_fish', count: 1 }],
    output: { item: 'cooked_tropical_fish', count: 1 }
  },
  {
    id: 'cook_crab',
    category: 'cooking',
    station: 'campfire',
    name: '烤蟹肉',
    cookTimeSec: 4,
    inputs: [{ item: 'raw_crab', count: 1 }],
    output: { item: 'cooked_crab', count: 1 }
  },
  {
    id: 'cook_meat',
    category: 'cooking',
    station: 'campfire',
    name: '烤肉排',
    cookTimeSec: 5,
    inputs: [{ item: 'raw_meat', count: 1 }],
    output: { item: 'cooked_meat', count: 1 }
  },
  {
    id: 'boil_water',
    category: 'cooking',
    station: 'campfire',
    name: '蒸馏淡水瓶',
    cookTimeSec: 3,
    inputs: [{ item: 'saltwater_bottle', count: 1 }],
    output: { item: 'fresh_water', count: 1 }
  },
  {
    id: 'bake_bread',
    category: 'cooking',
    station: 'campfire',
    name: '烤面包',
    cookTimeSec: 5,
    inputs: [{ item: 'wheat', count: 2 }],
    output: { item: 'bread', count: 1 }
  },
  {
    id: 'island_stew',
    category: 'cooking',
    station: 'campfire',
    name: '海岛鲜炖汤',
    cookTimeSec: 6,
    inputs: [
      { item: 'raw_fish', count: 1 },
      { item: 'berries', count: 2 },
      { item: 'fresh_water', count: 1 }
    ],
    output: { item: 'island_stew', count: 1 }
  },
  {
    id: 'smelt_glass',
    category: 'cooking',
    station: 'furnace',
    name: '烧制海晶玻璃',
    cookTimeSec: 4,
    inputs: [{ item: 'sand', count: 1 }],
    output: { item: 'glass', count: 1 }
  },
  {
    id: 'smelt_iron',
    category: 'cooking',
    station: 'furnace',
    name: '熔炼铁锭',
    cookTimeSec: 5,
    inputs: [
      { item: 'iron_ore_raw', count: 1 },
      { item: 'coal', count: 1 }
    ],
    output: { item: 'iron_ingot', count: 1 }
  },
  {
    id: 'smelt_gold',
    category: 'cooking',
    station: 'furnace',
    name: '熔炼金锭',
    cookTimeSec: 6,
    inputs: [
      { item: 'gold_ore_raw', count: 1 },
      { item: 'coal', count: 1 }
    ],
    output: { item: 'gold_ingot', count: 1 }
  }
];

export function getRecipesByCategory(category) {
  if (!category || category === 'all') return RECIPES;
  return RECIPES.filter((r) => r.category === category);
}

export function getRecipesForStation(station) {
  return RECIPES.filter((r) => r.station === station);
}

export function getRecipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}
