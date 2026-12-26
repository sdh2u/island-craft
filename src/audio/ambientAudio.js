// Serene Studio Ghibli-inspired procedural Web Audio ambience (meadow breeze, coastal surf, soft footsteps).

export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.surfGain = null;
    this.windGain = null;
    this.volume = 0.42;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);

      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 4, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
        d[i] = last * 2.4;
      }

      // Soft grass breeze
      const wSrc = this.ctx.createBufferSource();
      wSrc.buffer = buf;
      wSrc.loop = true;
      const wFilt = this.ctx.createBiquadFilter();
      wFilt.type = 'bandpass';
      wFilt.frequency.value = 520;
      wFilt.Q.value = 0.8;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.09;
      wSrc.connect(wFilt);
      wFilt.connect(this.windGain);
      this.windGain.connect(this.master);
      wSrc.start();

      // Coastal surf swells louder near southern beach cove (z > 65)
      const sSrc = this.ctx.createBufferSource();
      sSrc.buffer = buf;
      sSrc.loop = true;
      const sFilt = this.ctx.createBiquadFilter();
      sFilt.type = 'lowpass';
      sFilt.frequency.value = 280;
      this.surfGain = this.ctx.createGain();
      this.surfGain.gain.value = 0.03;
      sSrc.connect(sFilt);
      sFilt.connect(this.surfGain);
      this.surfGain.connect(this.master);
      sSrc.start();

      this.unlocked = true;
    } catch {
      // ignore on restricted browsers
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  updateByPosition(zThree) {
    if (!this.ctx || !this.surfGain) return;
    const coastFactor = Math.max(0, Math.min(1, (zThree - 45) / 50));
    this.surfGain.gain.setTargetAtTime(0.02 + coastFactor * 0.14, this.ctx.currentTime, 0.25);
  }
}
