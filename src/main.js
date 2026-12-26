import * as THREE from 'three';
import { LANDMARKS, getWalkableHeight } from './world/terrainMath.js';
import { SKY_PRESETS, createCubemapSkyDome } from './render/ghibliShaders.js';
import { createFourRingGrassSystem } from './render/grassRings.js';
import { bakeMountainPanoramaStrips } from './render/mountainPanorama.js';
import { loadGhibliWorld } from './render/worldBuilder.js';
import { RoamController, HERO_DEFAULT } from './gameplay/roamController.js';
import { AmbientAudio } from './audio/ambientAudio.js';

// Curated scenic viewpoint teleports (Three.js x, z = -yB, facingYaw)
// Cove spot sits on open golden sand west of the pier facing SE toward pier, palms, sailboat & turquoise bay!
const SCENIC_SPOTS = {
  heroSpawn: { x: HERO_DEFAULT.x, z: HERO_DEFAULT.z, yaw: HERO_DEFAULT.yaw, pitch: HERO_DEFAULT.camPitch, label: '野花草海起点' },
  village: { x: -16.0, z: -12.0, yaw: 0.42, pitch: 0.05, label: '红顶海岛村落' },
  windmill: { x: 26.5, z: -4.5, yaw: -0.45, pitch: 0.08, label: '高地白风车' },
  pond: { x: 8.5, z: 16.5, yaw: -0.32, pitch: 0.05, label: '镜面淡水池' },
  cove: { x: -4.0, z: 92.0, yaw: Math.PI + 0.46, pitch: -0.04, label: '金沙海湾栈道' }
};

const MUTE_ICON_ON = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="M3.8 8.2h2.8l3.8-3.2v10l-3.8-3.2H3.8a1 1 0 01-1-1V9.2a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.3 7.3a3.8 3.8 0 010 5.4M15.4 5.3a6.6 6.6 0 010 9.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const MUTE_ICON_OFF = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none"><path d="M3.8 8.2h2.8l3.8-3.2v10l-3.8-3.2H3.8a1 1 0 01-1-1V9.2a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M13.5 7.5l4 5M17.5 7.5l-4 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;

const SKY_ICONS = [
  // Afternoon sunlit sun
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  // Morning rising horizon sun
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M4 16.5h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M7.2 16.5a4.8 4.8 0 019.6 0" fill="currentColor"/><path d="M12 5.2v2.4M6.4 8.2l1.6 1.6M17.6 8.2L16 9.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  // Golden sunset crescent / dusk glow
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M18.6 14.4A6.8 6.8 0 019.6 5.4a7 7 0 109 9z" fill="currentColor"/></svg>`
];

class GhibliIslandApp {
  constructor() {
    this.canvas = document.getElementById('scene-canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.2, 1200);
    this.fog = new THREE.FogExp2(SKY_PRESETS[0].fogColor, SKY_PRESETS[0].fogDensity);
    this.scene.fog = this.fog;

    // 4-hard-band offline-baked cumulonimbus Cubemap + 4K 360-deg raymarched mountain panorama dome
    this.skyDome = createCubemapSkyDome(null, SKY_PRESETS[0]);
    this.scene.add(this.skyDome);

    this.sunLight = new THREE.DirectionalLight(SKY_PRESETS[0].sunColor, SKY_PRESETS[0].sunIntensity);
    this.sunLight.position.set(78, 92, 68);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 88;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(SKY_PRESETS[0].hemiSky, SKY_PRESETS[0].hemiGround, SKY_PRESETS[0].hemiIntensity);
    this.scene.add(this.hemiLight);

    this.grassSystem = null;
    this.mountainPano = null;
    this.audio = new AmbientAudio();
    this.skyIndex = 0;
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
    });

