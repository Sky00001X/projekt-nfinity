export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private initialized = false;
  private heartbeatTimer = 0;
  private sfxVolume = 0.85;
  private ambientVolume = 0.7;
  private uiClickVolume = 0.75;
  private voiceVolume = 0.9;
  private englishVoice: SpeechSynthesisVoice | null = null;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    this.resolveEnglishVoice();
  }

  private resolveEnglishVoice(): void {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const pick = () => {
        const voices = window.speechSynthesis.getVoices();
        this.englishVoice =
          voices.find((v) => /en[-_]US/i.test(v.lang) && /Daniel|Aaron|Arthur|Google|Natural|Microsoft/i.test(v.name)) ||
          voices.find((v) => /en[-_](US|GB)/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang)) ||
          null;
      };
      pick();
      window.speechSynthesis.onvoiceschanged = pick;
    } catch {
      // SpeechSynthesis optional
    }
  }

  public applySettings(s: {
    sfxVolume: number;
    ambientVolume: number;
    uiClickVolume: number;
    voiceVolume: number;
  }): void {
    this.sfxVolume = s.sfxVolume;
    this.ambientVolume = s.ambientVolume;
    this.uiClickVolume = s.uiClickVolume;
    this.voiceVolume = s.voiceVolume;
    if (this.voiceVolume <= 0.01) {
      this.stopVoice();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m) this.stopVoice();
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.78, this.ctx.currentTime, 0.08);
    }
  }

  public stopVoice(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }

  public speakEnglish(text: string): void {
    if (this.muted || this.voiceVolume <= 0.02 || !text) return;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = 'en-US';
      if (this.englishVoice) utt.voice = this.englishVoice;
      utt.rate = 0.94; // Measured cinematic horror pacing
      utt.pitch = 0.88; // Slight grounded radio tone
      utt.volume = Math.max(0, Math.min(1, this.voiceVolume));
      window.speechSynthesis.speak(utt);
    } catch {
      // Safe fallback in restricted/headless environments
    }
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted || this.uiClickVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    // Crisp mechanical click (short pitched impulse + subtle body thump)
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1180, t);
    o.frequency.exponentialRampToValueAtTime(310, t + 0.032);
    g.gain.setValueAtTime(0.18 * this.uiClickVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.042);
  }

  public playPhoneToggle(opening: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || this.sfxVolume <= 0.01) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(opening ? 520 : 780, t);
    o.frequency.exponentialRampToValueAtTime(opening ? 880 : 420, t + 0.08);
    g.gain.setValueAtTime(0.08 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.1);
  }

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer
      const length = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Wind ambience through abandoned city
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 280;
      windFilter.Q.value = 1.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.06;
      windSrc.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      windSrc.start();

      // Subtle atmospheric horror tension drone
      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 46;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 69.3;
      const droneFilter = this.ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 120;
      this.droneGain = this.ctx.createGain();
      this.droneGain.gain.value = 0.025;
      osc1.connect(droneFilter);
      osc2.connect(droneFilter);
      droneFilter.connect(this.droneGain);
      this.droneGain.connect(this.masterGain);
      osc1.start();
      osc2.start();

      this.initialized = true;
    } catch {
      // Audio unavailable in restricted sandbox
    }
  }

  public updateAmbience(dt: number, threat: number, hpRatio: number, paused: boolean): void {
    if (!this.ctx || !this.droneGain || !this.windGain) return;
    const a = this.ambientVolume;
    const targetDrone = (paused ? 0.01 : 0.022 + threat * 0.095) * a;
    const targetWind = (paused ? 0.015 : 0.055 + threat * 0.03) * a;
    this.droneGain.gain.setTargetAtTime(targetDrone, this.ctx.currentTime, 0.25);
    this.windGain.gain.setTargetAtTime(targetWind, this.ctx.currentTime, 0.35);

    if (!paused && (threat > 0.4 || hpRatio < 0.45)) {
      const intensity = Math.max(threat, 1 - hpRatio);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = Math.max(0.45, 1.25 - intensity * 0.72);
        this.playHeartbeat(intensity * 0.42 * this.sfxVolume);
      }
    }
  }

  private playHeartbeat(vol: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const pulse = (offset: number, freq: number, gain: number) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t + offset);
      o.frequency.exponentialRampToValueAtTime(28, t + offset + 0.14);
      g.gain.setValueAtTime(0.0001, t + offset);
      g.gain.linearRampToValueAtTime(gain, t + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.16);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t + offset);
      o.stop(t + offset + 0.18);
    };
    pulse(0, 62, vol);
    pulse(0.16, 52, vol * 0.65);
  }

  public playFootstep(inWater: boolean, sprinting: boolean, crouching: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = inWater ? 'bandpass' : 'lowpass';
    const pitchVar = 0.92 + Math.random() * 0.16;
    filter.frequency.value = (inWater ? 880 : 320) * pitchVar;
    filter.Q.value = inWater ? 2.2 : 1.0;

    const g = this.ctx.createGain();
    const vol = (crouching ? 0.035 : sprinting ? 0.18 : 0.095) * (inWater ? 1.35 : 1) * this.sfxVolume;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (inWater ? 0.24 : 0.11));

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, Math.random() * 1.2, 0.28);
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1600, t);
    o.frequency.exponentialRampToValueAtTime(320, t + 0.035);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.045);
  }

  public playGunshot(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    // Sharp punchy noise crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3600, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55 * this.sfxVolume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t, 0, 0.45);

    // Sub kick
    const o = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(175, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.16);
    og.gain.setValueAtTime(0.42, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(og);
    og.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.2);
  }

  public playKnifeSwing(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(340, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(f);
    f.connect(g);
    g.connect(this.masterGain);
    src.start(t, 0.2, 0.22);
  }

  public playBottleShatter(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(2200 + Math.random() * 2400, t + i * 0.025);
      o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 700, t + i * 0.025 + 0.12);
      g.gain.setValueAtTime(0.12, t + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.025 + 0.14);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t + i * 0.025);
      o.stop(t + i * 0.025 + 0.15);
    }
  }

  public playCreatureSound(kind: 'stalker' | 'clicker' | 'brute', event: 'click' | 'alert' | 'windup' | 'hurt' | 'die'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (event === 'click' && kind === 'clicker') {
      // Iconic rapid wooden/bone echolocation click burst
      const count = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < count; i++) {
        const dt = i * (0.048 + Math.random() * 0.035);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(1100 + Math.random() * 480, t + dt);
        o.frequency.exponentialRampToValueAtTime(260, t + dt + 0.022);
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 1400;
        g.gain.setValueAtTime(0.08, t + dt);
        g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.028);
        o.connect(f);
        f.connect(g);
        g.connect(this.masterGain);
        o.start(t + dt);
        o.stop(t + dt + 0.032);
      }
      return;
    }

    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = kind === 'brute' ? 'sawtooth' : 'triangle';
    const baseFreq = kind === 'brute' ? 85 : kind === 'clicker' ? 320 : 195;
    if (event === 'alert' || event === 'windup') {
      o.frequency.setValueAtTime(baseFreq, t);
      o.frequency.linearRampToValueAtTime(baseFreq * 1.9, t + 0.25);
      o.frequency.exponentialRampToValueAtTime(baseFreq * 0.7, t + 0.55);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t);
      o.stop(t + 0.6);
    } else if (event === 'hurt') {
      o.frequency.setValueAtTime(baseFreq * 1.4, t);
      o.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, t + 0.16);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t);
      o.stop(t + 0.2);
    }
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [440, 587];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.001, t + i * 0.07);
      g.gain.linearRampToValueAtTime(0.12, t + i * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.22);
      o.connect(g);
      g.connect(this.masterGain);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.24);
    });
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g);
    g.connect(this.masterGain);
    o.start(t);
    o.stop(t + 0.34);
  }

  public dispose(): void {
    this.stopVoice();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
