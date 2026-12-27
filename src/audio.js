// Procedural Web Audio API 16-bit synth SFX & subtle dungeon BGM

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmPlaying = false;
    this.noiseBuffer = null;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.28;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this._createNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore Web Audio errors on restricted contexts
    }
  }

  _createNoiseBuffer() {
    if (!this.ctx) return null;
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _tone(freqStart, freqEnd, dur, type = 'square', gainVal = 0.2, delay = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(gainVal, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      // Ignore
    }
  }

  _noise(dur, filterFreq = 1200, gainVal = 0.16, type = 'bandpass', delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    try {
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(filterFreq, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch {
      // Ignore
    }
  }

  playSlash(step = 1) {
    if (step === 1) {
      this._noise(0.09, 2400, 0.16, 'bandpass');
      this._tone(440, 180, 0.08, 'triangle', 0.16);
    } else if (step === 2) {
      this._noise(0.1, 2000, 0.18, 'bandpass');
      this._tone(520, 190, 0.09, 'sawtooth', 0.14);
    } else {
      // Heavy spin slash
      this._noise(0.22, 1300, 0.28, 'lowpass');
      this._tone(320, 90, 0.22, 'sawtooth', 0.22);
      this._tone(640, 220, 0.16, 'square', 0.14, 0.03);
    }
  }

  playWave() {
    this._tone(780, 260, 0.18, 'triangle', 0.2);
    this._noise(0.14, 2800, 0.14, 'highpass');
  }

  playDash() {
    this._noise(0.13, 1800, 0.16, 'highpass');
    this._tone(240, 560, 0.11, 'sine', 0.12);
  }

  playNova() {
    this._noise(0.32, 700, 0.3, 'lowpass');
    this._tone(220, 55, 0.32, 'sawtooth', 0.25);
    this._tone(440, 110, 0.22, 'triangle', 0.16, 0.04);
  }

  playSpectralBlades() {
    for (let i = 0; i < 3; i++) {
      this._tone(880 + i * 140, 440, 0.11, 'square', 0.09, i * 0.035);
    }
  }

  playUltimate() {
    this._tone(110, 55, 0.55, 'sawtooth', 0.28);
    this._noise(0.5, 650, 0.32, 'lowpass');
    this._tone(330, 660, 0.26, 'square', 0.14, 0.05);
    this._tone(440, 880, 0.32, 'triangle', 0.16, 0.16);
  }

  playHit(isCrit = false) {
    if (isCrit) {
      this._tone(720, 190, 0.11, 'square', 0.2);
      this._noise(0.08, 3000, 0.16, 'highpass');
    } else {
      this._tone(240, 95, 0.07, 'square', 0.13);
      this._noise(0.05, 1600, 0.1, 'bandpass');
    }
  }

  playEnemyDeath() {
    this._noise(0.16, 950, 0.18, 'lowpass');
    this._tone(260, 68, 0.18, 'sawtooth', 0.16);
  }

  playPlayerHurt() {
    this._noise(0.14, 520, 0.22, 'lowpass');
    this._tone(160, 58, 0.2, 'sawtooth', 0.24);
  }

  playLaserCharge() {
    this._tone(280, 840, 0.35, 'sine', 0.09);
  }

  playLaserFire() {
    this._noise(0.22, 2200, 0.2, 'bandpass');
    this._tone(960, 160, 0.24, 'sawtooth', 0.16);
  }

  playTeleport() {
    this._tone(620, 220, 0.1, 'triangle', 0.13);
    this._tone(310, 740, 0.1, 'sine', 0.1, 0.05);
  }

  playBellBuff() {
    this._tone(784, 780, 0.36, 'triangle', 0.15);
    this._tone(1174, 1168, 0.28, 'sine', 0.09, 0.02);
  }

  playBossRoar() {
    this._tone(135, 42, 0.65, 'sawtooth', 0.28);
    this._tone(98, 36, 0.65, 'square', 0.2, 0.06);
    this._noise(0.55, 420, 0.24, 'lowpass');
  }

  playPickup(kind = 'xp') {
    if (kind === 'heart') {
      this._tone(523, 659, 0.1, 'triangle', 0.14);
      this._tone(659, 784, 0.14, 'triangle', 0.14, 0.08);
    } else if (kind === 'soul') {
      this._tone(880, 1175, 0.08, 'square', 0.08);
    } else if (kind === 'energy') {
      this._tone(587, 880, 0.1, 'sine', 0.1);
    } else {
      this._tone(660, 880, 0.055, 'triangle', 0.07);
    }
  }

  playLevelUp() {
    const notes = [440, 554, 659, 880];
    notes.forEach((n, i) => {
      this._tone(n, n, 0.14, 'triangle', 0.16, i * 0.065);
    });
  }

  playUiClick() {
    this._tone(520, 640, 0.045, 'square', 0.08);
  }

  playLightning() {
    this._noise(0.11, 3200, 0.16, 'highpass');
    this._tone(1100, 260, 0.09, 'sawtooth', 0.11);
  }

  playHammerSlam(step = 1) {
    if (step === 3) {
      this._noise(0.28, 480, 0.34, 'lowpass');
      this._tone(130, 38, 0.28, 'sawtooth', 0.28);
      this._tone(210, 62, 0.18, 'square', 0.15, 0.03);
    } else {
      this._noise(0.16, 620, 0.22, 'lowpass');
      this._tone(175, 58, 0.14, 'sawtooth', 0.2);
    }
  }

  playDaggerSlash(step = 1) {
    this._noise(0.06, 3600, 0.14, 'highpass');
    this._tone(step === 3 ? 980 : 760, 360, 0.07, 'triangle', 0.14);
    if (step === 3) {
      this._tone(1160, 440, 0.08, 'square', 0.09, 0.04);
    }
  }

  playUrnBreak() {
    this._noise(0.12, 2400, 0.18, 'bandpass');
    this._tone(480, 220, 0.07, 'square', 0.08);
    this._tone(740, 880, 0.06, 'triangle', 0.05, 0.04);
  }

  playDoorOpen() {
    this._tone(294, 440, 0.18, 'triangle', 0.14);
    this._tone(440, 587, 0.22, 'triangle', 0.14, 0.1);
    this._noise(0.2, 600, 0.1, 'lowpass', 0.04);
  }

  playRoomEnter() {
    this._tone(220, 330, 0.14, 'sine', 0.12);
    this._noise(0.12, 900, 0.09, 'bandpass');
  }

  playChestOpen() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this._tone(n, n, 0.14, 'triangle', 0.15, i * 0.06));
  }

  playTrapSnap() {
    this._noise(0.09, 2800, 0.2, 'highpass');
    this._tone(420, 120, 0.09, 'sawtooth', 0.14);
  }

  playCrystalBoom() {
    this._noise(0.32, 950, 0.3, 'lowpass');
    this._tone(680, 90, 0.26, 'sawtooth', 0.2);
    this._tone(980, 240, 0.18, 'square', 0.12, 0.03);
  }

  playShopBuy() {
    this._tone(659, 880, 0.08, 'triangle', 0.14);
    this._tone(988, 1318, 0.12, 'triangle', 0.14, 0.06);
  }

  startBgm() {
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    // Dark minor-key dungeon arpeggio (D minor / Phrygian feel)
    const bass = [73.42, 73.42, 87.31, 69.3, 73.42, 65.41, 82.41, 69.3];
    const arp = [293.66, 349.23, 440, 349.23, 329.63, 293.66, 261.63, 349.23,
                 293.66, 440, 466.16, 440, 349.23, 329.63, 277.18, 329.63];
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmPlaying || !this.ctx || this.muted || this.ctx.state !== 'running') return;
      const step = this.bgmStep++;
      const a = arp[step % arp.length];
      this._tone(a, a * 0.995, 0.18, 'triangle', 0.032);
      if (step % 2 === 0) {
        const b = bass[Math.floor(step / 2) % bass.length];
        this._tone(b, b, 0.34, 'square', 0.022);
      }
    }, 240);
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
