import React, { useEffect, useRef } from 'react';
import {
  MONSTER_TEMPLATES,
  type FloorId,
  type NetworkMonster,
  type NetworkPlayer,
  type WorldLootBag,
} from '../shared/gameData';
import {
  TILE_SIZE,
  WORLD_LANDMARKS,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_NPCS,
  getTileAtWorld,
  getWorldStairs,
  isWalkableWorld,
  normalizeFloor,
  type TileKind,
} from '../shared/worldGrid';
import { computeDayNightState, computeServerCycleElapsedSec } from '../game/dayNightCycle';

interface Tactical2DFallbackProps {
  enteredWorld: boolean;
  selfId: string;
  playerX: number;
  playerZ: number;
  playerRotY: number;
  playerFloor: FloorId;
  playerName: string;
  playerHp: number;
  playerMaxHp: number;
  players: NetworkPlayer[];
  monsters: NetworkMonster[];
  lootBags: WorldLootBag[];
  targetId: string | null;
  activeWalkPath: { x: number; z: number }[];
  serverClockOffsetMs: number;
  dayNightCycleSeconds: number;
  onMove: (x: number, z: number, rotY: number, moving: boolean, seq?: number) => void;
  onGroundClick: (x: number, z: number) => void;
  onSelectEntity: (
    entityType: 'monster' | 'player' | 'loot' | 'npc',
    entityId: string,
    startAttack: boolean
  ) => void;
}

const PX_PER_METER = 22;

function resolveTileColor(kind: TileKind, wx: number, wz: number, floor: FloorId): string {
  if (floor < 0) {
    if (kind === 'wall') return '#0c1018';
    if (kind === 'stairs') return '#f59e0b';
    if (kind === 'water') return '#164e63';
    if (kind === 'basalt') return '#1e2430';
    if (kind === 'cobble' || kind === 'sandstone') return wz < -114 ? '#6b5b3e' : '#323846';
    return wz < -114 ? '#4d3e28' : '#252a36';
  }
  switch (kind) {
    case 'water':
      return '#1d5d82';
    case 'cobble':
      return '#5c606d';
    case 'floor_wood':
      return '#6d4c33';
    case 'sandstone':
      return wz < -114 ? '#caa46c' : '#8e7f69';
    case 'basalt':
      return wx >= 30 && wz >= 30 ? '#3f2c2a' : '#2d323e';
    case 'stairs':
      return '#fbbf24';
    case 'wall':
      return '#1e232e';
    case 'tree':
      if (wx <= -30 && wz <= -30) return '#9eb9cc';
      return '#1b4728';
    case 'dirt':
      if (wx <= -30 && wz <= -30) return '#b8cad6';
      if (wz < -114) return '#b88f55';
      return '#6b5239';
    case 'grass':
    default:
      if (wx <= -30 && wz <= -30) return '#cfdce6'; // Frostpeak snow
      if (wx >= 438) return '#1f362b'; // Darkwood
      if (wx >= 30 && wz <= -30 && wx < 100) return '#2f5133'; // Venom Marsh
      if (wz < -114) return '#c89e62'; // Desert sands
      return '#2e5c35';
  }
}

