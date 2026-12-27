import type { ItemRarity, SkullTier, VocationId } from '../shared/gameData';

export type NameplateMode = 'always' | 'hover' | 'off';

export interface NameplateSettings {
  mode: NameplateMode;
  largeMobile: boolean;
}

export const NAMEPLATE_STORAGE_KEY = 'er_nameplate_settings_v1';

export function detectDefaultLargeMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return isCoarse || window.innerWidth <= 768;
}

export function sanitizeNameplateSettings(raw: unknown): NameplateSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mode: NameplateMode =
    obj.mode === 'always' || obj.mode === 'hover' || obj.mode === 'off' ? obj.mode : 'always';
  const largeMobile =
    typeof obj.largeMobile === 'boolean' ? obj.largeMobile : detectDefaultLargeMobile();
  return { mode, largeMobile };
}

export function readNameplateSettings(): NameplateSettings {
  if (typeof window === 'undefined') {
    return { mode: 'always', largeMobile: false };
  }
  try {
    const raw = window.localStorage.getItem(NAMEPLATE_STORAGE_KEY);
    if (!raw) {
      return { mode: 'always', largeMobile: detectDefaultLargeMobile() };
    }
    return sanitizeNameplateSettings(JSON.parse(raw));
  } catch {
    return { mode: 'always', largeMobile: detectDefaultLargeMobile() };
  }
}

