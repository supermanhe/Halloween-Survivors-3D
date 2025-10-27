/* Web Audio engine for BGM and SFX */
class AudioEngine {
  public ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private lpf: BiquadFilterNode | null = null;
  private unlocked = false;
  private bgmTimer: number | null = null;
  private bgmStepTime = 0.25; // default, will be updated by startBGM
  private _muted = false;
  private _bgmNote = 0;
  private _lastPlayAt: Record<string, number> = {};

  get muted() { return this._muted; }

  unlock = async () => {
    if (!this.ctx) {
      const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
      if (!Ctx) return;
      this.ctx = new Ctx();
    }
    if (this.ctx!.state === 'suspended') {
      try { await this.ctx!.resume(); } catch {}
    }
    if (!this.masterGain) {
      this.masterGain = this.ctx!.createGain();
      this.masterGain.gain.value = this._muted ? 0 : 1;
      this.masterGain.connect(this.ctx!.destination);
    }
    if (!this.bgmGain) {
      this.bgmGain = this.ctx!.createGain();
      this.bgmGain.gain.value = 0.75;
      this.bgmGain.connect(this.masterGain!);
    }
    if (!this.sfxGain) {
      this.sfxGain = this.ctx!.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.masterGain!);
    }
    if (!this.lpf) {
      this.lpf = this.ctx!.createBiquadFilter();
      this.lpf.type = 'lowpass';
      this.lpf.frequency.value = 600;
      this.lpf.Q.value = 5;
      this.lpf.connect(this.bgmGain!);
    }
    this.unlocked = true;
  };

  setMuted = (m: boolean) => {
    this._muted = m;
    if (this.masterGain) this.masterGain.gain.value = m ? 0 : 1;
  };
  toggleMute = () => this.setMuted(!this._muted);

  private env = (gain: GainNode, attack: number, decay: number, sustainLevel: number, sustainTime: number, release: number, t?: number): GainNode => {
    const ctx = this.ctx!;
    const start = t ?? ctx.currentTime;
    const g = gain.gain;
    g.cancelScheduledValues(start);
    g.setValueAtTime(0.0001, start);
    g.exponentialRampToValueAtTime(1.0, start + Math.max(attack, 0.001));
    g.exponentialRampToValueAtTime(Math.max(sustainLevel, 0.0001), start + attack + decay);
    g.setValueAtTime(Math.max(sustainLevel, 0.0001), start + attack + decay + sustainTime);
    g.exponentialRampToValueAtTime(0.0001, start + attack + decay + sustainTime + Math.max(release, 0.001));
    return gain;
  };

  private osc = (freq: number, type: OscillatorType, out: AudioNode, t: number) => {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(gain);
    gain.connect(out);
    return { osc, gain };
  };

  private noise = (out: AudioNode, t: number) => {
    const ctx = this.ctx!;
    const bufferSize = Math.floor(ctx.sampleRate * 0.5); // 0.5s buffer
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(out);
    src.start(t);
    return src;
  };

  private canPlay(id: string, minIntervalMs: number) {
    const now = performance.now();
    const last = this._lastPlayAt[id] || 0;
    if (now - last < minIntervalMs) return false;
    this._lastPlayAt[id] = now;
    return true;
  }

  play = (id: 'gem'|'hit'|'hurt'|'slash'|'wand'|'garlic'|'levelup'|'start'|'gameover') => {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.connect(this.sfxGain);
    // Boost skill SFX loudness slightly (wand/garlic/slash), with extra boost for garlic
    if (id === 'wand' || id === 'slash') {
      try { g.gain.value = 1.35; } catch {}
    } else if (id === 'garlic') {
      try { g.gain.value = 3.0; } catch {}
    }

    switch (id) {
      case 'gem': {
        if (!this.canPlay('gem', 40)) return;
        const e = this.env(g, 0.005, 0.05, 0.5, 0.1, 0.3, t);
        const b5 = this.osc(987.77, 'square', e, t); b5.osc.start(t); b5.osc.stop(t + 0.08);
        const e6 = this.osc(1318.51, 'sine', e, t + 0.08); e6.osc.start(t + 0.08); e6.osc.stop(t + 0.3);
        break;
      }
      case 'hit': {
        if (!this.canPlay('hit', 50)) return;
        const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.setValueAtTime(600, t); filt.frequency.exponentialRampToValueAtTime(100, t + 0.1);
        const e = this.env(this.ctx.createGain(), 0.001, 0.1, 0, 0, 0.4, t);
        filt.connect(e); e.connect(g);
        const n = this.noise(filt, t); n.stop(t + 0.15);
        break;
      }
      case 'hurt': {
        if (!this.canPlay('hurt', 120)) return;
        const e = this.env(this.ctx.createGain(), 0.01, 0.2, 0, 0, 0.8, t);
        e.connect(g);
        const n = this.noise(e, t); n.stop(t + 0.25);
        const o = this.osc(150, 'sawtooth', this.env(this.ctx.createGain(), 0.05, 0.3, 0, 0, 0.5, t), t);
        o.osc.frequency.exponentialRampToValueAtTime(50, t + 0.3); o.osc.start(t); o.osc.stop(t + 0.3);
        break;
      }
      case 'slash': {
        if (!this.canPlay('slash', 80)) return;
        const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000;
        const e = this.env(this.ctx.createGain(), 0.001, 0.05, 0, 0.1, 0.4, t);
        hp.connect(e); e.connect(g);
        const n = this.noise(hp, t); n.stop(t + 0.2);
        const oe = this.env(this.ctx.createGain(), 0, 0.1, 0, 0, 0.2, t); oe.connect(g);
        const o = this.osc(1500, 'sawtooth', oe, t);
        o.osc.frequency.exponentialRampToValueAtTime(200, t + 0.1); o.osc.start(t); o.osc.stop(t + 0.1);
        break;
      }
      case 'wand': {
        if (!this.canPlay('wand', 60)) return;
        const e = this.env(this.ctx.createGain(), 0.01, 0.2, 0, 0, 0.3, t); e.connect(g);
        const o = this.osc(880, 'sine', e, t);
        o.osc.start(t); o.osc.frequency.exponentialRampToValueAtTime(440, t + 0.2); o.osc.stop(t + 0.25);
        break;
      }
      case 'garlic': {
        if (!this.canPlay('garlic', 150)) return;
        const e = this.env(this.ctx.createGain(), 0.05, 0.1, 0, 0, 1, t); e.connect(g);
        const o = this.osc(55, 'sine', e, t);
        o.osc.start(t); o.osc.stop(t + 0.2);
        break;
      }
      case 'levelup': {
        const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
        notes.forEach((f, i) => {
          const ti = t + i * 0.08;
          const ae = this.env(this.ctx.createGain(), 0.02, 0.4, 0, 0, 0.3, ti); ae.connect(g);
          const a = this.osc(f, 'triangle', ae, ti);
          a.osc.start(ti); a.osc.stop(ti + 0.5);
          const se = this.env(this.ctx.createGain(), 0.02, 0.3, 0, 0, 0.1, ti); se.connect(g);
          const s = this.osc(f * 2, 'sine', se, ti);
          s.osc.start(ti); s.osc.stop(ti + 0.4);
        });
        break;
      }
      case 'start': {
        const e = this.env(this.ctx.createGain(), 0.01, 2, 0, 0.5, 0.8, t); e.connect(g);
        const a = this.osc(110, 'sine', e, t); a.osc.start(t); a.osc.stop(t + 3);
        const b = this.osc(112, 'sine', e, t); b.osc.start(t); b.osc.stop(t + 3);
        const he = this.env(this.ctx.createGain(), 0.01, 1, 0, 0, 0.2, t); he.connect(g);
        const h = this.osc(330, 'triangle', he, t); h.osc.start(t); h.osc.stop(t + 1.5);
        break;
      }
      case 'gameover': {
        const e = this.env(this.ctx.createGain(), 0.1, 2, 0.5, 1, 0.6, t); e.connect(g);
        const o1 = this.osc(196, 'sawtooth', e, t); const o2 = this.osc(138.59, 'sawtooth', e, t);
        o1.osc.start(t); o2.osc.start(t);
        o1.osc.frequency.exponentialRampToValueAtTime(49, t + 3);
        o2.osc.frequency.exponentialRampToValueAtTime(34, t + 3);
        o1.osc.stop(t + 3.5); o2.osc.stop(t + 3.5);
        break;
      }
    }
  };

  startBGM = () => {
    if (!this.unlocked || !this.ctx || !this.bgmGain || !this.lpf) return;
    if (this.bgmTimer) return;

    const bassLine = [55, 55, 55, 55, 65.41, 65.41, 73.42, 49];
    const arp = [220, 261.63, 329.63, 261.63];
    const tempo = 110;
    this.bgmStepTime = 60 / tempo / 2; // 8th

    const scheduler = () => {
      if (!this.ctx || this._muted) return;
      const t = this.ctx.currentTime;
      const step = this._bgmNote % 8;
      const bar = Math.floor(this._bgmNote / 8) % 4;

      // Bass
      const bassFreq = bassLine[step];
      {
        const { osc, gain } = this.osc(bassFreq, 'sawtooth', this.lpf!, t);
        this.env(gain, 0.01, 0.2, 0.3, 0.1, 0.1, t);
        osc.start(t);
        osc.stop(t + this.bgmStepTime);
      }

      // Arp sparsely
      if (bar % 2 === 0 && step % 2 === 0) {
        const root = step < 4 ? 0 : (step < 6 ? 3 : (step < 7 ? 5 : -2));
        const freq = arp[(step / 2) % 4] * Math.pow(2, root / 12);
        const { osc, gain } = this.osc(freq, 'square', this.bgmGain!, t);
        this.env(gain, 0.02, 0.2, 0.0, 0.0, 0.15, t);
        osc.start(t);
        osc.stop(t + this.bgmStepTime);
      }

      // Filter sweep
      this.lpf.frequency.setValueAtTime(400 + Math.sin(t * 0.5) * 200, t);

      this._bgmNote++;
    };

    this.bgmTimer = window.setInterval(scheduler, this.bgmStepTime * 1000);
  };

  stopBGM = () => {
    if (this.bgmTimer) { window.clearInterval(this.bgmTimer); this.bgmTimer = null; }
  };
}

export const audio = new AudioEngine();
