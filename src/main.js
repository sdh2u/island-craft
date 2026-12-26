import * as THREE from 'three';
import { LANDMARKS, getWalkableHeight } from './world/terrainMath.js';
import {
  SKY_PRESETS,
  ALPHA_IDS,
  cloneSkyPresetState,
  lerpSkyPresetState,
  createCubemapSkyDome
} from './render/ghibliShaders.js';
import { createFourRingGrassSystem } from './render/grassRings.js';
import { bakeMountainPanoramaStrips } from './render/mountainPanorama.js';
import { createGhibliPostProcessor } from './render/postProcess.js';
import { loadGhibliWorld } from './render/worldBuilder.js';
import { CapeClothSim } from './gameplay/capeClothSim.js';
import { RoamController, HERO_DEFAULT } from './gameplay/roamController.js';
import { AmbientAudio } from './audio/ambientAudio.js';

// Curated scenic viewpoint teleports (all verified strictly on dry land / wooden pier!)
const SCENIC_SPOTS = {
  heroSpawn: { x: HERO_DEFAULT.x, z: HERO_DEFAULT.z, yaw: HERO_DEFAULT.yaw, pitch: HERO_DEFAULT.camPitch, label: '野花草海起点' },
  westGrove: { x: -24.0, z: -12.0, yaw: 0.42, pitch: 0.05, label: '林间风谷草坡' },
  eastHill: { x: 26.5, z: -6.5, yaw: -0.45, pitch: 0.08, label: '向阳翠绿高地' },
  pond: { x: 5.5, z: 16.5, yaw: -0.55, pitch: 0.06, label: '镜面淡水池' },
  cove: { x: -4.0, z: 92.0, yaw: Math.PI + 0.46, pitch: -0.04, label: '金沙海湾栈道' }
};

const DEFAULT_SKY_INDEX = 1; // 15:30 午后
const SKY_TRANSITION_DURATION = 1.05; // Smooth cubic ease-in-out real-time palette transition (seconds)

const MUTE_ICON_ON = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="M3.8 8.2h2.8l3.8-3.2v10l-3.8-3.2H3.8a1 1 0 01-1-1V9.2a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.3 7.3a3.8 3.8 0 010 5.4M15.4 5.3a6.6 6.6 0 010 9.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const MUTE_ICON_OFF = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="M3.8 8.2h2.8l3.8-3.2v10l-3.8-3.2H3.8a1 1 0 01-1-1V9.2a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.5 7.5l4 5M17.5 7.5l-4 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;

const SKY_ICONS = [
  // 12:30 正午 (radiant high noon sun)
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M19.1 4.9l-1.9 1.9M6.8 17.2l-1.9 1.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  // 15:30 午后 (warm afternoon sun)
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="4.4" fill="currentColor"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  // 19:00 黄金 (golden hour sun dipping toward sea horizon)
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M3.5 16.5h17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M7 16.5a5 5 0 0110 0" fill="currentColor"/><path d="M12 5v2.4M6.2 8l1.7 1.7M17.8 8l-1.7 1.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  // 20:15 日落 (rose-violet twilight crescent)
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M18.6 14.4A6.8 6.8 0 019.6 5.4a7 7 0 109 9z" fill="currentColor"/></svg>`
];

class GhibliIslandApp {
  constructor() {
    this.canvas = document.getElementById('scene-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    // Abandon industrial ACES! All scene shaders output linear RGB + Alpha ID;
    // postProcess.js applies Depth-Aware Warm Ink + Distance Kuwahara + Painter's Tone Curve + sRGB ONCE!
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x88c4e8, ALPHA_IDS.SKY);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.25, 1200);

    // Smooth 4-time mood interpolation state (12:30 正午 / 15:30 午后 / 19:00 黄金 / 20:15 日落)
    this.skyIndex = DEFAULT_SKY_INDEX;
    this.currentSky = cloneSkyPresetState(SKY_PRESETS[DEFAULT_SKY_INDEX]);
    this.skyFrom = cloneSkyPresetState(SKY_PRESETS[DEFAULT_SKY_INDEX]);
    this.skyTo = SKY_PRESETS[DEFAULT_SKY_INDEX];
    this.skyTransitionT = 1.0;

    this.postProcessor = createGhibliPostProcessor(this.renderer, this.camera, SKY_PRESETS[DEFAULT_SKY_INDEX]);
    this.skyDome = createCubemapSkyDome(null, SKY_PRESETS[DEFAULT_SKY_INDEX]);
    this.scene.add(this.skyDome);

