import type { ZoneId } from '../shared/gameData';
import type { AudioBank } from './audioBank';

export type MusicTheme = 'eldoria' | 'greenwood' | 'ruins' | 'dark_cave' | 'combat' | 'boss';

const PROCEDURAL_MUSIC_ENABLED = true;

interface ThemeVoiceSpec {
  chords: number[][];
  wave: OscillatorType;
  filterHz: number;
  tempoMs: number;
  pulse: boolean;
  padGain: number;
}

const THEME_SPECS: Record<MusicTheme, ThemeVoiceSpec> = {
  eldoria: {
    // Warm D-Dorian medieval strings pad
    chords: [
      [146.83, 220.0, 293.66, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [116.54, 174.61, 233.08, 293.66],
      [130.81, 196.0, 261.63, 392.0],
    ],
    wave: 'triangle',
    filterHz: 520,
    tempoMs: 4200,
    pulse: false,
    padGain: 0.14,
  },
  greenwood: {
    // Airy forest pentatonic fifths
    chords: [
      [164.81, 246.94, 329.63],
      [146.83, 220.0, 293.66],
      [196.0, 293.66, 392.0],
      [146.83, 220.0, 329.63],
    ],
    wave: 'sine',
    filterHz: 600,
    tempoMs: 3800,
    pulse: false,
    padGain: 0.15,
  },
  ruins: {
    // Haunting ancient Phrygian low drone
    chords: [
      [110.0, 164.81, 233.08],
      [116.54, 174.61, 261.63],
      [98.0, 146.83, 220.0],
      [110.0, 164.81, 220.0],
    ],
    wave: 'triangle',
    filterHz: 390,
    tempoMs: 4600,
    pulse: false,
    padGain: 0.14,
  },
  dark_cave: {
    // Cavernous subterranean drone
    chords: [
      [87.31, 130.81, 196.0],
      [82.41, 123.47, 185.0],
      [92.5, 138.59, 207.65],
      [82.41, 130.81, 196.0],
    ],
    wave: 'sine',
    filterHz: 320,
    tempoMs: 4800,
    pulse: false,
    padGain: 0.16,
  },
  combat: {
    // Tense minor fifths + dark rhythmic pulse
    chords: [
      [110.0, 164.81, 261.63],
      [98.0, 146.83, 233.08],
      [116.54, 174.61, 261.63],
      [103.83, 155.56, 246.94],
    ],
    wave: 'sawtooth',
    filterHz: 450,
    tempoMs: 1800,
    pulse: true,
    padGain: 0.11,
  },
  boss: {
    // Epic deep D-minor dramatic fifths + heavy pulse
    chords: [
      [73.42, 110.0, 146.83, 220.0],
      [69.3, 103.83, 138.59, 207.65],
      [65.41, 98.0, 130.81, 196.0],
      [73.42, 110.0, 174.61, 220.0],
    ],
    wave: 'sawtooth',
    filterHz: 480,
    tempoMs: 1400,
    pulse: true,
    padGain: 0.125,
  },
};

export class AdaptiveMusicEngine {
  private ctx: AudioContext | null = null;
  private outBus: GainNode | null = null;
  private duckBus: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private running = false;
  private currentTheme: MusicTheme = 'eldoria';
  private chordIndex = 0;
  private timerId: number | null = null;
  private pulseStep = 0;

  constructor(_bank: AudioBank) {}

  public isEnabled(): boolean {
    return PROCEDURAL_MUSIC_ENABLED;
  }

  public init(ctx: AudioContext, musicGainNode: GainNode) {
    if (this.ctx === ctx && this.outBus) return;
    this.ctx = ctx;
    this.outBus = musicGainNode;
    this.duckBus = ctx.createGain();
    this.duckBus.gain.value = 1.0;

    this.filterNode = ctx.createBiquadFilter();
    this.filterNode.type = 'lowpass';
    this.filterNode.frequency.value = THEME_SPECS[this.currentTheme].filterHz;
    this.filterNode.Q.value = 0.7;

    this.filterNode.connect(this.duckBus);
    this.duckBus.connect(this.outBus);
  }

  public start() {
    if (!PROCEDURAL_MUSIC_ENABLED || !this.ctx || !this.filterNode || this.running) return;
    this.running = true;
    this.scheduleNextBar();
  }

  public stop() {
    this.running = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private scheduleNextBar() {
    if (!this.running || !this.ctx || !this.filterNode) return;
    const spec = THEME_SPECS[this.currentTheme];
    const now = this.ctx.currentTime;
    this.filterNode.frequency.setTargetAtTime(spec.filterHz, now, 0.35);

    const chord = spec.chords[this.chordIndex % spec.chords.length];
    this.chordIndex++;
    const durSec = spec.tempoMs / 1000;
    const perNoteGain = spec.padGain / Math.max(2, chord.length);

    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : spec.wave;
      osc.frequency.value = chord[i];
      osc.detune.value = (i % 2 === 0 ? 1 : -1) * 4;

      const attack = spec.pulse ? 0.14 : 0.65;
      const release = Math.min(1.1, durSec * 0.4);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(perNoteGain, now + attack);
      g.gain.setValueAtTime(perNoteGain * 0.85, Math.max(now + attack + 0.05, now + durSec - release));
      g.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.25);

      osc.connect(g);
      g.connect(this.filterNode);
      osc.start(now);
      osc.stop(now + durSec + 0.3);
    }

    // Subtle rhythmic low drum / bass pulse in combat & boss themes
    if (spec.pulse) {
      const beats = this.currentTheme === 'boss' ? 4 : 3;
      const beatDur = durSec / beats;
      for (let b = 0; b < beats; b++) {
        const t = now + b * beatDur;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const accent = (this.pulseStep + b) % beats === 0 ? 1.0 : 0.65;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(this.currentTheme === 'boss' ? 88 : 96, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11 * accent, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(g);
        g.connect(this.filterNode);
        osc.start(t);
        osc.stop(t + 0.28);
      }
      this.pulseStep += beats;
    }

    this.timerId = window.setTimeout(() => {
      this.scheduleNextBar();
    }, Math.max(600, spec.tempoMs - 80));
  }

  public setDesiredState(zone: ZoneId, inCaveOrHollow: boolean, inCombat: boolean, inBossCombat: boolean) {
    let next: MusicTheme;
    if (inBossCombat) {
      next = 'boss';
    } else if (inCombat) {
      next = 'combat';
    } else if (zone === 'dark_cave' || zone === 'infernal_abyss' || zone === 'venom_marsh' || inCaveOrHollow) {
      next = 'dark_cave';
    } else if (zone === 'ruins' || zone === 'catacombs' || zone === 'frostpeak') {
      next = 'ruins';
    } else if (zone === 'greenwood') {
      next = 'greenwood';
    } else {
      next = 'eldoria';
    }

    if (next !== this.currentTheme) {
      this.currentTheme = next;
      if (this.ctx && this.filterNode) {
        this.filterNode.frequency.setTargetAtTime(THEME_SPECS[next].filterHz, this.ctx.currentTime, 0.35);
      }
    }
  }

  public duck(factor = 0.65, holdSec = 0.6) {
    if (!this.ctx || !this.duckBus) return;
    const now = this.ctx.currentTime;
    this.duckBus.gain.cancelScheduledValues(now);
    this.duckBus.gain.setTargetAtTime(factor, now, 0.06);
    this.duckBus.gain.setTargetAtTime(1.0, now + holdSec, 0.35);
  }

  public getCurrentTheme(): MusicTheme {
    return this.currentTheme;
  }
}
