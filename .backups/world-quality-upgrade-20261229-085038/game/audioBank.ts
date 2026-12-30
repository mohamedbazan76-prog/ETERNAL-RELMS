// Restrained, warm procedural AudioBuffer bank for ETERNAL REALMS
// Focused on clean low-mid weight, zero piercing high frequencies, controlled dynamics,
// and seamless low-passed atmospheric room tones.

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function makeBuf(
  ctx: AudioContext,
  durationSec: number,
  render: (data: Float32Array, sr: number, len: number) => void
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(64, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  render(data, sr, len);
  // Smooth edge anti-click fade
  const fadeIn = Math.min(64, Math.floor(len * 0.05));
  const fadeOut = Math.min(128, Math.floor(len * 0.12));
  for (let i = 0; i < fadeIn; i++) {
    data[i] *= i / fadeIn;
  }
  for (let i = 0; i < fadeOut; i++) {
    data[len - 1 - i] *= i / fadeOut;
  }
  return buf;
}

function makeStereoLoop(
  ctx: AudioContext,
  durationSec: number,
  render: (left: Float32Array, right: Float32Array, sr: number, len: number) => void
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.max(512, Math.floor(sr * durationSec));
  const overlap = Math.min(Math.floor(sr * 0.35), Math.floor(len * 0.15));
  const totalLen = len + overlap;
  const rawL = new Float32Array(totalLen);
  const rawR = new Float32Array(totalLen);
  render(rawL, rawR, sr, len);

  const buf = ctx.createBuffer(2, len, sr);
  const left = buf.getChannelData(0);
  const right = buf.getChannelData(1);
  left.set(rawL.subarray(0, len));
  right.set(rawR.subarray(0, len));

  // Equal-power crossfade [len .. len + overlap) into [0 .. overlap)
  for (let i = 0; i < overlap; i++) {
    const t = i / overlap;
    const gIn = Math.sin(t * Math.PI * 0.5);
    const gOut = Math.cos(t * Math.PI * 0.5);
    left[i] = rawL[i] * gIn + rawL[len + i] * gOut;
    right[i] = rawR[i] * gIn + rawR[len + i] * gOut;
  }
  return buf;
}

class BiquadHelper {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;

  public setBandpass(sr: number, freq: number, q: number) {
    const w0 = (2 * Math.PI * clamp(freq, 30, sr * 0.42)) / sr;
    const alpha = Math.sin(w0) / (2 * Math.max(0.35, q));
    const cosW = Math.cos(w0);
    const a0 = 1 + alpha;
    this.b0 = alpha / a0;
    this.b1 = 0;
    this.b2 = -alpha / a0;
    this.a1 = (-2 * cosW) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  public setLowpass(sr: number, freq: number, q = 0.707) {
    const w0 = (2 * Math.PI * clamp(freq, 30, sr * 0.44)) / sr;
    const alpha = Math.sin(w0) / (2 * Math.max(0.35, q));
    const cosW = Math.cos(w0);
    const a0 = 1 + alpha;
    this.b0 = ((1 - cosW) / 2) / a0;
    this.b1 = (1 - cosW) / a0;
    this.b2 = ((1 - cosW) / 2) / a0;
    this.a1 = (-2 * cosW) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  public process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** Subtle damped cave room impulse (short & warm, avoids muddy reverb tail) */
export function createCaveImpulseResponse(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.65;
  const len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const rng = mulberry32(90210);

  const taps = [0.014, 0.026, 0.041, 0.062];
  for (let i = 0; i < taps.length; i++) {
    const idx = Math.min(len - 1, Math.floor(taps[i] * sr));
    const amp = 0.25 * Math.pow(0.7, i);
    L[idx] += amp * (i % 2 === 0 ? 1.0 : 0.6);
    R[idx] += amp * (i % 2 === 1 ? 1.0 : 0.6);
  }

  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const decay = Math.exp(-t * 6.5);
    const alpha = clamp(0.18 - t * 0.15, 0.04, 0.18);
    const nL = rng() < 0.2 ? (rng() * 2 - 1) * decay * 0.35 : 0;
    const nR = rng() < 0.2 ? (rng() * 2 - 1) * decay * 0.35 : 0;
    lpL += alpha * (nL - lpL);
    lpR += alpha * (nR - lpR);
    L[i] += lpL;
    R[i] += lpR;
  }
  return buf;
}

export class AudioBank {
  private cache = new Map<string, AudioBuffer[]>();

  public getVariants(ctx: AudioContext, key: string): AudioBuffer[] {
    let list = this.cache.get(key);
    if (!list) {
      list = this.bakeKey(ctx, key);
      this.cache.set(key, list);
    }
    return list;
  }

  public pickRandom(ctx: AudioContext, key: string): AudioBuffer {
    const list = this.getVariants(ctx, key);
    return list[Math.floor(Math.random() * list.length)];
  }

  private bakeKey(ctx: AudioContext, key: string): AudioBuffer[] {
    switch (key) {
      // ========== COMBAT: SUBTLE WARM WEAPON SWINGS (NO METALLIC SINE WHISTLES) ==========
      case 'swing_sword':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.14, (data, sr, len) => {
            const rng = mulberry32(1100 + v * 37);
            const bp = new BiquadHelper();
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1150, 0.7);
            for (let i = 0; i < len; i++) {
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.7)) * Math.exp(-u * 1.5);
              bp.setBandpass(sr, 420 + Math.sin(u * Math.PI) * (460 + v * 60), 1.0);
              const air = lp.process(bp.process(rng() * 2 - 1)) * 0.75;
              data[i] = clamp(air * env, -0.45, 0.45);
            }
          })
        );

      case 'swing_axe':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.18, (data, sr, len) => {
            const rng = mulberry32(1200 + v * 41);
            const lp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.8)) * Math.exp(-u * 1.2);
              lp.setLowpass(sr, 260 + Math.sin(u * Math.PI) * (320 + v * 35), 0.8);
              const air = lp.process(rng() * 2 - 1) * 0.7;
              const haft = Math.sin(2 * Math.PI * (95 - u * 25) * t) * 0.14;
              data[i] = clamp((air + haft) * env, -0.45, 0.45);
            }
          })
        );

      case 'swing_club':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.17, (data, sr, len) => {
            const rng = mulberry32(1300 + v * 43);
            const lp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.82));
              lp.setLowpass(sr, 220 + Math.sin(u * Math.PI) * (240 + v * 30), 0.75);
              data[i] = clamp(lp.process(rng() * 2 - 1) * env * 0.72, -0.45, 0.45);
            }
          })
        );

      case 'swing_bow':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.13, (data, sr, len) => {
            const rng = mulberry32(1400 + v * 29);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 950, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thump = Math.sin(2 * Math.PI * (128 * Math.exp(-t * 28) + 64) * t) * Math.exp(-t * 24) * 0.34;
              const puff = lp.process(rng() * 2 - 1) * Math.exp(-t * 26) * 0.28;
              data[i] = clamp(thump + puff, -0.45, 0.45);
            }
          })
        );

      // ========== COMBAT: TIGHT, GROUNDED IMPACTS (ZERO HARSH HIGH FIZZ) ==========
      case 'impact_flesh':
        return [0, 1, 2].map((v) =>
          makeBuf(ctx, 0.12, (data, sr, len) => {
            const rng = mulberry32(2100 + v * 53);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 760 + v * 65, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thud = Math.sin(2 * Math.PI * (122 * Math.exp(-t * 32) + 46) * t) * Math.exp(-t * 24) * 0.46;
              const punch = lp.process(rng() * 2 - 1) * Math.exp(-t * 32) * 0.42;
              data[i] = clamp(thud + punch, -0.5, 0.5);
            }
          })
        );

      case 'impact_armor':
        return [0, 1, 2].map((v) =>
          makeBuf(ctx, 0.16, (data, sr, len) => {
            const rng = mulberry32(2200 + v * 61);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1150, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thud = Math.sin(2 * Math.PI * (145 * Math.exp(-t * 28) + 54) * t) * Math.exp(-t * 24) * 0.4;
              // Heavily damped low iron body resonance (no piercing high chimes)
              const iron =
                (Math.sin(2 * Math.PI * (390 + v * 22) * t) * 0.12 +
                  Math.sin(2 * Math.PI * (620 + v * 30) * t) * 0.06) *
                Math.exp(-t * 36);
              const tap = lp.process(rng() * 2 - 1) * Math.exp(-t * 36) * 0.34;
              data[i] = clamp(thud + iron + tap, -0.5, 0.5);
            }
          })
        );

      case 'shield_block':
        return [0, 1, 2].map((v) =>
          makeBuf(ctx, 0.14, (data, sr, len) => {
            const rng = mulberry32(2300 + v * 47);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 780, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const oak = Math.sin(2 * Math.PI * (112 * Math.exp(-t * 16) + 52) * t) * Math.exp(-t * 22) * 0.44;
              const knock = Math.sin(2 * Math.PI * (360 + v * 24) * t) * Math.exp(-t * 38) * 0.1;
              const thump = lp.process(rng() * 2 - 1) * Math.exp(-t * 34) * 0.36;
              data[i] = clamp(oak + knock + thump, -0.5, 0.5);
            }
          })
        );

      case 'arrow_hit':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.09, (data, sr, len) => {
            const rng = mulberry32(2500 + v * 59);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 950 + v * 80, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thwack = Math.sin(2 * Math.PI * (160 * Math.exp(-t * 36) + 64) * t) * Math.exp(-t * 34) * 0.4;
              const tap = lp.process(rng() * 2 - 1) * Math.exp(-t * 40) * 0.32;
              data[i] = clamp(thwack + tap, -0.45, 0.45);
            }
          })
        );

      case 'monster_hit':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.11, (data, sr, len) => {
            const rng = mulberry32(2600 + v * 43);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 600, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const body = Math.sin(2 * Math.PI * (104 * Math.exp(-t * 28) + 42) * t) * Math.exp(-t * 24) * 0.42;
              const slap = lp.process(rng() * 2 - 1) * Math.exp(-t * 34) * 0.3;
              data[i] = clamp(body + slap, -0.45, 0.45);
            }
          })
        );

      case 'monster_death':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.19, (data, sr, len) => {
            const rng = mulberry32(2700 + v * 31);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 340, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const fall = Math.sin(2 * Math.PI * (82 * Math.exp(-t * 14) + 34) * t) * Math.exp(-t * 16) * 0.36;
              const settle = lp.process(rng() * 2 - 1) * Math.exp(-t * 18) * 0.26;
              data[i] = clamp(fall + settle, -0.4, 0.4);
            }
          })
        );

      // ========== SPELLS & HEALING (SOFT, WARM, LOW-PASSED CAST + IMPACT LAYERS) ==========
      case 'spell_cast_fire':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.2, (data, sr, len) => {
            const rng = mulberry32(3150 + v * 31);
            const bp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              bp.setBandpass(sr, 360 + u * 620, 0.9);
              const env = Math.sin(Math.PI * Math.pow(u, 0.55));
              const whoosh = bp.process(rng() * 2 - 1) * env * 0.55;
              const spark = Math.sin(2 * Math.PI * (150 + u * 110) * t) * Math.exp(-t * 14) * 0.18;
              data[i] = clamp(whoosh + spark, -0.45, 0.45);
            }
          })
        );

      case 'spell_cast_ice':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.2, (data, sr, len) => {
            const rng = mulberry32(3250 + v * 37);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1250, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.45));
              const chill = lp.process(rng() * 2 - 1) * env * 0.32;
              const chime =
                (Math.sin(2 * Math.PI * (659.25 + v * 36) * t) * 0.14 +
                  Math.sin(2 * Math.PI * (987.77 + v * 28) * t) * 0.06) *
                Math.exp(-t * 15);
              data[i] = clamp(chill + chime, -0.42, 0.42);
            }
          })
        );

      case 'spell_cast_death':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.24, (data, sr, len) => {
            const rng = mulberry32(3550 + v * 47);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 460, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.5));
              const wisp = lp.process(rng() * 2 - 1) * env * 0.46;
              const pull = Math.sin(2 * Math.PI * (135 - u * 55) * t) * Math.exp(-t * 9) * 0.22;
              data[i] = clamp(wisp + pull, -0.45, 0.45);
            }
          })
        );

      case 'spell_cast_holy':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.22, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const env = Math.min(1, t / 0.025) * Math.exp(-t * 11);
              const chord =
                (Math.sin(2 * Math.PI * (440 + v * 22) * t) * 0.16 +
                  Math.sin(2 * Math.PI * (659.25 + v * 33) * t) * 0.12) *
                env;
              data[i] = clamp(chord, -0.4, 0.4);
            }
          })
        );

      case 'spell_cast_earth':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.22, (data, sr, len) => {
            const rng = mulberry32(3450 + v * 43);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 340, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const grit = lp.process(rng() * 2 - 1) * Math.exp(-t * 11) * 0.48;
              const low = Math.sin(2 * Math.PI * (96 * Math.exp(-t * 7) + 46) * t) * Math.exp(-t * 11) * 0.24;
              data[i] = clamp(grit + low, -0.44, 0.44);
            }
          })
        );

      case 'spell_cast_energy':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.18, (data, sr, len) => {
            const rng = mulberry32(3350 + v * 41);
            const bp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              bp.setBandpass(sr, 620 + u * 680, 1.1);
              const zip = bp.process(rng() * 2 - 1) * Math.exp(-t * 14) * 0.45;
              const pulse = Math.sin(2 * Math.PI * (280 + u * 160) * t) * Math.exp(-t * 18) * 0.18;
              data[i] = clamp(zip + pulse, -0.44, 0.44);
            }
          })
        );

      case 'spell_cast_martial':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.16, (data, sr, len) => {
            const rng = mulberry32(3650 + v * 29);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 520 + v * 65, 0.95);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const air = bp.process(rng() * 2 - 1) * Math.exp(-t * 18) * 0.45;
              const grunt = Math.sin(2 * Math.PI * (140 * Math.exp(-t * 15) + 60) * t) * Math.exp(-t * 16) * 0.24;
              data[i] = clamp(air + grunt, -0.44, 0.44);
            }
          })
        );

      case 'spell_cast_spear':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.15, (data, sr, len) => {
            const rng = mulberry32(3750 + v * 31);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1200, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const twang = Math.sin(2 * Math.PI * (260 * Math.exp(-t * 22) + 100) * t) * Math.exp(-t * 20) * 0.28;
              const puff = lp.process(rng() * 2 - 1) * Math.exp(-t * 22) * 0.36;
              data[i] = clamp(twang + puff, -0.44, 0.44);
            }
          })
        );

      case 'spell_fire':
      case 'spell_impact_fire':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.3, (data, sr, len) => {
            const rng = mulberry32(3100 + v * 31);
            const lp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              lp.setLowpass(sr, 620 * Math.exp(-u * 1.4) + 160, 0.75);
              const swell = Math.sin(Math.PI * Math.pow(u, 0.45)) * Math.exp(-u * 1.2);
              const flame = lp.process(rng() * 2 - 1) * swell * 0.65;
              const warmth = Math.sin(2 * Math.PI * (96 * Math.exp(-t * 8) + 44) * t) * Math.exp(-t * 9) * 0.28;
              data[i] = clamp(flame + warmth, -0.46, 0.46);
            }
          })
        );

      case 'spell_ice':
      case 'spell_impact_ice':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.28, (data, sr, len) => {
            const rng = mulberry32(3200 + v * 37);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1100, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const breath = lp.process(rng() * 2 - 1) * Math.exp(-t * 12) * 0.38;
              const tone =
                (Math.sin(2 * Math.PI * (523.25 + v * 30) * t) * 0.14 +
                  Math.sin(2 * Math.PI * (783.99 + v * 30) * t) * 0.06) *
                Math.exp(-t * 11) *
                Math.min(1, t * 40);
              data[i] = clamp(breath + tone, -0.45, 0.45);
            }
          })
        );

      case 'spell_energy':
      case 'spell_impact_energy':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.25, (data, sr, len) => {
            const rng = mulberry32(3300 + v * 41);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 950, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const arc = lp.process(rng() * 2 - 1) * Math.exp(-t * 14) * 0.44;
              const hum = Math.sin(2 * Math.PI * (190 * Math.exp(-t * 10) + 85) * t) * Math.exp(-t * 13) * 0.24;
              data[i] = clamp(arc + hum, -0.45, 0.45);
            }
          })
        );

      case 'spell_earth':
      case 'spell_impact_earth':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.28, (data, sr, len) => {
            const rng = mulberry32(3400 + v * 43);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 300, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const rumble = lp.process(rng() * 2 - 1) * Math.exp(-t * 8.5) * 0.56;
              const sub = Math.sin(2 * Math.PI * (78 * Math.exp(-t * 9) + 38) * t) * Math.exp(-t * 9) * 0.3;
              data[i] = clamp(rumble + sub, -0.46, 0.46);
            }
          })
        );

      case 'spell_death':
      case 'spell_impact_death':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.3, (data, sr, len) => {
            const rng = mulberry32(3500 + v * 47);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 420, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const wisp = lp.process(rng() * 2 - 1) * Math.sin(Math.PI * Math.pow(u, 0.5)) * 0.52;
              const sub = Math.sin(2 * Math.PI * (92 * Math.exp(-t * 7) + 36) * t) * Math.exp(-t * 8) * 0.26;
              data[i] = clamp(wisp + sub, -0.46, 0.46);
            }
          })
        );

      case 'spell_holy':
      case 'spell_impact_holy':
      case 'spell_heal':
      case 'spell_buff':
        return [0].map(() =>
          makeBuf(ctx, 0.34, (data, sr, len) => {
            const f1 = key === 'spell_buff' ? 293.66 : key === 'spell_impact_holy' ? 440.0 : 392.0;
            const f2 = key === 'spell_buff' ? 440.0 : key === 'spell_impact_holy' ? 659.25 : 587.33;
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const env = Math.min(1, t / 0.045) * Math.exp(-t * 7.5);
              const pad = (Math.sin(2 * Math.PI * f1 * t) * 0.22 + Math.sin(2 * Math.PI * f2 * t) * 0.14) * env;
              data[i] = clamp(pad, -0.4, 0.4);
            }
          })
        );

      case 'spell_cleave':
      case 'spell_impact_martial':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.26, (data, sr, len) => {
            const rng = mulberry32(3600 + v * 29);
            const bp = new BiquadHelper();
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1200, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              bp.setBandpass(sr, 380 + Math.sin(u * Math.PI) * 520, 1.0);
              const sweep = lp.process(bp.process(rng() * 2 - 1)) * Math.sin(Math.PI * u) * 0.55;
              const thump = Math.sin(2 * Math.PI * (120 * Math.exp(-t * 18) + 48) * t) * Math.exp(-t * 14) * 0.34;
              data[i] = clamp(sweep + thump, -0.48, 0.48);
            }
          })
        );

      case 'spell_spear':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.18, (data, sr, len) => {
            const rng = mulberry32(3700 + v * 31);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 1300, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const twang = Math.sin(2 * Math.PI * (240 * Math.exp(-t * 20) + 95) * t) * Math.exp(-t * 22) * 0.28;
              const air = lp.process(rng() * 2 - 1) * Math.exp(-t * 24) * 0.38;
              data[i] = clamp(twang + air, -0.45, 0.45);
            }
          })
        );

      case 'impact_crit':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.18, (data, sr, len) => {
            const rng = mulberry32(3780 + v * 23);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 920, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const punch = Math.sin(2 * Math.PI * (168 * Math.exp(-t * 24) + 52) * t) * Math.exp(-t * 16) * 0.5;
              const crack = lp.process(rng() * 2 - 1) * Math.exp(-t * 28) * 0.42;
              data[i] = clamp(punch + crack, -0.5, 0.5);
            }
          })
        );

      case 'impact_miss':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.1, (data, sr, len) => {
            const rng = mulberry32(3795 + v * 17);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 520 + v * 60, 0.85);
            for (let i = 0; i < len; i++) {
              const u = i / len;
              const whiff = bp.process(rng() * 2 - 1) * Math.sin(Math.PI * u) * 0.32;
              data[i] = clamp(whiff, -0.32, 0.32);
            }
          })
        );

      case 'boss_stomp':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.22, (data, sr, len) => {
            const rng = mulberry32(3800 + v * 19);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 180, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const sub = Math.sin(2 * Math.PI * (76 * Math.exp(-t * 18) + 34) * t) * Math.exp(-t * 14) * 0.44;
              const dust = lp.process(rng() * 2 - 1) * Math.exp(-t * 16) * 0.35;
              data[i] = clamp(sub + dust, -0.48, 0.48);
            }
          })
        );

      case 'monster_growl_beast':
      case 'monster_growl_undead':
      case 'monster_growl_demon':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.28, (data, sr, len) => {
            const rng = mulberry32(3900 + v * 41 + key.length);
            const lp = new BiquadHelper();
            const cutoff = key === 'monster_growl_undead' ? 420 : key === 'monster_growl_demon' ? 280 : 350;
            lp.setLowpass(sr, cutoff, 0.8);
            const baseHz = key === 'monster_growl_undead' ? 115 : key === 'monster_growl_demon' ? 68 : 92;
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.65)) * Math.exp(-u * 1.1);
              const rumble = Math.sin(2 * Math.PI * (baseHz - u * 18 + v * 6) * t) * 0.18;
              const breath = lp.process(rng() * 2 - 1) * 0.36;
              data[i] = clamp((rumble + breath) * env, -0.35, 0.35);
            }
          })
        );

      case 'weapon_draw':
        return [0].map(() =>
          makeBuf(ctx, 0.12, (data, sr, len) => {
            const rng = mulberry32(4100);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 720, 1.1);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              data[i] = clamp(bp.process(rng() * 2 - 1) * Math.exp(-t * 24) * 0.28, -0.3, 0.3);
            }
          })
        );

      case 'npc_greet':
        return [0].map(() =>
          makeBuf(ctx, 0.16, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const env = Math.min(1, t / 0.015) * Math.exp(-t * 16);
              const tone = (Math.sin(2 * Math.PI * 392 * t) * 0.14 + Math.sin(2 * Math.PI * 587.33 * t) * 0.08) * env;
              data[i] = clamp(tone, -0.25, 0.25);
            }
          })
        );

      // ========== PROGRESSION, LOOT & UI (MINIMAL, SOFT, UNOBTRUSIVE) ==========
      case 'level_up':
        return [0].map(() =>
          makeBuf(ctx, 0.82, (data, sr, len) => {
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 900, 0.7);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const env = Math.min(1, t / 0.09) * Math.exp(-Math.max(0, t - 0.14) * 3.8);
              const chord =
                Math.sin(2 * Math.PI * 196.0 * t) * 0.2 +
                Math.sin(2 * Math.PI * 293.66 * t) * 0.16 +
                Math.sin(2 * Math.PI * 392.0 * t) * 0.14 +
                Math.sin(2 * Math.PI * 493.88 * t) * 0.08;
              data[i] = clamp(lp.process(chord) * env, -0.42, 0.42);
            }
          })
        );

      case 'skill_up':
        return [0].map(() =>
          makeBuf(ctx, 0.36, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const n1 = Math.sin(2 * Math.PI * 392.0 * t) * Math.exp(-t * 10) * Math.min(1, t * 35) * 0.18;
              const dt2 = t - 0.08;
              const n2 =
                dt2 >= 0
                  ? Math.sin(2 * Math.PI * 523.25 * dt2) * Math.exp(-dt2 * 9) * Math.min(1, dt2 * 35) * 0.16
                  : 0;
              data[i] = clamp(n1 + n2, -0.35, 0.35);
            }
          })
        );

      case 'loot_drop':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.13, (data, sr, len) => {
            const rng = mulberry32(4300 + v * 19);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 750, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const settle = Math.sin(2 * Math.PI * (105 - t * 90) * t) * Math.exp(-t * 28) * 0.22;
              const cloth = lp.process(rng() * 2 - 1) * Math.exp(-t * 26) * 0.24;
              data[i] = clamp(settle + cloth, -0.35, 0.35);
            }
          })
        );

      case 'loot_pickup':
      case 'shop_coin':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.1, (data, sr, len) => {
            const rng = mulberry32(4400 + v * 23);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 900, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const clink = Math.sin(2 * Math.PI * (960 + v * 60) * t) * Math.exp(-t * 48) * 0.14;
              const leather = lp.process(rng() * 2 - 1) * Math.exp(-t * 34) * 0.18;
              data[i] = clamp(clink + leather, -0.3, 0.3);
            }
          })
        );

      case 'loot_rare':
        return [0].map(() =>
          makeBuf(ctx, 0.42, (data, sr, len) => {
            const notes = [523.25, 659.25, 783.99];
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              let acc = 0;
              for (let n = 0; n < notes.length; n++) {
                const start = n * 0.065;
                if (t >= start) {
                  const dt = t - start;
                  acc += Math.sin(2 * Math.PI * notes[n] * dt) * Math.exp(-dt * 9.5) * (0.14 - n * 0.015);
                }
              }
              data[i] = clamp(acc, -0.32, 0.32);
            }
          })
        );

      case 'potion_drink':
        return [0].map(() =>
          makeBuf(ctx, 0.2, (data, sr, len) => {
            const rng = mulberry32(4500);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 680, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const swish = lp.process(rng() * 2 - 1) * Math.sin(Math.PI * u) * 0.28;
              const gulp = Math.sin(2 * Math.PI * (210 + u * 180) * t) * Math.sin(Math.PI * u) * 0.14;
              data[i] = clamp(swish + gulp, -0.35, 0.35);
            }
          })
        );

      case 'equip_metal':
      case 'equip_leather':
        return [0].map(() =>
          makeBuf(ctx, 0.11, (data, sr, len) => {
            const rng = mulberry32(4600 + key.length);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, key === 'equip_metal' ? 920 : 620, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const clasp = key === 'equip_metal' ? Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t * 44) * 0.12 : 0;
              const strap = lp.process(rng() * 2 - 1) * Math.exp(-t * 32) * 0.22;
              data[i] = clamp(clasp + strap, -0.3, 0.3);
            }
          })
        );

      // ========== FOOTSTEPS (QUIET, SHORT, NATURAL, <950 Hz) ==========
      case 'step_stone':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.08, (data, sr, len) => {
            const rng = mulberry32(5100 + v * 29);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 820 + v * 50, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const heel = Math.sin(2 * Math.PI * (110 + v * 8) * t) * Math.exp(-t * 45) * 0.2;
              const tap = lp.process(rng() * 2 - 1) * Math.exp(-t * 48) * 0.26;
              data[i] = clamp(heel + tap, -0.3, 0.3);
            }
          })
        );

      case 'step_dirt':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.09, (data, sr, len) => {
            const rng = mulberry32(5200 + v * 31);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 620 + v * 45, 0.7);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thud = Math.sin(2 * Math.PI * (92 + v * 6) * t) * Math.exp(-t * 40) * 0.16;
              const grit = lp.process(rng() * 2 - 1) * Math.exp(-t * 34) * 0.28;
              data[i] = clamp(thud + grit, -0.3, 0.3);
            }
          })
        );

      case 'step_grass':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.1, (data, sr, len) => {
            const rng = mulberry32(5300 + v * 37);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 940 + v * 55, 0.7);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const turf = Math.sin(2 * Math.PI * 84 * t) * Math.exp(-t * 40) * 0.12;
              const brush = lp.process(rng() * 2 - 1) * Math.sin(Math.PI * u) * Math.exp(-t * 16) * 0.24;
              data[i] = clamp(turf + brush, -0.3, 0.3);
            }
          })
        );

      case 'step_wood':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.09, (data, sr, len) => {
            const rng = mulberry32(5400 + v * 41);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 580 + v * 40, 0.75);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const plank = Math.sin(2 * Math.PI * (102 + v * 6) * t) * Math.exp(-t * 36) * 0.22;
              const tap = lp.process(rng() * 2 - 1) * Math.exp(-t * 48) * 0.2;
              data[i] = clamp(plank + tap, -0.3, 0.3);
            }
          })
        );

      case 'step_snow':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.1, (data, sr, len) => {
            const rng = mulberry32(5500 + v * 43);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 760 + v * 70, 0.9);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.75)) * Math.exp(-t * 14);
              const crunch = bp.process(rng() * 2 - 1) * env * 0.42;
              const compress = Math.sin(2 * Math.PI * 115 * t) * Math.exp(-t * 34) * 0.1;
              data[i] = clamp(crunch + compress, -0.32, 0.32);
            }
          })
        );

      case 'step_water':
        return [0, 1, 2, 3].map((v) =>
          makeBuf(ctx, 0.13, (data, sr, len) => {
            const rng = mulberry32(5600 + v * 47);
            const bp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              bp.setBandpass(sr, 420 + u * 540 + v * 35, 1.0);
              const env = Math.sin(Math.PI * Math.pow(u, 0.45)) * Math.exp(-t * 13);
              const splash = bp.process(rng() * 2 - 1) * env * 0.46;
              const slosh = Math.sin(2 * Math.PI * (145 - u * 45) * t) * Math.exp(-t * 24) * 0.16;
              data[i] = clamp(splash + slosh, -0.34, 0.34);
            }
          })
        );

      case 'armor_step_plate':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.07, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const link =
                (Math.sin(2 * Math.PI * (640 + v * 48) * t) * 0.09 +
                  Math.sin(2 * Math.PI * (980 + v * 35) * t) * 0.05) *
                Math.exp(-t * 54);
              data[i] = clamp(link, -0.18, 0.18);
            }
          })
        );

      case 'armor_step_leather':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.075, (data, sr, len) => {
            const rng = mulberry32(5700 + v * 19);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 480, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              data[i] = clamp(lp.process(rng() * 2 - 1) * Math.exp(-t * 36) * 0.15, -0.18, 0.18);
            }
          })
        );

      // ========== TACTILE UI, INTERACTABLES, FOOD, QUEST & ECONOMY SFX ==========
      case 'ui_click':
        return [0].map(() =>
          makeBuf(ctx, 0.04, (data, sr, len) => {
            const rng = mulberry32(6010);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 920, 1.2);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const tok = Math.sin(2 * Math.PI * 680 * t) * Math.exp(-t * 85) * 0.14;
              const air = bp.process(rng() * 2 - 1) * Math.exp(-t * 95) * 0.1;
              data[i] = clamp(tok + air, -0.22, 0.22);
            }
          })
        );

      case 'ui_error':
        return [0].map(() =>
          makeBuf(ctx, 0.15, (data, sr, len) => {
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 420, 0.8);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const f = t < 0.065 ? 165 : 128;
              const env = (t < 0.065 ? Math.exp(-t * 28) : Math.exp(-(t - 0.065) * 20)) * 0.22;
              const raw = Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * f * 1.5 * t);
              data[i] = clamp(lp.process(raw) * env, -0.28, 0.28);
            }
          })
        );

      case 'paper_rustle':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.13, (data, sr, len) => {
            const rng = mulberry32(6110 + v * 23);
            const bp = new BiquadHelper();
            for (let i = 0; i < len; i++) {
              const u = i / len;
              bp.setBandpass(sr, 720 + u * 440, 1.0);
              const env = Math.sin(Math.PI * Math.pow(u, 0.5)) * Math.exp(-u * 1.4);
              data[i] = clamp(bp.process(rng() * 2 - 1) * env * 0.24, -0.25, 0.25);
            }
          })
        );

      case 'confirm_thump':
        return [0].map(() =>
          makeBuf(ctx, 0.16, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const thump = Math.sin(2 * Math.PI * (120 * Math.exp(-t * 22) + 52) * t) * Math.exp(-t * 24) * 0.22;
              const ping =
                (Math.sin(2 * Math.PI * 392 * t) * 0.12 + Math.sin(2 * Math.PI * 587.33 * t) * 0.08) *
                Math.exp(-t * 16);
              data[i] = clamp(thump + ping, -0.28, 0.28);
            }
          })
        );

      case 'food_eat':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.22, (data, sr, len) => {
            const rng = mulberry32(6210 + v * 31);
            const bp = new BiquadHelper();
            bp.setBandpass(sr, 640 + v * 65, 0.9);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const b1 = t < 0.09 ? Math.exp(-t * 36) : 0;
              const b2 = t >= 0.095 ? Math.exp(-(t - 0.095) * 32) : 0;
              const bite = bp.process(rng() * 2 - 1) * (b1 + b2 * 0.85) * 0.36;
              const chew = Math.sin(2 * Math.PI * 135 * t) * (b1 + b2) * 0.12;
              data[i] = clamp(bite + chew, -0.32, 0.32);
            }
          })
        );

      case 'potion_glass':
        return [0].map(() =>
          makeBuf(ctx, 0.11, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const clink =
                (Math.sin(2 * Math.PI * 1174.66 * t) * 0.12 +
                  Math.sin(2 * Math.PI * 1567.98 * t) * 0.08) *
                Math.exp(-t * 38);
              const cork = Math.sin(2 * Math.PI * (240 + t * 420) * t) * Math.exp(-t * 55) * 0.14;
              data[i] = clamp(clink + cork, -0.26, 0.26);
            }
          })
        );

      case 'chest_open':
        return [0].map(() =>
          makeBuf(ctx, 0.44, (data, sr, len) => {
            const rng = mulberry32(6310);
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 780, 0.8);
            const notes = [392.0, 493.88, 587.33, 783.99];
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const latch = Math.sin(2 * Math.PI * 540 * t) * Math.exp(-t * 52) * 0.18;
              const creakFreq = 148 + Math.sin(t * 22) * 24 + t * 90;
              const creak = lp.process(Math.sin(2 * Math.PI * creakFreq * t) * 0.18 + (rng() * 2 - 1) * 0.08) * Math.exp(-t * 6.5);
              let gleam = 0;
              for (let n = 0; n < notes.length; n++) {
                const dt = t - (0.11 + n * 0.045);
                if (dt >= 0) {
                  gleam += Math.sin(2 * Math.PI * notes[n] * dt) * Math.exp(-dt * 9) * 0.08;
                }
              }
              data[i] = clamp(latch + creak + gleam, -0.38, 0.38);
            }
          })
        );

      case 'door_creak':
        return [0, 1].map((v) =>
          makeBuf(ctx, 0.26, (data, sr, len) => {
            const lp = new BiquadHelper();
            lp.setLowpass(sr, 680, 0.85);
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              const u = i / len;
              const env = Math.sin(Math.PI * Math.pow(u, 0.6)) * Math.exp(-u * 1.1);
              const f = 132 + Math.sin(u * Math.PI * 3.5) * 32 + v * 16;
              const groan = lp.process(Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(2 * Math.PI * f * 2.02 * t));
              data[i] = clamp(groan * env * 0.2, -0.26, 0.26);
            }
          })
        );

      case 'quest_complete':
        return [0].map(() =>
          makeBuf(ctx, 0.72, (data, sr, len) => {
            const notes = [293.66, 369.99, 440.0, 587.33];
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              let acc = 0;
              for (let n = 0; n < notes.length; n++) {
                const start = n * 0.085;
                if (t >= start) {
                  const dt = t - start;
                  const env = Math.min(1, dt / 0.025) * Math.exp(-dt * (n === 3 ? 3.8 : 6.5));
                  acc +=
                    (Math.sin(2 * Math.PI * notes[n] * dt) * 0.16 +
                      Math.sin(2 * Math.PI * notes[n] * 2 * dt) * 0.04) *
                    env;
                }
              }
              data[i] = clamp(acc, -0.36, 0.36);
            }
          })
        );

      // ========== RESTRAINED ROOM-TONE & SPATIAL AMBIENCE LOOPS ==========
      case 'amb_eldoria':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7100);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            lpL.setLowpass(sr, 260, 0.65);
            lpR.setLowpass(sr, 280, 0.65);
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const mod = 0.85 + 0.15 * Math.sin(2 * Math.PI * u);
              L[i] = clamp(lpL.process(rng() * 2 - 1) * 0.95 * mod, -0.25, 0.25);
              R[i] = clamp(lpR.process(rng() * 2 - 1) * 0.95 * mod, -0.25, 0.25);
            }
          }),
        ];

      case 'amb_greenwood':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7200);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            lpL.setLowpass(sr, 330, 0.65);
            lpR.setLowpass(sr, 350, 0.65);
            const chirpStarts = [0.7, 2.35, 3.85];
            for (let i = 0; i < L.length; i++) {
              const t = i / sr;
              const u = i / len;
              const mod = 0.8 + 0.2 * Math.sin(2 * Math.PI * u);
              let bird = 0;
              for (let c = 0; c < chirpStarts.length; c++) {
                const dt = t - chirpStarts[c];
                if (dt >= 0 && dt < 0.11) {
                  const env = Math.sin((dt / 0.11) * Math.PI);
                  const freq = 1040 + Math.sin(dt * 42) * 180 + c * 90;
                  bird += Math.sin(2 * Math.PI * freq * dt) * env * 0.032;
                }
              }
              L[i] = clamp(lpL.process(rng() * 2 - 1) * 0.95 * mod + bird * 0.8, -0.25, 0.25);
              R[i] = clamp(lpR.process(rng() * 2 - 1) * 0.95 * mod + bird * 1.1, -0.25, 0.25);
            }
          }),
        ];

      case 'amb_ruins':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7300);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            lpL.setLowpass(sr, 240, 0.65);
            lpR.setLowpass(sr, 255, 0.65);
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const mod = 0.82 + 0.18 * Math.sin(2 * Math.PI * u);
              L[i] = clamp(lpL.process(rng() * 2 - 1) * 1.0 * mod, -0.25, 0.25);
              R[i] = clamp(lpR.process(rng() * 2 - 1) * 1.0 * mod, -0.25, 0.25);
            }
          }),
        ];

      case 'amb_cave':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7400);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            lpL.setLowpass(sr, 175, 0.7);
            lpR.setLowpass(sr, 190, 0.7);
            const drips = [1.1, 3.45];
            for (let i = 0; i < L.length; i++) {
              const t = i / sr;
              const u = i / len;
              const mod = 0.86 + 0.14 * Math.sin(2 * Math.PI * u);
              let drip = 0;
              for (let d = 0; d < drips.length; d++) {
                const dt = t - drips[d];
                if (dt >= 0 && dt < 0.08) {
                  drip += Math.sin(2 * Math.PI * (640 + dt * 1650 + d * 80) * dt) * Math.exp(-dt * 42) * 0.055;
                }
              }
              L[i] = clamp(lpL.process(rng() * 2 - 1) * 1.15 * mod + drip, -0.25, 0.25);
              R[i] = clamp(lpR.process(rng() * 2 - 1) * 1.15 * mod + drip * 0.8, -0.25, 0.25);
            }
          }),
        ];

      case 'amb_desert':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7700);
            const bpL = new BiquadHelper();
            const bpR = new BiquadHelper();
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const sweep = Math.sin(2 * Math.PI * u);
              bpL.setBandpass(sr, 240 + sweep * 55, 0.75);
              bpR.setBandpass(sr, 265 - sweep * 45, 0.75);
              const gust = 0.76 + 0.24 * Math.sin(2 * Math.PI * u * 2);
              L[i] = clamp(bpL.process(rng() * 2 - 1) * 0.9 * gust, -0.24, 0.24);
              R[i] = clamp(bpR.process(rng() * 2 - 1) * 0.9 * gust, -0.24, 0.24);
            }
          }),
        ];

      case 'amb_frost':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7800);
            const bpL = new BiquadHelper();
            const bpR = new BiquadHelper();
            bpL.setBandpass(sr, 420, 0.7);
            bpR.setBandpass(sr, 460, 0.7);
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const gust = 0.72 + 0.28 * Math.sin(2 * Math.PI * u);
              const icePop = rng() < 0.0018 ? (rng() * 2 - 1) * 0.16 : 0;
              L[i] = clamp(bpL.process(rng() * 2 - 1) * 0.75 * gust + icePop, -0.24, 0.24);
              R[i] = clamp(bpR.process(rng() * 2 - 1) * 0.75 * gust - icePop * 0.8, -0.24, 0.24);
            }
          }),
        ];

      case 'amb_ocean':
        return [
          makeStereoLoop(ctx, 5.0, (L, R, sr, len) => {
            const rng = mulberry32(7900);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const surge = 0.45 + 0.55 * (0.5 - 0.5 * Math.cos(2 * Math.PI * u));
              lpL.setLowpass(sr, 180 + surge * 380, 0.65);
              lpR.setLowpass(sr, 200 + surge * 360, 0.65);
              L[i] = clamp(lpL.process(rng() * 2 - 1) * (0.65 + surge * 0.45), -0.25, 0.25);
              R[i] = clamp(lpR.process(rng() * 2 - 1) * (0.65 + surge * 0.45), -0.25, 0.25);
            }
          }),
        ];

      case 'amb_torch':
        return [
          makeStereoLoop(ctx, 3.5, (L, R, sr, len) => {
            const rng = mulberry32(7500);
            const lpL = new BiquadHelper();
            const lpR = new BiquadHelper();
            lpL.setLowpass(sr, 520, 0.7);
            lpR.setLowpass(sr, 560, 0.7);
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const crackle = rng() < 0.004 ? (rng() * 2 - 1) * 0.45 : 0;
              const ember = (rng() * 2 - 1) * 0.42;
              const mod = 0.8 + 0.2 * Math.sin(2 * Math.PI * u * 2);
              L[i] = clamp((lpL.process(ember) + crackle * 0.5) * mod, -0.22, 0.22);
              R[i] = clamp((lpR.process(ember) - crackle * 0.4) * mod, -0.22, 0.22);
            }
          }),
        ];

      case 'amb_fountain':
        return [
          makeStereoLoop(ctx, 4.0, (L, R, sr, len) => {
            const rng = mulberry32(7600);
            const bpL = new BiquadHelper();
            const bpR = new BiquadHelper();
            bpL.setBandpass(sr, 780, 0.9);
            bpR.setBandpass(sr, 840, 0.9);
            for (let i = 0; i < L.length; i++) {
              const u = i / len;
              const mod = 0.84 + 0.16 * Math.sin(2 * Math.PI * u);
              L[i] = clamp(bpL.process(rng() * 2 - 1) * 0.65 * mod, -0.2, 0.2);
              R[i] = clamp(bpR.process(rng() * 2 - 1) * 0.65 * mod, -0.2, 0.2);
            }
          }),
        ];

      default:
        return [
          makeBuf(ctx, 0.08, (data, sr, len) => {
            for (let i = 0; i < len; i++) {
              const t = i / sr;
              data[i] = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 36) * 0.16;
            }
          }),
        ];
    }
  }
}