    this.capeSim = new CapeClothSim(SKY_PRESETS[DEFAULT_SKY_INDEX]);
    this.scene.add(this.capeSim.mesh);

    this.grassSystem = null;
    this.mountainPano = null;
    this.audio = new AmbientAudio();
    this.mode = 'title'; // 'title' | 'roam'
    this.photoMode = false;
    this.modalOpen = false;
    this.currentAnim = 'Run';
    this.currentRegion = '野花草海起点';
    this.toastTimer = null;
    this.muted = false;
    this.savedVol = 0.42;
    this.elapsed = 0;

    this.controller = new RoamController(this.canvas, {
      onUserGesture: () => this.audio.unlock(),
      onCycleSky: () => this.cycleSky(),
      onTogglePhotoMode: () => this.togglePhotoMode(),
      onResetView: () => this.onResetView(),
      onSnapshot: () => this.captureSnapshot(),
      onEscape: () => this.handleEscape()
    });

    this.ui = {
      loading: document.getElementById('loading-overlay'),
      loadingText: document.getElementById('loading-text'),
      title: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      loc: document.getElementById('hud-location'),
      sky: document.getElementById('hud-sky'),
      skyIcon: document.getElementById('hud-sky-icon'),
      compassTrack: document.getElementById('compass-track'),
      landmarkMenu: document.getElementById('landmark-menu'),
      regionToast: document.getElementById('region-toast'),
      regionToastText: document.getElementById('region-toast-text'),
      whisper: document.getElementById('hud-whisper'),
      photoHint: document.getElementById('photo-hint'),
      snapFlash: document.getElementById('snap-flash'),
      modalSettings: document.getElementById('modal-settings'),
      btnMute: document.getElementById('btn-mute'),
      optVol: document.getElementById('opt-vol'),
      valVol: document.getElementById('val-vol'),
      optSens: document.getElementById('opt-sens'),
      valSens: document.getElementById('val-sens'),
      optHints: document.getElementById('opt-hints')
    };

