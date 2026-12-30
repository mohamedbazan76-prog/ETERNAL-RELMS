import type {
  CombatEffectEvent,
  FloorId,
  NetworkMonster,
  NetworkPlayer,
  WorldLootBag,
} from './gameData.ts';

export const DEFAULT_AOI_RADIUS_METERS = 58;

// Compact monster state codes for positional delta tuples
const STATE_TO_CODE: Record<NetworkMonster['state'], number> = {
  idle: 0,
  chase: 1,
  attack: 2,
  dead: 3,
};
const CODE_TO_STATE: readonly NetworkMonster['state'][] = ['idle', 'chase', 'attack', 'dead'];

/** Compact update tuple for already-synced monsters: [id, x, z, rotY, hp, stateCode, targetId?] */
export type MonsterDeltaPatch = [string, number, number, number, number, number, string?];

/** Compact update tuple for already-synced players: [id, x, z, rotY, hp, mp, moving01, floor] */
export type PlayerDeltaPatch = [string, number, number, number, number, number, number, FloorId];

export interface WorldDeltaPacket {
  type: 'world_delta';
  t: number; // serverTime
  p?: NetworkPlayer[]; // full upserted players (new in AOI or static/equip/status changed)
  pp?: PlayerDeltaPatch[]; // compact position/vital patches for already-synced players
  pr?: string[]; // removed / left AOI player IDs
  m?: NetworkMonster[]; // full upserted monsters (new in AOI or metadata changed)
  mp?: MonsterDeltaPatch[]; // compact position/hp/state patches for already-synced monsters
  mr?: string[]; // removed / left AOI monster IDs
  e?: CombatEffectEvent[]; // nearby effects on same floor
  lb?: WorldLootBag[]; // optional nearby lootbags when crossing sectors/floors
}

function quantCoord(v: number): number {
  return Math.round(v * 10) / 10;
}

function quantRot(v: number): number {
  return Math.round(v * 12) / 12;
}

export function isWithinAoi2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  radiusMeters = DEFAULT_AOI_RADIUS_METERS
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz <= radiusMeters * radiusMeters;
}

export function filterPlayersInAoi(
  allPlayers: NetworkPlayer[],
  selfId: string,
  selfX: number,
  selfZ: number,
  selfFloor: FloorId,
  radiusMeters = DEFAULT_AOI_RADIUS_METERS,
  alwaysIncludeIds?: Set<string> | null
): NetworkPlayer[] {
  const out: NetworkPlayer[] = [];
  for (let i = 0; i < allPlayers.length; i++) {
    const p = allPlayers[i];
    if (
      p.id === selfId ||
      alwaysIncludeIds?.has(p.id) ||
      (p.floor === selfFloor && isWithinAoi2D(p.x, p.z, selfX, selfZ, radiusMeters))
    ) {
      out.push(p);
    }
  }
  return out;
}

export function filterMonstersInAoi(
  allMonsters: NetworkMonster[],
  selfX: number,
  selfZ: number,
  selfFloor: FloorId,
  radiusMeters = DEFAULT_AOI_RADIUS_METERS,
  alwaysIncludeIds?: Set<string> | null
): NetworkMonster[] {
  const out: NetworkMonster[] = [];
  for (let i = 0; i < allMonsters.length; i++) {
    const m = allMonsters[i];
    if (
      alwaysIncludeIds?.has(m.id) ||
      (m.floor === selfFloor && isWithinAoi2D(m.x, m.z, selfX, selfZ, radiusMeters))
    ) {
      out.push(m);
    }
  }
  return out;
}

export function filterLootBagsInAoi(
  allBags: WorldLootBag[],
  selfX: number,
  selfZ: number,
  selfFloor: FloorId,
  radiusMeters = DEFAULT_AOI_RADIUS_METERS
): WorldLootBag[] {
  const out: WorldLootBag[] = [];
  for (let i = 0; i < allBags.length; i++) {
    const b = allBags[i];
    if ((b.floor ?? 0) === selfFloor && isWithinAoi2D(b.x, b.z, selfX, selfZ, radiusMeters)) {
      out.push(b);
    }
  }
  return out;
}