export function writeNameplateSettings(settings: NameplateSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NAMEPLATE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export type NameplateEntityKind = 'self' | 'player' | 'monster' | 'boss' | 'npc' | 'loot';

export interface NameplateItem {
  id: string;
  kind: NameplateEntityKind;
  name: string;
  vocation?: VocationId;
  guildTag?: string;
  sub?: string; // role label for NPCs or compact level label for monsters/players
  level?: number;
  rarity?: ItemRarity;
  hpRatio: number; // 0..1
  displayHpRatio: number; // smoothed trailing drain ratio 0..1
  hitFlash: number; // 0..1 subtle bright flash when taking damage
  isElite?: boolean;
  isTarget: boolean;
  isHovered: boolean;
  isPartyMember?: boolean;
  skull?: SkullTier;
  respawnProtected?: boolean;
  disconnected?: boolean;
  screenX: number;
  screenY: number;
  camDist: number;
  // Computed by layout solver:
  priority: number;
  scale: number;
  drawX: number;
  drawY: number;
  barW: number;
  barH: number;
  fontSize: number;
  alpha: number;
  showName: boolean;
  showLevel: boolean;
  showBar: boolean;
}

export interface OverlayFloaterDraw {
  text: string;
  color: string;
  variant: 'normal' | 'crit' | 'miss' | 'blocked' | 'heal' | 'info';
  screenX: number;
  screenY: number;
  age: number;
  duration: number;
  scale: number;
  sizeScale?: number;
  critBurst?: boolean;
}

export interface OverlaySpeechDraw {
  text: string;
  isSpellWords?: boolean;
  screenX: number;
  screenY: number;
  alpha: number;
}

export interface OverlayQuestDraw {
  distMeters: number;
  nearTarget: boolean;
  arrowLabelPos: { screenX: number; screenY: number } | null;
  edgeArrow: {
    screenX: number;
    screenY: number;
    angleDeg: number;
    distMeters: number;
  } | null;
}

export interface HealthBarPalette {
  top: string;
  bottom: string;
  glow: string;
  isLow: boolean;
}

const HP_PALETTE_GREEN: HealthBarPalette = {
  top: '#4ade80',
  bottom: '#15803d',
  glow: 'rgba(34, 197, 94, 0.0)',
  isLow: false,
};

const HP_PALETTE_YELLOW: HealthBarPalette = {
  top: '#fde047',
  bottom: '#ca8a04',
  glow: 'rgba(234, 179, 8, 0.0)',
  isLow: false,
};

const HP_PALETTE_ORANGE: HealthBarPalette = {
  top: '#fb923c',
  bottom: '#c2410c',
  glow: 'rgba(249, 115, 22, 0.45)',
  isLow: true,
};

const HP_PALETTE_RED: HealthBarPalette = {
  top: '#f87171',
  bottom: '#b91c1c',
  glow: 'rgba(239, 68, 68, 0.75)',
  isLow: true,
};

const HP_PALETTE_NPC: HealthBarPalette = {
  top: '#67e8f9',
  bottom: '#0e7490',
  glow: 'rgba(34, 211, 238, 0.0)',
  isLow: false,
};

/**
 * Returns Tibia-inspired health bar colors:
 * green (healthy) -> yellow -> orange -> red (critical low HP with subtle glow).
 */
export function resolveHealthBarPalette(ratio: number, isNpc = false): HealthBarPalette {
  if (isNpc) return HP_PALETTE_NPC;
  if (ratio > 0.6) return HP_PALETTE_GREEN;
  if (ratio > 0.35) return HP_PALETTE_YELLOW;
  if (ratio > 0.15) return HP_PALETTE_ORANGE;
  return HP_PALETTE_RED;
}

/**
 * Returns distinct crisp nameplate text colors:
 * - Players: white
 * - Self: distinct luminous mint-ivory
 * - NPCs: cyan
 * - Monsters: light red (standard) or warm orange (elite/high-tier)
 * - Bosses: royal gold
 */
export function resolveEntityNameColor(
  kind: NameplateEntityKind,
  opts?: { isElite?: boolean; skull?: SkullTier; isTarget?: boolean; rarity?: ItemRarity }
): string {
  if (kind === 'loot') {
    if (opts?.rarity === 'legendary') return '#fbbf24';
    if (opts?.rarity === 'epic') return '#c084fc';
    if (opts?.rarity === 'rare') return '#38bdf8';
    if (opts?.rarity === 'uncommon') return '#4ade80';
    return '#f8fafc';
  }
  if (kind === 'npc') return '#22d3ee';
  if (kind === 'boss') return '#fbbf24';
  if (kind === 'self') return '#d1fae5';
  if (kind === 'player') {
    if (opts?.skull === 'black') return '#e9d5ff';
    if (opts?.skull === 'red') return '#fecaca';
    return '#f8fafc';
  }
  // Monsters
  if (opts?.isElite) return '#fb923c';
  return '#fca5a5';
}

export function computeLabelScale(
  camDist: number,
  refDist: number,
  largeMobile: boolean
): number {
  const safeRef = Math.max(8, refDist);
  const safeDist = Math.max(6, camDist);
  // Subtle inverse distance scale clamped so labels remain sharp and never giant/microscopic
  const raw = safeRef / safeDist;
  const distFactor = Math.max(0.78, Math.min(1.16, 0.62 + raw * 0.42));
  return largeMobile ? distFactor * 1.24 : distFactor;
}

export function computeLabelPriority(item: NameplateItem): number {
  if (item.isTarget) return 100;
  if (item.isHovered) return 92;
  if (item.kind === 'self') return 86;
  if (item.kind === 'boss') return 78;
  if (item.isPartyMember) return 68;
  if (item.kind === 'player') return 62;
  if (item.kind === 'monster' && item.hpRatio < 0.999) return 48;
  if (item.kind === 'npc') return 42;
  if (item.kind === 'loot') return 34;
  if (item.isElite) return 32;
  return 20;
}

export function shouldIncludeNameplate(
  mode: NameplateMode,
  item: {
    kind: NameplateEntityKind;
    isTarget: boolean;
    isHovered: boolean;
    hpRatio: number;
  }
): boolean {
  if (mode === 'off') return false;
  if (mode === 'always') return true;
  // 'hover': show hovered, targeted, self, damaged entities, or bosses
  return (
    item.isTarget ||
    item.isHovered ||
    item.kind === 'self' ||
    item.kind === 'boss' ||
    (item.kind === 'monster' && item.hpRatio < 0.999) ||
    (item.kind === 'player' && item.hpRatio < 0.999)
  );
}

interface DrainEntry {
  displayRatio: number;
  lastHp: number;
  hitFlash: number;
  lastSeenMs: number;
}

/**
 * Lightweight per-entity smooth health bar drain & hit-flash tracker.
 * Uses frame-rate-independent exponential damping with automatic stale pruning.
 */
export class HpDrainTracker {
  private entries = new Map<string, DrainEntry>();
  private lastPruneMs = 0;

  public update(id: string, hpRatio: number, dt: number, nowMs: number): {
    displayRatio: number;
    hitFlash: number;
  } {
    const clamped = hpRatio < 0 ? 0 : hpRatio > 1 ? 1 : hpRatio;
    let entry = this.entries.get(id);
    if (!entry) {
      entry = {
        displayRatio: clamped,
        lastHp: clamped,
        hitFlash: 0,
        lastSeenMs: nowMs,
      };
      this.entries.set(id, entry);
      return { displayRatio: clamped, hitFlash: 0 };
    }

    entry.lastSeenMs = nowMs;
    if (clamped < entry.lastHp - 0.002) {
      entry.hitFlash = 1.0;
    } else if (clamped > entry.lastHp + 0.05) {
      // Healed or respawned: snap trail forward smoothly
      entry.displayRatio = Math.max(entry.displayRatio, clamped);
    }
    entry.lastHp = clamped;

    // Smooth drain animation for trailing ghost bar
    if (entry.displayRatio > clamped) {
      const k = 3.8;
      entry.displayRatio += (clamped - entry.displayRatio) * (1 - Math.exp(-k * dt));
      if (entry.displayRatio - clamped < 0.004) entry.displayRatio = clamped;
    } else if (entry.displayRatio < clamped) {
      const k = 12.0;
      entry.displayRatio += (clamped - entry.displayRatio) * (1 - Math.exp(-k * dt));
      if (clamped - entry.displayRatio < 0.004) entry.displayRatio = clamped;
    }

    if (entry.hitFlash > 0) {
      entry.hitFlash = Math.max(0, entry.hitFlash - dt * 3.8);
    }

    return { displayRatio: entry.displayRatio, hitFlash: entry.hitFlash };
  }

  public prune(nowMs: number) {
    if (nowMs - this.lastPruneMs < 4000) return;
    this.lastPruneMs = nowMs;
    for (const [id, e] of this.entries) {
      if (nowMs - e.lastSeenMs > 8000) {
        this.entries.delete(id);
      }
    }
  }

  public clear() {
    this.entries.clear();
  }
}

interface PlacedBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const _placedBoxes: PlacedBox[] = [];

function boxesOverlap(a: PlacedBox, bx0: number, by0: number, bx1: number, by1: number): boolean {
  return !(a.x1 < bx0 || a.x0 > bx1 || a.y1 < by0 || a.y0 > by1);
}

/**
 * Priority-sorted screen-space overlap avoidance.
 * Stacks colliding labels upward up to 2 compact steps; deeply crowded background
 * monsters gracefully fade their names while keeping thin HP bars legible.
 */
export function solveNameplateLayout(
  items: NameplateItem[],
  viewW: number,
  viewH: number,
  refDist: number,
  largeMobile: boolean
): void {
  const count = items.length;
  if (count === 0) return;

  for (let i = 0; i < count; i++) {
    const it = items[i];
    const scale = computeLabelScale(it.camDist, refDist, largeMobile);
    it.scale = scale;
    it.priority = computeLabelPriority(it);

    const isBoss = it.kind === 'boss';
    const isLoot = it.kind === 'loot';
    const isTarget = it.isTarget;
    const baseBarW = isLoot ? 0 : isBoss ? 66 : it.kind === 'self' || it.kind === 'player' ? 50 : it.kind === 'npc' ? 42 : 44;
    const baseBarH = isLoot ? 0 : isBoss ? 6.5 : it.kind === 'npc' ? 3.5 : 5;
    it.barW = isLoot ? 0 : Math.round(baseBarW * scale * (isTarget ? 1.12 : 1));
    it.barH = isLoot ? 0 : Math.max(3, Math.round(baseBarH * scale * (isTarget ? 1.18 : 1)));
    it.fontSize = Math.max(9.5, Math.min(16, (isBoss ? 12.5 : it.kind === 'self' ? 11.5 : 10.6) * scale));
    it.drawX = it.screenX;
    it.drawY = it.screenY;
    it.alpha = 1.0;
    it.showName = true;
    it.showBar = !isLoot;
    const isPlayerIdentity = it.kind === 'self' || it.kind === 'player';
    it.showLevel =
      !isLoot &&
      (it.kind === 'boss' ||
        it.kind === 'self' ||
        it.isTarget ||
        it.isHovered ||
        (isPlayerIdentity && it.isPartyMember) ||
        (isPlayerIdentity &&
          scale >= (largeMobile ? 0.94 : 0.8) &&
          count <= (viewW <= 640 ? 28 : 48)) ||
        (it.kind === 'monster' &&
          scale >= (largeMobile ? 1.0 : 0.88) &&
          count <= (viewW <= 640 ? 18 : 34)));
  }

  // Sort DESCENDING by priority, then CLOSER camera distance first for layout placement
  items.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.camDist - b.camDist;
  });

  const placedCountStart = _placedBoxes.length;
  _placedBoxes.length = 0;
  void placedCountStart;

  const isCompactCrowd = count >= (viewW <= 640 ? 22 : 42);
  const stackStep = Math.round((largeMobile ? 21 : 18));
  const maxStacks = isCompactCrowd ? 2 : 3;

  for (let i = 0; i < count; i++) {
    const it = items[i];
    const isPlayerPill = it.kind === 'self' || it.kind === 'player';
    // Fast width estimate (avoids expensive Canvas measureText during overlap sweep!)
    const extraChars =
      (it.guildTag ? it.guildTag.length + 3 : 0) +
      (it.showLevel && it.level ? (isPlayerPill ? 7 : 5) : 0);
    const iconPad =
      (isPlayerPill && it.vocation ? it.fontSize * 1.15 : 0) +
      (it.kind === 'boss' || it.isPartyMember || (it.skull && it.skull !== 'none') ? 14 : 4) +
      (isPlayerPill ? 14 : 0);
    const estTextW = Math.max(it.barW + 8, (it.name.length + extraChars) * it.fontSize * 0.56 + iconPad);
    const halfW = estTextW * 0.5 + 3;
    const totalH = it.fontSize + it.barH + (isPlayerPill ? 11 : 6);

    // Off-screen quick clamp/skip
    if (
      it.screenX + halfW < -24 ||
      it.screenX - halfW > viewW + 24 ||
      it.screenY + 12 < -24 ||
      it.screenY - totalH > viewH + 24
    ) {
      it.alpha = 0;
      it.showName = false;
      it.showBar = false;
      continue;
    }

    const baseX0 = it.screenX - halfW;
    const baseX1 = it.screenX + halfW;
    const baseY1 = it.screenY;
    const baseY0 = baseY1 - totalH;

    let overlaps = false;
    for (let j = 0; j < _placedBoxes.length; j++) {
      if (boxesOverlap(_placedBoxes[j], baseX0, baseY0, baseX1, baseY1)) {
        overlaps = true;
        break;
      }
    }

    if (!overlaps) {
      _placedBoxes.push({ x0: baseX0, y0: baseY0, x1: baseX1, y1: baseY1 });
      continue;
    }

    // Priority entities (target/hover/self/boss/party/players) try stacking upward cleanly
    if (it.priority >= 40 || !isCompactCrowd) {
      let placed = false;
      for (let s = 1; s <= maxStacks; s++) {
        const yShift = s * stackStep;
        const sy0 = baseY0 - yShift;
        const sy1 = baseY1 - yShift;
        if (sy0 < 8) break;
        let hits = false;
        for (let j = 0; j < _placedBoxes.length; j++) {
          if (boxesOverlap(_placedBoxes[j], baseX0, sy0, baseX1, sy1)) {
            hits = true;
            break;
          }
        }
        if (!hits) {
          it.drawY = it.screenY - yShift;
          it.alpha = s === 1 ? 0.96 : 0.88;
          if (s >= 2 && it.priority < 60) it.showLevel = false;
          _placedBoxes.push({ x0: baseX0, y0: sy0, x1: baseX1, y1: sy1 });
          placed = true;
          break;
        }
      }
      if (placed) continue;
    }

    // Still colliding inside a dense crowd: fade gracefully and collapse text on low-priority monsters
    if (it.priority >= 78) {
      // Never hide target, hover, self, or boss
      it.alpha = 0.96;
    } else if (it.priority >= 48) {
      // Other players, party, damaged monsters: stay visible slightly faded, compact
      it.showLevel = false;
      it.alpha = 0.72;
    } else if (it.priority >= 40) {
      // NPCs in a crowd: keep cyan name lightly visible
      it.alpha = 0.65;
    } else {
      // Crowded healthy monster: hide overlapping text, show thin clean bar at soft alpha
      it.showName = false;
      it.showLevel = false;
      it.alpha = isCompactCrowd ? 0.42 : 0.6;
    }
  }

  // Draw order: LOWEST priority first so target/hover/self/boss ALWAYS render crisply on top
  items.reverse();
}

