import type { CombatEffectEvent, EquipSlot, ZoneId } from '../shared/gameData';
import type { TileKind } from '../shared/worldGrid';
import { AudioBank, createCaveImpulseResponse } from './audioBank';
import { AdaptiveMusicEngine, type MusicTheme } from './audioMusic';
import { computeAudioImpactWeight, computeDamageRatio } from './combatImpact';

export interface AudioSettings {
  muted: boolean;
  master: number; // 0..1
  musicEnabled: boolean; // default false: background music never auto-starts
  music: number; // 0..1
  sfx: number; // 0..1
  ambience: number; // 0..1
}

export type WeaponAudioCategory = 'sword' | 'axe' | 'club' | 'bow' | 'wand';
export type ArmorAudioTier = 'cloth' | 'leather' | 'plate';

const AUDIO_STORAGE_KEY = 'eternal_realms_audio_v2';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  muted: false,
  master: 0.75,
  musicEnabled: false,
  music: 0.25,
  sfx: 0.5,
  ambience: 0.3,
};

const DEFAULT_SETTINGS = DEFAULT_AUDIO_SETTINGS;

export function shouldStartBackgroundMusic(settings: AudioSettings): boolean {
  return !settings.muted && Boolean(settings.musicEnabled) && settings.music > 0.01;
}

const enum SoundPriority {
  LOW = 0, // Self footsteps, soft monster collapse, distant events
  NORMAL = 1, // Loot/equip/shop UI, nearby non-self combat
  HIGH = 2, // Self combat swings/impacts, damage taken, spells, heals, potions
  CRITICAL = 3, // Level-up, skill-up
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? (v < 0 ? 0 : v > 1 ? 1 : v) : 0.5;
}

function loadSettings(): AudioSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      muted: Boolean(parsed.muted),
      master: parsed.master !== undefined ? clamp01(parsed.master) : DEFAULT_SETTINGS.master,
      musicEnabled: parsed.musicEnabled === true,
      music: parsed.music !== undefined ? clamp01(parsed.music) : DEFAULT_SETTINGS.music,
      sfx: parsed.sfx !== undefined ? clamp01(parsed.sfx) : DEFAULT_SETTINGS.sfx,
      ambience: parsed.ambience !== undefined ? clamp01(parsed.ambience) : DEFAULT_SETTINGS.ambience,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s: AudioSettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage errors
  }
}

export interface MonsterAudioProfile {
  stepKey: string;
  idleKey: string;
  attackKey: string;
  hurtKey: string;
  deathKey: string;
}

const DEFAULT_MONSTER_PROFILE: MonsterAudioProfile = {
  stepKey: 'step_dirt',
  idleKey: 'monster_hit',
  attackKey: 'monster_hit',
  hurtKey: 'impact_flesh',
  deathKey: 'monster_death',
};