export function filterEffectsInAoi(
  effects: CombatEffectEvent[],
  selfX: number,
  selfZ: number,
  selfFloor: FloorId,
  radiusMeters = DEFAULT_AOI_RADIUS_METERS
): CombatEffectEvent[] {
  const out: CombatEffectEvent[] = [];
  for (let i = 0; i < effects.length; i++) {
    const ef = effects[i];
    const efFloor = ef.floor ?? selfFloor;
    if (efFloor !== selfFloor) continue;
    const toNear = isWithinAoi2D(ef.toX, ef.toZ, selfX, selfZ, radiusMeters);
    const fromNear =
      typeof ef.fromX === 'number' && typeof ef.fromZ === 'number'
        ? isWithinAoi2D(ef.fromX, ef.fromZ, selfX, selfZ, radiusMeters)
        : false;
    if (toNear || fromNear) {
      out.push(ef);
    }
  }
  return out;
}

/** Static/metadata signature for a monster (changes require full upsert `m`). */
export function monsterStaticSignature(m: NetworkMonster): string {
  return `${m.templateId}|${m.maxHp}|${m.level}|${m.floor ?? 0}|${m.isBoss ? 1 : 0}`;
}

/** Dynamic quantized signature for a monster (position/rotation/hp/state/target). */
export function monsterSignature(m: NetworkMonster): string {
  return `${m.hp}|${m.maxHp}|${Math.round(m.x * 10)}|${Math.round(m.z * 10)}|${Math.round(m.rotY * 12)}|${m.state}|${m.floor ?? 0}|${m.targetPlayerId ?? ''}`;
}

/** Static/metadata/equipment signature for a player (changes require full upsert `p`). */
export function playerStaticSignature(p: NetworkPlayer): string {
  const condSig = p.conditions?.map((c) => `${c.id}:${c.expiresAt}`).join(',') ?? '';
  return `${p.level}|${p.maxHp}|${p.maxMp}|${p.skull}|${p.inCombat ? 1 : 0}|${p.disconnected ? 1 : 0}|${p.partyId ?? ''}|${p.guildId}|${p.guildTag ?? ''}|${p.weaponId ?? ''}|${p.shieldId ?? ''}|${p.armorId ?? ''}|${p.headId ?? ''}|${p.legsId ?? ''}|${p.bootsId ?? ''}|${p.amuletId ?? ''}|${p.ringId ?? ''}|${p.backpackId ?? ''}|${p.ammoId ?? ''}|${p.hasteUntil}|${p.manaShieldUntil}|${condSig}|${p.respawnProtectedUntil ?? 0}`;
}

/** Dynamic quantized signature for a player. */
export function playerSignature(p: NetworkPlayer): string {
  return `${playerStaticSignature(p)}|${p.hp}|${p.mp}|${Math.round(p.x * 10)}|${Math.round(p.z * 10)}|${Math.round(p.rotY * 12)}|${p.moving ? 1 : 0}|${p.floor ?? 0}`;
}

export interface AoiConnectionTracker {
  lastPlayers: Map<string, string>;
  lastPlayerStatic: Map<string, string>;
  lastMonsters: Map<string, string>;
  lastMonsterStatic: Map<string, string>;
  lastAnchorX: number;
  lastAnchorZ: number;
  lastFloor: FloorId;
}

export function createAoiTracker(x: number, z: number, floor: FloorId): AoiConnectionTracker {
  return {
    lastPlayers: new Map(),
    lastPlayerStatic: new Map(),
    lastMonsters: new Map(),
    lastMonsterStatic: new Map(),
    lastAnchorX: x,
    lastAnchorZ: z,
    lastFloor: floor,
  };
}

export function seedAoiTracker(
  tracker: AoiConnectionTracker,
  initialPlayers: NetworkPlayer[],
  initialMonsters: NetworkMonster[],
  x: number,
  z: number,
  floor: FloorId
): void {
  tracker.lastPlayers.clear();
  tracker.lastPlayerStatic.clear();
  tracker.lastMonsters.clear();
  tracker.lastMonsterStatic.clear();
  for (let i = 0; i < initialPlayers.length; i++) {
    const p = initialPlayers[i];
    tracker.lastPlayers.set(p.id, playerSignature(p));
    tracker.lastPlayerStatic.set(p.id, playerStaticSignature(p));
  }
  for (let i = 0; i < initialMonsters.length; i++) {
    const m = initialMonsters[i];
    tracker.lastMonsters.set(m.id, monsterSignature(m));
    tracker.lastMonsterStatic.set(m.id, monsterStaticSignature(m));
  }
  tracker.lastAnchorX = x;
  tracker.lastAnchorZ = z;
  tracker.lastFloor = floor;
}