const _fontCache = new Map<number, string>();
const _boldFontCache = new Map<number, string>();
const _tagFontCache = new Map<number, string>();

function getNameFont(px: number, bold: boolean): string {
  const key = Math.round(px * 2);
  const map = bold ? _boldFontCache : _fontCache;
  let cached = map.get(key);
  if (!cached) {
    cached = `${bold ? 700 : 600} ${(key / 2).toFixed(1)}px Inter, ui-sans-serif, system-ui, sans-serif`;
    map.set(key, cached);
  }
  return cached;
}

function getTagFont(px: number): string {
  const key = Math.round(px * 2);
  let cached = _tagFontCache.get(key);
  if (!cached) {
    cached = `600 ${(key / 2).toFixed(1)}px Inter, ui-sans-serif, system-ui, sans-serif`;
    _tagFontCache.set(key, cached);
  }
  return cached;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawSkullIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, skull: SkullTier) {
  const r = size * 0.44;
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#090b10';
  ctx.fillStyle = skull === 'red' ? '#ef4444' : skull === 'black' ? '#1e1b4b' : '#f8fafc';
  // Cranium
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.14, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (skull === 'black') {
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Jaw
  ctx.fillRect(cx - r * 0.45, cy + r * 0.52, r * 0.9, r * 0.45);
  // Eye sockets
  ctx.fillStyle = skull === 'black' ? '#c084fc' : '#090b10';
  ctx.beginPath();
  ctx.arc(cx - r * 0.34, cy - r * 0.12, r * 0.22, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.34, cy - r * 0.12, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCrownIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const hw = size * 0.52;
  const hh = size * 0.38;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy + hh);
  ctx.lineTo(cx - hw * 1.05, cy - hh * 0.6);
  ctx.lineTo(cx - hw * 0.35, cy + hh * 0.08);
  ctx.lineTo(cx, cy - hh);
  ctx.lineTo(cx + hw * 0.35, cy + hh * 0.08);
  ctx.lineTo(cx + hw * 1.05, cy - hh * 0.6);
  ctx.lineTo(cx + hw, cy + hh);
  ctx.closePath();
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = '#1f1300';
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function drawPartyBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const r = size * 0.46;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.85, cy - r * 0.35);
  ctx.lineTo(cx + r * 0.65, cy + r * 0.55);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.65, cy + r * 0.55);
  ctx.lineTo(cx - r * 0.85, cy - r * 0.35);
  ctx.closePath();
  ctx.fillStyle = '#14b8a6';
  ctx.strokeStyle = '#042f2e';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fill();
  // Inner crisp highlight dot
  ctx.fillStyle = '#ccfbf1';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.05, r * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShieldBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const r = size * 0.44;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.82, cy - r * 0.42);
  ctx.lineTo(cx + r * 0.6, cy + r * 0.46);
  ctx.lineTo(cx, cy + r * 0.96);
  ctx.lineTo(cx - r * 0.6, cy + r * 0.46);
  ctx.lineTo(cx - r * 0.82, cy - r * 0.42);
  ctx.closePath();
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#082f49';
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function drawSelfDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const r = size * 0.34;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fillStyle = '#34d399';
  ctx.strokeStyle = '#022c22';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws crisp vector vocation class icon for player overhead pills:
 * - knight: steel/blue shield
 * - paladin: gold/green bow
 * - druid: emerald green leaf
 * - sorcerer: purple arcane flame
 */