export const Tactical2DFallback: React.FC<Tactical2DFallbackProps> = ({
  enteredWorld,
  selfId,
  playerX,
  playerZ,
  playerRotY,
  playerFloor,
  playerName,
  playerHp,
  playerMaxHp,
  players,
  monsters,
  lootBags,
  targetId,
  activeWalkPath,
  serverClockOffsetMs,
  dayNightCycleSeconds,
  onMove,
  onGroundClick,
  onSelectEntity,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    enteredWorld,
    selfId,
    playerX,
    playerZ,
    playerRotY,
    playerFloor,
    playerName,
    playerHp,
    playerMaxHp,
    players,
    monsters,
    lootBags,
    targetId,
    activeWalkPath,
    serverClockOffsetMs,
    dayNightCycleSeconds,
    onMove,
    onGroundClick,
    onSelectEntity,
  });
  stateRef.current = {
    enteredWorld,
    selfId,
    playerX,
    playerZ,
    playerRotY,
    playerFloor,
    playerName,
    playerHp,
    playerMaxHp,
    players,
    monsters,
    lootBags,
    targetId,
    activeWalkPath,
    serverClockOffsetMs,
    dayNightCycleSeconds,
    onMove,
    onGroundClick,
    onSelectEntity,
  };

  const localPosRef = useRef({ x: playerX, z: playerZ, rotY: playerRotY, floor: playerFloor });
  const keysRef = useRef<Set<string>>(new Set());
  const seqRef = useRef(0);
  const lastMoveSendRef = useRef(0);

  // Snap local position when authoritative floor or large teleport changes
  useEffect(() => {
    const cur = localPosRef.current;
    const dist = Math.hypot(cur.x - playerX, cur.z - playerZ);
    if (cur.floor !== playerFloor || !enteredWorld || dist > 6) {
      localPosRef.current = { x: playerX, z: playerZ, rotY: playerRotY, floor: playerFloor };
    }
  }, [enteredWorld, playerFloor, playerX, playerZ, playerRotY]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        keysRef.current.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastAt = performance.now();
    let wasMoving = false;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastAt) / 1000));
      lastAt = now;

      const s = stateRef.current;
      const lp = localPosRef.current;

      // 1. Handle local WASD movement smoothly when in-game
      if (s.enteredWorld && s.selfId) {
        let dx = 0;
        let dz = 0;
        if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) dz -= 1;
        if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) dz += 1;
        if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) dx -= 1;
        if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) dx += 1;

        const mag = Math.hypot(dx, dz);
        const moving = mag > 0.1;
        if (moving) {
          const speed = 7.8;
          const stepX = (dx / mag) * speed * dt;
          const stepZ = (dz / mag) * speed * dt;
          const candX = Math.max(WORLD_MIN_X + 6, Math.min(WORLD_MAX_X - 6, lp.x + stepX));
          const candZ = Math.max(WORLD_MIN_Z + 6, Math.min(WORLD_MAX_Z - 6, lp.z + stepZ));
          if (isWalkableWorld(candX, lp.z, lp.floor)) lp.x = candX;
          if (isWalkableWorld(lp.x, candZ, lp.floor)) lp.z = candZ;
          lp.rotY = Math.atan2(dx, dz);
          if (!wasMoving || now - lastMoveSendRef.current >= 65) {
            lastMoveSendRef.current = now;
            seqRef.current += 1;
            s.onMove(lp.x, lp.z, lp.rotY, true, seqRef.current);
          }
        } else {
          // Gently reconcile toward authoritative server position when idle
          lp.x += (s.playerX - lp.x) * Math.min(1, dt * 8);
          lp.z += (s.playerZ - lp.z) * Math.min(1, dt * 8);
          if (wasMoving) {
            seqRef.current += 1;
            s.onMove(lp.x, lp.z, lp.rotY, false, seqRef.current);
          }
        }
        wasMoving = moving;
      } else {
        // Showcase courtyard camera sweep
        lp.x = Math.sin(now * 0.00025) * 4;
        lp.z = 6.2 + Math.cos(now * 0.00025) * 2.5;
        lp.floor = 0;
      }

      // 2. Render 2D Canvas Tactical View
      const canvas = canvasRef.current;
      if (canvas) {
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 720;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const tw = Math.round(w * dpr);
        const th = Math.round(h * dpr);
        if (canvas.width !== tw || canvas.height !== th) {
          canvas.width = tw;
          canvas.height = th;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          ctx.fillStyle = lp.floor < 0 ? '#07090f' : '#101824';
          ctx.fillRect(0, 0, w, h);

          const cx = w * 0.5;
          const cy = h * 0.5;
          const halfWM = w / (2 * PX_PER_METER) + 3;
          const halfHM = h / (2 * PX_PER_METER) + 3;

          const startTx = Math.floor((lp.x - halfWM) / TILE_SIZE);
          const endTx = Math.ceil((lp.x + halfWM) / TILE_SIZE);
          const startTz = Math.floor((lp.z - halfHM) / TILE_SIZE);
          const endTz = Math.ceil((lp.z + halfHM) / TILE_SIZE);

          const tilePx = TILE_SIZE * PX_PER_METER;
          for (let tz = startTz; tz <= endTz; tz++) {
            const wz = (tz + 0.5) * TILE_SIZE;
            const sy = cy + (wz - lp.z) * PX_PER_METER - tilePx * 0.5;
            for (let tx = startTx; tx <= endTx; tx++) {
              const wx = (tx + 0.5) * TILE_SIZE;
              const sx = cx + (wx - lp.x) * PX_PER_METER - tilePx * 0.5;
              const cell = getTileAtWorld(wx, wz, lp.floor);
              ctx.fillStyle = resolveTileColor(cell.kind, wx, wz, lp.floor);
              ctx.fillRect(Math.floor(sx), Math.floor(sy), Math.ceil(tilePx) + 1, Math.ceil(tilePx) + 1);
            }
          }

          // Server-synced Day/Night atmosphere tint & cave darkness
          const cycleElapsed = computeServerCycleElapsedSec(
            Date.now() + s.serverClockOffsetMs,
            s.dayNightCycleSeconds
          );
          const dn = computeDayNightState(cycleElapsed, {
            cycleSeconds: s.dayNightCycleSeconds,
            isSurface: lp.floor === 0,
            lampsEnabled: true,
            flickerSec: now * 0.001,
          });
          if (lp.floor < 0) {
            ctx.fillStyle = 'rgba(6, 10, 20, 0.44)';
            ctx.fillRect(0, 0, w, h);
          } else if (dn.nightMix > 0.05) {
            ctx.fillStyle = `rgba(9, 16, 36, ${(dn.nightMix * 0.46).toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
          } else if (dn.twilightMix > 0.05) {
            ctx.fillStyle = `rgba(217, 119, 6, ${(dn.twilightMix * 0.12).toFixed(3)})`;
            ctx.fillRect(0, 0, w, h);
          }

          // Warm emissive lantern/stair glow pools (0 WebGL lights needed!)
          const stairs = getWorldStairs(lp.floor);
          if (dn.nightMix > 0.1 || lp.floor < 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const st of stairs) {
              const sx = cx + (st.fromX - lp.x) * PX_PER_METER;
              const sy = cy + (st.fromZ - lp.z) * PX_PER_METER;
              if (sx < -120 || sx > w + 120 || sy < -120 || sy > h + 120) continue;
              const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
              g.addColorStop(0, 'rgba(255, 175, 75, 0.34)');
              g.addColorStop(1, 'rgba(255, 140, 40, 0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(sx, sy, 90, 0, Math.PI * 2);
              ctx.fill();
            }
            for (const lm of WORLD_LANDMARKS) {
              if (normalizeFloor(lm.floor) !== lp.floor) continue;
              const sx = cx + (lm.x - lp.x) * PX_PER_METER;
              const sy = cy + (lm.z - lp.z) * PX_PER_METER;
              if (sx < -150 || sx > w + 150 || sy < -150 || sy > h + 150) continue;
              const g = ctx.createRadialGradient(sx, sy, 6, sx, sy, 120);
              g.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
              g.addColorStop(1, 'rgba(251, 191, 36, 0)');
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(sx, sy, 120, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Active click-to-walk path
          if (s.activeWalkPath.length > 0) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            for (const wp of s.activeWalkPath) {
              ctx.lineTo(cx + (wp.x - lp.x) * PX_PER_METER, cy + (wp.z - lp.z) * PX_PER_METER);
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Loot bags
          for (const bag of s.lootBags) {
            if (normalizeFloor(bag.floor) !== lp.floor) continue;
            const sx = cx + (bag.x - lp.x) * PX_PER_METER;
            const sy = cy + (bag.z - lp.z) * PX_PER_METER;
            if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }

          // NPCs
          ctx.font = '600 11px sans-serif';
          ctx.textAlign = 'center';
          for (const npc of WORLD_NPCS) {
            if (normalizeFloor(npc.floor) !== lp.floor) continue;
            const sx = cx + (npc.x - lp.x) * PX_PER_METER;
            const sy = cy + (npc.z - lp.z) * PX_PER_METER;
            if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath();
            ctx.arc(sx, sy, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#bae6fd';
            ctx.fillText(npc.name, sx, sy - 14);
          }

          // Monsters
          for (const m of s.monsters) {
            if (m.state === 'dead' || normalizeFloor(m.floor) !== lp.floor) continue;
            const sx = cx + (m.x - lp.x) * PX_PER_METER;
            const sy = cy + (m.z - lp.z) * PX_PER_METER;
            if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;
            const tpl = MONSTER_TEMPLATES[m.templateId];
            const isBoss = Boolean(m.isBoss || tpl?.isBoss);
            const isTarget = s.targetId === m.id;
            const r = isBoss ? 14 : 9.5;

            if (isTarget) {
              ctx.strokeStyle = '#ef4444';
              ctx.lineWidth = 2.5;
              ctx.strokeRect(sx - r - 4, sy - r - 4, (r + 4) * 2, (r + 4) * 2);
            }
            ctx.fillStyle = isBoss ? '#b91c1c' : m.state === 'chase' || m.state === 'attack' ? '#ef4444' : '#f97316';
            ctx.beginPath();
            ctx.arc(sx, sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = isBoss ? '#fde047' : '#fef2f2';
            ctx.lineWidth = isBoss ? 2.5 : 1.5;
            ctx.stroke();

            const hpFrac = m.maxHp > 0 ? Math.max(0, Math.min(1, m.hp / m.maxHp)) : 0;
            const bw = isBoss ? 44 : 32;
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(sx - bw * 0.5, sy - r - 10, bw, 4);
            ctx.fillStyle = hpFrac > 0.5 ? '#22c55e' : hpFrac > 0.25 ? '#eab308' : '#ef4444';
            ctx.fillRect(sx - bw * 0.5, sy - r - 10, bw * hpFrac, 4);
            ctx.fillStyle = isBoss ? '#fde047' : '#f8fafc';
            ctx.fillText(m.name, sx, sy - r - 14);
          }

          // Remote players
          for (const p of s.players) {
            if (p.id === s.selfId || normalizeFloor(p.floor) !== lp.floor) continue;
            const sx = cx + (p.x - lp.x) * PX_PER_METER;
            const sy = cy + (p.z - lp.z) * PX_PER_METER;
            if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;
            ctx.fillStyle = '#2563eb';
            ctx.beginPath();
            ctx.arc(sx, sy, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#93c5fd';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#dbeafe';
            ctx.fillText(p.name, sx, sy - 15);
          }

          // Local hero
          if (s.enteredWorld) {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.arc(cx, cy, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ecfdf5';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            const dirX = Math.sin(lp.rotY) * 14;
            const dirZ = Math.cos(lp.rotY) * 14;
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + dirX, cy + dirZ);
            ctx.stroke();

            const selfHpFrac = s.playerMaxHp > 0 ? Math.max(0, Math.min(1, s.playerHp / s.playerMaxHp)) : 1;
            ctx.fillStyle = 'rgba(0,0,0,0.8)';
            ctx.fillRect(cx - 22, cy - 22, 44, 5);
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(cx - 22, cy - 22, 44 * selfHpFrac, 5);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(s.playerName || 'Hero', cx, cy - 27);
          }

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.enteredWorld) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const wx = localPosRef.current.x + (clickX - rect.width * 0.5) / PX_PER_METER;
    const wz = localPosRef.current.z + (clickY - rect.height * 0.5) / PX_PER_METER;

    for (const m of s.monsters) {
      if (m.state === 'dead' || normalizeFloor(m.floor) !== localPosRef.current.floor) continue;
      if (Math.hypot(m.x - wx, m.z - wz) <= 1.25) {
        s.onSelectEntity('monster', m.id, true);
        return;
      }
    }
    for (const npc of WORLD_NPCS) {
      if (normalizeFloor(npc.floor) !== localPosRef.current.floor) continue;
      if (Math.hypot(npc.x - wx, npc.z - wz) <= 1.25) {
        s.onSelectEntity('npc', npc.id, false);
        return;
      }
    }
    for (const bag of s.lootBags) {
      if (normalizeFloor(bag.floor) !== localPosRef.current.floor) continue;
      if (Math.hypot(bag.x - wx, bag.z - wz) <= 1.1) {
        s.onSelectEntity('loot', bag.id, false);
        return;
      }
    }
    for (const p of s.players) {
      if (p.id === s.selfId || normalizeFloor(p.floor) !== localPosRef.current.floor) continue;
      if (Math.hypot(p.x - wx, p.z - wz) <= 1.2) {
        s.onSelectEntity('player', p.id, false);
        return;
      }
    }
    s.onGroundClick(wx, wz);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="tactical-2d-fallback-canvas"
      onClick={handleCanvasClick}
      className="fixed inset-0 z-0 h-full w-full cursor-crosshair touch-none"
    />
  );
};