export function computeWorldDeltaPacket(params: {
  tracker: AoiConnectionTracker;
  selfId: string;
  selfX: number;
  selfZ: number;
  selfFloor: FloorId;
  allPlayers: NetworkPlayer[];
  allMonsters: NetworkMonster[];
  effects: CombatEffectEvent[];
  lootBags?: WorldLootBag[];
  serverTime: number;
  radiusMeters?: number;
  alwaysIncludeIds?: Set<string> | null;
}): WorldDeltaPacket | null {
  const {
    tracker,
    selfId,
    selfX,
    selfZ,
    selfFloor,
    allPlayers,
    allMonsters,
    effects,
    lootBags,
    serverTime,
    radiusMeters = DEFAULT_AOI_RADIUS_METERS,
    alwaysIncludeIds,
  } = params;

  const nearbyPlayers = filterPlayersInAoi(
    allPlayers,
    selfId,
    selfX,
    selfZ,
    selfFloor,
    radiusMeters,
    alwaysIncludeIds
  );
  const nearbyMonsters = filterMonstersInAoi(
    allMonsters,
    selfX,
    selfZ,
    selfFloor,
    radiusMeters,
    alwaysIncludeIds
  );
  const nearbyEffects =
    effects.length > 0
      ? filterEffectsInAoi(effects, selfX, selfZ, selfFloor, radiusMeters)
      : [];

  const upsertedPlayers: NetworkPlayer[] = [];
  const patchedPlayers: PlayerDeltaPatch[] = [];
  const nextPlayerKeys = new Set<string>();
  for (let i = 0; i < nearbyPlayers.length; i++) {
    const p = nearbyPlayers[i];
    nextPlayerKeys.add(p.id);
    const staticSig = playerStaticSignature(p);
    const dynSig = `${staticSig}|${p.hp}|${p.mp}|${Math.round(p.x * 10)}|${Math.round(p.z * 10)}|${Math.round(p.rotY * 12)}|${p.moving ? 1 : 0}|${p.floor ?? 0}`;
    if (tracker.lastPlayers.get(p.id) !== dynSig) {
      const prevStatic = tracker.lastPlayerStatic.get(p.id);
      tracker.lastPlayers.set(p.id, dynSig);
      tracker.lastPlayerStatic.set(p.id, staticSig);
      if (prevStatic === staticSig) {
        // Already known player with unchanged equipment/status: send compact tuple (~42B instead of ~520B)
        patchedPlayers.push([
          p.id,
          quantCoord(p.x),
          quantCoord(p.z),
          quantRot(p.rotY),
          p.hp,
          p.mp,
          p.moving ? 1 : 0,
          (p.floor ?? 0) as FloorId,
        ]);
      } else {
        upsertedPlayers.push(p);
      }
    }
  }
  const removedPlayers: string[] = [];
  for (const prevId of tracker.lastPlayers.keys()) {
    if (!nextPlayerKeys.has(prevId)) {
      removedPlayers.push(prevId);
      tracker.lastPlayers.delete(prevId);
      tracker.lastPlayerStatic.delete(prevId);
    }
  }

  const upsertedMonsters: NetworkMonster[] = [];
  const patchedMonsters: MonsterDeltaPatch[] = [];
  const nextMonsterKeys = new Set<string>();
  for (let i = 0; i < nearbyMonsters.length; i++) {
    const m = nearbyMonsters[i];
    nextMonsterKeys.add(m.id);
    const staticSig = monsterStaticSignature(m);
    const dynSig = `${m.hp}|${m.maxHp}|${Math.round(m.x * 10)}|${Math.round(m.z * 10)}|${Math.round(m.rotY * 12)}|${m.state}|${m.floor ?? 0}|${m.targetPlayerId ?? ''}`;
    if (tracker.lastMonsters.get(m.id) !== dynSig) {
      const prevStatic = tracker.lastMonsterStatic.get(m.id);
      tracker.lastMonsters.set(m.id, dynSig);
      tracker.lastMonsterStatic.set(m.id, staticSig);
      if (prevStatic === staticSig) {
        // Already known monster: send compact tuple (~34B instead of ~210B)
        const patch: MonsterDeltaPatch = m.targetPlayerId
          ? [m.id, quantCoord(m.x), quantCoord(m.z), quantRot(m.rotY), m.hp, STATE_TO_CODE[m.state] ?? 0, m.targetPlayerId]
          : [m.id, quantCoord(m.x), quantCoord(m.z), quantRot(m.rotY), m.hp, STATE_TO_CODE[m.state] ?? 0];
        patchedMonsters.push(patch);
      } else {
        upsertedMonsters.push(m);
      }
    }
  }
  const removedMonsters: string[] = [];
  for (const prevId of tracker.lastMonsters.keys()) {
    if (!nextMonsterKeys.has(prevId)) {
      removedMonsters.push(prevId);
      tracker.lastMonsters.delete(prevId);
      tracker.lastMonsterStatic.delete(prevId);
    }
  }

  // Re-sync nearby lootbags when crossing floor or moving >18m from last anchor
  let nearbyBags: WorldLootBag[] | undefined;
  const movedFromAnchor = Math.hypot(selfX - tracker.lastAnchorX, selfZ - tracker.lastAnchorZ);
  if (lootBags && (tracker.lastFloor !== selfFloor || movedFromAnchor >= 18)) {
    tracker.lastAnchorX = selfX;
    tracker.lastAnchorZ = selfZ;
    tracker.lastFloor = selfFloor;
    nearbyBags = filterLootBagsInAoi(lootBags, selfX, selfZ, selfFloor, radiusMeters);
  }

  if (
    upsertedPlayers.length === 0 &&
    patchedPlayers.length === 0 &&
    removedPlayers.length === 0 &&
    upsertedMonsters.length === 0 &&
    patchedMonsters.length === 0 &&
    removedMonsters.length === 0 &&
    nearbyEffects.length === 0 &&
    nearbyBags === undefined
  ) {
    return null;
  }

  const packet: WorldDeltaPacket = {
    type: 'world_delta',
    t: serverTime,
  };
  if (upsertedPlayers.length > 0) packet.p = upsertedPlayers;
  if (patchedPlayers.length > 0) packet.pp = patchedPlayers;
  if (removedPlayers.length > 0) packet.pr = removedPlayers;
  if (upsertedMonsters.length > 0) packet.m = upsertedMonsters;
  if (patchedMonsters.length > 0) packet.mp = patchedMonsters;
  if (removedMonsters.length > 0) packet.mr = removedMonsters;
  if (nearbyEffects.length > 0) packet.e = nearbyEffects;
  if (nearbyBags !== undefined) packet.lb = nearbyBags;
  return packet;
}

