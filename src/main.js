import * as THREE from 'three';
import { LANDMARKS, getWalkableHeight } from './world/terrainMath.js';
import { SKY_PRESETS, createCubemapSkyDome } from './render/ghibliShaders.js';
import { createFourRingGrassSystem } from './render/grassRings.js';
import { bakeMountainPanoramaStrips } from './render/mountainPanorama.js';
import { loadGhibliWorld } from './render/worldBuilder.js';
import { RoamController, HERO_DEFAULT } from './gameplay/roamController.js';
import { AmbientAudio } from './audio/ambientAudio.js';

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

    // 4-hard-band offline-baked cumulonimbus Cubemap skybox (texture attached once loaded)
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
    this.elapsed = 0;

    this.controller = new RoamController(this.canvas, {
      onUserGesture: () => this.audio.unlock(),
      onCycleSky: () => this.cycleSky(),
      onTogglePhotoMode: () => this.togglePhotoMode(),
      onResetView: () => this.onResetView(),
      onEscape: () => this.handleEscape()
    });

    this.ui = {
      loading: document.getElementById('loading-overlay'),
      loadingText: document.getElementById('loading-text'),
      title: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      loc: document.getElementById('hud-location'),
      sky: document.getElementById('hud-sky'),
      photoHint: document.getElementById('photo-hint'),
      modalGallery: document.getElementById('modal-gallery'),
      modalSettings: document.getElementById('modal-settings'),
      optVol: document.getElementById('opt-vol'),
      valVol: document.getElementById('val-vol'),
      optSens: document.getElementById('opt-sens'),
      valSens: document.getElementById('val-sens')
    };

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
    });
    document.getElementById('btn-open-gallery').addEventListener('click', () => this.openModal('modal-gallery'));
    document.getElementById('btn-gallery-hud').addEventListener('click', () => this.openModal('modal-gallery'));
    document.getElementById('btn-sky').addEventListener('click', () => this.cycleSky());
    document.getElementById('btn-reset').addEventListener('click', () => this.controller.resetToHeroShot());
    document.getElementById('btn-photo').addEventListener('click', () => this.togglePhotoMode());
    document.getElementById('btn-settings').addEventListener('click', () => this.openModal('modal-settings'));
    document.getElementById('btn-resume').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-back-title').addEventListener('click', () => {
      this.closeModals();
      this.mode = 'title';
      this.photoMode = false;
      this.controller.setEnabled(false);
      this.ui.hud.classList.add('hidden');
      this.ui.photoHint.classList.add('hidden');
      this.ui.title.classList.remove('hidden');
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeModals());
    });

    this.ui.optVol.addEventListener('input', () => {
      const v = Number(this.ui.optVol.value);
      this.ui.valVol.textContent = String(v);
      this.audio.setVolume(v / 100);
    });
    this.ui.optSens.addEventListener('input', () => {
      const v = Number(this.ui.optSens.value);
      this.ui.valSens.textContent = v.toFixed(1);
      this.controller.sensitivity = 0.0024 * v;
    });
  }

  openModal(id) {
    this.closeModals(false);
    document.getElementById(id)?.classList.remove('hidden');
    this.modalOpen = true;
    this.controller.setEnabled(false);
  }

  closeModals(resume = true) {
    this.ui.modalGallery.classList.add('hidden');
    this.ui.modalSettings.classList.add('hidden');
    this.modalOpen = false;
    if (resume && this.mode === 'roam') this.controller.setEnabled(true);
  }

  handleEscape() {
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
    this.photoMode = !this.photoMode;
    this.ui.hud.classList.toggle('hidden', this.photoMode);
    this.ui.photoHint.classList.toggle('hidden', !this.photoMode);
  }

  onResetView() {
    this.ui.loc.textContent = '野花草海起点';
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
  }

  async init() {
    try {
      this.worldAssets = await loadGhibliWorld(this.scene, SKY_PRESETS[0]);

      // Attach offline-baked 4-hard-band cumulonimbus Cubemap to skybox
      this.skyDome.material.uniforms.uCloudCube.value = this.worldAssets.cloudCubeTex;
      this.skyDome.material.uniforms.uHasCube.value = 1.0;

      // Pre-bake 360-deg Ridged-Noise Raymarched Distant Mountain Panorama Strip ONCE on GPU (Lit / Dark / Light / Fog)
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

    // Gentle living world animations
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
      // Reference framing behind title card: traveler faces AWAY from camera (-Z), showing royal-blue cape + crest!
      const hx = HERO_DEFAULT.x;
      const hz = HERO_DEFAULT.z;
      const hy = getWalkableHeight(hx, hz);
      this.worldAssets.heroRoot.position.set(hx, hy, hz);
      this.worldAssets.heroRoot.rotation.y = HERO_DEFAULT.yaw;
      this.setHeroAnimation('Run', 0.85);
      const sway = Math.sin(this.elapsed * 0.25) * 1.5;
      this.camera.position.set(sway, hy + 3.1, hz + 9.0);
      this.camera.lookAt(1.5, hy + 8.6, -26.0);
    } else if (!this.modalOpen) {
      const state = this.controller.update(dt, this.worldAssets.solidColliders, this.camera);
      this.worldAssets.heroRoot.position.set(state.x, state.y, state.z);
      // Blender hero faces +Y -> glTF -Z at rotation.y = 0 (fixed 180-deg flip bug!)
      this.worldAssets.heroRoot.rotation.y = state.yaw;
      if (state.airborne) this.setHeroAnimation('Jump', 1.0);
      else if (state.moving) this.setHeroAnimation('Run', state.sprinting ? 1.35 : 0.95);
      else this.setHeroAnimation('Idle', 1.0);

      this.audio.updateByPosition(state.z);
      this.ui.loc.textContent = this.getNearestLandmarkName(state.x, state.z);

      // Keep shadow frustum centered near hero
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