export const MONSTER_AUDIO_PROFILES: Record<string, MonsterAudioProfile> = {
  rat: { stepKey: 'step_dirt', idleKey: 'monster_growl_beast', attackKey: 'monster_hit', hurtKey: 'impact_flesh', deathKey: 'monster_death' },
  rotworm: DEFAULT_MONSTER_PROFILE,
  cave_troll: { stepKey: 'boss_stomp', idleKey: 'monster_growl_beast', attackKey: 'monster_growl_beast', hurtKey: 'impact_flesh', deathKey: 'monster_death' },
  forest_wolf: { stepKey: 'step_dirt', idleKey: 'monster_growl_beast', attackKey: 'monster_growl_beast', hurtKey: 'impact_flesh', deathKey: 'monster_death' },
  goblin_raider: DEFAULT_MONSTER_PROFILE,
  orc_warrior: { stepKey: 'boss_stomp', idleKey: 'monster_growl_beast', attackKey: 'monster_growl_beast', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  giant_spider: { stepKey: 'step_dirt', idleKey: 'monster_growl_undead', attackKey: 'monster_growl_undead', hurtKey: 'impact_flesh', deathKey: 'monster_death' },
  skeleton_warrior: { stepKey: 'step_stone', idleKey: 'monster_growl_undead', attackKey: 'monster_growl_undead', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  mummy_guardian: { stepKey: 'step_dirt', idleKey: 'monster_growl_undead', attackKey: 'monster_growl_undead', hurtKey: 'impact_flesh', deathKey: 'monster_death' },
  cyclops_titan: { stepKey: 'boss_stomp', idleKey: 'monster_growl_demon', attackKey: 'monster_growl_demon', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  shadow_demon: { stepKey: 'boss_stomp', idleKey: 'monster_growl_demon', attackKey: 'monster_growl_demon', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  dragon_hatchling: { stepKey: 'boss_stomp', idleKey: 'monster_growl_demon', attackKey: 'monster_growl_demon', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  necropolis_lich: { stepKey: 'boss_stomp', idleKey: 'monster_growl_undead', attackKey: 'monster_growl_undead', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  elder_wyrm: { stepKey: 'boss_stomp', idleKey: 'monster_growl_demon', attackKey: 'monster_growl_demon', hurtKey: 'impact_armor', deathKey: 'monster_death' },
  default: DEFAULT_MONSTER_PROFILE,
};

export function getMonsterAudioProfile(templateId?: string): MonsterAudioProfile {
  if (!templateId) return MONSTER_AUDIO_PROFILES.default;
  return MONSTER_AUDIO_PROFILES[templateId] ?? MONSTER_AUDIO_PROFILES.default;
}

interface AmbienceLoopEntry {
  key: string;
  gain: GainNode;
  src: AudioBufferSourceNode;
  targetVol: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bank = new AudioBank();
  private music = new AdaptiveMusicEngine(this.bank);
  private settings: AudioSettings = loadSettings();

  private compressor: DynamicsCompressorNode | null = null;
  private masterToneLP: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  private ambienceLoops = new Map<string, AmbienceLoopEntry>();
  private unlocked = false;
  private unlockListenersBound = false;

  // Spatial listener state (updated every frame without allocations)
  private listenerX = 0;
  private listenerZ = 0;
  private rightX = 1;
  private rightZ = 0;
  private currentZone: ZoneId = 'eldoria';
  private inCave = false;
  private inRuins = false;
  private inCombat = false;
  private inBossCombat = false;
  private combatHoldUntil = 0;
  private bossHoldUntil = 0;

  // Strict voice limits & cooldowns
  private activeVoices = 0;
  private readonly maxVoices = 6;
  private readonly busyThreshold = 4;
  private readonly maxCriticalVoices = 8;
  private cooldowns = new Map<string, number>();
  private lastAmbTickAt = 0;
  private currentThemeDebug: MusicTheme = 'eldoria';

  constructor() {
    this.bindUnlockListeners();
  }

  public get enabled(): boolean {
    return !this.settings.muted;
  }

  public set enabled(v: boolean) {
    this.setSettings({ muted: !v });
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public setSettings(patch: Partial<AudioSettings>) {
    this.settings = {
      muted: patch.muted !== undefined ? Boolean(patch.muted) : this.settings.muted,
      master: patch.master !== undefined ? clamp01(patch.master) : this.settings.master,
      musicEnabled:
        patch.musicEnabled !== undefined
          ? Boolean(patch.musicEnabled)
          : this.settings.musicEnabled,
      music: patch.music !== undefined ? clamp01(patch.music) : this.settings.music,
      sfx: patch.sfx !== undefined ? clamp01(patch.sfx) : this.settings.sfx,
      ambience: patch.ambience !== undefined ? clamp01(patch.ambience) : this.settings.ambience,
    };
    saveSettings(this.settings);
    this.applyChannelGains();
    if (!this.settings.muted && this.unlocked) {
      this.ensureCtx();
    }
  }

  private bindUnlockListeners() {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    const onGesture = () => {
      this.unlocked = true;
      const ctx = this.ensureCtx();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          this.onContextRunning();
        });
      } else if (ctx && ctx.state === 'running') {
        this.onContextRunning();
      }
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          void this.ctx.suspend();
        } else if (!this.settings.muted) {
          void this.ctx.resume();
        }
      });
    }
  }

  private onContextRunning() {
    if (!this.ctx) return;
    if (shouldStartBackgroundMusic(this.settings)) {
      this.music.start();
    } else {
      this.music.stop();
    }
    this.ensureAmbienceLoops();
  }

  private ensureCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Gentle master low-pass + soft compressor guarantees warm, fatigue-free output
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 16;
      comp.ratio.value = 3.0;
      comp.attack.value = 0.006;
      comp.release.value = 0.2;
      comp.connect(ctx.destination);
      this.compressor = comp;

      const toneLP = ctx.createBiquadFilter();
      toneLP.type = 'lowpass';
      toneLP.frequency.value = 4200;
      toneLP.Q.value = 0.65;
      toneLP.connect(comp);
      this.masterToneLP = toneLP;

      const master = ctx.createGain();
      master.connect(toneLP);
      this.masterGain = master;

      const sfx = ctx.createGain();
      sfx.connect(master);
      this.sfxGain = sfx;

      const music = ctx.createGain();
      music.connect(master);
      this.musicGain = music;

      const amb = ctx.createGain();
      amb.connect(master);
      this.ambienceGain = amb;

      // Minimal SFX-only cave spatial sense (ambience stays clean & dry)
      const conv = ctx.createConvolver();
      conv.buffer = createCaveImpulseResponse(ctx);
      this.reverbConvolver = conv;

      const revReturn = ctx.createGain();
      revReturn.gain.value = 0.45;
      conv.connect(revReturn);
      revReturn.connect(master);

      const sfxRevSend = ctx.createGain();
      sfxRevSend.gain.value = 0.0;
      sfx.connect(sfxRevSend);
      sfxRevSend.connect(conv);
      this.reverbSend = sfxRevSend;

      this.music.init(ctx, music);
      this.applyChannelGains();
      if (ctx.state === 'running') {
        this.onContextRunning();
      }
    } else if (!this.settings.muted && this.ctx.state === 'suspended' && this.unlocked) {
      void this.ctx.resume().then(() => this.onContextRunning());
    }
    return this.ctx;
  }

  private applyChannelGains() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.04);
    this.musicGain.gain.setTargetAtTime(
      this.settings.musicEnabled ? this.settings.music : 0,
      now,
      0.06
    );
    this.ambienceGain.gain.setTargetAtTime(this.settings.ambience, now, 0.06);

    if (!shouldStartBackgroundMusic(this.settings)) {
      this.music.stop();
    } else if (this.ctx.state === 'running') {
      this.music.start();
    }
  }

  private ensureAmbienceLoops() {
    if (!this.ctx || !this.ambienceGain || this.ambienceLoops.size > 0) return;
    const loopKeys = [
      'amb_eldoria',
      'amb_greenwood',
      'amb_ruins',
      'amb_cave',
      'amb_torch',
      'amb_fountain',
      'amb_desert',
      'amb_frost',
      'amb_ocean',
    ];
    for (const key of loopKeys) {
      const variants = this.bank.getVariants(this.ctx, key);
      const src = this.ctx.createBufferSource();
      src.buffer = variants[0];
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(g);
      g.connect(this.ambienceGain);
      src.start();
      this.ambienceLoops.set(key, { key, gain: g, src, targetVol: 0 });
    }
  }

  private canTrigger(tag: string, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.cooldowns.get(tag) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.cooldowns.set(tag, now);
    return true;
  }

  private computeSpatial(x: number, z: number, maxDist = 16): { gain: number; pan: number } | null {
    const dx = x - this.listenerX;
    const dz = z - this.listenerZ;
    const distSq = dx * dx + dz * dz;
    if (distSq > maxDist * maxDist) return null;
    const dist = Math.sqrt(distSq);
    if (dist < 0.5) return { gain: 1.0, pan: 0 };
    const atten = Math.max(0, 1 - dist / maxDist);
    const attenCurve = atten * atten;
    const pan = Math.max(-0.7, Math.min(0.7, (dx * this.rightX + dz * this.rightZ) / Math.max(4, dist)));
    return { gain: attenCurve, pan };
  }

  private canAllocateVoice(priority: SoundPriority): boolean {
    if (priority === SoundPriority.LOW && this.activeVoices >= this.busyThreshold) return false;
    if (priority < SoundPriority.CRITICAL && this.activeVoices >= this.maxVoices) return false;
    if (this.activeVoices >= this.maxCriticalVoices) return false;
    return true;
  }

  private playBuffer(
    key: string,
    opts?: {
      gain?: number;
      pitchMin?: number;
      pitchMax?: number;
      pan?: number;
      delaySec?: number;
      priority?: SoundPriority;
    }
  ) {
    if (this.settings.muted || !this.unlocked) return;
    const ctx = this.ensureCtx();
    if (!ctx || ctx.state !== 'running' || !this.sfxGain) return;

    const prio = opts?.priority ?? SoundPriority.NORMAL;
    if (!this.canAllocateVoice(prio)) return;

    const buf = this.bank.pickRandom(ctx, key);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const pMin = opts?.pitchMin ?? 0.96;
    const pMax = opts?.pitchMax ?? 1.04;
    src.playbackRate.value = pMin + Math.random() * (pMax - pMin);

    const g = ctx.createGain();
    g.gain.value = opts?.gain ?? 0.25;

    const panVal = opts?.pan ?? 0;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(panVal) > 0.04) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.75, Math.min(0.75, panVal));
      src.connect(g);
      g.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      src.connect(g);
      g.connect(this.sfxGain);
    }

    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };

    src.start(ctx.currentTime + (opts?.delaySec ?? 0));
  }

  /**
   * Called once per GameEngine tick with zero allocations.
   */
  public updateFrame(
    x: number,
    z: number,
    camYaw: number,
    zone: ZoneId,
    landmark: string,
    inActiveCombat: boolean,
    isBossPresent: boolean,
    nearestTorchDistSq = Infinity
  ) {
    this.listenerX = x;
    this.listenerZ = z;
    this.rightX = Math.cos(camYaw);
    this.rightZ = -Math.sin(camYaw);
    this.currentZone = zone;
    const inCaveZone =
      zone === 'dark_cave' ||
      zone === 'underworld_caves' ||
      zone === 'rimepeak_caverns' ||
      zone === 'frost_sanctum' ||
      zone === 'solis_abyss' ||
      zone === 'infernal_abyss' ||
      landmark === 'Mireworm Hollow' ||
      landmark === 'Embercrag Cavern' ||
      landmark.includes('(Floor -') ||
      (x >= 28 && x <= 96 && Math.abs(z) <= 28);
    const inRuinsZone =
      zone === 'ruins' ||
      zone === 'catacombs' ||
      zone === 'frozen_citadel_ruins' ||
      zone === 'dreadmoor_city' ||
      zone === 'dreadmoor_streets' ||
      zone === 'dreadmoor_crypts' ||
      landmark === 'Ashen Necropolis';
    const inDesertZone =
      zone === 'north_desert' ||
      zone === 'egypt' ||
      zone === 'azrakar_city' ||
      zone === 'azrakar_dunes' ||
      zone === 'azrakar_tombs';
    const inFrostZone =
      zone === 'frostpeak' ||
      zone === 'frozen_harbor' ||
      zone === 'glacial_ridge' ||
      zone === 'frostwood_forest' ||
      zone === 'frozen_citadel_ruins' ||
      zone === 'rimepeak_caverns' ||
      zone === 'frost_sanctum' ||
      zone === 'frosthaven_city' ||
      zone === 'frosthaven_glaciers' ||
      zone === 'frosthaven_caves';
    const inCoastalZone =
      zone === 'eldoria_harbor' ||
      zone === 'port_solis' ||
      zone === 'solis_shores' ||
      zone === 'solis_cove' ||
      zone === 'aetherport' ||
      zone === 'frozen_harbor' ||
      zone === 'aurelion_city' ||
      zone === 'sylvaris_city' ||
      zone === 'azrakar_city' ||
      zone === 'frosthaven_city' ||
      zone === 'dreadmoor_city' ||
      landmark.includes('Reef');
    this.inCave = inCaveZone;
    this.inRuins = !inCaveZone && inRuinsZone;

    const nowMs = performance.now();
    if (inActiveCombat) {
      this.combatHoldUntil = Math.max(this.combatHoldUntil, nowMs + 5000);
      if (isBossPresent) {
        this.bossHoldUntil = Math.max(this.bossHoldUntil, nowMs + 6000);
      }
    }
    this.inCombat = nowMs < this.combatHoldUntil;
    this.inBossCombat = nowMs < this.bossHoldUntil;

    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;

    if (nowMs - this.lastAmbTickAt < 280) return;
    this.lastAmbTickAt = nowMs;

    const now = this.ctx.currentTime;

    // Subtle cave SFX space (dry outdoors)
    if (this.reverbSend) {
      const targetSfxWet = this.inCave ? 0.12 : this.inRuins ? 0.05 : 0.0;
      this.reverbSend.gain.setTargetAtTime(targetSfxWet, now, 0.5);
    }

    // Biome room-tone loops + spatial torch crackle + central Eldoria fountain trickle
    this.ensureAmbienceLoops();
    const torchVol =
      nearestTorchDistSq < 196 ? 0.24 * Math.max(0, 1 - Math.sqrt(nearestTorchDistSq) / 14) : 0;
    const fountainDist = Math.min(
      Math.hypot(x, z),
      Math.hypot(x - 787, z + 439),
      Math.hypot(x - 1151, z + 455) * 0.8
    );
    const fountainVol = fountainDist < 18 ? 0.24 * Math.max(0, 1 - fountainDist / 18) : 0;

    const targets: Record<string, number> = {
      amb_eldoria:
        !this.inCave && (zone === 'eldoria' || zone === 'aurelion_city' || zone === 'aurelion_plains')
          ? 0.22
          : 0,
      amb_greenwood:
        !this.inCave &&
        (zone === 'greenwood' ||
          zone === 'darkwood_forest' ||
          zone === 'venom_marsh' ||
          zone === 'sylvaris_city' ||
          zone === 'sylvaris_glade')
          ? 0.25
          : 0,
      amb_ruins: this.inRuins ? 0.25 : 0,
      amb_cave: this.inCave ? 0.28 : 0,
      amb_desert: !this.inCave && inDesertZone ? 0.25 : 0,
      amb_frost: inFrostZone ? (this.inCave ? 0.16 : 0.26) : 0,
      amb_ocean: !this.inCave && inCoastalZone ? 0.24 : 0,
      amb_torch: torchVol,
      amb_fountain: fountainVol,
    };

    for (const [k, entry] of this.ambienceLoops) {
      const tv = targets[k] ?? 0;
      if (Math.abs(tv - entry.targetVol) > 0.005) {
        entry.targetVol = tv;
        entry.gain.gain.setTargetAtTime(tv, now, 0.9);
      }
    }

    this.music.setDesiredState(zone, this.inCave, this.inCombat, this.inBossCombat);
    this.currentThemeDebug = this.music.getCurrentTheme();
  }

  public notifyCombatActivity(isBoss = false) {
    const nowMs = performance.now();
    this.combatHoldUntil = Math.max(this.combatHoldUntil, nowMs + 5000);
    if (isBoss) {
      this.bossHoldUntil = Math.max(this.bossHoldUntil, nowMs + 6000);
    }
  }

  // ==================== COMBAT AUDIO (RESTRAINED & STRICTLY GATED) ====================

  private resolveSpellCastKey(fx: CombatEffectEvent): string {
    if (
      fx.spellId === 'utani_hur' ||
      fx.spellId === 'utamo_vita' ||
      fx.spellId === 'utamo_tempo' ||
      fx.spellId === 'utamo_san'
    ) {
      return 'spell_buff';
    }
    if (fx.spellId === 'exura' || fx.spellId === 'exura_sio' || fx.spellId === 'exura_gran_mas_res' || fx.kind === 'heal') {
      return 'spell_heal';
    }
    if (fx.spellId === 'exori' || fx.spellId === 'exori_gran' || fx.spellId === 'exori_hur' || fx.spellId === 'exori_ico') {
      return 'spell_cast_martial';
    }
    if (fx.spellId === 'exori_con' || fx.spellId === 'exori_gran_con') {
      return 'spell_cast_spear';
    }
    if (!fx.spellId && fx.weaponCategory === 'bow') return 'swing_bow';
    if (!fx.spellId && fx.element === 'physical') {
      const wCat = fx.weaponCategory ?? 'sword';
      return wCat === 'axe' ? 'swing_axe' : wCat === 'club' ? 'swing_club' : 'swing_sword';
    }
    switch (fx.element) {
      case 'fire':
        return 'spell_cast_fire';
      case 'ice':
        return 'spell_cast_ice';
      case 'death':
        return 'spell_cast_death';
      case 'holy':
        return 'spell_cast_holy';
      case 'earth':
        return 'spell_cast_earth';
      case 'energy':
        return 'spell_cast_energy';
      default:
        return 'spell_cast_energy';
    }
  }

  private resolveSpellImpactKey(fx: CombatEffectEvent): string {
    if (
      fx.spellId === 'utani_hur' ||
      fx.spellId === 'utamo_vita' ||
      fx.spellId === 'utamo_tempo' ||
      fx.spellId === 'utamo_san'
    ) {
      return 'spell_buff';
    }
    if (fx.spellId === 'exura' || fx.spellId === 'exura_sio' || fx.spellId === 'exura_gran_mas_res' || fx.kind === 'heal') {
      return 'spell_heal';
    }
    if (fx.spellId === 'exori' || fx.spellId === 'exori_gran' || fx.spellId === 'exori_hur' || fx.spellId === 'exori_ico') {
      return 'spell_impact_martial';
    }
    if (fx.spellId === 'exori_con' || fx.spellId === 'exori_gran_con') {
      return fx.spellId === 'exori_gran_con' ? 'spell_impact_holy' : 'arrow_hit';
    }
    if (!fx.spellId && fx.weaponCategory === 'bow') return 'arrow_hit';
    if (!fx.spellId && fx.element === 'physical') {
      if (fx.blocked) return 'shield_block';
      return fx.attackerTemplateId === 'orc_warrior' ||
        fx.attackerTemplateId === 'skeleton_warrior' ||
        fx.attackerTemplateId === 'cyclops_titan'
        ? 'impact_armor'
        : 'impact_flesh';
    }
    switch (fx.element) {
      case 'fire':
        return 'spell_impact_fire';
      case 'ice':
        return 'spell_impact_ice';
      case 'death':
        return 'spell_impact_death';
      case 'holy':
        return 'spell_impact_holy';
      case 'earth':
        return 'spell_impact_earth';
      case 'energy':
        return 'spell_impact_energy';
      default:
        return 'impact_flesh';
    }
  }

  public playSpellCast(fx: CombatEffectEvent, isSelfSource: boolean, isSelfTarget: boolean) {
    const isSelfInvolved = isSelfSource || isSelfTarget;
    const maxDist = isSelfInvolved ? 24 : 14;
    const spatial = this.computeSpatial(fx.fromX, fx.fromZ, maxDist);
    if (!spatial && !isSelfInvolved) return;

    const baseAtten = isSelfInvolved ? 1.0 : (spatial?.gain ?? 0) * 0.34;
    if (baseAtten < 0.05) return;
    const pan = isSelfInvolved ? 0 : (spatial?.pan ?? 0);
    const prio = isSelfInvolved ? SoundPriority.HIGH : SoundPriority.LOW;

    if (isSelfInvolved) {
      this.notifyCombatActivity(false);
    }

    const castTag = fx.spellId ? `cast_${fx.spellId}` : `cast_${fx.element}_${fx.weaponCategory ?? 'std'}`;
    if (!this.canTrigger('spell_cast_global', isSelfSource ? 70 : 180)) return;
    if (!this.canTrigger(castTag, isSelfSource ? 120 : 260)) return;

    const key = this.resolveSpellCastKey(fx);
    this.playBuffer(key, {
      gain: (fx.spellId ? 0.36 : 0.28) * baseAtten,
      pan,
      priority: prio,
    });
  }

  public playSpellImpact(fx: CombatEffectEvent, isSelfSource: boolean, isSelfTarget: boolean) {
    const isSelfInvolved = isSelfSource || isSelfTarget;
    const maxDist = isSelfInvolved ? 24 : 14;
    const spatial = this.computeSpatial(fx.toX, fx.toZ, maxDist);
    if (!spatial && !isSelfInvolved) return;

    const baseAtten = isSelfInvolved ? 1.0 : (spatial?.gain ?? 0) * 0.34;
    if (baseAtten < 0.05) return;
    const pan = isSelfInvolved ? 0 : (spatial?.pan ?? 0);
    const prio = isSelfInvolved ? SoundPriority.HIGH : SoundPriority.LOW;

    if (isSelfInvolved) {
      const bossTemplate =
        fx.attackerTemplateId === 'cyclops_titan' ||
        fx.attackerTemplateId === 'shadow_demon' ||
        fx.attackerTemplateId === 'dragon_hatchling' ||
        fx.attackerTemplateId === 'necropolis_lich' ||
        fx.attackerTemplateId === 'elder_wyrm';
      this.notifyCombatActivity(bossTemplate);
    }

    const isMiss =
      fx.text === 'MISS' || (fx.amount === 0 && !fx.blocked && fx.kind !== 'heal' && fx.kind !== 'aoe');
    if (isMiss) {
      if (this.canTrigger('impact_miss', 120)) {
        this.playBuffer('impact_miss', { gain: 0.34 * baseAtten, pan, priority: prio });
      }
      return;
    }

    const impactTag = fx.spellId ? `impact_${fx.spellId}` : `impact_${fx.element}`;
    if (!this.canTrigger('spell_impact_global', isSelfInvolved ? 75 : 180)) return;
    if (!this.canTrigger(impactTag, isSelfInvolved ? 130 : 280)) return;

    const key = this.resolveSpellImpactKey(fx);
    const dmgWeight = computeAudioImpactWeight(computeDamageRatio(fx.amount, fx.isCrit), Boolean(fx.isCrit));
    this.playBuffer(key, {
      gain: Math.min(0.85, (fx.kind === 'aoe' ? 0.56 : 0.5) * dmgWeight.gainScale * baseAtten),
      pitchMin: (fx.isCrit ? 0.91 : 0.95) * dmgWeight.pitchScale,
      pitchMax: (fx.isCrit ? 0.97 : 1.05) * dmgWeight.pitchScale,
      pan,
      priority: prio,
    });

    if (fx.isCrit && this.canTrigger('impact_crit', 160)) {
      this.playBuffer('impact_crit', {
        gain: Math.min(0.75, 0.54 * baseAtten),
        pitchMin: 0.94,
        pitchMax: 1.04,
        pan,
        priority: SoundPriority.HIGH,
      });
    }
  }

  public playBossDeathShockwave(x: number, z: number) {
    const spatial = this.computeSpatial(x, z, 36);
    const atten = spatial ? Math.max(0.45, spatial.gain) : 0.85;
    const pan = spatial?.pan ?? 0;
    this.playBuffer('boss_stomp', {
      gain: Math.min(0.9, 0.82 * atten),
      pitchMin: 0.62,
      pitchMax: 0.7,
      pan,
      priority: SoundPriority.CRITICAL,
    });
    this.playBuffer('impact_crit', {
      gain: Math.min(0.75, 0.62 * atten),
      pitchMin: 0.68,
      pitchMax: 0.76,
      delaySec: 0.04,
      pan,
      priority: SoundPriority.CRITICAL,
    });
  }

  public playCombatEffect(fx: CombatEffectEvent, isSelfSource: boolean, isSelfTarget: boolean) {
    const isSelfInvolved = isSelfSource || isSelfTarget;
    const maxDist = isSelfInvolved ? 24 : 14;
    const spatial = this.computeSpatial(fx.toX, fx.toZ, maxDist);
    if (!spatial && !isSelfInvolved) return;

    const baseAtten = isSelfInvolved ? 1.0 : (spatial?.gain ?? 0) * 0.32;
    if (baseAtten < 0.05) return;
    const pan = isSelfInvolved ? 0 : (spatial?.pan ?? 0);
    const prio = isSelfInvolved ? SoundPriority.HIGH : SoundPriority.LOW;

    if (isSelfInvolved) {
      const bossTemplate =
        fx.attackerTemplateId === 'cyclops_titan' ||
        fx.attackerTemplateId === 'shadow_demon' ||
        fx.attackerTemplateId === 'dragon_hatchling' ||
        fx.attackerTemplateId === 'necropolis_lich' ||
        fx.attackerTemplateId === 'elder_wyrm';
      this.notifyCombatActivity(bossTemplate);
    }

    if (fx.kind === 'heal') {
      if ((isSelfTarget || isSelfSource) && this.canTrigger('heal', 200)) {
        this.playBuffer('spell_heal', {
          gain: isSelfTarget ? 0.42 : 0.3 * baseAtten,
          pan: isSelfTarget ? 0 : pan,
          priority: SoundPriority.HIGH,
        });
      }
      return;
    }

    if (fx.kind === 'levelup') {
      if (isSelfTarget) {
        this.music.duck(0.6, 0.8);
        this.playBuffer('level_up', { gain: 0.55, priority: SoundPriority.CRITICAL });
      }
      return;
    }

    if (fx.kind === 'skillup') {
      if (isSelfTarget) {
        this.playBuffer('skill_up', { gain: 0.42, priority: SoundPriority.CRITICAL });
      }
      return;
    }

    const isMiss = fx.text === 'MISS' || (fx.amount === 0 && !fx.blocked && fx.kind === 'hit');
    if (isMiss) {
      if (this.canTrigger('impact_miss', 120)) {
        this.playBuffer('impact_miss', { gain: 0.34 * baseAtten, pan, priority: prio });
      }
      return;
    }

    // Spells & AoE magic: check specific spellId first so buffs/cleave/spear never misroute
    if (fx.spellId || fx.kind === 'aoe' || fx.element !== 'physical') {
      this.playSpellImpact(fx, isSelfSource, isSelfTarget);
      return;
    }

    // Physical melee / ranged combat (layered swing + weighted impact + distinct crit crack)
    const dmgWeight = computeAudioImpactWeight(computeDamageRatio(fx.amount, fx.isCrit), Boolean(fx.isCrit));
    if (fx.combatSource === 'player_hit') {
      const cdTag = isSelfSource ? 'self_player_hit' : 'other_combat';
      if (!this.canTrigger(cdTag, isSelfSource ? 190 : 420)) return;

      const wCat = fx.weaponCategory ?? 'sword';
      const swingKey =
        wCat === 'axe'
          ? 'swing_axe'
          : wCat === 'club'
          ? 'swing_club'
          : wCat === 'bow'
          ? 'swing_bow'
          : 'swing_sword';

      this.playBuffer(swingKey, {
        gain: 0.28 * baseAtten,
        pitchMin: 0.94,
        pitchMax: 1.08,
        pan,
        priority: prio,
      });

      const impactKey =
        fx.blocked
          ? 'shield_block'
          : wCat === 'bow'
          ? 'arrow_hit'
          : fx.attackerTemplateId === 'orc_warrior' ||
            fx.attackerTemplateId === 'skeleton_warrior' ||
            fx.attackerTemplateId === 'cyclops_titan'
          ? 'impact_armor'
          : 'impact_flesh';

      this.playBuffer(impactKey, {
        gain: Math.min(0.88, (fx.isCrit ? 0.68 : 0.56) * dmgWeight.gainScale * baseAtten),
        pitchMin: (fx.isCrit ? 0.88 : 0.94) * dmgWeight.pitchScale,
        pitchMax: (fx.isCrit ? 0.95 : 1.06) * dmgWeight.pitchScale,
        pan,
        delaySec: wCat === 'bow' ? 0.04 : 0.0,
        priority: prio,
      });
      if (fx.isCrit && this.canTrigger('impact_crit', 150)) {
        this.playBuffer('impact_crit', {
          gain: Math.min(0.78, 0.54 * baseAtten),
          pitchMin: 0.94,
          pitchMax: 1.04,
          pan,
          delaySec: wCat === 'bow' ? 0.04 : 0.0,
          priority: SoundPriority.HIGH,
        });
      }
    } else if (fx.combatSource === 'monster_hit') {
      const cdTag = isSelfTarget ? 'self_monster_hit' : 'other_combat';
      if (!this.canTrigger(cdTag, isSelfTarget ? 220 : 440)) return;

      const hitKey = fx.blocked
        ? 'shield_block'
        : fx.armorTier === 'plate'
        ? 'impact_armor'
        : 'monster_hit';

      this.playBuffer(hitKey, {
        gain: Math.min(0.82, (fx.blocked ? 0.54 : 0.5) * dmgWeight.gainScale * baseAtten),
        pitchMin: 0.94 * dmgWeight.pitchScale,
        pitchMax: 1.05 * dmgWeight.pitchScale,
        pan,
        priority: prio,
      });
    }
  }

  // Backward-compatible shims
  public playHit(element: string) {
    if (!this.canTrigger('spell_global', 180)) return;
    if (element === 'fire') this.playBuffer('spell_fire', { gain: 0.46 });
    else if (element === 'ice') this.playBuffer('spell_ice', { gain: 0.46 });
    else if (element === 'energy') this.playBuffer('spell_energy', { gain: 0.46 });
    else if (element === 'earth') this.playBuffer('spell_earth', { gain: 0.46 });
    else if (element === 'death') this.playBuffer('spell_death', { gain: 0.46 });
    else if (element === 'holy') this.playBuffer('spell_holy', { gain: 0.42 });
    else this.playBuffer('impact_flesh', { gain: 0.5 });
  }

  public playHeal() {
    if (this.canTrigger('heal', 320)) {
      this.playBuffer('spell_heal', { gain: 0.4, priority: SoundPriority.HIGH });
    }
  }

  public playLoot() {
    this.playLootPickup();
  }

  public playLevelUp() {
    this.playBuffer('level_up', { gain: 0.55, priority: SoundPriority.CRITICAL });
  }

  // ==================== FOOTSTEPS (LOCAL PLAYER ONLY, QUIET & CLEAN) ====================

  public playFootstep(
    tileKind: TileKind,
    isRunning: boolean,
    armorTier: ArmorAudioTier,
    hasShield: boolean,
    _x: number,
    _z: number,
    isSelf: boolean,
    surfaceHint?: 'snow' | 'water'
  ) {
    // Only play local player footsteps; suppress completely when busy in combat
    if (!isSelf) return;
    if (this.activeVoices >= 3) return;
    if (!this.canTrigger('self_step', isRunning ? 240 : 300)) return;

    const isFrostZone =
      this.currentZone === 'frostpeak' ||
      this.currentZone === 'frozen_harbor' ||
      this.currentZone === 'glacial_ridge' ||
      this.currentZone === 'frostwood_forest' ||
      this.currentZone === 'frozen_citadel_ruins' ||
      this.currentZone === 'rimepeak_caverns' ||
      this.currentZone === 'frost_sanctum';

    const stepKey =
      surfaceHint === 'water' || tileKind === 'water'
        ? 'step_water'
        : surfaceHint === 'snow' ||
          (isFrostZone && tileKind !== 'floor_wood' && tileKind !== 'cobble')
        ? 'step_snow'
        : tileKind === 'grass'
        ? 'step_grass'
        : tileKind === 'floor_wood'
        ? 'step_wood'
        : tileKind === 'dirt' || tileKind === 'sandstone' || tileKind === 'basalt'
        ? 'step_dirt'
        : 'step_stone';

    this.playBuffer(stepKey, {
      gain: isRunning ? 0.25 : 0.19,
      pitchMin: 0.94,
      pitchMax: 1.05,
      priority: SoundPriority.LOW,
    });

    // Subtle armor weight rattle layered beneath plate/leather strides
    if (armorTier === 'plate' || (armorTier === 'leather' && hasShield)) {
      this.playBuffer(armorTier === 'plate' ? 'armor_step_plate' : 'armor_step_leather', {
        gain: (isRunning ? 0.12 : 0.08) * (hasShield ? 1.15 : 0.95),
        pitchMin: 0.95,
        pitchMax: 1.06,
        delaySec: 0.015,
        priority: SoundPriority.LOW,
      });
    } else if (armorTier === 'leather' && isRunning) {
      this.playBuffer('armor_step_leather', {
        gain: 0.07,
        pitchMin: 0.96,
        pitchMax: 1.05,
        delaySec: 0.015,
        priority: SoundPriority.LOW,
      });
    }
  }

  // ==================== MONSTER AUDIO (SPATIAL, COOLDOWN-GATED) ====================

  private isBossOrEliteMonster(templateId: string): boolean {
    const id = templateId.toLowerCase();
    return (
      id.includes('boss') ||
      id.includes('elite') ||
      id.includes('pharaoh') ||
      id.includes('titan') ||
      id.includes('elder_wyrm') ||
      id.includes('lich') ||
      id.includes('sphinx') ||
      id.includes('crusher') ||
      id.includes('colossus') ||
      id.includes('warlord') ||
      id.includes('matriarch') ||
      id === 'shadow_demon'
    );
  }

  private resolveMonsterVocal(templateId: string): { key: string; pitchMin: number; pitchMax: number; gainScale: number } {
    const id = templateId.toLowerCase();
    if (id.includes('rat')) {
      return { key: 'monster_growl_beast', pitchMin: 1.55, pitchMax: 1.82, gainScale: 0.72 };
    }
    if (id.includes('spider') || id.includes('scarab') || id.includes('scorpion') || id.includes('viper') || id.includes('cobra')) {
      return { key: 'monster_growl_undead', pitchMin: 1.32, pitchMax: 1.62, gainScale: 0.88 };
    }
    if (id.includes('wolf') || id.includes('jackal') || id.includes('hyena') || id.includes('croc') || id.includes('hound')) {
      return { key: 'monster_growl_beast', pitchMin: 1.04, pitchMax: 1.24, gainScale: 0.98 };
    }
    if (id.includes('djinn') || id.includes('wraith') || id.includes('spirit') || id.includes('ghost') || id.includes('mirage')) {
      return { key: 'monster_growl_undead', pitchMin: 1.16, pitchMax: 1.38, gainScale: 0.92 };
    }
    if (id.includes('troll') || id.includes('cyclops') || id.includes('colossus') || id.includes('crusher') || id.includes('golem')) {
      return { key: 'monster_growl_demon', pitchMin: 0.72, pitchMax: 0.88, gainScale: 1.18 };
    }
    if (id.includes('orc') || id.includes('minotaur') || id.includes('raider') || id.includes('nomad') || id.includes('bandit') || id.includes('stalker')) {
      return { key: 'monster_growl_beast', pitchMin: 0.78, pitchMax: 0.94, gainScale: 1.05 };
    }
    if (id.includes('skeleton') || id.includes('mummy') || id.includes('lich') || id.includes('pharaoh') || id.includes('bone')) {
      return {
        key: 'monster_growl_undead',
        pitchMin: id.includes('pharaoh') || id.includes('lich') ? 0.68 : 0.9,
        pitchMax: id.includes('pharaoh') || id.includes('lich') ? 0.82 : 1.08,
        gainScale: id.includes('pharaoh') || id.includes('lich') ? 1.22 : 1.0,
      };
    }
    if (id.includes('demon') || id.includes('wyrm') || id.includes('dragon') || id.includes('sphinx') || id.includes('hydra')) {
      return { key: 'monster_growl_demon', pitchMin: 0.64, pitchMax: 0.82, gainScale: 1.24 };
    }
    return { key: 'monster_growl_beast', pitchMin: 0.92, pitchMax: 1.08, gainScale: 0.9 };
  }

  public playMonsterStep(templateId: string, x: number, z: number) {
    const id = templateId.toLowerCase();
    const isBossOrColossal =
      this.isBossOrEliteMonster(id) ||
      id === 'dragon_hatchling' ||
      id === 'khepri_tar_crusher';
    const isHeavy = isBossOrColossal || id === 'cave_troll' || id === 'orc_warrior' || id === 'mummy_guardian' || id.includes('golem');
    const isSkitter = id === 'giant_spider' || id === 'rat' || id.includes('scarab') || id.includes('scorpion');

    if (!isHeavy && !isSkitter) return;
    if (!this.canTrigger(isSkitter ? 'skitter_step' : 'boss_step', isSkitter ? 480 : 580)) return;
    const spatial = this.computeSpatial(x, z, isBossOrColossal ? 22 : 14);
    if (!spatial || spatial.gain < 0.08) return;

    if (isSkitter) {
      this.playBuffer('step_dirt', {
        gain: 0.14 * spatial.gain,
        pan: spatial.pan,
        pitchMin: id === 'rat' ? 1.45 : 1.18,
        pitchMax: id === 'rat' ? 1.7 : 1.38,
        priority: SoundPriority.LOW,
      });
      return;
    }

    this.playBuffer('boss_stomp', {
      gain: (isBossOrColossal ? 0.34 : 0.2) * spatial.gain,
      pan: spatial.pan,
      pitchMin: isBossOrColossal ? 0.72 : 0.94,
      pitchMax: isBossOrColossal ? 0.92 : 1.14,
      priority: SoundPriority.LOW,
    });
  }

  public playMonsterIdle(monsterId: string, templateId: string, x: number, z: number) {
    if (this.activeVoices >= 3) return;
    if (!this.canTrigger(`m_idle_${monsterId}`, 9000) || !this.canTrigger('m_idle_global', 2900)) return;
    const spatial = this.computeSpatial(x, z, 14);
    if (!spatial || spatial.gain < 0.12) return;
    const vocal = this.resolveMonsterVocal(templateId);
    this.playBuffer(vocal.key, {
      gain: 0.19 * vocal.gainScale * spatial.gain,
      pan: spatial.pan,
      pitchMin: vocal.pitchMin,
      pitchMax: vocal.pitchMax,
      priority: SoundPriority.LOW,
    });
  }

  public playMonsterAttack(templateId: string, x: number, z: number) {
    if (this.activeVoices >= 4) return;
    if (!this.canTrigger('m_attack_roar', 640)) return;
    const isBoss = this.isBossOrEliteMonster(templateId);
    const spatial = this.computeSpatial(x, z, isBoss ? 22 : 16);
    if (!spatial || spatial.gain < 0.1) return;
    const vocal = this.resolveMonsterVocal(templateId);
    this.playBuffer(vocal.key, {
      gain: (isBoss ? 0.32 : 0.24) * vocal.gainScale * spatial.gain,
      pan: spatial.pan,
      pitchMin: Math.max(0.58, vocal.pitchMin - (isBoss ? 0.12 : 0.06)),
      pitchMax: vocal.pitchMax + 0.04,
      priority: isBoss ? SoundPriority.HIGH : SoundPriority.NORMAL,
    });
  }

  public playMonsterHurt(templateId: string, x: number, z: number) {
    if (!this.canTrigger('m_hurt', 380)) return;
    const spatial = this.computeSpatial(x, z, 15);
    if (!spatial || spatial.gain < 0.12) return;
    const vocal = this.resolveMonsterVocal(templateId);
    this.playBuffer(vocal.key, {
      gain: 0.23 * vocal.gainScale * spatial.gain,
      pan: spatial.pan,
      pitchMin: vocal.pitchMin + 0.06,
      pitchMax: vocal.pitchMax + 0.2,
      priority: SoundPriority.LOW,
    });
  }

  public playMonsterDeath(templateId: string, x: number, z: number) {
    if (!this.canTrigger('m_death', 340)) return;
    const isBoss = this.isBossOrEliteMonster(templateId);
    const spatial = this.computeSpatial(x, z, isBoss ? 26 : 16);
    if (!spatial || spatial.gain < 0.1) return;
    const vocal = this.resolveMonsterVocal(templateId);

    // Primary species-pitched death cue
    this.playBuffer('monster_death', {
      gain: (isBoss ? 0.48 : 0.36) * spatial.gain,
      pan: spatial.pan,
      pitchMin: Math.max(0.56, vocal.pitchMin * (isBoss ? 0.78 : 0.94)),
      pitchMax: Math.max(0.68, vocal.pitchMax * (isBoss ? 0.88 : 1.04)),
      priority: isBoss ? SoundPriority.HIGH : SoundPriority.NORMAL,
    });

    // Layered deep roar & heavy collapse thud for bosses, elites, and heavy creatures
    if (isBoss) {
      this.playBuffer(vocal.key, {
        gain: 0.34 * spatial.gain,
        pan: spatial.pan,
        pitchMin: 0.54,
        pitchMax: 0.68,
        priority: SoundPriority.HIGH,
      });
      this.playBuffer('boss_stomp', {
        gain: 0.32 * spatial.gain,
        pan: spatial.pan,
        pitchMin: 0.65,
        pitchMax: 0.78,
        priority: SoundPriority.NORMAL,
      });
    } else if (templateId.toLowerCase().includes('skeleton') || templateId.toLowerCase().includes('golem')) {
      this.playBuffer('impact_flesh', {
        gain: 0.24 * spatial.gain,
        pan: spatial.pan,
        pitchMin: 1.25,
        pitchMax: 1.5,
        priority: SoundPriority.LOW,
      });
    }
  }

  // ==================== INTERACTIONS, ITEMS & UI (SOFT & MINIMAL) ====================

  public playLootDrop(x: number, z: number, isRare = false) {
    const spatial = this.computeSpatial(x, z, isRare ? 22 : 14);
    if (!spatial || spatial.gain < 0.12) return;
    if (!this.canTrigger(isRare ? 'loot_rare' : 'loot_drop', 320)) return;
    this.playBuffer(isRare ? 'loot_rare' : 'loot_drop', {
      gain: (isRare ? 0.42 : 0.28) * spatial.gain,
      pan: spatial.pan,
      priority: isRare ? SoundPriority.HIGH : SoundPriority.LOW,
    });
  }

  public playLootPickup() {
    if (!this.canTrigger('loot_pickup', 180)) return;
    this.playBuffer('loot_pickup', { gain: 0.34, priority: SoundPriority.NORMAL });
  }

  public playPickupPop() {
    if (!this.canTrigger('loot_pickup_pop', 140)) return;
    this.playBuffer('loot_pickup', {
      gain: 0.36,
      pitchMin: 1.02,
      pitchMax: 1.12,
      priority: SoundPriority.NORMAL,
    });
  }

  public playPotion() {
    if (!this.canTrigger('potion', 240)) return;
    this.playBuffer('potion_glass', { gain: 0.24, priority: SoundPriority.HIGH });
    this.playBuffer('potion_drink', { gain: 0.36, delaySec: 0.035, priority: SoundPriority.HIGH });
  }

  public playConsumeFood() {
    if (!this.canTrigger('food_eat', 240)) return;
    this.playBuffer('food_eat', { gain: 0.32, priority: SoundPriority.NORMAL });
  }

  public playEquip(slot?: EquipSlot | string) {
    if (!this.canTrigger('equip', 180)) return;
    const isMetal = slot === 'weapon' || slot === 'shield' || slot === 'armor' || slot === 'legs' || slot === 'head';
    this.playBuffer(isMetal ? 'equip_metal' : 'equip_leather', { gain: 0.3, priority: SoundPriority.NORMAL });
  }

  public playWeaponDraw() {
    if (!this.canTrigger('weapon_draw', 600)) return;
    this.playBuffer('weapon_draw', { gain: 0.2, priority: SoundPriority.LOW });
  }

  public playShopCoin() {
    if (!this.canTrigger('shop_coin', 160)) return;
    this.playBuffer('shop_coin', { gain: 0.3, priority: SoundPriority.NORMAL });
  }

  public playPaperRustle() {
    if (!this.canTrigger('paper_rustle', 200)) return;
    this.playBuffer('paper_rustle', { gain: 0.22, priority: SoundPriority.LOW });
  }

  public playConfirmThump() {
    if (!this.canTrigger('confirm_thump', 180)) return;
    this.playBuffer('confirm_thump', { gain: 0.3, priority: SoundPriority.NORMAL });
  }

  public playUiClick() {
    if (!this.canTrigger('ui_click', 75)) return;
    this.playBuffer('ui_click', { gain: 0.16, priority: SoundPriority.LOW });
  }

  public playError() {
    if (!this.canTrigger('ui_error', 200)) return;
    this.playBuffer('ui_error', { gain: 0.26, priority: SoundPriority.NORMAL });
  }

  public playChestOpen() {
    if (!this.canTrigger('chest_open', 400)) return;
    this.playBuffer('chest_open', { gain: 0.42, priority: SoundPriority.HIGH });
    this.playBuffer('loot_rare', { gain: 0.3, delaySec: 0.18, priority: SoundPriority.NORMAL });
  }

  public playDoorCreak() {
    if (!this.canTrigger('door_creak', 1400)) return;
    this.playBuffer('door_creak', { gain: 0.2, priority: SoundPriority.LOW });
  }

  public playNpcGreet() {
    if (!this.canTrigger('npc_greet', 450)) return;
    this.playBuffer('npc_greet', { gain: 0.22, priority: SoundPriority.NORMAL });
  }

  public playQuest(kind: 'accept' | 'step' | 'complete') {
    if (kind === 'complete' && this.canTrigger('quest_complete', 400)) {
      this.music.duck(0.65, 0.7);
      this.playBuffer('quest_complete', { gain: 0.48, priority: SoundPriority.CRITICAL });
    } else if (kind === 'accept' && this.canTrigger('quest_accept', 350)) {
      this.playBuffer('paper_rustle', { gain: 0.2, priority: SoundPriority.NORMAL });
      this.playBuffer('npc_greet', { gain: 0.22, delaySec: 0.05, priority: SoundPriority.NORMAL });
    } else if (kind === 'step' && this.canTrigger('quest_step', 350)) {
      this.playBuffer('loot_pickup', { gain: 0.24, priority: SoundPriority.LOW });
    }
  }

  public playCathedralBell(deep = false) {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    if (!this.canTrigger('cathedral_bell', 2400)) return;
    const now = this.ctx.currentTime;
    const baseFreq = deep ? 110 : 146.83;
    const partials = [
      { ratio: 1.0, gain: 0.22, dur: deep ? 3.8 : 2.9 },
      { ratio: 2.0, gain: 0.1, dur: deep ? 2.6 : 2.0 },
      { ratio: 2.756, gain: 0.06, dur: 1.9 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * p.ratio, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(p.gain, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + p.dur + 0.05);
    }
  }

  public getDebugState() {
    return {
      unlocked: this.unlocked,
      ctxState: this.ctx?.state ?? 'uninitialized',
      activeVoices: this.activeVoices,
      maxVoices: this.maxVoices,
      musicEnabled: this.music.isEnabled(),
      theme: this.currentThemeDebug,
      zone: this.currentZone,
      inCave: this.inCave,
      inRuins: this.inRuins,
      inCombat: this.inCombat,
      inBossCombat: this.inBossCombat,
      settings: this.getSettings(),
      ambienceLoopCount: this.ambienceLoops.size,
    };
  }
}

export const soundEngine = new SoundEngine();

if (typeof window !== 'undefined') {
  (window as unknown as { __eternalSoundEngine?: SoundEngine }).__eternalSoundEngine = soundEngine;
}
