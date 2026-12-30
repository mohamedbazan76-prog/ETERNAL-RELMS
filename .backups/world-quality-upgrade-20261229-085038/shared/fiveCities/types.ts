/**
 * Shared types & concise builder helpers for the Five Premium Cities expansion.
 * Strictly additive: zero modifications to existing content or player data.
 */

import type {
  DamageElement,
  ItemDef,
  MonsterTemplate,
  ZoneId,
} from '../gameData.ts';
import type { FloorId, TileKind } from '../worldGrid.ts';

export type FiveCityId = 'aurelion' | 'sylvaris' | 'azrakar' | 'frosthaven' | 'dreadmoor';

export interface CityBounds {
  id: FiveCityId;
  name: string;
  title: string;
  minTx: number;
  maxTx: number;
  minTz: number;
  maxTz: number;
  safeMinTx: number;
  safeMaxTx: number;
  safeMinTz: number;
  safeMaxTz: number;
  spawnTx: number;
  spawnTz: number;
  recommendedLevel: string;
  portZoneId: ZoneId;
  portSubtitle: string;
  templeX: number;
  templeZ: number;
}

export interface FiveCitiesSurfaceContext {
  setTile: (tx: number, tz: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  fillRect: (x1: number, z1: number, x2: number, z2: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  carveCorridor: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, landmark: string, width?: number, level?: -1 | 0 | 1) => void;
  buildWalledRoom: (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    doorSide: 'north' | 'south' | 'east' | 'west',
    level: -1 | 0 | 1,
    landmark: string,
    floor?: FloorId,
    floorKind?: TileKind
  ) => void;
}

export interface FiveCitiesUndergroundContext {
  setTileOn: (floor: FloorId, tx: number, tz: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  fillRectOn: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, level?: -1 | 0 | 1, landmark?: string) => void;
  carveCorridor: (floor: FloorId, x1: number, z1: number, x2: number, z2: number, kind: TileKind, landmark: string, width?: number, level?: -1 | 0 | 1) => void;
  addStairLink: (opts: {
    id: string;
    upperFloor: FloorId;
    lowerFloor: FloorId;
    tx: number;
    tz: number;
    exitOffsetTx?: number;
    exitOffsetTz?: number;
    label: string;
    caveNetwork: string;
  }) => void;
}

export interface CityPackSpawn {
  cx: number;
  cz: number;
  floor: FloorId;
  radius: number;
  members: string[];
}

export interface CitySpawnDef {
  templateId: string;
  x: number;
  z: number;
  floor: FloorId;
}

export type CityNpcBehavior =
  | 'captain'
  | 'quest'
  | 'merchant'
  | 'innkeeper'
  | 'banker'
  | 'depot'
  | 'trainer'
  | 'guard'
  | 'dummy'
  | 'lore';

export interface CityNpcDialogueSpec {
  id: string;
  behavior: CityNpcBehavior;
  cityId: FiveCityId;
  cityName: string;
  greeting: string;
  keywords: string[];
  topicReply: string;
  extraTopicKeyword?: string;
}

export function txToX(tx: number): number {
  return tx * 2 + 1;
}

export function tzToZ(tz: number): number {
  return tz * 2 + 1;
}

export function makeLootItem(
  id: string,
  name: string,
  rarity: ItemDef['rarity'],
  sellValue: number,
  description: string,
  weight = 8
): ItemDef {
  return {
    id,
    name,
    category: 'loot',
    rarity,
    price: 0, // Strictly loot-only — never sold by NPC shops
    sellValue,
    weight,
    stackable: true,
    maxStack: 100,
    tradeable: true,
    droppable: true,
    description,
  };
}

export function makeGearItem(def: Omit<ItemDef, 'price' | 'stackable' | 'maxStack' | 'tradeable' | 'droppable'> & { price?: number }): ItemDef {
  return {
    ...def,
    price: def.price ?? 0, // Rare drops & boss gear default to 0 (loot/quest/chest only)
    stackable: false,
    maxStack: 1,
    tradeable: true,
    droppable: true,
  };
}

export function makeCityMonster(opts: {
  id: string;
  name: string;
  level: number;
  zone: ZoneId;
  isBoss?: boolean;
  isElite?: boolean;
  hpMult?: number;
  dmgMult?: number;
  xpMult?: number;
  ranged?: boolean;
  element?: DamageElement;
  condition?: MonsterTemplate['inflictsCondition'];
  scale?: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  respawnMs?: number;
  lootTable: MonsterTemplate['lootTable'];
}): MonsterTemplate {
  const lv = opts.level;
  const baseHp = Math.round((120 + lv * 26 + lv * lv * 0.56) * (opts.isBoss ? 3.2 : opts.isElite ? 1.55 : 1.0) * (opts.hpMult ?? 1));
  const baseXp = Math.round((85 + lv * 22 + lv * lv * 0.52) * (opts.isBoss ? 3.0 : opts.isElite ? 1.5 : 1.0) * (opts.xpMult ?? 1));
  const atkMid = Math.round((16 + lv * 2.25 + lv * lv * 0.0085) * (opts.isBoss ? 1.48 : opts.isElite ? 1.2 : 1.0) * (opts.dmgMult ?? 1));
  const attackMin = Math.max(8, Math.round(atkMid * 0.8));
  const attackMax = Math.max(attackMin + 6, Math.round(atkMid * 1.22));
  const goldMin = Math.max(20, Math.round(lv * (opts.isBoss ? 38 : opts.isElite ? 16 : 9)));
  const goldMax = Math.round(goldMin * 1.75);
  const respawnMs = opts.respawnMs ?? (opts.isBoss ? 68000 : opts.isElite ? 28000 : 14000 + Math.min(10000, lv * 65));

  return {
    id: opts.id,
    name: opts.name,
    level: lv,
    zone: opts.zone,
    isBoss: opts.isBoss,
    inflictsCondition: opts.condition,
    maxHp: baseHp,
    xpReward: baseXp,
    goldMin,
    goldMax,
    attackMin,
    attackMax,
    attackRange: opts.ranged ? 7.2 : opts.isBoss ? 3.6 : 2.6,
    attackIntervalMs: opts.isBoss ? 1550 : opts.ranged ? 1750 : 1450,
    moveSpeed: opts.isBoss ? 4.4 : opts.ranged ? 4.0 : 4.6,
    aggroRadius: opts.isBoss ? 17 : 13,
    leashRadius: opts.isBoss ? 42 : 30,
    respawnMs,
    scale: opts.scale ?? (opts.isBoss ? 2.1 : opts.isElite ? 1.48 : 1.08 + Math.min(0.42, lv * 0.0028)),
    primaryColor: opts.primaryColor,
    secondaryColor: opts.secondaryColor,
    accentColor: opts.accentColor,
    lootTable: opts.lootTable,
  };
}

export function buildCityOuterPerimeter(
  ctx: FiveCitiesSurfaceContext,
  b: CityBounds,
  groundKind: TileKind,
  cliffName: string,
  groundName: string,
  pierTzCenter: number
): void {
  // Island landmass base
  ctx.fillRect(b.minTx + 2, b.minTz + 2, b.maxTx - 2, b.maxTz - 2, groundKind, 0, groundName);
  // Cliff rim framing
  ctx.fillRect(b.minTx, b.minTz, b.maxTx, b.minTz + 1, 'wall', 1, cliffName);
  ctx.fillRect(b.minTx, b.maxTz - 1, b.maxTx, b.maxTz, 'wall', 1, cliffName);
  ctx.fillRect(b.maxTx - 1, b.minTz, b.maxTx, b.maxTz, 'wall', 1, cliffName);
  ctx.fillRect(b.minTx, b.minTz, b.minTx + 1, pierTzCenter - 4, 'wall', 1, cliffName);
  ctx.fillRect(b.minTx, pierTzCenter + 4, b.minTx + 1, b.maxTz, 'wall', 1, cliffName);
  // Timber harbor pier extending west into the surrounding strait
  ctx.fillRect(b.minTx - 5, pierTzCenter - 2, b.minTx + 3, pierTzCenter + 2, 'floor_wood', 0, `${b.name} Pier`);
}

export function buildCityHubDistricts(
  ctx: FiveCitiesSurfaceContext,
  b: CityBounds,
  floorKind: TileKind,
  roadKind: TileKind,
  pierTzCenter: number,
  labels: {
    castle: string;
    temple: string;
    market: string;
    bankDepot: string;
    guild: string;
    inn: string;
    smith: string;
    homes: string;
  }
): void {
  const sx1 = b.safeMinTx;
  const sx2 = b.safeMaxTx;
  const sz1 = b.safeMinTz;
  const sz2 = b.safeMaxTz;
  const mx = Math.floor((sx1 + sx2) / 2);
  const mz = Math.floor((sz1 + sz2) / 2);

  // Paved safe hub floor
  ctx.fillRect(sx1, sz1, sx2, sz2, floorKind, 0, b.name);

  // Protective walls with wide gates on all 4 cardinal sides
  for (let tx = sx1; tx <= sx2; tx++) {
    const isGate = tx >= mx - 2 && tx <= mx + 2;
    if (!isGate) {
      ctx.setTile(tx, sz1, 'wall', 0, `${b.name} City Wall`);
      ctx.setTile(tx, sz2, 'wall', 0, `${b.name} City Wall`);
    }
  }
  for (let tz = sz1; tz <= sz2; tz++) {
    const isWestGate = tz >= pierTzCenter - 2 && tz <= pierTzCenter + 2;
    const isEastGate = tz >= mz - 2 && tz <= mz + 2;
    if (!isWestGate) ctx.setTile(sx1, tz, 'wall', 0, `${b.name} City Wall`);
    if (!isEastGate) ctx.setTile(sx2, tz, 'wall', 0, `${b.name} City Wall`);
  }

  // Harbor approach boulevard & cardinal avenues
  ctx.carveCorridor(0, b.minTx + 1, pierTzCenter - 1, sx2 + 4, pierTzCenter - 1, roadKind, `${b.name} Royal Avenue`, 3);
  ctx.carveCorridor(0, mx - 1, sz1 - 4, mx - 1, sz2 + 4, roadKind, `${b.name} Grand Spine`, 3);

  // Functional walled district buildings (every door opens cleanly onto avenues!)
  // NW: Temple / Shrine
  ctx.buildWalledRoom(sx1 + 3, sz1 + 3, mx - 5, mz - 5, 'south', 0, labels.temple, 0, 'cobble');
  // NE: Royal Castle / Fortress / Great Sanctuary
  ctx.buildWalledRoom(mx + 5, sz1 + 3, sx2 - 3, mz - 5, 'south', 1, labels.castle, 0, 'cobble');
  // SW: Grand Market & General Outfitter
  ctx.buildWalledRoom(sx1 + 3, mz + 5, mx - 5, sz2 - 9, 'north', 0, labels.market, 0, 'floor_wood');
  // SE: Bank & Vault Depot
  ctx.buildWalledRoom(mx + 5, mz + 5, sx2 - 3, sz2 - 9, 'north', 0, labels.bankDepot, 0, 'cobble');
  // West Annex: Inn / Tavern
  ctx.buildWalledRoom(sx1 + 3, sz2 - 7, mx - 11, sz2 - 2, 'north', 0, labels.inn, 0, 'floor_wood');
  // South-Central: Guild Hall
  ctx.buildWalledRoom(mx - 9, sz2 - 7, mx - 3, sz2 - 2, 'north', 0, labels.guild, 0, 'floor_wood');
  // East-South: Blacksmith / Workshop & Residential Houses
  ctx.buildWalledRoom(mx + 4, sz2 - 7, mx + 12, sz2 - 2, 'north', 0, labels.smith, 0, 'cobble');
  ctx.buildWalledRoom(mx + 14, sz2 - 7, sx2 - 3, sz2 - 2, 'north', 0, labels.homes, 0, 'floor_wood');

  // Ensure central plaza is clear and walkable around centerpiece fountain/shrine
  ctx.fillRect(mx - 3, mz - 3, mx + 3, mz + 3, roadKind, 0, `${b.name} Central Plaza`);
}