    this.initCompassStrip();
    this.bindUI();
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.postProcessor.resize(window.innerWidth, window.innerHeight);
    });

    window.__GHIBLI_ISLAND__ = {
      getState: () => ({
        mode: this.mode,
        sky: SKY_PRESETS[this.skyIndex].id,
        skyLabel: SKY_PRESETS[this.skyIndex].label,
        photoMode: this.photoMode,
        modalOpen: this.modalOpen,
        cubemapLoaded: Boolean(this.worldAssets?.cloudCubeTex),
        mountainPanorama: this.mountainPano ? { width: this.mountainPano.width, height: this.mountainPano.height, strips: 3 } : null,
        brushSize: this.worldAssets?.brushTex?.image?.width || 0,
        grassCount: this.grassSystem?.totalGrassInstances || 0,
        grassRings: this.grassSystem ? this.grassSystem.rings.map((r) => ({ id: r.id, segments: r.segments, count: r.count })) : [],
        flowerSlots: this.grassSystem?.flowerSlots || 0,
        postProcess: {
          depthAwareInk: true,
          distanceKuwahara: true,
          midSeaKuwahara: true,
          painterToneCurve: true,
          halfFloatBuffer: this.postProcessor.supportsHalfFloat
        },
        clothCape: {
          particles: this.capeSim.count,
          constraints: this.capeSim.constraints.length
        },
        hero: {
          x: Number(this.controller.x.toFixed(2)),
          y: Number(this.controller.y.toFixed(2)),
          z: Number(this.controller.z.toFixed(2)),
          rotY: Number((this.worldAssets?.heroRoot?.rotation?.y || 0).toFixed(3)),
          anim: this.currentAnim
        }
      })
    };

    this.init();
  }

  initCompassStrip() {
    if (!this.ui.compassTrack) return;
    const points = [
      { label: '北', cls: 'cardinal north' },
      { label: '东北', cls: '' },
      { label: '东', cls: 'cardinal' },
      { label: '东南', cls: '' },
      { label: '南', cls: 'cardinal' },
      { label: '西南', cls: '' },
      { label: '西', cls: 'cardinal' },
      { label: '西北', cls: '' }
    ];
    let html = '';
    for (let rep = 0; rep < 3; rep++) {
      for (const pt of points) {
        html += `<span class="compass-tick ${pt.cls}">${pt.label}</span>`;
      }
    }
    this.ui.compassTrack.innerHTML = html;
  }

  updateCompass(cameraYaw) {
    if (!this.ui.compassTrack) return;
    let headingDeg = ((-cameraYaw * 180) / Math.PI) % 360;
    if (headingDeg < 0) headingDeg += 360;
    const pxOffset = 112 - (382.5 + headingDeg);
    this.ui.compassTrack.style.transform = `translate3d(${pxOffset.toFixed(1)}px, 0, 0)`;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.setVolume(this.muted ? 0 : this.savedVol);
    if (this.ui.btnMute) {
      this.ui.btnMute.classList.toggle('muted', this.muted);
      this.ui.btnMute.innerHTML = this.muted ? MUTE_ICON_OFF : MUTE_ICON_ON;
    }
  }

  showRegionToast(name) {
    if (!this.ui.regionToast || !this.ui.regionToastText) return;
    this.ui.regionToastText.textContent = name;
    this.ui.regionToast.classList.remove('show');
    requestAnimationFrame(() => {
      this.ui.regionToast.classList.add('show');
    });
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.ui.regionToast.classList.remove('show');
    }, 2400);
  }

  captureSnapshot() {
    if (this.mode !== 'roam') return;
    this.postProcessor.render(this.scene, this.camera);
    try {
      const dataUrl = this.canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const mood = SKY_PRESETS[this.skyIndex].id;
      a.href = dataUrl;
      a.download = `turquoise-archipelago-${mood}-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      /* ignore download restrictions */
    }
    if (this.ui.snapFlash) {
      this.ui.snapFlash.classList.add('active');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => this.ui.snapFlash.classList.remove('active'));
      });
    }
  }

  closeLandmarkMenu() {
    this.ui.landmarkMenu?.classList.add('hidden');
  }

  bindUI() {
    document.getElementById('btn-enter-roam').addEventListener('click', () => {
      this.audio.unlock();
      this.mode = 'roam';
      this.photoMode = false;
      this.ui.title.classList.add('hidden');
      this.ui.hud.classList.remove('hidden');
      this.ui.photoHint.classList.add('hidden');
      this.controller.resetToHeroShot();
      this.controller.setEnabled(true);
      this.currentRegion = '野花草海起点';
      this.showRegionToast('野花草海起点');
    });
    document.getElementById('btn-reset').addEventListener('click', () => {
      this.closeLandmarkMenu();
      this.controller.resetToHeroShot();
      this.onResetView();
    });
    document.getElementById('btn-photo').addEventListener('click', () => this.togglePhotoMode());
    document.getElementById('btn-snap')?.addEventListener('click', () => this.captureSnapshot());
    document.getElementById('btn-photo-snap')?.addEventListener('click', () => this.captureSnapshot());
    this.ui.btnMute?.addEventListener('click', () => this.toggleMute());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat && this.mode === 'roam') this.toggleMute();
    });
    document.getElementById('btn-settings').addEventListener('click', () => this.openModal('modal-settings'));
    document.getElementById('btn-resume').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-back-title').addEventListener('click', () => {
      this.closeModals();
      this.closeLandmarkMenu();
      this.mode = 'title';
      this.photoMode = false;
      this.controller.setEnabled(false);
      this.ui.hud.classList.add('hidden');
      this.ui.photoHint.classList.add('hidden');
      this.ui.title.classList.remove('hidden');
    });

    document.querySelectorAll('[data-sky]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-sky'));
        if (Number.isInteger(idx) && idx >= 0 && idx < SKY_PRESETS.length) {
          this.selectSkyMood(idx);
        }
      });
    });

    document.getElementById('btn-landmarks')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.ui.landmarkMenu?.classList.toggle('hidden');
    });
    document.querySelectorAll('.landmark-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-spot');
        const spot = SCENIC_SPOTS[key];
        if (!spot) return;
        this.closeLandmarkMenu();
        if (key === 'heroSpawn') {
          this.controller.resetToHeroShot();
        } else {
          this.controller.teleportTo(spot.x, spot.z, spot.yaw, spot.pitch);
        }
        this.currentRegion = spot.label;
        this.ui.loc.textContent = spot.label;
        this.showRegionToast(spot.label);
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest?.('.landmark-wrap')) this.closeLandmarkMenu();
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModals());
    });
    this.ui.modalSettings?.addEventListener('click', (e) => {
      if (e.target === this.ui.modalSettings) this.closeModals();
    });

    this.ui.optVol.addEventListener('input', () => {
      const v = Number(this.ui.optVol.value);
      this.ui.valVol.textContent = String(v);
      this.savedVol = v / 100;
      if (!this.muted) this.audio.setVolume(this.savedVol);
    });
    this.ui.optSens.addEventListener('input', () => {
      const v = Number(this.ui.optSens.value);
      this.ui.valSens.textContent = v.toFixed(1);
      this.controller.sensitivity = 0.0024 * v;
    });
    this.ui.optHints?.addEventListener('change', () => {
      this.ui.whisper?.classList.toggle('hidden', !this.ui.optHints.checked);
    });
  }

  openModal(id) {
    this.closeLandmarkMenu();
    this.closeModals(false);
    document.getElementById(id)?.classList.remove('hidden');
    this.modalOpen = true;
    this.controller.setEnabled(false);
  }

  closeModals(resume = true) {
    this.ui.modalSettings?.classList.add('hidden');
    this.modalOpen = false;
    if (resume && this.mode === 'roam') this.controller.setEnabled(true);
  }

  handleEscape() {
    if (this.ui.landmarkMenu && !this.ui.landmarkMenu.classList.contains('hidden')) {
      this.closeLandmarkMenu();
      return;
    }
    if (this.modalOpen) {
      this.closeModals();
      return;
    }
    if (this.mode === 'roam') {
      this.openModal('modal-settings');
    }
  }

  togglePhotoMode() {
    if (this.mode !== 'roam' || this.modalOpen) return;
    this.closeLandmarkMenu();
    this.photoMode = !this.photoMode;
    this.ui.hud.classList.toggle('hidden', this.photoMode);
    this.ui.photoHint.classList.toggle('hidden', !this.photoMode);
  }

  onResetView() {
    this.currentRegion = '野花草海起点';
    this.ui.loc.textContent = '野花草海起点';
    this.showRegionToast('野花草海起点');
  }

  cycleSky() {
    this.selectSkyMood((this.skyIndex + 1) % SKY_PRESETS.length);
  }

  selectSkyMood(targetIdx, immediate = false) {
    this.skyIndex = targetIdx;
    const preset = SKY_PRESETS[targetIdx];
    this.updateSkyUI(targetIdx);

    if (immediate) {
      this.currentSky = cloneSkyPresetState(preset);
      this.skyFrom = cloneSkyPresetState(preset);
      this.skyTo = preset;
      this.skyTransitionT = 1.0;
      this.applySkyState(this.currentSky);
    } else {
      this.skyFrom = cloneSkyPresetState(this.currentSky);
      this.skyTo = preset;
      this.skyTransitionT = 0.0;
    }
  }

  updateSkyUI(idx) {
    const p = SKY_PRESETS[idx];
    this.ui.sky.textContent = p.label;
    if (this.ui.skyIcon) {
      this.ui.skyIcon.innerHTML = SKY_ICONS[idx] || SKY_ICONS[1];
    }
    document.querySelectorAll('[data-sky]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-sky')) === idx);
    });
  }

  applySkyState(p) {
    this.renderer.setClearColor(p.fogColor, ALPHA_IDS.SKY);
    this.postProcessor.applySkyPreset(p);
    this.capeSim.applySkyPreset(p);

    const su = this.skyDome.material.uniforms;
    su.uTopColor.value.copy(p.skyTop);
    su.uMidColor.value.copy(p.skyMid);
    su.uHorizonColor.value.copy(p.skyHorizon);
    su.uSunDir.value.copy(p.sunDir);
    su.uSunColor.value.copy(p.sunColor);
    su.uBand0.value.copy(p.cloudBands[0]);
    su.uBand1.value.copy(p.cloudBands[1]);
    su.uBand2.value.copy(p.cloudBands[2]);
    su.uBand3.value.copy(p.cloudBands[3]);
    su.uCloudRimColor.value.copy(p.cloudRimColor);
    su.uMtnSunTint.value.copy(p.mtnSunTint);
    su.uMtnShadowTint.value.copy(p.mtnShadowTint);
    su.uMtnRimTint.value.copy(p.mtnRimTint);
    su.uMtnFogColor.value.copy(p.mtnFogColor);
    su.uMtnFogStrength.value = p.mtnFogStrength;

    if (this.grassSystem) {
      this.grassSystem.applySkyPreset(p);
    }

    if (this.worldAssets) {
      const tu = this.worldAssets.terrainMat.uniforms;
      tu.uSunDir.value.copy(p.sunDir);
      tu.uSunTint.value.copy(p.sunColor);
      tu.uShadowTint.value.copy(p.shadowTint);
      tu.uFogColor.value.copy(p.fogColor);
      tu.uFogDensity.value = p.fogDensity;

      for (const m of this.worldAssets.trackedMaterials) {
        if (!m?.uniforms) continue;
        if (m.uniforms.uSunDir) m.uniforms.uSunDir.value.copy(p.sunDir);
        if (m.uniforms.uSunTint) m.uniforms.uSunTint.value.copy(p.sunColor);
        if (m.uniforms.uShadowTint) m.uniforms.uShadowTint.value.copy(p.shadowTint);
        if (m.uniforms.uFogColor) m.uniforms.uFogColor.value.copy(p.fogColor);
        if (m.uniforms.uFogDensity) m.uniforms.uFogDensity.value = p.fogDensity;
      }

      for (const [wm, isPond] of [[this.worldAssets.oceanMat, false], [this.worldAssets.pondMat, true]]) {
        wm.uniforms.uShallowColor.value.copy(isPond ? p.pondShallow : p.waterShallow);
        wm.uniforms.uMidColor.value.copy(isPond ? p.pondMid : p.waterMid);
        wm.uniforms.uDeepColor.value.copy(isPond ? p.pondDeep : p.waterDeep);
        wm.uniforms.uFoamColor.value.copy(p.waterFoamColor);
        wm.uniforms.uGlintCore.value.copy(p.waterGlintCore);
        wm.uniforms.uGlintWarm.value.copy(p.waterGlintWarm);
        wm.uniforms.uSkyTop.value.copy(p.skyTop);
        wm.uniforms.uSkyMid.value.copy(p.skyMid);
        wm.uniforms.uSkyHorizon.value.copy(p.skyHorizon);
        wm.uniforms.uCloudReflCol.value.copy(p.cloudBands[2]);
        wm.uniforms.uCloudReflHi.value.copy(p.cloudBands[3]);
        wm.uniforms.uFogColor.value.copy(p.fogColor);
        wm.uniforms.uFogDensity.value = p.fogDensity;
        wm.uniforms.uSunDir.value.copy(p.sunDir);
        wm.uniforms.uSunColor.value.copy(p.sunColor);
      }
    }
  }

  async init() {
    try {
      this.worldAssets = await loadGhibliWorld(this.scene, SKY_PRESETS[DEFAULT_SKY_INDEX]);

      this.skyDome.material.uniforms.uCloudCube.value = this.worldAssets.cloudCubeTex;
      this.skyDome.material.uniforms.uHasCube.value = 1.0;

      // Pre-bake 4K 360-deg Ridged-Noise Raymarched Distant Mountain & Coastal Headland Strip ONCE on GPU
      this.mountainPano = bakeMountainPanoramaStrips(this.renderer);
      const su = this.skyDome.material.uniforms;
      su.uPanoLit.value = this.mountainPano.litTex;
      su.uPanoDark.value = this.mountainPano.darkTex;
      su.uPanoLight.value = this.mountainPano.lightTex;
      su.uPanoElevMin.value = this.mountainPano.elevMin;
      su.uPanoElevMax.value = this.mountainPano.elevMax;
      su.uHasPano.value = 1.0;

      this.grassSystem = createFourRingGrassSystem(
        this.worldAssets.brushTex,
        this.worldAssets.terrainDataObj,
        SKY_PRESETS[DEFAULT_SKY_INDEX]
      );
      this.scene.add(this.grassSystem.group);

      const hy0 = getWalkableHeight(HERO_DEFAULT.x, HERO_DEFAULT.z);
      this.capeSim.reset(HERO_DEFAULT.x, hy0, HERO_DEFAULT.z, HERO_DEFAULT.yaw, 0.11);

      this.selectSkyMood(DEFAULT_SKY_INDEX, true);
      this.ui.loading.classList.add('hidden');
      this.ui.title.classList.remove('hidden');
      this.lastTime = performance.now();
      this.loop(this.lastTime);
    } catch (err) {
      console.error('Failed to initialize Ghibli island:', err);
      this.ui.loadingText.textContent = `场景加载失败：${err.message || err}`;
    }
  }

  setHeroAnimation(name, speed = 1.0) {
    const actions = this.worldAssets?.heroActions;
    if (!actions || !actions[name]) return;
    if (this.currentAnim !== name) {
      const prev = actions[this.currentAnim];
      const next = actions[name];
      if (prev) prev.fadeOut(0.18);
      next.reset().setEffectiveTimeScale(speed).fadeIn(0.18).play();
      this.currentAnim = name;
    } else {
      actions[name].setEffectiveTimeScale(speed);
    }
  }

  getNearestLandmarkName(x, zThree) {
    const yB = -zThree;
    let best = '绿松石海岛高地';
    let bestD = Infinity;
    for (const lm of Object.values(LANDMARKS)) {
      const d = Math.hypot(x - lm.x, yB - lm.yB);
      if (d < bestD) {
        bestD = d;
        best = lm.name;
      }
    }
    return best;
  }

  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    // Smooth cubic ease-in-out 4-time mood transition (12:30 -> 15:30 -> 19:00 -> 20:15)
    if (this.skyTransitionT < 1.0) {
      this.skyTransitionT = Math.min(1.0, this.skyTransitionT + dt / SKY_TRANSITION_DURATION);
      const t = this.skyTransitionT;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      lerpSkyPresetState(this.currentSky, this.skyFrom, this.skyTo, eased);
      this.applySkyState(this.currentSky);
    }

    // Continuous calm left-to-right summer wind drift for the 4-band cumulonimbus sky & water reflections!
    const cloudYaw = -this.elapsed * 0.0085;
    this.skyDome.material.uniforms.uTime.value = this.elapsed;
    this.skyDome.material.uniforms.uCloudYaw.value = cloudYaw;

    if (this.worldAssets) {
      this.worldAssets.oceanMat.uniforms.uTime.value = this.elapsed;
      this.worldAssets.oceanMat.uniforms.uCloudYaw.value = cloudYaw;
      this.worldAssets.pondMat.uniforms.uTime.value = this.elapsed;
      this.worldAssets.pondMat.uniforms.uCloudYaw.value = cloudYaw;
      for (const fm of this.worldAssets.foliageMaterials) {
        fm.uniforms.uTime.value = this.elapsed;
      }
      if (this.worldAssets.sailboat) {
        this.worldAssets.sailboat.position.y = -0.12 + Math.sin(this.elapsed * 1.4) * 0.14;
        this.worldAssets.sailboat.rotation.z = Math.sin(this.elapsed * 1.1) * 0.04;
      }
      this.worldAssets.heroMixer.update(dt);
    }

    if (this.mode === 'title') {
      const hx = HERO_DEFAULT.x;
      const hz = HERO_DEFAULT.z;
      const hy = getWalkableHeight(hx, hz);
      this.worldAssets.heroRoot.position.set(hx, hy, hz);
      this.worldAssets.heroRoot.rotation.y = HERO_DEFAULT.yaw;
      this.setHeroAnimation('Run', 0.85);
      this.capeSim.update(dt, this.elapsed, {
        x: hx, y: hy, z: hz, yaw: HERO_DEFAULT.yaw, moving: true, sprinting: false, airborne: false
      });
      const sway = Math.sin(this.elapsed * 0.22) * 1.4;
      this.camera.position.set(sway, hy + 2.8, hz + 8.6);
      this.camera.lookAt(0.8, hy + 5.8, -26.0);
    } else if (!this.modalOpen) {
      const state = this.controller.update(dt, this.worldAssets.solidColliders, this.camera);
      this.worldAssets.heroRoot.position.set(state.x, state.y, state.z);
      this.worldAssets.heroRoot.rotation.y = state.yaw;
      if (state.airborne) this.setHeroAnimation('Jump', 1.0);
      else if (state.moving) this.setHeroAnimation('Run', state.sprinting ? 1.35 : 0.95);
      else this.setHeroAnimation('Idle', 1.0);

      this.capeSim.update(dt, this.elapsed, state);
      this.audio.updateByPosition(state.z);
      this.updateCompass(this.controller.cameraYaw);

      const nearest = this.getNearestLandmarkName(state.x, state.z);
      if (nearest !== this.currentRegion) {
        this.currentRegion = nearest;
        this.ui.loc.textContent = nearest;
        this.showRegionToast(nearest);
      }
    }

    if (this.grassSystem) {
      this.grassSystem.update(this.elapsed, this.camera.position);
    }

    this.skyDome.position.copy(this.camera.position);
    this.postProcessor.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => new GhibliIslandApp());
