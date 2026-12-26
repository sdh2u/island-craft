import { BLOCK } from '../data/blocks.js';
import { getItemDef } from '../data/items.js';
import { RECIPE_CATEGORIES, STATION_LABELS, getRecipesByCategory, getRecipesForStation, getRecipeById } from '../data/recipes.js';
import { LANDMARKS, WORLD_SIZE, SEA_LEVEL, CHUNK_SIZE, CHUNKS_PER_AXIS } from '../world/constants.js';
import { chunkKey } from '../world/world.js';
import { getItemIconURL } from '../render/textureAtlas.js';
import { transferBetweenContainers } from '../gameplay/inventory.js';

// Desktop UI Manager: Title/Save Slots, HUD, Hotbar, Inventory + One-Click Recipe Book,
// Campfire/Furnace Timed Cooking Panel, Chests, Archipelago Mini-Map, Pause/Settings.

export class UIManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.activeModal = null;
    this.recipeCategory = 'basics';
    this.swapPickIndex = null;
    this.activeChestKey = null;
    this.activeStationKey = null;
    this.mapBaseCanvas = null;

    this.el = {
      title: document.getElementById('title-screen'),
      btnContinue: document.getElementById('btn-continue'),
      btnNewWorld: document.getElementById('btn-new-world'),
      inputImport: document.getElementById('input-import-save'),
      saveListWrap: document.getElementById('save-list-wrap'),
      saveList: document.getElementById('save-list'),

      hud: document.getElementById('hud'),
      underwater: document.getElementById('underwater-overlay'),
      damageFlash: document.getElementById('damage-flash'),
      aimVignette: document.getElementById('aim-vignette'),
      compassHeading: document.getElementById('compass-heading'),
      compassTarget: document.getElementById('compass-target'),
      hudDay: document.getElementById('hud-day'),
      hudTime: document.getElementById('hud-time'),
      hudWeather: document.getElementById('hud-weather'),
      crosshair: document.getElementById('crosshair'),
      contextPrompt: document.getElementById('context-prompt'),
      raftPrompt: document.getElementById('raft-prompt'),
      toastArea: document.getElementById('toast-area'),
      heldName: document.getElementById('held-name'),
      hotbar: document.getElementById('hotbar'),

      barHealth: document.getElementById('bar-health'),
      numHealth: document.getElementById('num-health'),
      barHunger: document.getElementById('bar-hunger'),
      numHunger: document.getElementById('num-hunger'),
      barThirst: document.getElementById('bar-thirst'),
      numThirst: document.getElementById('num-thirst'),
      barWarmth: document.getElementById('bar-warmth'),
      numWarmth: document.getElementById('num-warmth'),
      vitalOxygen: document.getElementById('vital-oxygen'),
      barOxygen: document.getElementById('bar-oxygen'),
      numOxygen: document.getElementById('num-oxygen'),

      modalInv: document.getElementById('modal-inventory'),
      stationStatusBadge: document.getElementById('station-status-badge'),
      bagGrid: document.getElementById('bag-grid'),
      invHotbarGrid: document.getElementById('inv-hotbar-grid'),
      recipeTabs: document.getElementById('recipe-tabs'),
      recipeList: document.getElementById('recipe-list'),

      modalStation: document.getElementById('modal-station'),
      stationTitle: document.getElementById('station-modal-title'),
      stationProgBox: document.getElementById('station-progress-box'),
      stationJobLabel: document.getElementById('station-job-label'),
      stationProgFill: document.getElementById('station-progress-fill'),
      stationOutBox: document.getElementById('station-output-box'),
      stationOutputs: document.getElementById('station-outputs'),
      stationRecipeList: document.getElementById('station-recipe-list'),

      modalChest: document.getElementById('modal-chest'),
      chestTitle: document.getElementById('chest-modal-title'),
      chestGrid: document.getElementById('chest-grid'),
      chestPlayerGrid: document.getElementById('chest-player-grid'),

      modalMap: document.getElementById('modal-map'),
      mapCanvas: document.getElementById('map-canvas'),
      mapLandmarks: document.getElementById('map-landmarks'),

      modalPause: document.getElementById('modal-pause'),
      optRenderDist: document.getElementById('opt-render-dist'),
      valRenderDist: document.getElementById('val-render-dist'),
      optSens: document.getElementById('opt-sens'),
      valSens: document.getElementById('val-sens'),
      optVol: document.getElementById('opt-vol'),
      valVol: document.getElementById('val-vol'),

      modalRespawn: document.getElementById('modal-respawn'),
      respawnReason: document.getElementById('respawn-reason')
    };

    this.bindEvents();
    this.buildRecipeTabs();
    this.buildLandmarkLegend();
  }

  bindEvents() {
    this.el.btnNewWorld.addEventListener('click', () => this.cb.onNewGame?.());
    this.el.btnContinue.addEventListener('click', () => this.cb.onContinueLatest?.());
    this.el.inputImport.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => this.cb.onImportJSON?.(String(reader.result));
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('btn-hud-inv').addEventListener('click', () => this.cb.onToggleInventory?.());
    document.getElementById('btn-hud-map').addEventListener('click', () => this.cb.onToggleMap?.());
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.cb.onEscape?.());

    document.getElementById('btn-resume').addEventListener('click', () => this.closeModal());
    document.getElementById('btn-save-now').addEventListener('click', () => this.cb.onSaveNow?.());
    document.getElementById('btn-export-save').addEventListener('click', () => this.cb.onExportSave?.());
    document.getElementById('btn-back-title').addEventListener('click', () => this.cb.onBackToTitle?.());
    document.getElementById('btn-respawn').addEventListener('click', () => this.cb.onRespawn?.());

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModal());
    });

    this.el.optRenderDist.addEventListener('input', () => {
      const v = Number(this.el.optRenderDist.value);
      this.el.valRenderDist.textContent = String(v);
      this.cb.onSettingsChange?.({ renderDistance: v });
    });
    this.el.optSens.addEventListener('input', () => {
      const v = Number(this.el.optSens.value);
      this.el.valSens.textContent = v.toFixed(1);
      this.cb.onSettingsChange?.({ sensitivity: v });
    });
    this.el.optVol.addEventListener('input', () => {
      const v = Number(this.el.optVol.value);
      this.el.valVol.textContent = String(v);
      this.cb.onSettingsChange?.({ volume: v / 100 });
    });
  }

  buildRecipeTabs() {
    this.el.recipeTabs.innerHTML = '';
    for (const cat of RECIPE_CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = `tab-btn${cat.id === this.recipeCategory ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.recipeCategory = cat.id;
        this.el.recipeTabs.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.cb.onRefreshUI?.();
      });
      this.el.recipeTabs.appendChild(btn);
    }
  }

  buildLandmarkLegend() {
    this.el.mapLandmarks.innerHTML = '';
    for (const lm of LANDMARKS) {
      const row = document.createElement('div');
      row.className = 'landmark-item';
      row.innerHTML = `<span class="landmark-swatch" style="background:${lm.color}"></span><div><strong>${lm.name}</strong><div style="font-size:11px;color:#5a737c">${lm.subtitle}</div></div>`;
      this.el.mapLandmarks.appendChild(row);
    }
  }

  renderSaveList(saves) {
    if (!saves || saves.length === 0) {
      this.el.btnContinue.classList.add('hidden');
      this.el.saveListWrap.classList.add('hidden');
      return;
    }
    this.el.btnContinue.classList.remove('hidden');
    this.el.saveListWrap.classList.remove('hidden');
    this.el.saveList.innerHTML = '';

    for (const s of saves) {
      const row = document.createElement('div');
      row.className = 'save-row';
      const dateStr = s.updatedAt ? new Date(s.updatedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const info = document.createElement('div');
      info.className = 'save-meta';
      info.innerHTML = `<strong>${escapeHtml(s.name || '绿松石群岛')}</strong><small>第 ${s.env?.dayCount || 1} 天 · 更新于 ${dateStr}</small>`;

      const btns = document.createElement('div');
      btns.className = 'save-row-btns';
      const playBtn = document.createElement('button');
      playBtn.className = 'btn btn-primary btn-sm';
      playBtn.textContent = '游玩';
      playBtn.addEventListener('click', () => this.cb.onLoadGame?.(s.id));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = '删除';
      delBtn.addEventListener('click', () => this.cb.onDeleteSave?.(s.id));

      btns.append(playBtn, delBtn);
      row.append(info, btns);
      this.el.saveList.appendChild(row);
    }
  }

  showTitle() {
    this.closeModal(false);
    this.el.hud.classList.add('hidden');
    this.el.title.classList.remove('hidden');
  }

  showHUD() {
    this.el.title.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
  }

  openModal(modalId) {
    this.closeModal(false);
    const node = document.getElementById(modalId);
    if (!node) return;
    node.classList.remove('hidden');
    this.activeModal = modalId;
    this.cb.onModalState?.(true);
  }

  closeModal(notify = true) {
    ['modal-inventory', 'modal-station', 'modal-chest', 'modal-map', 'modal-pause', 'modal-respawn'].forEach((id) => {
      document.getElementById(id)?.classList.add('hidden');
    });
    this.activeModal = null;
    this.swapPickIndex = null;
    this.activeChestKey = null;
    this.activeStationKey = null;
    if (notify) this.cb.onModalState?.(false);
  }

  toast(msg, durationMs = 2800) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    this.el.toastArea.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, durationMs);
  }

  flashDamage() {
    this.el.damageFlash.classList.remove('hidden');
    clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.el.damageFlash.classList.add('hidden'), 180);
  }

  updateHUD(data) {
    const { survival, env, player, contextLabel, raftPrompt, aiming, headUnderwater, inventory, nearestLandmark } = data;
    this.el.underwater.classList.toggle('hidden', !headUnderwater);
    this.el.aimVignette.classList.toggle('hidden', !aiming);
    this.el.crosshair.classList.toggle('aiming', aiming);

    this.el.hudDay.textContent = `第 ${env.dayCount} 天`;
    this.el.hudTime.textContent = env.getTimeString();
    this.el.hudWeather.textContent = env.isRaining ? '阵雨' : (env.isNight() ? '晴夜' : '晴朗');

    // Compass heading (yaw = 0 faces North -Z)
    let deg = ((-player.cameraYaw * 180) / Math.PI) % 360;
    if (deg < 0) deg += 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirLabel = dirs[Math.round(deg / 45) % 8];
    this.el.compassHeading.textContent = dirLabel;
    this.el.compassTarget.textContent = nearestLandmark
      ? `${nearestLandmark.name} · ${Math.round(nearestLandmark.dist)}m`
      : '绿松石海域';

    // Context action label beneath crosshair
    if (contextLabel) {
      this.el.contextPrompt.textContent = contextLabel;
      this.el.contextPrompt.classList.remove('hidden');
    } else {
      this.el.contextPrompt.classList.add('hidden');
    }

    if (raftPrompt) {
      this.el.raftPrompt.textContent = raftPrompt;
      this.el.raftPrompt.classList.remove('hidden');
    } else {
      this.el.raftPrompt.classList.add('hidden');
    }

    // Vitals
    this.setVital(this.el.barHealth, this.el.numHealth, survival.health);
    this.setVital(this.el.barHunger, this.el.numHunger, survival.hunger);
    this.setVital(this.el.barThirst, this.el.numThirst, survival.thirst);
    this.setVital(this.el.barWarmth, this.el.numWarmth, survival.warmth);
    if (headUnderwater || survival.oxygen < 99) {
      this.el.vitalOxygen.classList.remove('hidden');
      this.setVital(this.el.barOxygen, this.el.numOxygen, survival.oxygen);
    } else {
      this.el.vitalOxygen.classList.add('hidden');
    }

    // Held item name
    const sel = inventory.getSelectedSlot();
    this.el.heldName.textContent = sel ? `${getItemDef(sel.item)?.name || sel.item}${sel.count > 1 ? ` ×${sel.count}` : ''}` : '空手';
  }

  setVital(fillEl, numEl, val) {
    const v = Math.max(0, Math.min(100, Math.round(val)));
    fillEl.style.width = `${v}%`;
    numEl.textContent = String(v);
  }

  renderHotbar(inventory) {
    this.el.hotbar.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      const slotEl = this.createSlotElement(inventory.slots[i], i, {
        isHotbar: true,
        selected: i === inventory.selected,
        onClick: () => this.cb.onSelectHotbar?.(i)
      });
      this.el.hotbar.appendChild(slotEl);
    }
  }

  createSlotElement(slotData, index, opts = {}) {
    const el = document.createElement('div');
    el.className = 'slot';
    if (opts.selected) el.classList.add('selected');
    if (opts.picked) el.classList.add('swap-pick');

    if (opts.isHotbar) {
      const key = document.createElement('span');
      key.className = 'slot-key';
      key.textContent = String(index + 1);
      el.appendChild(key);
    }

    if (slotData) {
      const def = getItemDef(slotData.item);
      if (def) {
        const img = document.createElement('img');
        img.src = getItemIconURL(def);
        img.alt = def.name;
        el.title = def.name + (slotData.durability != null ? `（耐久 ${slotData.durability}/${def.durability}）` : '');
        el.appendChild(img);
      }
      if (slotData.count > 1) {
        const cnt = document.createElement('span');
        cnt.className = 'slot-count';
        cnt.textContent = String(slotData.count);
        el.appendChild(cnt);
      }
      if (slotData.durability != null && def?.durability) {
        const dur = document.createElement('div');
        dur.className = 'slot-dur';
        const pct = Math.max(0, Math.min(100, (slotData.durability / def.durability) * 100));
        dur.innerHTML = `<div style="width:${pct}%;background:${pct > 35 ? '#5de86b' : '#f06247'}"></div>`;
        el.appendChild(dur);
      }
    }

    if (opts.onClick) {
      el.addEventListener('click', opts.onClick);
    }
    return el;
  }

  renderInventoryModal(inventory, nearbyStations) {
    const available = ['随身'];
    if (nearbyStations.workbench) available.push('工作台');
    if (nearbyStations.campfire) available.push('篝火');
    if (nearbyStations.furnace) available.push('熔炉');
    this.el.stationStatusBadge.textContent = `附近可用：${available.join(' · ')}`;

    const handleSlotClick = (idx) => {
      if (this.swapPickIndex === null) {
        if (inventory.slots[idx]) {
          this.swapPickIndex = idx;
        }
      } else if (this.swapPickIndex === idx) {
        this.swapPickIndex = null;
      } else {
        inventory.swapSlots(this.swapPickIndex, idx);
        this.swapPickIndex = null;
        this.cb.onClickSound?.();
      }
      this.renderInventoryModal(inventory, nearbyStations);
      this.renderHotbar(inventory);
    };

    this.el.bagGrid.innerHTML = '';
    for (let i = 9; i < 36; i++) {
      this.el.bagGrid.appendChild(
        this.createSlotElement(inventory.slots[i], i, {
          picked: this.swapPickIndex === i,
          onClick: () => handleSlotClick(i)
        })
      );
    }

    this.el.invHotbarGrid.innerHTML = '';
    for (let i = 0; i < 9; i++) {
      this.el.invHotbarGrid.appendChild(
        this.createSlotElement(inventory.slots[i], i, {
          isHotbar: true,
          picked: this.swapPickIndex === i,
          onClick: () => handleSlotClick(i)
        })
      );
    }

    // Recipe Book list
    const recipes = getRecipesByCategory(this.recipeCategory);
    this.el.recipeList.innerHTML = '';
    for (const r of recipes) {
      const outDef = getItemDef(r.output.item);
      const isCooking = r.station === 'campfire' || r.station === 'furnace';
      const hasStation = r.station === 'hand' || Boolean(nearbyStations[r.station]);
      const canCraft = !isCooking && inventory.canCraft(r, nearbyStations);

      const card = document.createElement('div');
      card.className = `recipe-card${!hasStation ? ' locked' : ''}`;

      const left = document.createElement('div');
      left.className = 'recipe-left';
      const img = document.createElement('img');
      img.src = getItemIconURL(outDef);
      const meta = document.createElement('div');
      const reqText = r.inputs.map((inp) => {
        const d = getItemDef(inp.item);
        const have = inventory.countItem(inp.item);
        return `${d?.name || inp.item} ${have}/${inp.count}`;
      }).join(' · ');
      meta.innerHTML = `<div class="recipe-title">${r.name} ×${r.output.count}<span class="recipe-tag">${STATION_LABELS[r.station]}</span></div><div class="recipe-inputs">${reqText}</div>`;
      left.append(img, meta);

      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${canCraft ? 'btn-primary' : 'btn-ghost'}`;
      if (isCooking) {
        btn.textContent = `需在${STATION_LABELS[r.station]}使用`;
        btn.disabled = true;
      } else if (!hasStation) {
        btn.textContent = `需靠近${STATION_LABELS[r.station]}`;
        btn.disabled = true;
      } else {
        btn.textContent = '合成';
        btn.disabled = !canCraft;
        btn.addEventListener('click', () => this.cb.onCraftRecipe?.(r));
      }

      card.append(left, btn);
      this.el.recipeList.appendChild(card);
    }
  }

  openStationModal(key, stationState, inventory) {
    this.activeStationKey = key;
    this.openModal('modal-station');
    this.renderStationModal(key, stationState, inventory);
  }

  renderStationModal(key, stationState, inventory) {
    if (!stationState) return;
    const isCamp = stationState.type === 'campfire';
    this.el.stationTitle.textContent = isCamp ? '篝火烹饪' : '熔炉冶炼';

    if (stationState.recipeId) {
      const r = getRecipeById(stationState.recipeId);
      const pct = stationState.total > 0 ? ((stationState.total - stationState.remaining) / stationState.total) * 100 : 0;
      this.el.stationProgBox.classList.remove('hidden');
      this.el.stationJobLabel.textContent = `正在制作：${r?.name || ''}（剩余 ${Math.max(0, stationState.remaining).toFixed(1)}s）`;
      this.el.stationProgFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    } else {
      this.el.stationProgBox.classList.add('hidden');
    }

    if (stationState.outputQueue && stationState.outputQueue.length > 0) {
      this.el.stationOutBox.classList.remove('hidden');
      this.el.stationOutputs.innerHTML = '';
      stationState.outputQueue.forEach((entry, idx) => {
        const def = getItemDef(entry.item);
        const btn = document.createElement('button');
        btn.className = 'btn btn-accent btn-sm';
        btn.textContent = `领取 ${def?.name || entry.item} ×${entry.count}`;
        btn.addEventListener('click', () => this.cb.onClaimStationOutput?.(key, idx));
        this.el.stationOutputs.appendChild(btn);
      });
    } else {
      this.el.stationOutBox.classList.add('hidden');
    }

    const recipes = getRecipesForStation(stationState.type);
    this.el.stationRecipeList.innerHTML = '';
    for (const r of recipes) {
      const outDef = getItemDef(r.output.item);
      const hasInputs = r.inputs.every((inp) => inventory.countItem(inp.item) >= inp.count);
      const busy = Boolean(stationState.recipeId);

      const card = document.createElement('div');
      card.className = 'recipe-card';
      const left = document.createElement('div');
      left.className = 'recipe-left';
      const img = document.createElement('img');
      img.src = getItemIconURL(outDef);
      const reqText = r.inputs.map((inp) => `${getItemDef(inp.item)?.name || inp.item} ${inventory.countItem(inp.item)}/${inp.count}`).join(' · ');
      const meta = document.createElement('div');
      meta.innerHTML = `<div class="recipe-title">${r.name} ×${r.output.count}<span class="recipe-tag">${r.cookTimeSec}s</span></div><div class="recipe-inputs">${reqText}</div>`;
      left.append(img, meta);

      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${hasInputs && !busy ? 'btn-primary' : 'btn-ghost'}`;
      btn.textContent = busy ? '占用中' : '开始';
      btn.disabled = !hasInputs || busy;
      btn.addEventListener('click', () => this.cb.onStartStationRecipe?.(key, r));

      card.append(left, btn);
      this.el.stationRecipeList.appendChild(card);
    }
  }

  openChestModal(key, title, world, inventory) {
    this.activeChestKey = key;
    this.el.chestTitle.textContent = title || '储物箱';
    this.openModal('modal-chest');
    this.renderChestModal(key, world, inventory);
  }

  renderChestModal(key, world, inventory) {
    const chestSlots = world.chests.get(key);
    if (!chestSlots) return;
    this.el.chestGrid.innerHTML = '';
    for (let i = 0; i < chestSlots.length; i++) {
      this.el.chestGrid.appendChild(
        this.createSlotElement(chestSlots[i], i, {
          onClick: () => {
            if (transferBetweenContainers(chestSlots, i, inventory.slots)) {
              this.cb.onClickSound?.();
              this.renderChestModal(key, world, inventory);
              this.renderHotbar(inventory);
            }
          }
        })
      );
    }

    this.el.chestPlayerGrid.innerHTML = '';
    for (let i = 0; i < inventory.slots.length; i++) {
      this.el.chestPlayerGrid.appendChild(
        this.createSlotElement(inventory.slots[i], i, {
          isHotbar: i < 9,
          onClick: () => {
            if (transferBetweenContainers(inventory.slots, i, chestSlots)) {
              this.cb.onClickSound?.();
              this.renderChestModal(key, world, inventory);
              this.renderHotbar(inventory);
            }
          }
        })
      );
    }
  }

  bakeMapTerrain(world) {
    const c = document.createElement('canvas');
    c.width = WORLD_SIZE;
    c.height = WORLD_SIZE;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(WORLD_SIZE, WORLD_SIZE);
    const d = img.data;

    for (let z = 0; z < WORLD_SIZE; z++) {
      for (let x = 0; x < WORLD_SIZE; x++) {
        const y = world.getSurfaceHeight(x, z);
        const b = world.getBlock(x, y, z);
        const i = (z * WORLD_SIZE + x) * 4;
        let r = 24, g = 132, bl = 162;
        if (b === BLOCK.WATER) { r = 24; g = 142 + Math.min(40, (y - 8) * 3); bl = 176; }
        else if (b === BLOCK.FRESHWATER) { r = 72; g = 198; bl = 238; }
        else if (b === BLOCK.SAND || b === BLOCK.WET_SAND) { r = 232; g = 208; bl = 142; }
        else if (b === BLOCK.GRASS) { r = 92; g = 178; bl = 78; }
        else if (b === BLOCK.BASALT) { r = 82; g = 78; bl = 86; }
        else if (b === BLOCK.STONE || b === BLOCK.STONE_BRICKS || b === BLOCK.COBBLESTONE) { r = 138; g = 144; bl = 152; }
        else if (b === BLOCK.CORAL_RED) { r = 228; g = 92; bl = 86; }
        else if (b === BLOCK.CORAL_TEAL) { r = 46; g = 186; bl = 176; }
        else if (b === BLOCK.CORAL_GOLD) { r = 232; g = 186; bl = 62; }
        else if (b === BLOCK.PLANKS || b === BLOCK.THATCH) { r = 192; g = 140; bl = 78; }
        else { r = 74; g = 146; bl = 68; }
        d[i] = r; d[i + 1] = g; d[i + 2] = bl; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    this.mapBaseCanvas = c;
  }

  renderMapModal(world, player) {
    if (!this.mapBaseCanvas) this.bakeMapTerrain(world);
    const ctx = this.el.mapCanvas.getContext('2d');
    ctx.clearRect(0, 0, WORLD_SIZE, WORLD_SIZE);
    ctx.drawImage(this.mapBaseCanvas, 0, 0);

    // Light exploration tint on unexplored chunks (keeps islands inviting to chart!)
    ctx.fillStyle = 'rgba(14, 46, 62, 0.32)';
    for (let cz = 0; cz < CHUNKS_PER_AXIS; cz++) {
      for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
        if (!world.exploredChunks.has(chunkKey(cx, cz))) {
          ctx.fillRect(cx * CHUNK_SIZE, cz * CHUNK_SIZE, CHUNK_SIZE, CHUNK_SIZE);
        }
      }
    }

    // Island labels
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    for (const lm of LANDMARKS) {
      ctx.fillStyle = 'rgba(12, 28, 36, 0.72)';
      ctx.fillText(lm.name, lm.x + 1, lm.z - 5);
      ctx.fillStyle = '#fffaf0';
      ctx.fillText(lm.name, lm.x, lm.z - 6);
    }

    // Rafts
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    for (const r of world.rafts) {
      ctx.beginPath();
      ctx.arc(r.x, r.z, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Bed spawn
    if (world.bedSpawn) {
      ctx.fillStyle = '#e54d42';
      ctx.beginPath();
      ctx.arc(world.bedSpawn.x, world.bedSpawn.z, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player directional triangle
    ctx.save();
    ctx.translate(player.x, player.z);
    ctx.rotate(-player.cameraYaw);
    ctx.fillStyle = '#ffdf42';
    ctx.strokeStyle = '#1b1b1b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  showRespawn(reason) {
    this.el.respawnReason.textContent = `原因：${reason || '体力耗尽'}。不用担心，背包与工具已全部保留。`;
    this.openModal('modal-respawn');
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}
