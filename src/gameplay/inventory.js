import { getItemDef } from '../data/items.js';

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 36; // 0..8 hotbar, 9..35 bag

export class Inventory {
  constructor() {
    this.slots = new Array(INVENTORY_SIZE).fill(null);
    this.selected = 0;
  }

  getSelectedSlot() {
    return this.slots[this.selected];
  }

  getSelectedItemId() {
    return this.slots[this.selected]?.item || null;
  }

  setSelected(index) {
    this.selected = ((index % HOTBAR_SIZE) + HOTBAR_SIZE) % HOTBAR_SIZE;
  }

  countItem(itemId) {
    let total = 0;
    for (const s of this.slots) {
      if (s && s.item === itemId) total += s.count;
    }
    return total;
  }

  addItem(itemId, count = 1, durability = null) {
    const def = getItemDef(itemId);
    if (!def || count <= 0) return count;
    const maxStack = def.stackSize || 1;
    let remaining = count;

    // 1. Merge into existing partial stacks
    if (maxStack > 1) {
      for (let i = 0; i < this.slots.length && remaining > 0; i++) {
        const s = this.slots[i];
        if (s && s.item === itemId && s.count < maxStack) {
          const take = Math.min(remaining, maxStack - s.count);
          s.count += take;
          remaining -= take;
        }
      }
    }

    // 2. Place into empty slots
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (!this.slots[i]) {
        const take = Math.min(remaining, maxStack);
        const entry = { item: itemId, count: take };
        if (typeof def.durability === 'number') {
          entry.durability = durability ?? def.durability;
        }
        this.slots[i] = entry;
        remaining -= take;
      }
    }
    return remaining; // 0 means all added
  }

  consumeItem(itemId, count = 1) {
    if (this.countItem(itemId) < count) return false;
    let remaining = count;
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const s = this.slots[i];
      if (!s || s.item !== itemId) continue;
      const take = Math.min(remaining, s.count);
      s.count -= take;
      remaining -= take;
      if (s.count <= 0) this.slots[i] = null;
    }
    return true;
  }

  consumeSelected(count = 1) {
    const s = this.slots[this.selected];
    if (!s || s.count < count) return false;
    s.count -= count;
    if (s.count <= 0) this.slots[this.selected] = null;
    return true;
  }

  damageSelectedTool(amount = 1) {
    const s = this.slots[this.selected];
    if (!s || typeof s.durability !== 'number') return false;
    s.durability -= amount;
    if (s.durability <= 0) {
      this.slots[this.selected] = null;
      return true; // tool broke
    }
    return false;
  }

  swapSlots(a, b) {
    if (a < 0 || a >= INVENTORY_SIZE || b < 0 || b >= INVENTORY_SIZE || a === b) return;
    const sa = this.slots[a];
    const sb = this.slots[b];
    if (sa && sb && sa.item === sb.item) {
      const maxStack = getItemDef(sa.item)?.stackSize || 1;
      if (maxStack > 1 && sb.count < maxStack) {
        const move = Math.min(sa.count, maxStack - sb.count);
        sb.count += move;
        sa.count -= move;
        if (sa.count <= 0) this.slots[a] = null;
        return;
      }
    }
    this.slots[a] = sb;
    this.slots[b] = sa;
  }

  canCraft(recipe, nearbyStations = {}) {
    if (!recipe) return false;
    if (recipe.station !== 'hand' && !nearbyStations[recipe.station]) return false;
    for (const inp of recipe.inputs) {
      if (this.countItem(inp.item) < inp.count) return false;
    }
    return true;
  }

  craft(recipe, nearbyStations = {}) {
    if (!this.canCraft(recipe, nearbyStations)) return false;
    for (const inp of recipe.inputs) {
      this.consumeItem(inp.item, inp.count);
    }
    const left = this.addItem(recipe.output.item, recipe.output.count);
    return left === 0;
  }

  exportState() {
    return {
      selected: this.selected,
      slots: this.slots.map((s) => (s ? { ...s } : null))
    };
  }

  applyState(state) {
    if (!state) return;
    if (Array.isArray(state.slots)) {
      this.slots = new Array(INVENTORY_SIZE).fill(null);
      for (let i = 0; i < Math.min(INVENTORY_SIZE, state.slots.length); i++) {
        this.slots[i] = state.slots[i] ? { ...state.slots[i] } : null;
      }
    }
    if (typeof state.selected === 'number') {
      this.setSelected(state.selected);
    }
  }
}

export function transferBetweenContainers(fromSlots, fromIdx, toSlots) {
  const src = fromSlots[fromIdx];
  if (!src) return false;
  const def = getItemDef(src.item);
  const maxStack = def?.stackSize || 1;
  let remaining = src.count;

  if (maxStack > 1) {
    for (let i = 0; i < toSlots.length && remaining > 0; i++) {
      const dst = toSlots[i];
      if (dst && dst.item === src.item && dst.count < maxStack) {
        const take = Math.min(remaining, maxStack - dst.count);
        dst.count += take;
        remaining -= take;
      }
    }
  }
  for (let i = 0; i < toSlots.length && remaining > 0; i++) {
    if (!toSlots[i]) {
      const take = Math.min(remaining, maxStack);
      const entry = { item: src.item, count: take };
      if (typeof src.durability === 'number') entry.durability = src.durability;
      toSlots[i] = entry;
      remaining -= take;
    }
  }

  if (remaining === 0) {
    fromSlots[fromIdx] = null;
  } else {
    src.count = remaining;
  }
  return remaining !== src.count;
}
