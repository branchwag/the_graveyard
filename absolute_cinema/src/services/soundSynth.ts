/**
 * World-Class Cinematic Web Audio Synthesizer Engine
 * Features:
 * - Hans Zimmer style orchestral pad chord progression (D minor / Bb / C / Dm)
 * - Deep 30Hz sub-bass impact booms & warm saturated brass braams
 * - Stereo algorithmic cinematic convolution reverb (IMAX hall acoustics)
 * - Studio stem mixer with dynamic ducking and strict master mute
 */

export class CinemaSoundEngine {
  private ctx: AudioContext | null = null;
  private isInitialized = false;

  // Master Gain & Reverb
  private masterGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;

  // Stems
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private voGain: GainNode | null = null;

  // Orchestral Pad Nodes
  private chordNodes: { oscs: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode }[] = [];
  private bassOsc: OscillatorNode | null = null;
  private bassGain: GainNode | null = null;

  // Active audio elements for real studio voiceover
  private activeAudioElement: HTMLAudioElement | null = null;

  // Volumes
  public masterVolume = 0.85;
  public musicVolume = 0.80;
  public ambienceVolume = 0.70;
  public sfxVolume = 0.85;
  public voVolume = 0.90;
  public isMuted = false;

  constructor() {}

  public init() {
    if (this.isInitialized && this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master output
      this.masterGain = this.ctx.createGain();
      const currentGain = this.isMuted || this.masterVolume === 0 ? 0 : this.masterVolume;
      this.masterGain.gain.setValueAtTime(currentGain, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      // Algorithmic 2.5s IMAX Hall Convolution Reverb
      this.reverbConvolver = this.ctx.createConvolver();
      this.reverbConvolver.buffer = this.createHallImpulseResponse(this.ctx, 2.5, 2.0);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
      this.reverbConvolver.connect(this.reverbGain);
      this.reverbGain.connect(this.masterGain);

      // Music stem
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.musicVolume, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);
      this.musicGain.connect(this.reverbConvolver);

      // Ambience stem
      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.setValueAtTime(this.ambienceVolume, this.ctx.currentTime);
      this.ambienceGain.connect(this.masterGain);
      this.ambienceGain.connect(this.reverbConvolver);

      // SFX stem
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);
      this.sfxGain.connect(this.reverbConvolver);

      // Voiceover stem
      this.voGain = this.ctx.createGain();
      this.voGain.gain.setValueAtTime(this.voVolume, this.ctx.currentTime);
      this.voGain.connect(this.masterGain);

      this.isInitialized = true;
    } catch (e) {
      console.warn('Web Audio Context initialization error:', e);
    }
  }

  private createHallImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * duration;
    const impulse = ctx.createBuffer(2, length, sampleRate);
    const left = impulse.getChannelData(0);
    const right = impulse.getChannelData(1);

    for (let i = 0; i < length; i++) {
      const n = i / length;
      const factor = Math.exp(-n * decay);
      left[i] = (Math.random() * 2 - 1) * factor;
      right[i] = (Math.random() * 2 - 1) * factor;
    }
    return impulse;
  }

  public setMasterVolume(val: number) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (val === 0) {
      this.stopAllVoiceover();
    }
    if (this.masterGain && this.ctx) {
      const targetGain = this.isMuted || this.masterVolume === 0 ? 0 : this.masterVolume;
      this.masterGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.01);
    }
    if (this.activeAudioElement) {
      this.activeAudioElement.volume = this.isMuted ? 0 : this.voVolume * this.masterVolume;
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopAllVoiceover();
      if (this.activeAudioElement) {
        this.activeAudioElement.pause();
        this.activeAudioElement.currentTime = 0;
      }
    }
    if (this.masterGain && this.ctx) {
      const targetGain = this.isMuted || this.masterVolume === 0 ? 0 : this.masterVolume;
      this.masterGain.gain.setValueAtTime(targetGain, this.ctx.currentTime);
    }
    return this.isMuted;
  }

  public getAudioContext(): AudioContext | null {
    return this.ctx;
  }

  public getMasterGain(): GainNode | null {
    return this.masterGain;
  }

  public resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public updateStemLevels(music: number, ambience: number, sfx: number, vo: number) {
    if (!this.ctx || !this.isInitialized) return;
    const now = this.ctx.currentTime;
    const ramp = 0.04;
    const masterMult = this.isMuted || this.masterVolume === 0 ? 0 : this.masterVolume;

    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(masterMult, now, ramp);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.isMuted ? 0 : music * this.musicVolume, now, ramp);
    }
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(this.isMuted ? 0 : ambience * this.ambienceVolume, now, ramp);
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.isMuted ? 0 : sfx * this.sfxVolume, now, ramp);
    }
    if (this.voGain) {
      this.voGain.gain.setTargetAtTime(this.isMuted ? 0 : vo * this.voVolume, now, ramp);
    }
  }

  /**
   * Triggers a massive, warm Hollywood trailer BRAAM brass impact
   */
  public triggerBraam(intensity = 1.0) {
    if (!this.ctx || !this.sfxGain || this.isMuted || this.masterVolume === 0) return;
    const now = this.ctx.currentTime;

    // Sub Bass Sine Boom (36Hz)
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(36, now);
    subOsc.frequency.exponentialRampToValueAtTime(22, now + 1.8);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.9 * intensity, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 2.0);

    subOsc.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 2.1);

    // Warm Brass Multi-Oscillator Stack (D1 / F#1 / A1)
    const freqs = [73.42, 92.50, 110.00]; // D2, F#2, A2
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((Math.random() * 12) - 6, now);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(1400 * intensity, now + 0.12);
      filter.frequency.exponentialRampToValueAtTime(180, now + 3.0);
      filter.Q.setValueAtTime(2.5, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.35 * intensity, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 3.3);
    }
  }

  /**
   * Triggers a cinematic transition whoosh impact
   */
  public triggerWhoosh() {
    if (!this.ctx || !this.sfxGain || this.isMuted || this.masterVolume === 0) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.7);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.7);
    filter.Q.setValueAtTime(2.0, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.4, now + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    noise.start(now);
    noise.stop(now + 0.75);
  }

  /**
   * Starts warm, rich Hans Zimmer style orchestral pad chord progression
   */
  public startAmbientBed(genre: string) {
    if (!this.ctx || !this.musicGain || this.isMuted || this.masterVolume === 0) return;
    this.stopAmbientBed();

    const now = this.ctx.currentTime;

    // Rich D-minor / Cinematic Pad Chords: D2 (73.42Hz), A2 (110Hz), D3 (146.8Hz), F3 (174.6Hz)
    const chordFreqs = genre.toLowerCase().includes('scifi')
      ? [65.41, 98.00, 130.81, 164.81] // C-minor / Eb
      : [73.42, 110.00, 146.83, 174.61]; // D-minor

    this.chordNodes = chordFreqs.map((freq, idx) => {
      const osc1 = this.ctx!.createOscillator();
      const osc2 = this.ctx!.createOscillator();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);
      osc1.detune.setValueAtTime(-4, now);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 1.001, now);
      osc2.detune.setValueAtTime(4, now);

      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380 + (idx * 60), now);
      filter.Q.setValueAtTime(1.2, now);

      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 2.0);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain!);

      osc1.start(now);
      osc2.start(now);

      return { oscs: [osc1, osc2], gain, filter };
    });

    // Deep orchestral bass drone (36.7Hz / D1)
    this.bassOsc = this.ctx.createOscillator();
    this.bassOsc.type = 'sine';
    this.bassOsc.frequency.setValueAtTime(chordFreqs[0] / 2, now);

    this.bassGain = this.ctx.createGain();
    this.bassGain.gain.setValueAtTime(0.001, now);
    this.bassGain.gain.linearRampToValueAtTime(0.32, now + 1.5);

    this.bassOsc.connect(this.bassGain);
    this.bassGain.connect(this.musicGain);
    this.bassOsc.start(now);
  }

  public stopAmbientBed() {
    for (const node of this.chordNodes) {
      for (const osc of node.oscs) {
        try { osc.stop(); osc.disconnect(); } catch (_) {}
      }
      try { node.gain.disconnect(); node.filter.disconnect(); } catch (_) {}
    }
    this.chordNodes = [];

    if (this.bassOsc) {
      try { this.bassOsc.stop(); this.bassOsc.disconnect(); } catch (_) {}
      this.bassOsc = null;
    }
    if (this.bassGain) {
      try { this.bassGain.disconnect(); } catch (_) {}
      this.bassGain = null;
    }
  }

  /**
   * Speaks voiceover line
   */
  public speakVoiceover(text: string, audioUrl?: string): Promise<void> {
    return new Promise((resolve) => {
      if (this.isMuted || this.masterVolume === 0) {
        this.stopAllVoiceover();
        resolve();
        return;
      }

      this.stopAllVoiceover();

      if (audioUrl) {
        try {
          const audio = new Audio(audioUrl);
          audio.volume = this.isMuted ? 0 : this.voVolume * this.masterVolume;
          this.activeAudioElement = audio;
          audio.onended = () => {
            if (this.activeAudioElement === audio) this.activeAudioElement = null;
            resolve();
          };
          audio.onerror = () => {
            if (this.activeAudioElement === audio) this.activeAudioElement = null;
            resolve();
          };
          audio.play().catch(() => resolve());
          return;
        } catch (_) {}
      }

      // No server-generated audio URL — voiceover was not synthesized.
      // Dispatch a one-time event so the UI can show an actionable warning.
      if (text) {
        window.dispatchEvent(new CustomEvent('voiceover:missing'));
      }
      resolve();
    });
  }

  public stopAllVoiceover() {
    if (this.activeAudioElement) {
      try {
        this.activeAudioElement.pause();
        this.activeAudioElement.currentTime = 0;
      } catch (_) {}
      this.activeAudioElement = null;
    }
  }

  public stopAll() {
    this.stopAmbientBed();
    this.stopAllVoiceover();
  }
}

export const soundEngine = new CinemaSoundEngine();