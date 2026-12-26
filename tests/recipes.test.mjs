import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_DEFS } from '../src/data/blocks.js';
import { RECIPES } from '../src/data/recipes.js';
import { Inventory } from '../src/gameplay/inventory.js';

test('inventory stacking, consumption, swap, and durability', () => {
  const inv = new Inventory();
  assert.equal(inv.addItem('planks', 50), 0);
  assert.equal(inv.addItem('planks', 20), 0);
  assert.equal(inv.slots[0].count, 64);
  assert.equal(inv.slots[1].count, 6);
  assert.equal(inv.countItem('planks'), 70);
  assert.equal(inv.consumeItem('planks', 10), true);
  assert.equal(inv.countItem('planks'), 60);

  inv.setSelected(2);
  inv.addItem('wood_axe', 1);
  assert.equal(inv.slots[2].item, 'wood_axe');
  assert.equal(inv.damageSelectedTool(64), false);
  assert.equal(inv.damageSelectedTool(1), true); // broke
  assert.equal(inv.slots[2], null);
});

test('entire recipe graph is 100% reachable from naturally occurring island resources', () => {
  const known = new Set([
    // Natural block drops
    ...Object.values(BLOCK_DEFS).flatMap((b) => (b.drops || []).map((d) => d.item)),
    // Fishing, wildlife & freshwater scooping yields
    'raw_fish', 'tropical_fish', 'raw_crab', 'raw_meat', 'wheat', 'wheat_seeds',
    'saltwater_bottle', 'fresh_water', 'water_bucket'
  ]);
  const stations = new Set(['hand']);

  let progressed = true;
  while (progressed) {
    progressed = false;
    for (const r of RECIPES) {
      if (!stations.has(r.station)) continue;
      if (r.inputs.every((inp) => known.has(inp.item))) {
        if (!known.has(r.output.item)) {
          known.add(r.output.item);
          progressed = true;
        }
        if (['workbench', 'campfire', 'furnace'].includes(r.output.item) && !stations.has(r.output.item)) {
          stations.add(r.output.item);
          progressed = true;
        }
      }
    }
  }

  for (const r of RECIPES) {
    assert.ok(stations.has(r.station), `Station unreachable for recipe ${r.id}`);
    assert.ok(known.has(r.output.item), `Recipe output unreachable: ${r.id} -> ${r.output.item}`);
  }
});
