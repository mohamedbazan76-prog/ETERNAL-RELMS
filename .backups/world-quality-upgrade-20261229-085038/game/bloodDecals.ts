import * as THREE from 'three';
import type { BloodMode } from './graphicsSettings';
import type { FloorId } from '../shared/gameData';

export type BloodKind = 'blood' | 'ooze' | 'ichor' | 'bone_dust' | 'sparks';

export interface BloodPalette {
  kind: BloodKind;
  hex: number;
}

export interface DecalSpawnParams {
  spawn: boolean;
  scale: number;
  lifetime: number;
  opacity: number;
}

export const MAX_BLOOD_DECALS = 96;

/**
 * Classifies a monster's ground splatter palette by creature nature.
 * Kept tasteful and general-audience friendly (stylized pixel-fantasy colors).
 */
export function classifyBloodPalette(templateId: string): BloodPalette {
  const id = templateId.toLowerCase();

  // Spirits, ghosts, elementals & arcane shades -> ethereal sparks
  if (
    id.includes('ghost') ||
    id.includes('spirit') ||
    id.includes('wraith') ||
    id.includes('wisp') ||
    id.includes('specter') ||
    id.includes('djinn') ||
    id.includes('shade') ||
    id.includes('banshee') ||
    id.includes('mirage') ||
    id.includes('elemental')
  ) {
    return { kind: 'sparks', hex: 0x38bdf8 };
  }

  // Skeletons, mummies, golems, stone constructs & pharaohs -> bone fragments & desert dust
  if (
    id.includes('skeleton') ||
    id.includes('bone') ||
    id.includes('mummy') ||
    id.includes('pharaoh') ||
    id.includes('lich') ||
    id.includes('golem') ||
    id.includes('statue') ||
    id.includes('colossus') ||
    id.includes('sphinx') ||
    id.includes('sandstone') ||
    id.includes('obelisk') ||
    id.includes('guardian')
  ) {
    return { kind: 'bone_dust', hex: 0xb5a482 };
  }

  // Demons, void, shadow, tar & obsidian horrors -> dark ichor
  if (
    id.includes('demon') ||
    id.includes('devil') ||
    id.includes('shadow') ||
    id.includes('void') ||
    id.includes('tar') ||
    id.includes('obsidian') ||
    id.includes('hell') ||
    id.includes('magma') ||
    id.includes('abyss')
  ) {
    return { kind: 'ichor', hex: 0x2a1433 };
  }

  // Spiders, scarabs, scorpions, slimes & swamp/marsh creatures -> green ooze
  if (
    id.includes('spider') ||
    id.includes('scarab') ||
    id.includes('scorpion') ||
    id.includes('slime') ||
    id.includes('ooze') ||
    id.includes('venom') ||
    id.includes('viper') ||
    id.includes('cobra') ||
    id.includes('marsh') ||
    id.includes('swamp') ||
    id.includes('bog') ||
    id.includes('hydra') ||
    id.includes('rot') ||
    id.includes('leech') ||
    id.includes('croc') ||
    id.includes('insect') ||
    id.includes('locust')
  ) {
    return { kind: 'ooze', hex: 0x2e6f2b };
  }

  // Beasts, humanoids, orcs, trolls, dragons, raiders -> crimson blood
  return { kind: 'blood', hex: 0x8b1e1e };
}

export function computeDecalSpawnParams(bloodMode: BloodMode, isDeath: boolean): DecalSpawnParams {
  if (bloodMode === 'off') {
    return { spawn: false, scale: 0, lifetime: 0, opacity: 0 };
  }
  if (bloodMode === 'reduced') {
    return {
      spawn: true,
      scale: isDeath ? 0.85 : 0.44,
      lifetime: isDeath ? 9.5 : 5.5,
      opacity: 0.48,
    };
  }
  return {
    spawn: true,
    scale: isDeath ? 1.48 : 0.72,
    lifetime: isDeath ? 18 : 11,
    opacity: 0.78,
  };
}

interface DecalSlot {
  active: boolean;
  floor: FloorId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  baseScale: number;
  age: number;
  lifetime: number;
  color: THREE.Color;
}

function createSplatterTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 64, 64);

  // Soft irregular organic main puddle
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 24);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.fill();

  // Outer stylized droplets
  const drops = [
    [16, 20, 6],
    [49, 22, 5],
    [46, 48, 7],
    [18, 44, 5],
    [32, 11, 4],
    [53, 35, 3.5],
    [11, 33, 4],
    [31, 54, 4.5],
  ];
  for (const [dx, dy, r] of drops) {
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pooled instanced decal renderer for Tibia-style ground hit splatters & death pools.
 * Zero collision, zero per-frame allocations, respects FloorId and BloodMode.
 */
export class BloodDecalPool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geo: THREE.PlaneGeometry;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly tex: THREE.CanvasTexture | null;
  private readonly slots: DecalSlot[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private currentOpacity = 0.78;
  private activeCount = 0;

  constructor(maxDecals = MAX_BLOOD_DECALS) {
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.geo.rotateX(-Math.PI / 2);
    this.tex = createSplatterTexture();
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.tex ?? undefined,
      transparent: true,
      opacity: this.currentOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, maxDecals);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;

    for (let i = 0; i < maxDecals; i++) {
      this.slots.push({
        active: false,
        floor: 0,
        x: 0,
        y: 0,
        z: 0,
        rotY: 0,
        baseScale: 1,
        age: 0,
        lifetime: 1,
        color: new THREE.Color(0x8b1e1e),
      });
    }
  }

  public spawn(
    templateId: string,
    x: number,
    y: number,
    z: number,
    floor: FloorId,
    isDeath: boolean,
    bloodMode: BloodMode
  ): boolean {
    const params = computeDecalSpawnParams(bloodMode, isDeath);
    if (!params.spawn) return false;
    this.currentOpacity = params.opacity;
    this.mat.opacity = params.opacity;

    const pal = classifyBloodPalette(templateId);
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;

    const jitterX = ((this.cursor * 37) % 11 - 5) * 0.045;
    const jitterZ = ((this.cursor * 53) % 11 - 5) * 0.045;
    slot.active = true;
    slot.floor = floor;
    slot.x = x + jitterX;
    slot.y = y + 0.045;
    slot.z = z + jitterZ;
    slot.rotY = (this.cursor * 2.39996) % (Math.PI * 2);
    slot.baseScale = params.scale * (0.9 + ((this.cursor * 19) % 7) * 0.04);
    slot.age = 0;
    slot.lifetime = params.lifetime;
    slot.color.setHex(pal.hex);
    if (this.activeCount < this.slots.length) this.activeCount++;
    return true;
  }

  public clear() {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
    }
    this.activeCount = 0;
    this.mesh.count = 0;
  }

  public update(dt: number, activeFloor: FloorId, bloodMode: BloodMode) {
    if (bloodMode === 'off') {
      if (this.mesh.count !== 0 || this.activeCount > 0) {
        this.clear();
      }
      return;
    }
    const targetOpacity = bloodMode === 'reduced' ? 0.48 : 0.78;
    if (Math.abs(this.mat.opacity - targetOpacity) > 0.01) {
      this.mat.opacity = targetOpacity;
    }

    let writeIdx = 0;
    let aliveSlots = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.lifetime) {
        s.active = false;
        continue;
      }
      aliveSlots++;
      if (s.floor !== activeFloor) continue;

      const t = s.age / s.lifetime;
      const fade = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      const sc = s.baseScale * (t < 0.08 ? 0.55 + (t / 0.08) * 0.45 : 0.85 + 0.15 * fade);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, s.rotY, 0);
      this.dummy.scale.set(sc, 1, sc);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(writeIdx, this.dummy.matrix);
      this.tmpColor.copy(s.color).multiplyScalar(0.55 + 0.45 * fade);
      this.mesh.setColorAt(writeIdx, this.tmpColor);
      writeIdx++;
    }
    this.activeCount = aliveSlots;
    this.mesh.count = writeIdx;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public dispose() {
    this.geo.dispose();
    this.mat.dispose();
    this.tex?.dispose();
  }
}
