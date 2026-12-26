import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK } from '../src/data/blocks.js';
import { World } from '../src/world/world.js';
import { packLight } from '../src/world/lighting.js';
import { buildChunkMeshData } from '../src/render/chunkMesher.js';

test('isolated solid cube emits exactly 6 faces (24 vertices, 36 indices)', () => {
  const world = new World();
  world.setBlockRaw(8, 20, 8, BLOCK.PLANKS);
  world.setLightPacked(8, 21, 8, packLight(15, 0));
  const mesh = buildChunkMeshData(world, 0, 0);
  assert.equal(mesh.opaque.vertexCount, 24);
  assert.equal(mesh.opaque.indices.length, 36);
  assert.equal(mesh.water.vertexCount, 0);
});

test('hidden-face culling completely removes fully buried solid block faces', () => {
  const world = new World();
  // 3x3x3 solid cube -> center block (8,20,8) is completely enclosed
  for (let y = 19; y <= 21; y++) {
    for (let z = 7; z <= 9; z++) {
      for (let x = 7; x <= 9; x++) {
        world.setBlockRaw(x, y, z, BLOCK.STONE);
      }
    }
  }
  const mesh = buildChunkMeshData(world, 0, 0);
  // Outer surface of 3x3x3 = 6 * 9 = 54 visible faces (NOT 27 * 6 = 162)
  assert.equal(mesh.opaque.vertexCount, 54 * 4);
  for (let i = 0; i < mesh.opaque.colors.length; i++) {
    const c = mesh.opaque.colors[i];
    assert.ok(c >= 0 && c <= 1, `vertex color out of [0,1]: ${c}`);
  }
});

test('water mesh is separated from opaque geometry and emits top surface only', () => {
  const world = new World();
  world.setBlockRaw(4, 19, 4, BLOCK.WATER);
  world.setBlockRaw(4, 20, 4, BLOCK.WATER);
  const mesh = buildChunkMeshData(world, 0, 0);
  assert.equal(mesh.opaque.vertexCount, 0);
  assert.equal(mesh.water.vertexCount, 4);
  assert.equal(mesh.water.indices.length, 6);
});
