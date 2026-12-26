import * as THREE from 'three';
import { BLOCK, getBlockDef } from './data/blocks.js';
import { getItemDef } from './data/items.js';
import { getRecipeById } from './data/recipes.js';
import { CHUNKS_PER_AXIS, CHUNK_SIZE, SEA_LEVEL, LANDMARKS } from './world/constants.js';
import { generateArchipelagoWorld } from './world/generator.js';
import { coordKey, chunkKey } from './world/world.js';
import { buildTextureAtlasCanvas } from './render/textureAtlas.js';
import { buildChunkMeshData } from './render/chunkMesher.js';
import { TropicalEnvironment } from './render/environment.js';
import { PlayerVisual } from './render/playerVisual.js';
import { EntityRenderer } from './render/entities.js';
import { raycastVoxels } from './gameplay/raycast.js';
import { PlayerPhysics } from './gameplay/player.js';
import { Inventory } from './gameplay/inventory.js';
import { SurvivalSystem } from './gameplay/survival.js';
import { FarmingSystem } from './gameplay/farming.js';
import { FishingSystem } from './gameplay/fishing.js';
import { WildlifeSystem } from './gameplay/wildlife.js';
import { resolveLeftClickAction } from './gameplay/actionResolver.js';
import { DesktopControls } from './input/controls.js';
import { SoundEngine } from './audio/soundEngine.js';
import { SaveManager, makeSafeId } from './storage/saveManager.js';
import { UIManager } from './ui/uiManager.js';

class IslandCraftGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 420);

    // Atlas texture (pixel-sharp NearestFilter, no mipmaps)
    const atlasCanvas = buildTextureAtlasCanvas();
    this.atlasTexture = new THREE.CanvasTexture(atlasCanvas);
    this.atlasTexture.magFilter = THREE.NearestFilter;
    this.atlasTexture.minFilter = THREE.NearestFilter;
    this.atlasTexture.generateMipmaps = false;
    this.atlasTexture.colorSpace = THREE.SRGBColorSpace;

    this.opaqueMat = new THREE.MeshLambertMaterial({ map: this.atlasTexture, vertexColors: true });
    this.cutoutMat = new THREE.MeshLambertMaterial({ map: this.atlasTexture, vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide });

    this.world = generateArchipelagoWorld();
    this.env = new TropicalEnvironment(this.scene, this.world);
    this.player = new PlayerPhysics(this.world.spawn);
    this.inventory = new Inventory();
    this.survival = new SurvivalSystem();
    this.farming = new FarmingSystem();
    this.fishing = new FishingSystem();
    this.wildlife = new WildlifeSystem();
    this.wildlife.populate(this.world);

    this.playerVisual = new PlayerVisual(this.scene, this.atlasTexture);
    this.entityRenderer = new EntityRenderer(this.scene);
    this.sound = new SoundEngine();
    this.saves = new SaveManager();

    this.chunkMeshes = new Map(); // chunkKey -> { group, opaque, cutout, water }
    this.renderDistance = 6;

    this.mode = 'title'; // 'title' | 'playing'
    this.activeSaveId = null;
    this.activeSaveName = '绿松石群岛';
    this.autoSaveTimer = 0;
    this.titleAngle = 0.6;
    this.elapsedSec = 0;

    // Mining state (supports both crisp tap-to-hit AND hold-to-mine)
    this.mineTargetKey = null;
    this.mineProgress = 0;
    this.mineCooldown = 0;
    this.currentAction = { type: 'none', label: '' };
    this.currentTargetBlock = null;

    this.ui = new UIManager({
      onNewGame: () => this.startNewGame(),
      onContinueLatest: () => this.continueLatest(),
      onLoadGame: (id) => this.loadGame(id),
      onDeleteSave: (id) => this.deleteGame(id),
      onImportJSON: (txt) => this.importSave(txt),
      onToggleInventory: () => this.toggleInventory(),
      onToggleMap: () => this.toggleMap(),
      onEscape: () => this.handleEscape(),
      onModalState: (open) => this.controls.setEnabled(this.mode === 'playing' && !open),
      onSelectHotbar: (i) => { this.inventory.setSelected(i); this.ui.renderHotbar(this.inventory); },
      onCraftRecipe: (r) => this.craftRecipe(r),
      onStartStationRecipe: (k, r) => this.startStationRecipe(k, r),
      onClaimStationOutput: (k, idx) => this.claimStationOutput(k, idx),
      onSaveNow: () => this.saveCurrent(true),
      onExportSave: () => this.exportCurrent(),
      onBackToTitle: () => this.backToTitle(),
      onRespawn: () => this.respawnPlayer(),
      onRefreshUI: () => this.refreshActiveModal(),
      onClickSound: () => this.sound.playClick(),
      onSettingsChange: (s) => this.applySettings(s)
    });

    this.controls = new DesktopControls(this.canvas, {
      onLook: (dyaw, dpitch) => {
        this.player.cameraYaw += dyaw;
        this.player.cameraPitch = Math.max(-1.25, Math.min(1.05, this.player.cameraPitch + dpitch));
      },
      onLeftDown: () => {
        this.sound.unlock();
        this.performLeftClick(true);
      },
      onLeftUp: () => {
        // Keep partial progress gently? Reset on release feels snappy for tap+hold
      },
      onToggleRaft: () => this.toggleRaft(),
      onHotbarSelect: (i) => {
        this.inventory.setSelected(i);
        this.ui.renderHotbar(this.inventory);
      },
      onHotbarStep: (dir) => {
        this.inventory.setSelected(this.inventory.selected + dir);
        this.ui.renderHotbar(this.inventory);
      },
      onToggleInventory: () => this.toggleInventory(),
      onToggleMap: () => this.toggleMap(),
      onEscape: () => this.handleEscape()
    });

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
    window.addEventListener('beforeunload', () => {
      if (this.mode === 'playing' && this.activeSaveId) {
        this.saveCurrent(false);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing' && this.activeSaveId) {
        this.saveCurrent(false);
      }
    });

    // Expose safe read-only debug snapshot for automated inspection
    window.__ISLAND_CRAFT__ = {
      getState: () => ({
        mode: this.mode,
        day: this.env.dayCount,
        time: this.env.getTimeString(),
        weather: this.env.isRaining ? 'rain' : 'clear',
        player: {
          x: Number(this.player.x.toFixed(2)),
          y: Number(this.player.y.toFixed(2)),
          z: Number(this.player.z.toFixed(2)),
          yaw: Number(this.player.cameraYaw.toFixed(2)),
          aboardRaft: this.player.aboardRaftId !== null
        },
        survival: { ...this.survival },
        selectedSlot: this.inventory.selected,
        activeModal: this.ui.activeModal,
        chunksLoaded: this.chunkMeshes.size,
        rafts: this.world.rafts.length,
        wildlife: this.wildlife.entities.length,
        contextLabel: this.currentAction?.label || ''
      })
    };

    // Pre-build initial scenic chunks around main island for live animated title backdrop
    this.updateChunkMeshes(160, 175, 16);
    this.refreshSaveList();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  async refreshSaveList() {
    this.cachedSaves = await this.saves.listSaves();
    this.ui.renderSaveList(this.cachedSaves);
  }

  seedStarterKit() {
    this.inventory = new Inventory();
    // Friendly island-castaway starter kit so player can chop, build, eat & fish right away!
    this.inventory.addItem('wood_axe', 1);
    this.inventory.addItem('coconut_drink', 2);
    this.inventory.addItem('berries', 4);
    this.inventory.addItem('torch', 4);
    this.inventory.addItem('fishing_rod', 1);
    this.inventory.addItem('wooden_raft', 1);
    this.inventory.addItem('planks', 8);
    this.inventory.addItem('wheat_seeds', 4);
    this.inventory.setSelected(0);
  }

  async startNewGame() {
    this.sound.unlock();
    this.sound.playClick();
    this.resetWorldFromSeed();
    this.seedStarterKit();
    this.activeSaveId = makeSafeId();
    this.activeSaveName = `群岛冒险 ${(this.cachedSaves?.length || 0) + 1}`;
    this.enterPlayMode();
    await this.saveCurrent(false);
    this.ui.toast('欢迎来到绿松石群岛！左键砍树/放置/钓鱼，右键瞄准，E 打开背包配方书，F 登下木筏。', 4800);
  }

  resetWorldFromSeed() {
    this.clearChunkMeshes();
    this.world = generateArchipelagoWorld();
    this.env.world = this.world;
    this.env.timeOfDay = 0.38;
    this.env.dayCount = 1;
    this.env.isRaining = false;
    this.env.weatherTimer = 180;
    this.player = new PlayerPhysics(this.world.spawn);
    this.survival = new SurvivalSystem();
    this.farming = new FarmingSystem();
    this.fishing.cancel();
    this.wildlife = new WildlifeSystem();
    this.wildlife.populate(this.world);
    this.ui.mapBaseCanvas = null;
    this.updateChunkMeshes(this.player.x, this.player.z, 24);
  }

  async continueLatest() {
    if (!this.cachedSaves || this.cachedSaves.length === 0) return;
    await this.loadGame(this.cachedSaves[0].id);
  }

  async loadGame(id) {
    this.sound.unlock();
    const record = await this.saves.loadSave(id);
    if (!record) {
      this.ui.toast('读取存档失败');
      return;
    }
    this.resetWorldFromSeed();
    this.world.applyState(record.world);
    this.player.applyState(record.player);
    this.inventory.applyState(record.inventory);
    this.survival.applyState(record.survival);
    if (record.env) {
      this.env.timeOfDay = record.env.timeOfDay ?? 0.38;
      this.env.dayCount = record.env.dayCount ?? 1;
      this.env.isRaining = Boolean(record.env.isRaining);
    }
    this.activeSaveId = record.id;
    this.activeSaveName = record.name || '绿松石群岛';
    this.world.markAllDirty();
    this.updateChunkMeshes(this.player.x, this.player.z, 24);
    this.enterPlayMode();
    this.ui.toast(`已载入存档：${this.activeSaveName}（第 ${this.env.dayCount} 天）`);
  }

  async deleteGame(id) {
    await this.saves.deleteSave(id);
    await this.refreshSaveList();
    this.ui.toast('存档已删除');
  }

  async importSave(text) {
    try {
      const record = this.saves.parseImportedJSON(text);
      await this.saves.writeSave(record);
      await this.refreshSaveList();
      this.ui.toast(`已导入备份：${record.name}`);
    } catch (err) {
      this.ui.toast(err.message || '导入失败');
    }
  }

  enterPlayMode() {
    this.mode = 'playing';
    this.ui.showHUD();
    this.ui.renderHotbar(this.inventory);
    this.controls.setEnabled(true);
    this.autoSaveTimer = 30;
  }

  async backToTitle() {
    await this.saveCurrent(false);
    this.mode = 'title';
    this.controls.setEnabled(false);
    this.ui.showTitle();
    await this.refreshSaveList();
  }

  buildSavePayload() {
    return {
      id: this.activeSaveId || makeSafeId(),
      name: this.activeSaveName,
      version: 1,
      world: this.world.exportState(),
      player: this.player.exportState(),
      inventory: this.inventory.exportState(),
      survival: this.survival.exportState(),
      env: {
        timeOfDay: this.env.timeOfDay,
        dayCount: this.env.dayCount,
        isRaining: this.env.isRaining
      }
    };
  }

  async saveCurrent(notify = true) {
    if (!this.activeSaveId) return;
    try {
      const payload = this.buildSavePayload();
      await this.saves.writeSave(payload);
      if (notify) this.ui.toast('进度已保存至浏览器 IndexedDB');
    } catch {
      if (notify) this.ui.toast('保存失败，请尝试导出 JSON 备份');
    }
  }

  exportCurrent() {
    const payload = this.buildSavePayload();
    this.saves.downloadJSON(payload);
    this.ui.toast('已导出 JSON 存档备份');
  }

  applySettings(s) {
    if (typeof s.renderDistance === 'number') this.renderDistance = s.renderDistance;
    if (typeof s.sensitivity === 'number') this.controls.sensitivity = 0.0024 * s.sensitivity;
    if (typeof s.volume === 'number') this.sound.setVolume(s.volume);
  }

  getNearbyStations() {
    const found = { workbench: false, campfire: false, furnace: false };
    const px = Math.floor(this.player.x);
    const py = Math.floor(this.player.y + 1);
    const pz = Math.floor(this.player.z);
    for (let dz = -4; dz <= 4; dz++) {
      for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -2; dy <= 3; dy++) {
          const b = this.world.getBlock(px + dx, py + dy, pz + dz);
          if (b === BLOCK.WORKBENCH) found.workbench = true;
          if (b === BLOCK.CAMPFIRE) found.campfire = true;
          if (b === BLOCK.FURNACE) found.furnace = true;
        }
      }
    }
    return found;
  }

  toggleInventory() {
    if (this.mode !== 'playing') return;
    if (this.ui.activeModal === 'modal-inventory') {
      this.ui.closeModal();
      return;
    }
    this.ui.openModal('modal-inventory');
    this.ui.renderInventoryModal(this.inventory, this.getNearbyStations());
  }

  toggleMap() {
    if (this.mode !== 'playing') return;
    if (this.ui.activeModal === 'modal-map') {
      this.ui.closeModal();
      return;
    }
    this.ui.openModal('modal-map');
    this.ui.renderMapModal(this.world, this.player);
  }

  handleEscape() {
    if (this.mode !== 'playing') return;
    if (this.ui.activeModal) {
      this.ui.closeModal();
      return;
    }
    this.saveCurrent(false);
    this.ui.openModal('modal-pause');
  }

  refreshActiveModal() {
    if (this.ui.activeModal === 'modal-inventory') {
      this.ui.renderInventoryModal(this.inventory, this.getNearbyStations());
    } else if (this.ui.activeModal === 'modal-station' && this.ui.activeStationKey) {
      this.ui.renderStationModal(this.ui.activeStationKey, this.world.stations.get(this.ui.activeStationKey), this.inventory);
    } else if (this.ui.activeModal === 'modal-chest' && this.ui.activeChestKey) {
      this.ui.renderChestModal(this.ui.activeChestKey, this.world, this.inventory);
    }
  }

  craftRecipe(recipe) {
    const stations = this.getNearbyStations();
    if (!this.inventory.craft(recipe, stations)) {
      this.ui.toast('材料不足或背包已满');
      return;
    }
    this.sound.playCraft();
    this.ui.toast(`已合成：${recipe.name} ×${recipe.output.count}`);
    this.ui.renderInventoryModal(this.inventory, stations);
    this.ui.renderHotbar(this.inventory);
  }

  startStationRecipe(key, recipe) {
    const st = this.world.stations.get(key);
    if (!st || st.recipeId) return;
    if (!recipe.inputs.every((i) => this.inventory.countItem(i.item) >= i.count)) {
      this.ui.toast('材料不足');
      return;
    }
    for (const inp of recipe.inputs) {
      this.inventory.consumeItem(inp.item, inp.count);
    }
    st.recipeId = recipe.id;
    st.total = recipe.cookTimeSec || 4;
    st.remaining = st.total;
    this.sound.playClick();
    this.ui.renderStationModal(key, st, this.inventory);
    this.ui.renderHotbar(this.inventory);
  }

  claimStationOutput(key, idx) {
    const st = this.world.stations.get(key);
    if (!st || !st.outputQueue[idx]) return;
    const entry = st.outputQueue[idx];
    const left = this.inventory.addItem(entry.item, entry.count);
    if (left === 0) {
      st.outputQueue.splice(idx, 1);
      this.sound.playCraft();
      this.ui.toast(`领取：${getItemDef(entry.item)?.name || entry.item} ×${entry.count}`);
    } else {
      this.ui.toast('背包空间不足');
    }
    this.ui.renderStationModal(key, st, this.inventory);
    this.ui.renderHotbar(this.inventory);
  }

  toggleRaft() {
    if (this.mode !== 'playing' || this.ui.activeModal) return;
    const res = this.player.toggleRaft(this.world);
    if (res) {
      this.sound.playClick();
      this.ui.toast(res.text);
    } else if (this.inventory.countItem('wooden_raft') > 0) {
      this.ui.toast('选中木筏并瞄准水面按左键投放，再按 F 登筏');
    }
  }

  respawnPlayer() {
    const dest = this.world.bedSpawn || this.world.spawn;
    this.player.applyState({ x: dest.x, y: dest.y + 0.5, z: dest.z, aboardRaftId: null });
    this.survival.resetVitals();
    this.ui.closeModal();
    this.ui.toast('已在重生点醒来，装备已保留');
  }

  performLeftClick(isFreshTap) {
    const action = this.currentAction;
    if (!action || action.type === 'none') return;

    // Non-mining actions happen strictly on a fresh click tap (prevents accidental double consume/place)
    if (action.type !== 'mine') {
      if (!isFreshTap) return;
      this.playerVisual.triggerSwing();

      if (action.type === 'reel') {
        const isCoral = Math.hypot(this.player.x - LANDMARKS[1].x, this.player.z - LANDMARKS[1].z) < 42;
        const result = this.fishing.reel(isCoral);
        if (result?.caught) {
          this.inventory.addItem(result.item, result.count);
          this.inventory.damageSelectedTool(1);
          this.sound.playCatch();
          this.ui.toast(`钓到了 ${result.name}！`);
          this.ui.renderHotbar(this.inventory);
        } else {
          this.ui.toast('收回了鱼线');
        }
        return;
      }

      if (action.type === 'consume') {
        const def = getItemDef(action.itemId);
        if (def && this.inventory.consumeSelected(1)) {
          this.survival.applyFood(def.food);
          if (def.returnItem) this.inventory.addItem(def.returnItem, 1);
          if (def.category === 'drink') this.sound.playDrink();
          else this.sound.playEat();
          this.ui.toast(`${def.category === 'drink' ? '饮用' : '食用'}了 ${def.name}`);
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }

      if (action.type === 'cast_rod') {
        const t = action.target;
        const nearFish = this.wildlife.hasFishNear(t.x + 0.5, t.z + 0.5, 9);
        this.fishing.cast(t.x + 0.5, SEA_LEVEL + 0.92, t.z + 0.5, nearFish, this.env.isRaining);
        this.sound.playCast();
        this.ui.toast(nearFish ? '抛竿入鱼群，很快会有鱼咬钩！' : '浮漂已抛入水中，等下沉时按左键收竿');
        return;
      }

      if (action.type === 'deploy_raft') {
        const t = action.target;
        if (this.inventory.consumeSelected(1)) {
          this.world.rafts.push({
            id: Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 999),
            x: t.x + 0.5,
            y: SEA_LEVEL + 0.85,
            z: t.z + 0.5,
            yaw: this.player.cameraYaw
          });
          this.sound.playPlace();
          this.ui.toast('已投放木筏！靠近按 F 登筏/下筏');
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }

      if (action.type === 'till') {
        const t = action.target;
        if (this.world.getBlock(t.x, t.y + 1, t.z) === BLOCK.AIR) {
          this.world.setBlock(t.x, t.y, t.z, BLOCK.FARMLAND_DRY);
          this.inventory.damageSelectedTool(1);
          this.sound.playHit('grass');
          this.entityRenderer.spawnBurst(t.x + 0.5, t.y + 1.0, t.z + 0.5, 0x8b6036, 7);
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }

      if (action.type === 'scoop_collector') {
        const key = coordKey(action.target.x, action.target.y, action.target.z);
        const col = this.world.collectors.get(key);
        if (!col || col.water <= 0) {
          this.ui.toast('集水桶还是空的，等待热带阵雨蓄水吧');
          return;
        }
        const held = this.inventory.getSelectedItemId();
        col.water -= 1;
        this.inventory.consumeSelected(1);
        this.inventory.addItem(held === 'glass_bottle' ? 'fresh_water' : 'water_bucket', 1);
        this.sound.playDrink();
        this.ui.toast('已从集水桶取得淡水！');
        this.ui.renderHotbar(this.inventory);
        return;
      }

      if (action.type === 'scoop_water') {
        const held = this.inventory.getSelectedItemId();
        if (held === 'glass_bottle') {
          this.inventory.consumeSelected(1);
          this.inventory.addItem(action.isFresh ? 'fresh_water' : 'saltwater_bottle', 1);
          this.sound.playDrink();
          this.ui.toast(action.isFresh ? '盛满了淡水瓶！' : '盛取了海水瓶（可在篝火蒸馏为淡水）');
        } else if (action.isFresh) {
          this.inventory.consumeSelected(1);
          this.inventory.addItem('water_bucket', 1);
          this.sound.playDrink();
          this.ui.toast('盛满了淡水木桶！可用于浇灌耕地');
        } else {
          this.ui.toast('木桶请在内陆淡水池或集水桶盛水');
        }
        this.ui.renderHotbar(this.inventory);
        return;
      }

      if (action.type === 'water_farm') {
        const t = action.target;
        this.world.setBlock(t.x, t.y, t.z, BLOCK.FARMLAND_WET, 0, { relight: false });
        this.inventory.consumeSelected(1);
        this.inventory.addItem('wooden_bucket', 1);
        this.sound.playDrink();
        this.ui.toast('已浇灌耕地！');
        this.ui.renderHotbar(this.inventory);
        return;
      }

      if (action.type === 'plant') {
        const t = action.target;
        const py = t.y + 1;
        if (this.world.getBlock(t.x, py, t.z) === BLOCK.AIR) {
          const meta = action.blockId === BLOCK.BERRY_BUSH ? 0 : 0;
          this.world.setBlock(t.x, py, t.z, action.blockId, meta, { relight: false });
          this.inventory.consumeSelected(1);
          this.sound.playPlace();
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }

      if (action.type === 'place') {
        const t = action.target;
        const px = t.x + t.nx;
        const py = t.y + t.ny;
        const pz = t.z + t.nz;
        if (!this.world.inBounds(px, py, pz)) return;
        const aabb = this.player.getAABB();
        const overlapsPlayer = (
          px + 1 > aabb.minX && px < aabb.maxX &&
          py + 1 > aabb.minY && py < aabb.maxY &&
          pz + 1 > aabb.minZ && pz < aabb.maxZ
        );
        const def = getBlockDef(action.placeBlockId);
        if (def.solid && overlapsPlayer) {
          this.ui.toast('不能把方块放在自己身上');
          return;
        }
        this.world.setBlock(px, py, pz, action.placeBlockId, 0);
        this.inventory.consumeSelected(1);
        this.sound.playPlace();
        this.entityRenderer.spawnBurst(px + 0.5, py + 0.5, pz + 0.5, 0xd8b278, 5);
        this.ui.renderHotbar(this.inventory);
        return;
      }

      if (action.type === 'interact') {
        const t = action.target;
        const key = coordKey(t.x, t.y, t.z);
        if (action.station === 'workbench') {
          this.ui.openModal('modal-inventory');
          this.ui.renderInventoryModal(this.inventory, { ...this.getNearbyStations(), workbench: true });
        } else if (action.station === 'campfire' || action.station === 'furnace') {
          const st = this.world.stations.get(key) || { type: action.station, recipeId: null, remaining: 0, total: 0, outputQueue: [] };
          this.world.stations.set(key, st);
          this.ui.openStationModal(key, st, this.inventory);
        } else if (action.station === 'chest') {
          const title = t.blockId === BLOCK.TREASURE_CHEST ? '沉船宝藏箱' : '储物箱';
          this.ui.openChestModal(key, title, this.world, this.inventory);
        } else if (action.station === 'door') {
          const cur = this.world.getMeta(t.x, t.y, t.z);
          this.world.setMeta(t.x, t.y, t.z, cur ^ 4);
          this.sound.playPlace();
        } else if (action.station === 'bed') {
          this.world.bedSpawn = { x: t.x + 0.5, y: t.y + 1.1, z: t.z + 0.5 };
          if (this.env.isNight()) {
            this.env.skipToMorning();
            this.survival.warmth = 85;
            this.survival.health = Math.min(100, this.survival.health + 25);
            this.ui.toast(`睡到天亮啦！已进入第 ${this.env.dayCount} 天（重生点已设为床边）`);
          } else {
            this.ui.toast('已将此木床设为重生点（夜晚点击可跳过黑夜）');
          }
        } else if (action.station === 'collector') {
          const col = this.world.collectors.get(key);
          this.ui.toast(`雨水收集器储水量：${col?.water || 0}/4（手持空瓶或木桶左键取水）`);
        } else if (action.station === 'berry') {
          this.world.setMeta(t.x, t.y, t.z, 0);
          const crop = this.world.crops.get(key);
          if (crop) { crop.stage = 0; crop.timer = 0; }
          this.inventory.addItem('berries', 2);
          this.sound.playBreak('grass');
          this.ui.toast('采摘了 热带浆果 ×2');
          this.ui.renderHotbar(this.inventory);
        } else if (action.station === 'wheat') {
          this.world.setBlock(t.x, t.y, t.z, BLOCK.AIR, 0, { relight: false });
          this.inventory.addItem('wheat', 2);
          this.inventory.addItem('wheat_seeds', 2);
          this.sound.playBreak('grass');
          this.ui.toast('收割了 小麦 ×2、小麦种子 ×2');
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }

      if (action.type === 'attack') {
        const heldDef = getItemDef(this.inventory.getSelectedItemId());
        const dmg = heldDef?.damage || 2;
        const drops = this.wildlife.hitEntity(action.entity, dmg, this.player.x, this.player.z);
        this.sound.playHit('grass');
        this.entityRenderer.spawnBurst(action.entity.x, action.entity.y + 0.35, action.entity.z, 0xf28b6b, 7);
        if (drops) {
          for (const d of drops) this.inventory.addItem(d.item, d.count);
          this.ui.toast(`获得了 ${drops.map((d) => `${getItemDef(d.item)?.name || d.item}×${d.count}`).join('、')}`);
          this.ui.renderHotbar(this.inventory);
        }
        return;
      }
    }

    // === Tap-to-Hit Mining (gives crisp immediate feedback per tap!) ===
    if (action.type === 'mine' && isFreshTap) {
      this.applyMineDamage(action.target, 0.36);
    }
  }

  applyMineDamage(target, amount) {
    const def = getBlockDef(target.blockId);
    if (!def || def.hardness === Infinity) return;
    const key = coordKey(target.x, target.y, target.z);
    if (this.mineTargetKey !== key) {
      this.mineTargetKey = key;
      this.mineProgress = 0;
    }

    const heldDef = getItemDef(this.inventory.getSelectedItemId());
    const matchesTool = heldDef && heldDef.toolType === def.preferredTool;
    const toolSpeed = matchesTool ? heldDef.speed : 1.0;
    const tierPenalty = (def.minTier > 0 && (!matchesTool || heldDef.tier < def.minTier)) ? 0.35 : 1.0;

    this.mineProgress += (amount * toolSpeed * tierPenalty) / Math.max(0.25, def.hardness);
    this.playerVisual.triggerSwing();
    this.sound.playHit(def.sound || 'wood');
    this.entityRenderer.spawnBurst(target.x + 0.5, target.y + 0.5, target.z + 0.5, def.sound === 'stone' ? 0x9aa2aa : def.sound === 'sand' ? 0xebd396 : 0x9c6e42, 4);

    if (this.mineProgress >= 1.0) {
      this.mineProgress = 0;
      this.mineTargetKey = null;
      const canDrop = (def.minTier === 0) || (matchesTool && heldDef.tier >= def.minTier);

      this.world.setBlock(target.x, target.y, target.z, BLOCK.AIR);
      this.sound.playBreak(def.sound || 'wood');
      this.entityRenderer.spawnBurst(target.x + 0.5, target.y + 0.5, target.z + 0.5, def.sound === 'stone' ? 0x8e969e : def.sound === 'grass' ? 0x5ab84a : 0xb8844c, 10);

      if (canDrop) {
        for (const drop of def.drops) {
          if (drop.chance == null || Math.random() < drop.chance) {
            this.inventory.addItem(drop.item, drop.count);
          }
        }
      } else {
        this.ui.toast(`需要更高级的工具（如石镐/铁镐）才能采集 ${def.name}`);
      }
      if (heldDef?.durability) this.inventory.damageSelectedTool(1);
      this.ui.renderHotbar(this.inventory);
    }
  }

  updateStations(dt) {
    for (const [key, st] of this.world.stations.entries()) {
      if (!st.recipeId) continue;
      st.remaining -= dt;
      if (st.remaining <= 0) {
        const r = getRecipeById(st.recipeId);
        if (r) {
          st.outputQueue.push({ item: r.output.item, count: r.output.count });
          this.sound.playCraft();
          this.ui.toast(`${st.type === 'campfire' ? '篝火' : '熔炉'}完成：${r.name} ×${r.output.count}`);
        }
        st.recipeId = null;
        st.remaining = 0;
        st.total = 0;
      }
      if (this.ui.activeModal === 'modal-station' && this.ui.activeStationKey === key) {
        this.ui.renderStationModal(key, st, this.inventory);
      }
    }
  }

  clearChunkMeshes() {
    for (const entry of this.chunkMeshes.values()) {
      this.disposeChunkEntry(entry);
      this.scene.remove(entry.group);
    }
    this.chunkMeshes.clear();
  }

  disposeChunkEntry(entry) {
    if (entry.opaque) entry.opaque.geometry.dispose();
    if (entry.cutout) entry.cutout.geometry.dispose();
    if (entry.water) entry.water.geometry.dispose();
  }

  makeSubMesh(data, mat, renderOrder = 0) {
    if (!data || data.vertexCount === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = renderOrder;
    return mesh;
  }

  updateChunkMeshes(centerX, centerZ, budget = 4) {
    const ccx = Math.floor(centerX / CHUNK_SIZE);
    const ccz = Math.floor(centerZ / CHUNK_SIZE);
    const rd = this.renderDistance;

    // Unload far chunks to preserve GPU memory
    for (const [k, entry] of this.chunkMeshes.entries()) {
      const dist = Math.max(Math.abs(entry.cx - ccx), Math.abs(entry.cz - ccz));
      if (dist > rd + 1) {
        this.disposeChunkEntry(entry);
        this.scene.remove(entry.group);
        this.chunkMeshes.delete(k);
      }
    }

    // Queue missing or dirty chunks sorted closest-first
    const candidates = [];
    for (let dz = -rd; dz <= rd; dz++) {
      for (let dx = -rd; dx <= rd; dx++) {
        const cx = ccx + dx;
        const cz = ccz + dz;
        if (cx < 0 || cx >= CHUNKS_PER_AXIS || cz < 0 || cz >= CHUNKS_PER_AXIS) continue;
        const k = chunkKey(cx, cz);
        const chunk = this.world.getChunk(cx, cz);
        if (!chunk) continue;
        const existing = this.chunkMeshes.get(k);
        if (!existing || chunk.dirty) {
          candidates.push({ cx, cz, k, chunk, distSq: dx * dx + dz * dz });
        }
      }
    }
    candidates.sort((a, b) => a.distSq - b.distSq);

    const limit = Math.min(budget, candidates.length);
    for (let i = 0; i < limit; i++) {
      const { cx, cz, k, chunk } = candidates[i];
      const existing = this.chunkMeshes.get(k);
      if (existing) {
        this.disposeChunkEntry(existing);
        this.scene.remove(existing.group);
      }
      const meshData = buildChunkMeshData(this.world, cx, cz);
      const group = new THREE.Group();
      group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      const opaque = this.makeSubMesh(meshData.opaque, this.opaqueMat, 0);
      const cutout = this.makeSubMesh(meshData.cutout, this.cutoutMat, 1);
      const water = this.makeSubMesh(meshData.water, this.env.waterMat, 2);
      if (opaque) group.add(opaque);
      if (cutout) group.add(cutout);
      if (water) group.add(water);
      this.scene.add(group);
      this.chunkMeshes.set(k, { cx, cz, group, opaque, cutout, water });
      chunk.dirty = false;
    }
  }

  getNearestLandmark(x, z) {
    let best = null;
    let bestD = Infinity;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(x - lm.x, z - lm.z);
      if (d < bestD) {
        bestD = d;
        best = { ...lm, dist: d };
      }
    }
    return best;
  }

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsedSec += dt;

    if (this.mode === 'title') {
      // Scenic orbiting camera showcasing the main island, palms & turquoise ocean behind the title card
      this.titleAngle += dt * 0.10;
      const cx = 160 + Math.cos(this.titleAngle) * 58;
      const cz = 180 + Math.sin(this.titleAngle) * 52;
      this.camera.position.set(cx, 38, cz);
      this.camera.lookAt(160, 23, 174);
      this.env.update(dt * 0.25, this.camera.position);
      this.entityRenderer.update(dt, this.wildlife.entities, this.world.rafts, this.elapsedSec);
      this.playerVisual.root.visible = false;
      this.updateChunkMeshes(160, 175, 4);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.playerVisual.root.visible = true;
    const modalOpen = Boolean(this.ui.activeModal);
    const input = modalOpen
      ? { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false, aiming: false, leftHeld: false }
      : this.controls.getInputState();

    // Update player physics & survival when not paused in a modal
    if (!modalOpen && !this.survival.dead) {
      this.player.update(dt, this.world, input, {
        onFallDamage: (dmg) => {
          this.survival.damage(dmg, '高处坠落');
          this.sound.playHit('sand');
          this.ui.flashDamage();
        },
        onStep: (gb) => {
          const def = getBlockDef(gb);
          this.sound.playStep(def.sound || 'sand');
        }
      });

      this.world.markExploredAround(this.player.x, this.player.z, 2);

      this.survival.update(dt, {
        world: this.world,
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        sprinting: this.player.sprinting,
        headUnderwater: this.player.headUnderwater,
        isNight: this.env.isNight(),
        isRaining: this.env.isRaining
      });

      if (this.survival.dead) {
        this.controls.setEnabled(false);
        this.ui.showRespawn(this.survival.lastDamageReason);
      }

      this.farming.update(dt, this.world, this.env.isRaining);
      this.fishing.update(
        dt,
        () => {
          this.sound.playBite();
          this.ui.toast('咬钩啦！快按左键收竿！', 2200);
        },
        () => {
          this.ui.toast('鱼跑掉了，耐心等待下一口...', 1600);
        }
      );
      this.updateStations(dt);
      this.wildlife.update(dt, this.world, this.fishing.bobber);

      this.autoSaveTimer -= dt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 30;
        this.saveCurrent(false);
      }
    }

    // Update environment (sky, sun, water shader, rain)
    this.env.update(modalOpen ? 0 : dt, new THREE.Vector3(this.player.x, this.player.y, this.player.z));
    this.sound.updateAmbience(this.env.rainIntensity);

    // Third-person camera with voxel collision & Right-Click aim zoom
    const camRay = this.controls.updateThirdPersonCamera(dt, this.camera, this.world, this.player);

    // Raycast from crosshair for unified Left-Click context action
    const playerAABB = this.player.getAABB();
    const targetBlock = raycastVoxels(this.world, camRay.origin, camRay.dir, 14, {
      includeLiquids: false,
      ignoreAABB: playerAABB,
      playerPos: this.player,
      maxPlayerDist: 6.2
    });
    const waterTarget = raycastVoxels(this.world, camRay.origin, camRay.dir, 20, {
      includeLiquids: true,
      ignoreAABB: playerAABB,
      playerPos: this.player,
      maxPlayerDist: 14.0
    });
    const wildlifeTarget = this.wildlife.findTargetAlongRay(camRay.origin, camRay.dir, this.player, 4.8);
    this.currentTargetBlock = targetBlock;

    const heldItemId = this.inventory.getSelectedItemId();
    this.currentAction = resolveLeftClickAction({
      heldItemId,
      targetBlock,
      waterTarget,
      wildlifeTarget,
      fishingActive: this.fishing.active,
      fishingBiting: this.fishing.biting,
      sneaking: input.sneak,
      targetMeta: targetBlock ? this.world.getMeta(targetBlock.x, targetBlock.y, targetBlock.z) : 0
    });

    // Continuous hold-to-mine on Left-Click
    if (!modalOpen && input.leftHeld && this.currentAction.type === 'mine' && targetBlock) {
      this.mineCooldown -= dt;
      if (this.mineCooldown <= 0) {
        this.mineCooldown = 0.22;
        this.applyMineDamage(targetBlock, 0.42);
      }
    } else if (!input.leftHeld && this.mineProgress > 0 && (!targetBlock || coordKey(targetBlock.x, targetBlock.y, targetBlock.z) !== this.mineTargetKey)) {
      this.mineProgress = 0;
      this.mineTargetKey = null;
    }

    // Update avatar, held tool, fishing line, cracks & wildlife
    this.playerVisual.setHeldItem(heldItemId);
    this.playerVisual.update(dt, {
      x: this.player.x,
      y: this.player.y,
      z: this.player.z,
      vx: this.player.vx,
      vz: this.player.vz,
      facingYaw: this.player.facingYaw,
      lookPitch: this.player.cameraPitch,
      onGround: this.player.onGround,
      inWater: this.player.inWater,
      sprinting: this.player.sprinting,
      sneaking: this.player.sneaking,
      aiming: input.aiming,
      aboardRaft: this.player.aboardRaftId !== null,
      targetBlock,
      breakProgress: this.mineProgress,
      fishingState: this.fishing
    });

    this.entityRenderer.update(dt, this.wildlife.entities, this.world.rafts, this.elapsedSec);

    // Update HUD
    const nearbyRaft = this.player.aboardRaftId === null ? this.player.findNearbyRaft(this.world, 4.6) : null;
    const raftPrompt = this.player.aboardRaftId !== null
      ? '按 F 离开木筏'
      : (nearbyRaft ? '按 F 登上木筏' : '');

    this.ui.updateHUD({
      survival: this.survival,
      env: this.env,
      player: this.player,
      contextLabel: modalOpen ? '' : this.currentAction.label,
      raftPrompt: modalOpen ? '' : raftPrompt,
      aiming: input.aiming && !modalOpen,
      headUnderwater: this.player.headUnderwater,
      inventory: this.inventory,
      nearestLandmark: this.getNearestLandmark(this.player.x, this.player.z)
    });

    // Build / refresh nearby chunks incrementally
    this.updateChunkMeshes(this.player.x, this.player.z, 4);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    new IslandCraftGame();
  } catch (err) {
    console.error('IslandCraft failed to start:', err);
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:20px;padding:24px;background:#fff;border-radius:16px;color:#b02a22;font-family:sans-serif;z-index:99;';
    el.textContent = `游戏启动失败：${err.message || err}`;
    document.body.appendChild(el);
  }
});