export function drawVocationBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  vocation: VocationId
): void {
  const r = size * 0.46;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (vocation === 'knight') {
    // Steel & sky-blue kite shield
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.86, cy - r * 0.48);
    ctx.lineTo(cx + r * 0.7, cy + r * 0.38);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.7, cy + r * 0.38);
    ctx.lineTo(cx - r * 0.86, cy - r * 0.48);
    ctx.closePath();
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fill();
    // Bright steel inner facet
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.72);
    ctx.lineTo(cx + r * 0.56, cy - r * 0.34);
    ctx.lineTo(cx, cy + r * 0.68);
    ctx.lineTo(cx - r * 0.56, cy - r * 0.34);
    ctx.closePath();
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();
  } else if (vocation === 'paladin') {
    // Gold curved bow + emerald arrow
    ctx.strokeStyle = '#14260c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx - r * 0.1, cy, r * 0.84, -Math.PI * 0.46, Math.PI * 0.46, false);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx - r * 0.1, cy, r * 0.84, -Math.PI * 0.46, Math.PI * 0.46, false);
    ctx.stroke();
    // Bowstring
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.02, cy - r * 0.82);
    ctx.lineTo(cx - r * 0.02, cy + r * 0.82);
    ctx.stroke();
    // Emerald arrow shaft & broadhead
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.75, cy);
    ctx.lineTo(cx + r * 0.88, cy);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(cx + r * 1.0, cy);
    ctx.lineTo(cx + r * 0.45, cy - r * 0.34);
    ctx.lineTo(cx + r * 0.45, cy + r * 0.34);
    ctx.closePath();
    ctx.fill();
  } else if (vocation === 'druid') {
    // Emerald green nature leaf
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.76, cy - r * 0.76);
    ctx.quadraticCurveTo(cx + r * 0.9, cy + r * 0.55, cx - r * 0.72, cy + r * 0.74);
    ctx.quadraticCurveTo(cx - r * 0.58, cy - r * 0.86, cx + r * 0.76, cy - r * 0.76);
    ctx.closePath();
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    // Bright leaf vein
    ctx.strokeStyle = '#dcfce7';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.74, cy + r * 0.76);
    ctx.quadraticCurveTo(cx - r * 0.05, cy - r * 0.02, cx + r * 0.52, cy - r * 0.52);
    ctx.stroke();
  } else {
    // Sorcerer purple arcane flame
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.02);
    ctx.bezierCurveTo(cx + r * 0.48, cy - r * 0.45, cx + r * 0.92, cy + r * 0.1, cx + r * 0.55, cy + r * 0.68);
    ctx.quadraticCurveTo(cx, cy + r * 1.06, cx - r * 0.55, cy + r * 0.68);
    ctx.bezierCurveTo(cx - r * 0.92, cy + r * 0.1, cx - r * 0.42, cy - r * 0.35, cx, cy - r * 1.02);
    ctx.closePath();
    ctx.fillStyle = '#a855f7';
    ctx.strokeStyle = '#2e1065';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fill();
    // Bright inner arcane core
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.35);
    ctx.quadraticCurveTo(cx + r * 0.38, cy + r * 0.25, cx, cy + r * 0.68);
    ctx.quadraticCurveTo(cx - r * 0.38, cy + r * 0.25, cx, cy - r * 0.35);
    ctx.closePath();
    ctx.fillStyle = '#f5d0fe';
    ctx.fill();
  }
  ctx.restore();
}

