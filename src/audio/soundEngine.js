// Pure Web Audio API procedural sound synthesizer (zero external audio files).
// Unlocked cleanly on first user gesture; supports ocean surf & tropical rain ambience.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientGain = null;
    this.rainGain = null;
    this.volume = 0.55;
    this.muted = false;
    this.initialized = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.startAmbience();
      this.initialized = true;
    } catch {
      // Ignore audio errors on headless/restricted browsers
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : this.volume;
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : this.volume;
    }
  }

  createNoiseBuffer(seconds = 2) {
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.5;
    }
    return buffer;
  }

  startAmbience() {
    // Gentle tropical ocean waves
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = this.createNoiseBuffer(4);
    surfSrc.loop = true;
    const surfFilter = this.ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 340;
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.08;
    surfSrc.connect(surfFilter);
    surfFilter.connect(this.ambientGain);
    this.ambientGain.connect(this.master);
    surfSrc.start();

    // Tropical rain hiss layer
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.createNoiseBuffer(3);
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1800;
    rainFilter.Q.value = 0.7;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rainSrc.start();
  }

  updateAmbience(rainIntensity = 0) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.14, this.ctx.currentTime, 0.2);
  }

  tone(freq, endFreq, duration, type = 'triangle', gainVal = 0.14) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noiseBurst(freq, duration, gainVal = 0.12) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(0.3);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playStep(mat = 'sand') {
    if (mat === 'water') {
      this.noiseBurst(750, 0.14, 0.1);
    } else if (mat === 'stone') {
      this.tone(240 + Math.random() * 50, 120, 0.06, 'square', 0.05);
    } else if (mat === 'wood') {
      this.tone(180 + Math.random() * 40, 90, 0.07, 'triangle', 0.09);
    } else {
      this.noiseBurst(mat === 'grass' ? 950 : 520, 0.08, 0.05);
    }
  }

  playHit(mat = 'wood') {
    if (mat === 'stone') {
      this.tone(320 + Math.random() * 70, 140, 0.09, 'square', 0.08);
    } else if (mat === 'wood') {
      this.tone(190 + Math.random() * 40, 85, 0.10, 'triangle', 0.14);
    } else {
      this.noiseBurst(620, 0.09, 0.11);
    }
  }

  playBreak(mat = 'wood') {
    this.playHit(mat);
    this.noiseBurst(mat === 'stone' ? 1200 : 480, 0.16, 0.15);
  }

  playPlace() {
    this.tone(220, 320, 0.08, 'triangle', 0.12);
  }

  playEat() {
    this.noiseBurst(800, 0.09, 0.12);
    setTimeout(() => this.noiseBurst(950, 0.09, 0.10), 110);
  }

  playDrink() {
    this.tone(340, 620, 0.12, 'sine', 0.12);
    setTimeout(() => this.tone(420, 720, 0.12, 'sine', 0.10), 120);
  }

  playCast() {
    this.tone(520, 220, 0.18, 'sine', 0.09);
    setTimeout(() => this.noiseBurst(1100, 0.18, 0.13), 180);
  }

  playBite() {
    this.tone(660, 880, 0.11, 'sine', 0.18);
    setTimeout(() => this.tone(880, 1180, 0.16, 'sine', 0.16), 110);
  }

  playCatch() {
    this.tone(523, 523, 0.09, 'triangle', 0.14);
    setTimeout(() => this.tone(659, 659, 0.09, 'triangle', 0.14), 90);
    setTimeout(() => this.tone(784, 987, 0.2, 'triangle', 0.15), 180);
  }

  playCraft() {
    this.tone(440, 660, 0.12, 'triangle', 0.12);
  }

  playClick() {
    this.tone(620, 480, 0.045, 'sine', 0.07);
  }
}
