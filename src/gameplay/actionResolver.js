import { BLOCK, getBlockDef, isInteractiveBlock, isLiquidBlock } from '../data/blocks.js';
import { getItemDef, isConsumable, isPlaceable, isPlantable } from '../data/items.js';

// Pure deterministic priority resolver for the unified Left-Click action.
// Returns { type, label, ... } used BOTH for live HUD prompt beneath crosshair AND for executing Left-Click.

export function resolveLeftClickAction(ctx) {
  const {
    heldItemId,
    targetBlock,      // solid/interactive block hit within player reach
    waterTarget,      // liquid block hit within longer range (for fishing/raft/bucket)
    wildlifeTarget,   // critter hit within reach
    fishingActive,
    fishingBiting,
    sneaking,
    targetMeta = 0
  } = ctx;

  const itemDef = heldItemId ? getItemDef(heldItemId) : null;
  const blockDef = targetBlock ? getBlockDef(targetBlock.blockId) : null;
  const canInteractStation = Boolean(targetBlock && isInteractiveBlock(targetBlock.blockId) && !sneaking);

  // 1. Active fishing bobber always reels in on Left-Click
  if (fishingActive) {
    return {
      type: 'reel',
      label: fishingBiting ? '左键 立刻收竿！（咬钩啦！）' : '左键 收回鱼线'
    };
  }

  // 2. Consumables (food & drink) — interact with station if aimed & not sneaking, else eat/drink
  if (itemDef && isConsumable(heldItemId)) {
    if (canInteractStation) {
      return makeStationAction(targetBlock, blockDef, targetMeta);
    }
    return {
      type: 'consume',
      itemId: heldItemId,
      label: `左键 ${itemDef.category === 'drink' ? '饮用' : '食用'} ${itemDef.name}`
    };
  }

  // 3. Fishing rod casts into water
  if (heldItemId === 'fishing_rod') {
    if (waterTarget && isLiquidBlock(waterTarget.blockId)) {
      return {
        type: 'cast_rod',
        target: waterTarget,
        label: '左键 抛竿钓鱼'
      };
    }
    if (canInteractStation) {
      return makeStationAction(targetBlock, blockDef, targetMeta);
    }
    return { type: 'none', label: '瞄准水面按左键抛竿钓鱼' };
  }

  // 4. Rideable wooden raft deploys on water
  if (heldItemId === 'wooden_raft') {
    if (waterTarget && isLiquidBlock(waterTarget.blockId)) {
      return {
        type: 'deploy_raft',
        target: waterTarget,
        label: '左键 投放木筏'
      };
    }
    if (canInteractStation) {
      return makeStationAction(targetBlock, blockDef, targetMeta);
    }
    return { type: 'none', label: '瞄准水面按左键投放木筏' };
  }

  // 5. Hoe tills grass / dirt into farmland
  if (itemDef && itemDef.toolType === 'hoe') {
    if (targetBlock && (targetBlock.blockId === BLOCK.GRASS || targetBlock.blockId === BLOCK.DIRT)) {
      return {
        type: 'till',
        target: targetBlock,
        label: '左键 开垦耕地'
      };
    }
  }

  // 6. Buckets & glass bottles scoop / hydrate
  if (itemDef && itemDef.container === 'empty') {
    if (targetBlock && targetBlock.blockId === BLOCK.RAIN_COLLECTOR) {
      return {
        type: 'scoop_collector',
        target: targetBlock,
        label: '左键 从集水桶取淡水'
      };
    }
    if (waterTarget && isLiquidBlock(waterTarget.blockId)) {
      const isFresh = waterTarget.blockId === BLOCK.FRESHWATER;
      return {
        type: 'scoop_water',
        target: waterTarget,
        isFresh,
        label: isFresh ? '左键 盛取淡水' : '左键 盛取海水'
      };
    }
  }
  if (itemDef && itemDef.container === 'freshwater') {
    if (targetBlock && targetBlock.blockId === BLOCK.FARMLAND_DRY) {
      return {
        type: 'water_farm',
        target: targetBlock,
        label: '左键 浇灌耕地'
      };
    }
  }

  // 7. Seeds & palm saplings plant onto valid terrain
  if (itemDef && isPlantable(heldItemId)) {
    if (targetBlock) {
      const b = targetBlock.blockId;
      if (heldItemId === 'wheat_seeds' && (b === BLOCK.FARMLAND_DRY || b === BLOCK.FARMLAND_WET)) {
        return { type: 'plant', target: targetBlock, blockId: BLOCK.WHEAT_CROP, label: '左键 播种小麦' };
      }
      if (heldItemId === 'berry_seeds' && (b === BLOCK.GRASS || b === BLOCK.DIRT)) {
        return { type: 'plant', target: targetBlock, blockId: BLOCK.BERRY_BUSH, label: '左键 种植浆果' };
      }
      if (heldItemId === 'palm_sapling' && (b === BLOCK.SAND || b === BLOCK.GRASS || b === BLOCK.DIRT)) {
        return { type: 'plant', target: targetBlock, blockId: BLOCK.PALM_SAPLING, label: '左键 栽种椰树苗' };
      }
    }
  }

  // 8. Placeable blocks — interact with station if not sneaking, else place on adjacent face
  if (itemDef && isPlaceable(heldItemId) && targetBlock) {
    if (canInteractStation) {
      return makeStationAction(targetBlock, blockDef, targetMeta);
    }
    return {
      type: 'place',
      itemId: heldItemId,
      placeBlockId: itemDef.placeBlock,
      target: targetBlock,
      label: `左键 放置 ${itemDef.name}`
    };
  }

  // 9. Tools / Materials / Empty Hand
  if (canInteractStation) {
    return makeStationAction(targetBlock, blockDef, targetMeta);
  }

  if (wildlifeTarget) {
    const names = { crab: '螃蟹', pig: '小猪', chicken: '小鸡' };
    return {
      type: 'attack',
      entity: wildlifeTarget,
      label: `左键 捕获 ${names[wildlifeTarget.type] || '动物'}`
    };
  }

  if (targetBlock && blockDef && blockDef.hardness < Infinity) {
    const verb = blockDef.preferredTool === 'axe' ? '砍伐' : blockDef.preferredTool === 'pickaxe' ? '挖掘' : '采集';
    return {
      type: 'mine',
      target: targetBlock,
      label: `左键 ${verb} ${blockDef.name}`
    };
  }

  return { type: 'none', label: '' };
}