export interface ResolvedFloaterPos {
  x: number;
  y: number;
}

/**
 * Pure vertical stacking & nameplate-clearance solver for floating combat text.
 * Nudges overlapping damage/heal/CRIT numbers upward so they never sit across
 * player/monster names or stack unreadably on top of one another.
 */
export function resolveFloaterStacks(
  floaters: OverlayFloaterDraw[],
  items: NameplateItem[],
  topMargin = 54
): ResolvedFloaterPos[] {
  const count = floaters.length;
  const out: ResolvedFloaterPos[] = new Array(count);
  if (count === 0) return out;

  // Precompute visible nameplate clearance boxes once (zero per-floater string allocs)
  const plateBoxes: Array<{ minX: number; maxX: number; topY: number; botY: number }> = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.alpha <= 0.02 || (!it.showName && !it.showBar)) continue;
    const estNameW = it.showName
      ? Math.max(it.barW, it.name.length * it.fontSize * 0.62 + (it.showLevel ? 26 : 6))
      : it.barW;
    const halfW = Math.max(24, estNameW * 0.5) + 4;
    const botY = it.drawY + 2;
    const topY = it.drawY - (it.showBar ? it.barH : 0) - (it.showName ? it.fontSize + 9 : 4);
    plateBoxes.push({
      minX: it.drawX - halfW,
      maxX: it.drawX + halfW,
      topY,
      botY,
    });
  }

  // Build sortable entries; newest floaters claim the slot closest above the nameplate
  const order: Array<{ idx: number; x: number; y: number; halfW: number; h: number; age: number }> = [];
  for (let i = 0; i < count; i++) {
    const fl = floaters[i];
    const isCrit = fl.variant === 'crit';
    const isMiss = fl.variant === 'miss' || fl.variant === 'blocked';
    const sizeScale = fl.sizeScale ?? 1;
    const basePx = isCrit ? 19.5 : isMiss ? 11.5 : fl.variant === 'info' ? 14.5 : 15;
    const px = basePx * fl.scale * sizeScale;
    const charLen = (isCrit ? 5 : 0) + fl.text.length;
    const halfW = Math.max(14, charLen * px * 0.34) + 3;
    const h = Math.max(13, px * 1.15);
    let y = fl.screenY;

    // Step 1: lift above any overlapping visible nameplate
    const x = fl.screenX;
    for (let p = 0; p < plateBoxes.length; p++) {
      const box = plateBoxes[p];
      if (x + halfW <= box.minX || x - halfW >= box.maxX) continue;
      // If the floater vertical band intersects the nameplate band, lift just above it
      const flTop = y - h * 0.5;
      const flBot = y + h * 0.5;
      if (flBot > box.topY && flTop < box.botY) {
        const lifted = box.topY - h * 0.5 - 4;
        if (lifted < y) y = lifted;
      }
    }

    order.push({ idx: i, x, y, halfW, h, age: fl.age });
  }

  // Step 2: older floaters rise higher; newest stays anchored closest above head
  order.sort((a, b) => a.age - b.age);

  const placed: Array<{ x: number; y: number; halfW: number; h: number }> = [];
  for (let i = 0; i < order.length; i++) {
    const cur = order[i];
    let y = cur.y;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let j = 0; j < placed.length; j++) {
        const prev = placed[j];
        if (cur.x + cur.halfW <= prev.x - prev.halfW || cur.x - cur.halfW >= prev.x + prev.halfW) continue;
        const minGap = (cur.h + prev.h) * 0.5 + 3;
        const dy = Math.abs(y - prev.y);
        if (dy < minGap) {
          y = prev.y - minGap;
          moved = true;
        }
      }
      if (!moved) break;
    }
    if (y < topMargin) y = topMargin;
    placed.push({ x: cur.x, y, halfW: cur.halfW, h: cur.h });
    out[cur.idx] = { x: cur.x, y };
  }

  return out;
}