    window.__GHIBLI_ISLAND__ = {
      getState: () => ({
        mode: this.mode,
        sky: SKY_PRESETS[this.skyIndex].id,
        photoMode: this.photoMode,
        modalOpen: this.modalOpen,
        cubemapLoaded: Boolean(this.worldAssets?.cloudCubeTex),
        mountainPanorama: this.mountainPano ? { width: this.mountainPano.width, height: this.mountainPano.height, strips: 3 } : null,
        brushSize: this.worldAssets?.brushTex?.image?.width || 0,
        grassCount: this.grassSystem?.totalGrassInstances || 0,
        grassRings: this.grassSystem ? this.grassSystem.rings.map((r) => ({ id: r.id, segments: r.segments, count: r.count })) : [],
        flowerSlots: this.grassSystem?.flowerSlots || 0,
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
    // 3x tiled 8-point cardinal strip (45px per 45deg = 360px per full revolution)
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
    // cameraYaw = 0 faces North (-Z); turning right decreases cameraYaw -> clockwise heading increases!
    let headingDeg = ((-cameraYaw * 180) / Math.PI) % 360;
    if (headingDeg < 0) headingDeg += 360;
    // Center of middle repeat (index 8 -> 8 * 45 + 22.5 = 382.5px) aligns with viewport center (112px)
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
    // Render fresh frame immediately so canvas pixel buffer is guaranteed populated before export
    this.renderer.render(this.scene, this.camera);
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

    // Direct 3-mood buttons (both in HUD top-right & Settings modal)
    document.querySelectorAll('[data-sky]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-sky'));
        if (Number.isInteger(idx) && idx >= 0 && idx < SKY_PRESETS.length) {
          this.skyIndex = idx;
          this.applySkyPreset(SKY_PRESETS[this.skyIndex]);
        }
      });
    });

    // Landmark quick-jump popover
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
    // Click backdrop outside panel to close settings modal gracefully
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
    this.skyIndex = (this.skyIndex + 1) % SKY_PRESETS.length;
    this.applySkyPreset(SKY_PRESETS[this.skyIndex]);
  }

  applySkyPreset(p) {
    this.fog.color.setHex(p.fogColor);
    this.fog.density = p.fogDensity;
    this.scene.background = new THREE.Color(p.fogColor);

    const su = this.skyDome.material.uniforms;
    su.uTopColor.value.setHex(p.skyTop);
    su.uMidColor.value.setHex(p.skyMid);
    su.uHorizonColor.value.setHex(p.skyHorizon);
    su.uSunDir.value.copy(p.sunDir);
    su.uSunColor.value.setHex(p.sunColor);
    su.uBand0.value.copy(p.cloudBands[0]);
    su.uBand1.value.copy(p.cloudBands[1]);
    su.uBand2.value.copy(p.cloudBands[2]);
    su.uBand3.value.copy(p.cloudBands[3]);
    su.uMtnSunTint.value.copy(p.mtnSunTint);
    su.uMtnShadowTint.value.copy(p.mtnShadowTint);
    su.uMtnRimTint.value.copy(p.mtnRimTint);
    su.uMtnFogColor.value.copy(p.mtnFogColor);
    su.uMtnFogStrength.value = p.mtnFogStrength;

    this.sunLight.color.setHex(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    if (this.grassSystem) {
      this.grassSystem.applySkyPreset(p);
    }

    if (this.worldAssets) {
      const tu = this.worldAssets.terrainMat.uniforms;
      tu.uSunDir.value.copy(p.sunDir);
      tu.uSunTint.value.setHex(p.sunColor);
      tu.uShadowTint.value.copy(p.shadowTint);
      tu.uFogColor.value.setHex(p.fogColor);
      tu.uFogDensity.value = p.fogDensity;

      for (const fm of this.worldAssets.foliageMaterials) {
        fm.uniforms.uSunDir.value.copy(p.sunDir);
        fm.uniforms.uSunTint.value.setHex(p.sunColor);
        fm.uniforms.uShadowTint.value.copy(p.shadowTint);
        fm.uniforms.uFogColor.value.setHex(p.fogColor);
        fm.uniforms.uFogDensity.value = p.fogDensity;
      }

      for (const wm of [this.worldAssets.oceanMat, this.worldAssets.pondMat]) {
        wm.uniforms.uFogColor.value.setHex(p.fogColor);
        wm.uniforms.uFogDensity.value = p.fogDensity;
        wm.uniforms.uSunDir.value.copy(p.sunDir);
        wm.uniforms.uSunColor.value.setHex(p.sunColor);
      }
    }

    this.ui.sky.textContent = p.label;
    if (this.ui.skyIcon) {
      this.ui.skyIcon.innerHTML = SKY_ICONS[this.skyIndex] || SKY_ICONS[0];
    }
    document.querySelectorAll('[data-sky]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-sky')) === this.skyIndex);
    });
  }

  async init() {
    try {
      this.worldAssets = await loadGhibliWorld(this.scene, SKY_PRESETS[0]);

      // Attach offline-baked 4-hard-band cumulonimbus Cubemap to skybox
      this.skyDome.material.uniforms.uCloudCube.value = this.worldAssets.cloudCubeTex;
      this.skyDome.material.uniforms.uHasCube.value = 1.0;

      // Pre-bake 4K 360-deg Ridged-Noise Raymarched Distant Mountain Panorama Strip ONCE on GPU
      this.mountainPano = bakeMountainPanoramaStrips(this.renderer);
      const su = this.skyDome.material.uniforms;
      su.uPanoLit.value = this.mountainPano.litTex;
      su.uPanoDark.value = this.mountainPano.darkTex;
      su.uPanoLight.value = this.mountainPano.lightTex;
      su.uPanoElevMin.value = this.mountainPano.elevMin;
      su.uPanoElevMax.value = this.mountainPano.elevMax;
      su.uHasPano.value = 1.0;

      // Mount 4-ring camera-following world-hashed instanced grass clipmap reading ground brushstroke map!
      this.grassSystem = createFourRingGrassSystem(
        this.worldAssets.brushTex,
        this.worldAssets.terrainDataObj,
        SKY_PRESETS[0]
      );
      this.scene.add(this.grassSystem.group);

      this.applySkyPreset(SKY_PRESETS[0]);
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

    this.skyDome.material.uniforms.uCloudYaw.value = Math.sin(this.elapsed * 0.012) * 0.028;

    if (this.worldAssets) {
      this.worldAssets.oceanMat.uniforms.uTime.value = this.elapsed;
      this.worldAssets.pondMat.uniforms.uTime.value = this.elapsed;
      for (const fm of this.worldAssets.foliageMaterials) {
        fm.uniforms.uTime.value = this.elapsed;
      }
      if (this.worldAssets.windmillBlades) {
        this.worldAssets.windmillBlades.rotation.z = this.elapsed * 0.65;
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

      this.audio.updateByPosition(state.z);
      this.updateCompass(this.controller.cameraYaw);

      const nearest = this.getNearestLandmarkName(state.x, state.z);
      if (nearest !== this.currentRegion) {
        this.currentRegion = nearest;
        this.ui.loc.textContent = nearest;
        this.showRegionToast(nearest);
      }

      const p = SKY_PRESETS[this.skyIndex];
      this.sunLight.position.set(state.x + p.sunDir.x * 110, state.y + p.sunDir.y * 110, state.z + p.sunDir.z * 110);
      this.sunLight.target.position.set(state.x, state.y, state.z);
    }

    if (this.grassSystem) {
      this.grassSystem.update(this.elapsed, this.camera.position);
    }

    this.skyDome.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => new GhibliIslandApp());