function makeStationAction(targetBlock, blockDef, targetMeta) {
  const b = targetBlock.blockId;
  if (b === BLOCK.WORKBENCH) return { type: 'interact', station: 'workbench', target: targetBlock, label: '左键 打开工作台（Ctrl+左键拆回）' };
  if (b === BLOCK.CAMPFIRE) return { type: 'interact', station: 'campfire', target: targetBlock, label: '左键 使用篝火烹饪（Ctrl+左键拆回）' };
  if (b === BLOCK.FURNACE) return { type: 'interact', station: 'furnace', target: targetBlock, label: '左键 使用熔炉冶炼（Ctrl+左键拆回）' };
  if (b === BLOCK.CHEST || b === BLOCK.TREASURE_CHEST) return { type: 'interact', station: 'chest', target: targetBlock, label: `左键 打开${blockDef.name}（Ctrl+左键拆回）` };
  if (b === BLOCK.DOOR_WOOD) return { type: 'interact', station: 'door', target: targetBlock, label: (targetMeta & 4) ? '左键 关门（Ctrl+左键拆回）' : '左键 开门（Ctrl+左键拆回）' };
  if (b === BLOCK.BED) return { type: 'interact', station: 'bed', target: targetBlock, label: '左键 睡觉跳过黑夜 / 设重生点' };
  if (b === BLOCK.RAIN_COLLECTOR) return { type: 'interact', station: 'collector', target: targetBlock, label: '左键 查看集水桶（拿空瓶/桶取水）' };
  if (b === BLOCK.BERRY_BUSH) {
    return (targetMeta & 1)
      ? { type: 'interact', station: 'berry', target: targetBlock, label: '左键 采摘热带浆果' }
      : { type: 'mine', target: targetBlock, label: '左键 清除浆果丛（生长中）' };
  }
  if (b === BLOCK.WHEAT_CROP) {
    return (targetMeta & 3) >= 3
      ? { type: 'interact', station: 'wheat', target: targetBlock, label: '左键 收割成熟小麦' }
      : { type: 'mine', target: targetBlock, label: '左键 清除未熟小麦' };
  }
  return { type: 'mine', target: targetBlock, label: `左键 采集 ${blockDef?.name || '方块'}` };
}