/**
 * Draws all projected nameplates, health bars, speech bubbles, floating damage/heal numbers,
 * and quest guide arrow on ONE shared HiDPI Canvas2D surface for smooth 30-60+ FPS with 100+ entities.
 */
export function drawNameplateOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  dpr: number,
  items: NameplateItem[],
  floaters: OverlayFloaterDraw[],
  speechBubbles: OverlaySpeechDraw[],
  questGuide: OverlayQuestDraw | null,
  elapsedSec: number
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewW, viewH);

  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const lowPulse = 0.55 + 0.45 * Math.sin(elapsedSec * 7.5);

  // 1. Nameplates & Health Bars
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.alpha <= 0.02 || (!it.showBar && !it.showName)) continue;

    const x = Math.round(it.drawX * 2) / 2;
    const barBottomY = Math.round(it.drawY * 2) / 2;
    const barW = it.barW;
    const barH = it.barH;
    const barX = x - barW * 0.5;
    const barY = barBottomY - barH;
    const isNpc = it.kind === 'npc';
    const isBoss = it.kind === 'boss';
    const palette = resolveHealthBarPalette(it.hpRatio, isNpc);

    ctx.globalAlpha = it.alpha;

    // Health bar
    if (it.showBar) {
      // Subtle outer glow when low HP or targeted
      if (it.isTarget) {
        ctx.save();
        ctx.strokeStyle = isBoss ? 'rgba(251, 191, 36, 0.9)' : 'rgba(248, 113, 113, 0.92)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, barX - 2, barY - 2, barW + 4, barH + 4, 3);
        ctx.stroke();
        ctx.restore();
      } else if (palette.isLow && !isNpc && it.alpha > 0.35) {
        ctx.save();
        ctx.shadowColor = palette.glow;
        ctx.shadowBlur = 4 + lowPulse * 4;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.01)';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.restore();
      }

      // Dark outer border
      ctx.fillStyle = 'rgba(5, 7, 11, 0.94)';
      drawRoundedRect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 2.5);
      ctx.fill();

      // Inner dark track
      ctx.fillStyle = 'rgba(15, 19, 28, 0.92)';
      ctx.fillRect(barX, barY, barW, barH);

      // Trailing drain animation bar (warm amber-white)
      const drainW = Math.max(0, Math.min(barW, barW * it.displayHpRatio));
      const fillW = Math.max(0, Math.min(barW, barW * it.hpRatio));
      if (drainW > fillW + 0.5) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.82)';
        ctx.fillRect(barX + fillW, barY, drainW - fillW, barH);
      }

      // Live HP fill with subtle top-lit sheen
      if (fillW > 0.3) {
        ctx.fillStyle = it.hitFlash > 0.35 ? '#fef2f2' : palette.bottom;
        ctx.fillRect(barX, barY, fillW, barH);
        if (barH >= 4 && it.hitFlash <= 0.35) {
          ctx.fillStyle = palette.top;
          ctx.fillRect(barX, barY, fillW, Math.max(1.5, barH * 0.56));
        }
      }

      // Subtle glossy top edge highlight for self & bosses
      if ((isBoss || it.kind === 'self' || it.isTarget) && barH >= 4) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(barX, barY, barW, 1);
      }

      // Crisp border outline for self player so you pop in crowds
      if (it.kind === 'self' && !it.isTarget) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
        ctx.lineWidth = 1;
        drawRoundedRect(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 2.5);
        ctx.stroke();
      }
    }

    // Name + icons line (+ Tibia-style dark translucent brass-bordered pill for ALL players)
    if (it.showName) {
      const isPlayerPill = it.kind === 'self' || it.kind === 'player';
      const nameY = (it.showBar ? barY - (isPlayerPill ? 6.5 : 3) : barBottomY - 2) - it.fontSize * 0.5;
      const isBold = isBoss || isPlayerPill || it.isTarget || (it.kind === 'loot' && it.isHovered);
      const nameColor = resolveEntityNameColor(it.kind, {
        isElite: it.isElite,
        skull: it.skull,
        isTarget: it.isTarget,
        rarity: it.rarity,
      });

      const iconSize = Math.max(9.5, it.fontSize * 0.96);
      const showCrown = isBoss;
      const showVocation = Boolean(isPlayerPill && it.vocation);
      const showSelfMark = it.kind === 'self' && !showVocation;
      const showSkull = Boolean(it.skull && it.skull !== 'none');
      const showParty = Boolean(it.isPartyMember && it.kind !== 'self');
      const showShield = Boolean(it.respawnProtected);
      const tagStr = it.guildTag ? `[${it.guildTag}] ` : '';
      const levelStr =
        it.showLevel && it.level && (it.kind === 'monster' || it.kind === 'boss' || isPlayerPill)
          ? isPlayerPill
            ? ` Lv. ${it.level}`
            : ` Lv${it.level}`
          : '';
      const showDc = Boolean(it.disconnected);

      // Measure components accurately for crisp centering
      ctx.font = getNameFont(it.fontSize, isBold);
      const nameW = ctx.measureText(it.name).width;

      let tagW = 0;
      if (tagStr) {
        ctx.font = getTagFont(Math.max(8.5, it.fontSize * 0.86));
        tagW = ctx.measureText(tagStr).width;
      }

      let levelW = 0;
      if (levelStr) {
        ctx.font = getTagFont(Math.max(8.5, it.fontSize * (isPlayerPill ? 0.84 : 0.82)));
        levelW = ctx.measureText(levelStr).width;
      }

      const gap = 3;
      const leftIconsW =
        (showCrown ? iconSize + gap : 0) +
        (showVocation ? iconSize * 1.05 + gap : 0) +
        (showSelfMark ? iconSize * 0.85 + gap : 0) +
        (showSkull ? iconSize + gap : 0) +
        (showParty ? iconSize * 0.9 + gap : 0) +
        (showShield ? iconSize * 0.88 + gap : 0);
      const rightIconsW = showDc ? 18 : 0;
      const totalW = leftIconsW + tagW + nameW + levelW + rightIconsW;

      // Dark translucent brass/gold-bordered identity pill for all players (readable on snow, sand & caves)
      if (isPlayerPill) {
        const padX = Math.max(5.5, it.fontSize * 0.48);
        const pillW = Math.max(barW + 8, totalW + padX * 2);
        const pillH = Math.max(15, it.fontSize + 6.5);
        const pillX = x - pillW * 0.5;
        const pillY = nameY - pillH * 0.5;

        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, Math.min(7, pillH * 0.42));
        ctx.fillStyle = it.isTarget
          ? 'rgba(38, 12, 16, 0.86)'
          : it.kind === 'self'
          ? 'rgba(9, 18, 22, 0.84)'
          : 'rgba(8, 12, 20, 0.82)';
        ctx.fill();

        // Crisp brass/gold border (tinted on self/party/pvp target)
        ctx.lineWidth = it.isTarget || it.kind === 'self' ? 1.35 : 1.1;
        ctx.strokeStyle = it.isTarget
          ? 'rgba(248, 113, 113, 0.92)'
          : it.skull === 'red' || it.skull === 'black'
          ? 'rgba(239, 68, 68, 0.86)'
          : it.isPartyMember
          ? 'rgba(45, 212, 191, 0.82)'
          : it.kind === 'self'
          ? 'rgba(226, 193, 112, 0.92)'
          : 'rgba(202, 164, 88, 0.78)';
        ctx.stroke();
      }

      let curX = x - totalW * 0.5;
      ctx.textAlign = 'left';

      if (showCrown) {
        drawCrownIcon(ctx, curX + iconSize * 0.5, nameY, iconSize);
        curX += iconSize + gap;
      }
      if (showVocation && it.vocation) {
        drawVocationBadge(ctx, curX + iconSize * 0.52, nameY, iconSize, it.vocation);
        curX += iconSize * 1.05 + gap;
      }
      if (showSelfMark) {
        drawSelfDiamond(ctx, curX + iconSize * 0.4, nameY, iconSize);
        curX += iconSize * 0.85 + gap;
      }
      if (showSkull && it.skull) {
        drawSkullIcon(ctx, curX + iconSize * 0.5, nameY, iconSize, it.skull);
        curX += iconSize + gap;
      }
      if (showParty) {
        drawPartyBadge(ctx, curX + iconSize * 0.45, nameY, iconSize);
        curX += iconSize * 0.9 + gap;
      }
      if (showShield) {
        drawShieldBadge(ctx, curX + iconSize * 0.44, nameY, iconSize);
        curX += iconSize * 0.88 + gap;
      }

      // Guild tag
      if (tagStr) {
        ctx.font = getTagFont(Math.max(8.5, it.fontSize * 0.86));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.96)';
        ctx.lineWidth = 2.8;
        ctx.strokeText(tagStr, curX, nameY);
        ctx.fillStyle = '#e2c98d';
        ctx.fillText(tagStr, curX, nameY);
        curX += tagW;
      }

      // Main Name with crisp dark outline for readability on any terrain
      ctx.font = getNameFont(it.fontSize, isBold);
      ctx.strokeStyle = isBoss
        ? 'rgba(28, 16, 0, 0.95)'
        : it.isTarget
        ? 'rgba(0, 0, 0, 0.98)'
        : 'rgba(0, 0, 0, 0.95)';
      ctx.lineWidth = isBoss || it.isTarget || it.kind === 'self' ? 3.2 : 2.8;
      ctx.strokeText(it.name, curX, nameY);
      ctx.fillStyle = nameColor;
      ctx.fillText(it.name, curX, nameY);
      curX += nameW;

      // Player ("Lv. XX") & monster ("LvXX") level display
      if (levelStr) {
        ctx.font = getTagFont(Math.max(8.5, it.fontSize * (isPlayerPill ? 0.84 : 0.82)));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
        ctx.lineWidth = 2.6;
        ctx.strokeText(levelStr, curX, nameY + 0.4);
        ctx.fillStyle = isBoss ? '#fde68a' : isPlayerPill ? '#f6d365' : '#cbd5e1';
        ctx.fillText(levelStr, curX, nameY + 0.4);
        curX += levelW;
      }

      if (showDc) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        drawRoundedRect(ctx, curX + 2, nameY - 6, 15, 11, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.font = getTagFont(7.5);
        ctx.fillStyle = '#fde68a';
        ctx.textAlign = 'center';
        ctx.fillText('DC', curX + 9.5, nameY);
      }
    }
  }

  ctx.globalAlpha = 1;

  // 2. Speech bubbles
  if (speechBubbles.length > 0) {
    ctx.textAlign = 'center';
    for (let i = 0; i < speechBubbles.length; i++) {
      const sb = speechBubbles[i];
      if (sb.alpha <= 0.02) continue;
      ctx.globalAlpha = sb.alpha;
      ctx.font = getNameFont(10.8, false);
      const text = sb.text.length > 34 ? `${sb.text.slice(0, 33)}…` : sb.text;
      const tw = ctx.measureText(text).width;
      const bw = Math.min(188, tw + 14);
      const bh = 19;
      const bx = sb.screenX - bw * 0.5;
      const by = sb.screenY - bh;
      drawRoundedRect(ctx, bx, by, bw, bh, 6);
      ctx.fillStyle = sb.isSpellWords ? 'rgba(41, 23, 7, 0.92)' : 'rgba(13, 18, 26, 0.9)';
      ctx.fill();
      ctx.strokeStyle = sb.isSpellWords ? 'rgba(251, 191, 36, 0.78)' : 'rgba(100, 116, 139, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = sb.isSpellWords ? '#fde68a' : '#f1f5f9';
      ctx.fillText(text, sb.screenX, by + bh * 0.5 + 0.5);
    }
    ctx.globalAlpha = 1;
  }

  // 3. Floating Damage & Heal Numbers (vertically stacked & crisp above nameplates)
  if (floaters.length > 0) {
    const floaterPos = resolveFloaterStacks(floaters, items);
    ctx.textAlign = 'center';
    for (let i = 0; i < floaters.length; i++) {
      const fl = floaters[i];
      const pos = floaterPos[i];
      const progress = Math.max(0, Math.min(1, fl.age / fl.duration));
      // Hold strong for first 60% of lifetime, then fade smoothly
      const alpha = progress < 0.58 ? 1 : Math.max(0, 1 - (progress - 0.58) / 0.42);
      if (alpha <= 0.02) continue;

      const isCrit = fl.variant === 'crit';
      const isMiss = fl.variant === 'miss';
      const isBlocked = fl.variant === 'blocked';
      const sizeScale = fl.sizeScale ?? 1;
      const pop = isCrit
        ? 1 + Math.max(0, 1 - fl.age / 0.28) * 0.58
        : fl.variant === 'heal'
        ? 1 + Math.max(0, 1 - fl.age / 0.18) * 0.28
        : isMiss || isBlocked
        ? 1
        : 1 + Math.max(0, 1 - fl.age / 0.16) * 0.26;
      const basePx = isCrit ? 19.5 : isMiss || isBlocked ? 11.5 : fl.variant === 'info' ? 14.5 : 15;
      const px = basePx * fl.scale * sizeScale * pop;

      ctx.globalAlpha = alpha;
      // Crisp radial golden burst spark behind crit numbers during initial pop
      if (isCrit && fl.critBurst !== false && fl.age < 0.34) {
        const bt = fl.age / 0.34;
        const burstAlpha = (1 - bt) * alpha;
        const innerR = 8 + bt * 12;
        const outerR = 20 + bt * 24;
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.globalAlpha = burstAlpha * 0.85;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2.4 * (1 - bt * 0.5);
        for (let r = 0; r < 8; r++) {
          const ang = (r / 8) * Math.PI * 2 + 0.25;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR * 0.72);
          ctx.lineTo(Math.cos(ang) * outerR, Math.sin(ang) * outerR * 0.72);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = alpha;
      }

      ctx.font = getNameFont(px, isCrit || fl.variant === 'heal' || fl.variant === 'info');
      const label = isCrit ? `CRIT ${fl.text}` : fl.text;
      ctx.strokeStyle = isCrit ? 'rgba(69, 26, 3, 0.96)' : 'rgba(0, 0, 0, 0.96)';
      ctx.lineWidth = isCrit ? 4.8 : 3.4;
      ctx.strokeText(label, pos.x, pos.y);
      ctx.fillStyle = isCrit ? '#fde047' : fl.color;
      ctx.fillText(label, pos.x, pos.y);
    }
    ctx.globalAlpha = 1;
  }

  // 4. Quest Guide Distance Badge & Off-Screen Edge Arrow
  if (questGuide) {
    ctx.textAlign = 'center';
    if (!questGuide.nearTarget && questGuide.arrowLabelPos) {
      const txt = `${questGuide.distMeters}m`;
      ctx.font = getTagFont(10);
      const tw = ctx.measureText(txt).width + 10;
      const ax = questGuide.arrowLabelPos.screenX;
      const ay = questGuide.arrowLabelPos.screenY - 9;
      drawRoundedRect(ctx, ax - tw * 0.5, ay - 8, tw, 16, 4);
      ctx.fillStyle = 'rgba(13, 18, 26, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 211, 101, 0.78)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.fillText(txt, ax, ay + 0.5);
    }

    if (questGuide.edgeArrow) {
      const ea = questGuide.edgeArrow;
      ctx.save();
      ctx.translate(ea.screenX, ea.screenY);
      // Circle backing
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(27, 20, 7, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#f6d365';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Rotating chevron
      ctx.rotate((ea.angleDeg * Math.PI) / 180);
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4.5, -5.2);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4.5, 5.2);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.restore();

      // Distance chip under arrow
      const dTxt = `${ea.distMeters}m`;
      ctx.font = getTagFont(9);
      const dw = ctx.measureText(dTxt).width + 8;
      drawRoundedRect(ctx, ea.screenX - dw * 0.5, ea.screenY + 17, dw, 13, 3);
      ctx.fillStyle = 'rgba(13, 18, 26, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(246, 211, 101, 0.5)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.fillText(dTxt, ea.screenX, ea.screenY + 23.5);
    }
  }
}