export function applyWorldDeltaPacket(
  playerMap: Map<string, NetworkPlayer>,
  monsterMap: Map<string, NetworkMonster>,
  delta: WorldDeltaPacket
): { players: NetworkPlayer[]; monsters: NetworkMonster[] } {
  if (delta.pr) {
    for (let i = 0; i < delta.pr.length; i++) {
      playerMap.delete(delta.pr[i]);
    }
  }
  if (delta.p) {
    for (let i = 0; i < delta.p.length; i++) {
      const p = delta.p[i];
      playerMap.set(p.id, p);
    }
  }
  if (delta.pp) {
    for (let i = 0; i < delta.pp.length; i++) {
      const patch = delta.pp[i];
      const existing = playerMap.get(patch[0]);
      if (existing) {
        playerMap.set(patch[0], {
          ...existing,
          x: patch[1],
          z: patch[2],
          rotY: patch[3],
          hp: patch[4],
          mp: patch[5],
          moving: patch[6] === 1,
          floor: patch[7],
        });
      }
    }
  }
  if (delta.mr) {
    for (let i = 0; i < delta.mr.length; i++) {
      monsterMap.delete(delta.mr[i]);
    }
  }
  if (delta.m) {
    for (let i = 0; i < delta.m.length; i++) {
      const m = delta.m[i];
      monsterMap.set(m.id, m);
    }
  }
  if (delta.mp) {
    for (let i = 0; i < delta.mp.length; i++) {
      const patch = delta.mp[i];
      const existing = monsterMap.get(patch[0]);
      if (existing) {
        monsterMap.set(patch[0], {
          ...existing,
          x: patch[1],
          z: patch[2],
          rotY: patch[3],
          hp: patch[4],
          state: CODE_TO_STATE[patch[5]] ?? 'idle',
          targetPlayerId: patch[6] ?? null,
        });
      }
    }
  }
  return {
    players: Array.from(playerMap.values()),
    monsters: Array.from(monsterMap.values()),
  };
}
