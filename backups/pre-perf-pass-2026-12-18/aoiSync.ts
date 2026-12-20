import type {
  CombatEffectEvent,
  FloorId,
  NetworkMonster,
  NetworkPlayer,
  WorldLootBag,
} from './gameData.ts';

export const DEFAULT_AOI_RADIUS_METERS = 58;

export interface WorldDeltaPacket {
  type: 'world_delta';
  t: number; // serverTime
  p?: NetworkPlayer[]; // upserted nearby players
  pr?: string[]; // removed / left AOI player IDs
  m?: NetworkMonster[]; // upserted nearby monsters
  mr?: string[]; // removed / left AOI monster IDs
  e?: CombatEffectEvent[]; // nearby effects on same floor
  lb?: WorldLootBag[]; // optional nearby lootbags when crossing sectors/floors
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

export function monsterSignature(m: NetworkMonster): string {
  return `${m.hp}|${m.maxHp}|${m.x}|${m.z}|${m.rotY}|${m.state}|${m.floor}|${m.targetPlayerId ?? ''}`;
}

export function playerSignature(p: NetworkPlayer): string {
  const condSig = p.conditions?.map((c) => `${c.id}:${c.expiresAt}`).join(',') ?? '';
  return `${p.level}|${p.hp}|${p.maxHp}|${p.mp}|${p.maxMp}|${p.x}|${p.z}|${p.rotY}|${p.moving ? 1 : 0}|${p.floor}|${p.skull}|${p.inCombat ? 1 : 0}|${p.disconnected ? 1 : 0}|${p.partyId ?? ''}|${p.guildId}|${p.weaponId ?? ''}|${p.shieldId ?? ''}|${p.armorId ?? ''}|${p.headId ?? ''}|${p.legsId ?? ''}|${p.bootsId ?? ''}|${p.amuletId ?? ''}|${p.ringId ?? ''}|${p.backpackId ?? ''}|${p.ammoId ?? ''}|${p.hasteUntil}|${p.manaShieldUntil}|${condSig}|${p.respawnProtectedUntil}`;
}

export interface AoiConnectionTracker {
  lastPlayers: Map<string, string>;
  lastMonsters: Map<string, string>;
  lastAnchorX: number;
  lastAnchorZ: number;
  lastFloor: FloorId;
}

export function createAoiTracker(x: number, z: number, floor: FloorId): AoiConnectionTracker {
  return {
    lastPlayers: new Map(),
    lastMonsters: new Map(),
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
  tracker.lastMonsters.clear();
  for (let i = 0; i < initialPlayers.length; i++) {
    const p = initialPlayers[i];
    tracker.lastPlayers.set(p.id, playerSignature(p));
  }
  for (let i = 0; i < initialMonsters.length; i++) {
    const m = initialMonsters[i];
    tracker.lastMonsters.set(m.id, monsterSignature(m));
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
  const nextPlayerKeys = new Set<string>();
  for (let i = 0; i < nearbyPlayers.length; i++) {
    const p = nearbyPlayers[i];
    nextPlayerKeys.add(p.id);
    const sig = playerSignature(p);
    if (tracker.lastPlayers.get(p.id) !== sig) {
      tracker.lastPlayers.set(p.id, sig);
      upsertedPlayers.push(p);
    }
  }
  const removedPlayers: string[] = [];
  for (const prevId of tracker.lastPlayers.keys()) {
    if (!nextPlayerKeys.has(prevId)) {
      removedPlayers.push(prevId);
      tracker.lastPlayers.delete(prevId);
    }
  }

  const upsertedMonsters: NetworkMonster[] = [];
  const nextMonsterKeys = new Set<string>();
  for (let i = 0; i < nearbyMonsters.length; i++) {
    const m = nearbyMonsters[i];
    nextMonsterKeys.add(m.id);
    const sig = monsterSignature(m);
    if (tracker.lastMonsters.get(m.id) !== sig) {
      tracker.lastMonsters.set(m.id, sig);
      upsertedMonsters.push(m);
    }
  }
  const removedMonsters: string[] = [];
  for (const prevId of tracker.lastMonsters.keys()) {
    if (!nextMonsterKeys.has(prevId)) {
      removedMonsters.push(prevId);
      tracker.lastMonsters.delete(prevId);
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
    removedPlayers.length === 0 &&
    upsertedMonsters.length === 0 &&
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
  if (removedPlayers.length > 0) packet.pr = removedPlayers;
  if (upsertedMonsters.length > 0) packet.m = upsertedMonsters;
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
  return {
    players: Array.from(playerMap.values()),
    monsters: Array.from(monsterMap.values()),
  };
}
