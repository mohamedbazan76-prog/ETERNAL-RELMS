import * as THREE from 'three';
import {
  ELDORIA_SAFE_RADIUS,
  type GraphicsQuality,
} from '../shared/gameData';
import { buildCathedralFloorProps } from './cathedralProps';
import { populateRichCaveDecorations } from './caveDecorations';
import type { CaveLightNode } from '../shared/caveDecorationPlan';
import { buildIceContinentProps, buildRimepeakCaveProps } from './iceContinentProps';
import { buildFiveCitiesProps } from './fiveCitiesProps';
import { buildIronfistCampProps } from './ironfistProps';
import {
  FLOOR_IDS,
  GRID_HEIGHT,
  GRID_MAX_TZ,
  GRID_MIN_TX,
  GRID_MIN_TZ,
  GRID_WIDTH,
  TILE_SIZE,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WORLD_DIG_SPOTS,
  WORLD_NPCS,
  WORLD_ROPE_SPOTS,
  WORLD_SECRET_PASSAGES,
  WORLD_SIGNPOSTS,
  WORLD_TRAPS,
  WORLD_TREASURE_CHESTS,
  getGridCells,
  getWorldStairs,
  gridToWorld,
  isSecretPassageOpen,
  tileElevationY,
  type FloorId,
} from '../shared/worldGrid';
import type { ProceduralMaterialLibrary } from './materials';
import { createNpcModel, type NpcRole } from './models';
import {
  buildLanternGlowPools,
  classifyCaveTheme,
  createCaveGlowPoolTexture,
  createEgyptMaterialPack,
  populateCaveBeautification,
  populateEgyptBeautification,
  populateEldoriaBeautification,
  populateOtherRegionsBeautification,
  type EgyptMaterialPack,
  type LanternPoolEntry,
} from './worldBeautifier';
import {
  createArchedGravestoneGeo,
  createCaveSpireGeo,
  createCurvedCapeGeo,
  createCurvedNavalHullGeo,
  createLathedBarrelGeo,
  createMultiBladeGrassGeo,
  createPalmCanopyGeo,
  createPalmTrunkGeo,
  createPineFoliageGeo,
  createSculptedFoliageClusterGeo,
  createSculptedRockGeo,
  createSculptedTreeTrunkGeo,
  createTaperedTubeGeo,
  mergeGeometryGroup,
  mergeStaticChildrenByMaterial,
} from './sculptGeo';

export interface BuildingLodEntry {
  lod: THREE.LOD;
  x: number;
  z: number;
}

export interface WorldNpcEntry {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  x: number;
  z: number;
  floor: FloorId;
  baseRotY: number;
}

export interface InstancedFlamesBundle {
  mesh: THREE.InstancedMesh;
  entries: { x: number; y: number; z: number; scale: number }[];
}

export interface WorldChunkEntry {
  group: THREE.Group;
  cx: number;
  cz: number;
  radius: number;
}

export interface TreasureChestVisual {
  id: string;
  floor: FloorId;
  x: number;
  z: number;
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowMesh: THREE.Mesh;
  openProgress: number;
  opened: boolean;
}

export interface BuiltWorld {
  group: THREE.Group;
  floorGroups: Record<FloorId, THREE.Group>;
  chunksByFloor: Record<FloorId, WorldChunkEntry[]>;
  ensureFloorBuilt: (floorId: FloorId) => boolean;
  isFloorBuilt: (floorId: FloorId) => boolean;
  regionArchGroups: {
    static: THREE.Group;
    far: THREE.Group;
    harbor: THREE.Group;
    solis: THREE.Group;
    aether: THREE.Group;
    darkwood: THREE.Group;
    iceContinent: THREE.Group;
    fiveCities: THREE.Group;
    egypt: THREE.Group;
    egyptSouth: THREE.Group;
    egyptMid: THREE.Group;
    egyptNorth: THREE.Group;
  };
  updateAurora?: (elapsedSec: number) => void;
  setSecretPassageVisual: (id: string, open: boolean) => void;
  collidableMeshesByFloor: Record<FloorId, THREE.Object3D[]>;
  npcHitProxies: THREE.Mesh[];
  npcRigs: WorldNpcEntry[];
  buildingLods: BuildingLodEntry[];
  instancedFlames?: InstancedFlamesBundle;
  groundPlane: THREE.Mesh;
  animatedProps: THREE.Object3D[];
  treasureChests: TreasureChestVisual[];
  torchPositions: THREE.Vector3[];
  torchPositionsByFloor: Record<FloorId, THREE.Vector3[]>;
  caveLightNodesByFloor: Record<FloorId, CaveLightNode[]>;
  lanternPoolMat?: THREE.MeshBasicMaterial;
  caveLampGroups?: Partial<Record<FloorId, THREE.Group>>;
  dispose: () => void;
}

function levelToY(level: -1 | 0 | 1): number {
  if (level === 1) return 1.5;
  if (level === -1) return -1.2;
  return 0;
}

function hash2d(x: number, z: number): number {
  const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

interface MedievalBuildingSpec {
  tx1: number;
  tz1: number;
  tx2: number;
  tz2: number;
  level: -1 | 0 | 1;
  doorSide: 'north' | 'south' | 'east' | 'west';
  signColor: number;
  roofStyle?: 'clay' | 'slate' | 'azure';
  wallStyle?: 'timber' | 'marble';
  hasSpire?: boolean;
  hasChimney?: boolean;
}

/**
 * Transforms an Eldoria tile-walled building footprint into a cohesive medieval half-timbered structure
 * with stucco & oak-beam upper facades, glowing leaded-glass windows, pitched terracotta eaves roofs,
 * a rear half-timbered gable attic + chimney, and a pitched entrance porch with hanging signboard —
 * while keeping the walkable interior courtyard 100% open & visible to the 3rd-person camera.
 */
function buildMedievalBuildingSuperstructure(
  spec: MedievalBuildingSpec,
  libs: ProceduralMaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  const baseY = levelToY(spec.level);

  // Tile bounds in world space: tile tx spans [tx*2, (tx+1)*2]
  const minX = spec.tx1 * TILE_SIZE;
  const maxX = (spec.tx2 + 1) * TILE_SIZE;
  const minZ = spec.tz1 * TILE_SIZE;
  const maxZ = (spec.tz2 + 1) * TILE_SIZE;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const widthX = maxX - minX;
  const depthZ = maxZ - minZ;

  // Exact doorway center matching worldGrid.ts buildWalledRoom (mx & mx-1 => centered at mx * TILE_SIZE)
  const mx = Math.floor((spec.tx1 + spec.tx2) / 2);
  const mz = Math.floor((spec.tz1 + spec.tz2) / 2);
  const doorWorldX = mx * TILE_SIZE;
  const doorWorldZ = mz * TILE_SIZE;

  const wallTopY = baseY + 2.25;
  const fasciaH = 1.55;
  const fasciaCenterY = wallTopY + fasciaH * 0.5 - 0.12;
  const eaveTopY = wallTopY + fasciaH - 0.12;
  const roofMat =
    spec.roofStyle === 'azure'
      ? libs.aetherRoofAzureMat
      : spec.roofStyle === 'slate'
      ? libs.roofSlate
      : libs.roofTile;
  const upperWallMat = spec.wallStyle === 'marble' ? libs.aetherMarbleMat : libs.plasterTimberMat;
  const trimBeamMat = spec.wallStyle === 'marble' ? libs.carvedTrimMat : libs.worldTimber;

  // 1. Grounded Stone Foundation Plinth + Half-Timbered Upper Story Fascia on all 4 walls
  const addWallFascia = (
    x: number,
    z: number,
    len: number,
    rotY: number,
    hasDoorGap: boolean,
    doorOffsetAlongLen: number
  ) => {
    const wallThick = TILE_SIZE + 0.18;
    const beamMat = trimBeamMat;
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const outX = Math.sin(rotY);
    const outZ = Math.cos(rotY);

    const isSouthFront = hasDoorGap && Math.abs(rotY) < 0.01;
    const localFasciaH = isSouthFront ? 0.68 : fasciaH;
    const localFasciaCenterY = wallTopY + localFasciaH * 0.5 - 0.12;

    if (!hasDoorGap) {
      // Grounded dressed-stone foundation plinth skirting the base of the wall
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(len + 0.16, 0.46, wallThick + 0.14),
        libs.carvedTrimMat
      );
      plinth.position.set(x, baseY + 0.23, z);
      plinth.rotation.y = rotY;
      plinth.receiveShadow = true;
      g.add(plinth);

      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(len, fasciaH, wallThick),
        upperWallMat
      );
      fascia.position.set(x, fasciaCenterY, z);
      fascia.rotation.y = rotY;
      fascia.castShadow = true;
      fascia.receiveShadow = true;
      g.add(fascia);

      // Horizontal dark oak jetty sill beam separating lower stone from upper half-timber
      const sill = new THREE.Mesh(new THREE.BoxGeometry(len + 0.28, 0.26, wallThick + 0.26), beamMat);
      sill.position.set(x, wallTopY - 0.05, z);
      sill.rotation.y = rotY;
      g.add(sill);
    } else {
      // Split fascia & stone foundation plinth left & right around the 4m walkable doorway gap
      const gapHalf = TILE_SIZE + 0.05;
      const leftLen = len * 0.5 + doorOffsetAlongLen - gapHalf;
      const rightLen = len * 0.5 - doorOffsetAlongLen - gapHalf;
      const addSeg = (localOffset: number, segLen: number) => {
        if (segLen <= 0.3) return;
        const wx = x + cosR * localOffset;
        const wz = z - sinR * localOffset;
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(segLen + 0.08, 0.46, wallThick + 0.14),
          libs.carvedTrimMat
        );
        plinth.position.set(wx, baseY + 0.23, wz);
        plinth.rotation.y = rotY;
        plinth.receiveShadow = true;

        const seg = new THREE.Mesh(
          new THREE.BoxGeometry(segLen, localFasciaH, wallThick),
          upperWallMat
        );
        seg.position.set(wx, localFasciaCenterY, wz);
        seg.rotation.y = rotY;
        seg.castShadow = true;
        seg.receiveShadow = true;
        const sill = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.14, 0.26, wallThick + 0.24), beamMat);
        sill.position.set(wx, wallTopY - 0.05, wz);
        sill.rotation.y = rotY;
        g.add(plinth, seg, sill);
        if (isSouthFront) {
          // Slim non-occluding sloped roof trim crowning the lowered south parapet walls
          const coping = new THREE.Mesh(
            new THREE.BoxGeometry(segLen + 0.26, 0.24, wallThick + 0.38),
            roofMat
          );
          coping.position.set(wx, wallTopY + localFasciaH - 0.04, wz);
          coping.rotation.y = rotY;
          coping.castShadow = true;
          coping.receiveShadow = true;
          g.add(coping);
        }
      };
      addSeg(-len * 0.5 + leftLen * 0.5, leftLen);
      addSeg(len * 0.5 - rightLen * 0.5, rightLen);

      // Heavy timber doorway jamb posts, diagonal knee braces, lintel & pitched porch gable (preserves full 4m walkway)
      const dx = x + cosR * doorOffsetAlongLen;
      const dz = z - sinR * doorOffsetAlongLen;
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 2 + 0.68, 0.54, wallThick + 0.34), beamMat);
      lintel.position.set(dx, baseY + (isSouthFront ? 3.12 : 3.46), dz);
      lintel.rotation.y = rotY;
      lintel.castShadow = true;

      for (const side of [-1, 1]) {
        const postOff = doorOffsetAlongLen + side * (TILE_SIZE + 0.06);
        const px = x + cosR * postOff + outX * (wallThick * 0.42);
        const pz = z - sinR * postOff + outZ * (wallThick * 0.42);
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.35, 0.36), beamMat);
        jamb.position.set(px, baseY + 1.68, pz);
        jamb.rotation.y = rotY;
        jamb.castShadow = true;

        const jambBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.44), libs.carvedTrimMat);
        jambBase.position.set(px, baseY + 0.22, pz);
        jambBase.rotation.y = rotY;

        // Angled oak knee brace supporting the doorway lintel
        const braceOff = doorOffsetAlongLen + side * (TILE_SIZE - 0.22);
        const bx = x + cosR * braceOff + outX * (wallThick * 0.42);
        const bz = z - sinR * braceOff + outZ * (wallThick * 0.42);
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.24), beamMat);
        brace.position.set(bx, baseY + 2.98, bz);
        brace.rotation.order = 'YXZ';
        brace.rotation.y = rotY;
        brace.rotation.z = side * 0.66;
        g.add(jamb, jambBase, brace);
      }

      const porchRoof = new THREE.Mesh(new THREE.ConeGeometry(2.38, 1.04, 4), roofMat);
      const porchCenterY = isSouthFront ? wallTopY + 1.02 : eaveTopY + 0.42;
      porchRoof.position.set(dx + outX * 1.48, porchCenterY, dz + outZ * 1.48);
      porchRoof.rotation.y = rotY + Math.PI / 4;
      porchRoof.scale.set(1.12, 1, 0.54);
      porchRoof.castShadow = true;

      // Hanging wrought-iron signboard beside the doorway
      const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.35), libs.darkIron);
      signArm.position.set(dx + outX * 1.45, baseY + 3.25, dz + outZ * 1.45);
      signArm.rotation.y = rotY;
      const signBoardMat = new THREE.MeshStandardMaterial({
        color: spec.signColor,
        roughness: 0.66,
        metalness: 0.16,
      });
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.08), signBoardMat);
      signBoard.position.set(dx + outX * 1.82, baseY + 2.86, dz + outZ * 1.82);
      signBoard.rotation.y = rotY + Math.PI / 2;
      const signTrim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.12), libs.goldMetal);
      signTrim.position.set(dx + outX * 1.82, baseY + 3.16, dz + outZ * 1.82);
      signTrim.rotation.y = rotY + Math.PI / 2;

      g.add(lintel, porchRoof, signArm, signBoard, signTrim);
    }

    // Tudor oak jetty corbel brackets under the overhanging sill beam
    const corbelCount = Math.max(3, Math.floor(len / 3.4));
    for (let i = 0; i < corbelCount; i++) {
      const t = (i + 0.5) / corbelCount;
      const localOff = (t - 0.5) * (len - 2.2);
      if (hasDoorGap && Math.abs(localOff - doorOffsetAlongLen) < 2.6) continue;
      const cxPos = x + cosR * localOff + outX * (wallThick * 0.5 + 0.06);
      const czPos = z - sinR * localOff + outZ * (wallThick * 0.5 + 0.06);
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.28), beamMat);
      corbel.position.set(cxPos, wallTopY - 0.34, czPos);
      corbel.rotation.order = 'YXZ';
      corbel.rotation.y = rotY;
      corbel.rotation.x = 0.26;
      g.add(corbel);
    }

      if (!isSouthFront) {
        const windowCount = Math.max(2, Math.floor(len / 4.8));
        for (let i = 0; i < windowCount; i++) {
          const t = (i + 0.5) / windowCount;
          const localOff = (t - 0.5) * (len - 3.6);
          if (hasDoorGap && Math.abs(localOff - doorOffsetAlongLen) < 3.0) continue;
          const wx = x + cosR * localOff + outX * (wallThick * 0.5 + 0.04);
          const wz = z - sinR * localOff + outZ * (wallThick * 0.5 + 0.04);

          const pane = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.02, 0.1), libs.litWindowMat);
          pane.position.set(wx, fasciaCenterY, wz);
          pane.rotation.y = rotY;

          const winSill = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.14, 0.24), beamMat);
          winSill.position.set(wx + outX * 0.06, fasciaCenterY - 0.55, wz + outZ * 0.06);
          winSill.rotation.y = rotY;

          const winHeader = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 0.22), beamMat);
          winHeader.position.set(wx + outX * 0.05, fasciaCenterY + 0.56, wz + outZ * 0.05);
          winHeader.rotation.y = rotY;

          g.add(pane, winSill, winHeader);

          // Pair of slightly splayed dark-oak wooden shutters flanking each window
          for (const sSide of [-1, 1]) {
            const sOff = localOff + sSide * 0.72;
            const sx = x + cosR * sOff + outX * (wallThick * 0.5 + 0.09);
            const sz = z - sinR * sOff + outZ * (wallThick * 0.5 + 0.09);
            const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.0, 0.08), beamMat);
            shutter.position.set(sx, fasciaCenterY, sz);
            shutter.rotation.y = rotY - sSide * 0.18;
            g.add(shutter);
          }
        }
      }
  };

  // North wall (faces -Z, rotY = PI)
  addWallFascia(cx, minZ + 1, widthX, Math.PI, spec.doorSide === 'north', -(doorWorldX - cx));
  // South wall (faces +Z, rotY = 0)
  addWallFascia(cx, maxZ - 1, widthX, 0, spec.doorSide === 'south', doorWorldX - cx);
  // West wall (faces -X, rotY = -PI/2)
  addWallFascia(minX + 1, cz, depthZ, -Math.PI / 2, spec.doorSide === 'west', -(doorWorldZ - cz));
  // East wall (faces +X, rotY = PI/2)
  addWallFascia(maxX - 1, cz, depthZ, Math.PI / 2, spec.doorSide === 'east', doorWorldZ - cz);

  // 2. Heavy Timber Corner Pilasters + Dressed Stone Base Quoins at all 4 exterior corners
  const pilasterGeo = new THREE.BoxGeometry(0.46, fasciaH + 2.4, 0.46);
  const cornerBaseGeo = new THREE.BoxGeometry(0.62, 0.58, 0.62);
  for (const px of [minX + 0.08, maxX - 0.08]) {
    for (const pz of [minZ + 0.08, maxZ - 0.08]) {
      const p = new THREE.Mesh(pilasterGeo, libs.worldTimber);
      p.position.set(px, baseY + (fasciaH + 2.4) * 0.5, pz);
      p.castShadow = true;
      const cb = new THREE.Mesh(cornerBaseGeo, libs.carvedTrimMat);
      cb.position.set(px, baseY + 0.29, pz);
      g.add(p, cb);
    }
  }

  // 3. Sloped Overhanging Shingled Perimeter Eaves Roofs (45° mitered inner corners — zero jutting horns!)
  const eaveH = 1.15;
  const addEaveSlope = (x: number, z: number, len: number, rotY: number) => {
    const geo = new THREE.BoxGeometry(len + 0.72, 0.24, 2.65);
    const pos = geo.attributes.position;
    const inset = Math.min(2.42, len * 0.36);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) < 0) {
        const vx = pos.getX(i);
        pos.setX(i, vx > 0 ? vx - inset : vx + inset);
      }
    }
    geo.computeVertexNormals();
    const slope = new THREE.Mesh(geo, roofMat);
    slope.position.set(x, eaveTopY + 0.34, z);
    slope.rotation.order = 'YXZ';
    slope.rotation.y = rotY;
    slope.rotation.x = 0.42;
    slope.castShadow = true;
    slope.receiveShadow = true;
    g.add(slope);
  };
  addEaveSlope(cx, minZ + 1.05, widthX, Math.PI);
  if (spec.doorSide !== 'south') {
    addEaveSlope(cx, maxZ - 1.05, widthX, 0);
  }
  addEaveSlope(minX + 1.05, cz, depthZ, -Math.PI / 2);
  addEaveSlope(maxX - 1.05, cz, depthZ, Math.PI / 2);

  // 4. Full Pitched Half-Timbered Gable Roof Pavilion covering the REAR portion of each building
  // (gives unmistakable medieval roofline, gables, chimney & temple spire without hiding interior NPCs!)
  const rearDepth = Math.min(5.2, depthZ * 0.44);
  const rearWidth = widthX + 0.9;
  const rearCenterZ =
    spec.doorSide === 'south'
      ? minZ + rearDepth * 0.5 + 0.25
      : spec.doorSide === 'north'
      ? maxZ - rearDepth * 0.5 - 0.25
      : cz;
  const rearCenterX = spec.doorSide === 'east' ? minX + Math.min(5.0, widthX * 0.45) * 0.5 + 0.25 : cx;
  const gableW = spec.doorSide === 'east' ? Math.min(5.0, widthX * 0.45) : rearWidth;
  const gableD = spec.doorSide === 'east' ? depthZ + 0.9 : rearDepth;

  // Triangular pitched prism roof via ExtrudeGeometry
  const roofPeakH = spec.hasSpire ? 3.2 : 2.35;
  const ridgeAlongX = spec.doorSide !== 'east';
  const span = ridgeAlongX ? gableD : gableW;
  const length = ridgeAlongX ? gableW : gableD;

  const gableShape = new THREE.Shape();
  gableShape.moveTo(-span * 0.54, 0);
  gableShape.lineTo(0, roofPeakH);
  gableShape.lineTo(span * 0.54, 0);
  gableShape.closePath();

  const gableCore = new THREE.Mesh(
    new THREE.ExtrudeGeometry(gableShape, { depth: length - 0.35, bevelEnabled: false }),
    upperWallMat
  );
  gableCore.geometry.translate(0, 0, -(length - 0.35) * 0.5);
  if (ridgeAlongX) gableCore.rotation.y = Math.PI / 2;
  gableCore.position.set(rearCenterX, eaveTopY + 0.45, rearCenterZ);
  gableCore.castShadow = true;
  g.add(gableCore);

  // Twin sloped shingled roof planes capping the pitched gable
  const slopeLen = Math.hypot(span * 0.6, roofPeakH + 0.15);
  const slopeAngle = Math.atan2(roofPeakH, span * 0.54);
  for (const s of [-1, 1]) {
    const roofPlane = new THREE.Mesh(
      new THREE.BoxGeometry(length + 0.85, 0.26, slopeLen),
      roofMat
    );
    if (ridgeAlongX) {
      roofPlane.position.set(
        rearCenterX,
        eaveTopY + 0.45 + roofPeakH * 0.52,
        rearCenterZ + s * (span * 0.29)
      );
      roofPlane.rotation.x = s * slopeAngle;
    } else {
      roofPlane.rotation.order = 'YXZ';
      roofPlane.rotation.y = Math.PI / 2;
      roofPlane.position.set(
        rearCenterX + s * (span * 0.29),
        eaveTopY + 0.45 + roofPeakH * 0.52,
        rearCenterZ
      );
      roofPlane.rotation.x = s * slopeAngle;
    }
    roofPlane.castShadow = true;
    roofPlane.receiveShadow = true;
    g.add(roofPlane);

    // Clean dark-oak / carved-stone gable-end bargeboards meeting cleanly at the ridge apex
    const bargeLen = Math.hypot(span * 0.54, roofPeakH);
    for (const endSide of [-1, 1]) {
      const barge = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.24, bargeLen),
        trimBeamMat
      );
      if (ridgeAlongX) {
        barge.position.set(
          rearCenterX + endSide * (length * 0.5 + 0.3),
          eaveTopY + 0.45 + roofPeakH * 0.5,
          rearCenterZ + s * (span * 0.27)
        );
        barge.rotation.x = s * slopeAngle;
      } else {
        barge.rotation.order = 'YXZ';
        barge.rotation.y = Math.PI / 2;
        barge.position.set(
          rearCenterX + s * (span * 0.27),
          eaveTopY + 0.45 + roofPeakH * 0.5,
          rearCenterZ + endSide * (length * 0.5 + 0.3)
        );
        barge.rotation.x = s * slopeAngle;
      }
      g.add(barge);
    }
  }

  // Dark oak roof ridge beam
  const ridgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(ridgeAlongX ? length + 1.15 : 0.32, 0.32, ridgeAlongX ? 0.32 : length + 1.15),
    trimBeamMat
  );
  ridgeBeam.position.set(rearCenterX, eaveTopY + 0.48 + roofPeakH, rearCenterZ);
  g.add(ridgeBeam);

  // Optional Temple Spire / Sunburst Bell-Tower
  if (spec.hasSpire) {
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), upperWallMat);
    towerBase.position.set(rearCenterX, eaveTopY + roofPeakH + 0.8, rearCenterZ);
    towerBase.castShadow = true;
    const towerTrim = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.2, 2.42), trimBeamMat);
    towerTrim.position.set(rearCenterX, eaveTopY + roofPeakH + 1.88, rearCenterZ);
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 4), roofMat);
    spireRoof.rotation.y = Math.PI / 4;
    spireRoof.position.set(rearCenterX, eaveTopY + roofPeakH + 3.65, rearCenterZ);
    spireRoof.castShadow = true;
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), libs.goldMetal);
    finial.scale.set(0.75, 1.45, 0.75);
    finial.position.set(rearCenterX, eaveTopY + roofPeakH + 5.75, rearCenterZ);
    g.add(towerBase, towerTrim, spireRoof, finial);
  }

  // Optional Stone Chimney Stack with weathered flue pot
  if (spec.hasChimney) {
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 1.1), libs.stoneWall);
    chimney.position.set(
      rearCenterX + (ridgeAlongX ? length * 0.26 : 0.4),
      eaveTopY + roofPeakH + 0.45,
      rearCenterZ + (ridgeAlongX ? -0.4 : length * 0.24)
    );
    chimney.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 1.36), libs.carvedTrimMat);
    cap.position.set(chimney.position.x, chimney.position.y + 1.28, chimney.position.z);
    const fluePot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.42, 6), libs.carvedTrimMat);
    fluePot.position.set(chimney.position.x, chimney.position.y + 1.56, chimney.position.z);
    g.add(chimney, cap, fluePot);
  }

  // Suppress unused warning on eaveH
  void eaveH;
  return g;
}

type CityArchStyle = 'eldoria' | 'solis' | 'aetherport' | 'darkwood';

function buildCityGateArch(libs: ProceduralMaterialLibrary, style: CityArchStyle = 'eldoria'): THREE.Group {
  const g = new THREE.Group();
  const isAether = style === 'aetherport';
  const isSolis = style === 'solis';
  const isDarkwood = style === 'darkwood';

  const plinthMat = isAether ? libs.aetherMarbleMat : isDarkwood ? libs.caveObsidian : libs.stoneStairs;
  const pillarMat = isAether ? libs.aetherMarbleMat : isDarkwood ? libs.ruinSandstone : libs.stoneWall;
  const lintelMat = isAether ? libs.aetherMarbleMat : isDarkwood ? libs.ruinSandstone : libs.plasterTimberMat;
  const roofMat = isAether
    ? libs.aetherRoofAzureMat
    : isSolis
    ? libs.roofSlate
    : isDarkwood
    ? libs.caveObsidian
    : libs.roofTile;
  const trimMat = isAether ? libs.goldMetal : isSolis ? libs.bronzeMetal : libs.darkIron;

  const plinthGeo = new THREE.BoxGeometry(2.15, 0.78, 2.15);
  const pillarGeo = new THREE.BoxGeometry(1.65, 5.4, 1.65);
  for (const s of [-1, 1]) {
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(s * 3.15, 0.39, 0);
    plinth.receiveShadow = true;
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(s * 3.15, 2.95, 0);
    p.castShadow = true;
    p.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.34, 2.02), isAether ? libs.goldMetal : libs.stoneStairs);
    cap.position.set(s * 3.15, 5.5, 0);
    g.add(plinth, p, cap);

    if (isAether) {
      const columnShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.9, 10), libs.aetherMarbleMat);
      columnShaft.position.set(s * 2.42, 2.85, 0.78);
      const colRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 6, 12), libs.goldMetal);
      colRing.rotation.x = Math.PI / 2;
      colRing.position.set(s * 2.42, 5.2, 0.78);
      g.add(columnShaft, colRing);
    }
  }

  // Gatehouse bridge lintel + carved arch voussoirs + pitched roof
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.35, 1.38, 2.08), lintelMat);
  lintel.position.set(0, 5.58, 0);
  lintel.castShadow = true;
  lintel.receiveShadow = true;

  if (isAether || isSolis) {
    const archTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.16, 6, 16, Math.PI),
      isAether ? libs.goldMetal : libs.carvedTrimMat
    );
    archTrim.position.set(0, 4.82, 0.92);
    g.add(archTrim);
  }

  const keystone = new THREE.Mesh(
    new THREE.OctahedronGeometry(isAether ? 0.62 : 0.52, 0),
    isDarkwood ? libs.flameGlowMat : libs.goldMetal
  );
  keystone.scale.set(0.85, 1.25, 0.42);
  keystone.position.set(0, 5.65, 1.12);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.85, 2.25, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, 0.48);
  roof.position.set(0, 7.32, 0);
  roof.castShadow = true;

  if (isAether) {
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), libs.goldMetal);
    finial.scale.set(0.75, 1.5, 0.75);
    finial.position.set(0, 8.65, 0);
    g.add(finial);
  }

  // Raised iron/gilded portcullis teeth
  const barGeo = new THREE.CylinderGeometry(0.055, 0.04, 1.18, 6);
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(barGeo, trimMat);
    bar.position.set(i * 0.65, 4.42, 0);
    g.add(bar);
  }

  // Curved wrought-iron lantern brackets + glowing lanterns
  for (const s of [-1, 1]) {
    const bracket = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [s * 2.55, 4.3, 0.85],
          [s * 2.22, 4.45, 0.92],
          [s * 1.98, 4.2, 0.92],
        ],
        0.048,
        0.032,
        8,
        5
      ),
      trimMat
    );
    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.13, 0.44, 6),
      isDarkwood ? libs.flameGlowMat : libs.lanternGlowMat
    );
    housing.position.set(s * 1.98, 3.88, 0.92);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.22, 6), trimMat);
    cap.position.set(s * 1.98, 4.18, 0.92);
    g.add(bracket, housing, cap);
  }

  g.add(lintel, keystone, roof);
  return g;
}

function buildCornerWatchtower(
  libs: ProceduralMaterialLibrary,
  style: CityArchStyle = 'eldoria'
): { group: THREE.Group; flameLocalY: number } {
  const g = new THREE.Group();
  const isAether = style === 'aetherport';
  const isSolis = style === 'solis';
  const baseMat = isAether ? libs.aetherMarbleMat : libs.stoneWall;
  const plinthMat = isAether ? libs.carvedTrimMat : libs.stoneStairs;
  const roomMat = isAether ? libs.aetherMarbleMat : libs.plasterTimberMat;
  const roofMat = isAether ? libs.aetherRoofAzureMat : isSolis ? libs.roofSlate : libs.roofTile;

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.52, 2.8, 0.9, 8), plinthMat);
  plinth.position.y = 0.45;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.14, 2.46, 5.4, 8), baseMat);
  base.position.y = 3.2;
  base.castShadow = true;
  base.receiveShadow = true;

  if (isAether) {
    const beltTrim = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.12, 6, 16), libs.goldMetal);
    beltTrim.rotation.x = Math.PI / 2;
    beltTrim.position.y = 5.65;
    g.add(beltTrim);
  }

  // Overhang watch room with corbel ring
  const watchRoom = new THREE.Mesh(new THREE.CylinderGeometry(2.48, 2.38, 1.38, 8), roomMat);
  watchRoom.position.y = 6.35;
  watchRoom.castShadow = true;

  // Warm glowing watchtower windows
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.1), libs.litWindowMat);
    win.position.set(Math.sin(ang) * 2.36, 6.38, Math.cos(ang) * 2.36);
    win.rotation.y = ang;
    g.add(win);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.1, 3.35, 8), roofMat);
  roof.position.y = 8.62;
  roof.castShadow = true;

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.9, 6), libs.goldMetal);
  finial.position.y = 10.42;

  g.add(plinth, base, watchRoom, roof, finial);
  return { group: g, flameLocalY: 11.0 };
}

function buildBuildingLod1(spec: MedievalBuildingSpec, libs: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const baseY = levelToY(spec.level);
  const minX = spec.tx1 * TILE_SIZE;
  const maxX = (spec.tx2 + 1) * TILE_SIZE;
  const minZ = spec.tz1 * TILE_SIZE;
  const maxZ = (spec.tz2 + 1) * TILE_SIZE;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const widthX = maxX - minX;
  const depthZ = maxZ - minZ;
  const wallTopY = baseY + 2.25;
  const fasciaH = 1.55;
  const fasciaCenterY = wallTopY + fasciaH * 0.5 - 0.12;
  const eaveTopY = wallTopY + fasciaH - 0.12;
  const roofMat =
    spec.roofStyle === 'azure'
      ? libs.aetherRoofAzureMat
      : spec.roofStyle === 'slate'
      ? libs.roofSlate
      : libs.roofTile;
  const upperWallMat = spec.wallStyle === 'marble' ? libs.aetherMarbleMat : libs.plasterTimberMat;
  const wallThick = TILE_SIZE + 0.18;

  const addSimpleWall = (x: number, z: number, len: number, rotY: number, slim = false) => {
    const fh = slim ? 0.68 : fasciaH;
    const fy = wallTopY + fh * 0.5 - 0.12;
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(len, fh, wallThick), upperWallMat);
    fascia.position.set(x, fy, z);
    fascia.rotation.y = rotY;
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.35, slim ? 0.24 : 0.42, wallThick + (slim ? 0.28 : 0.65)),
      roofMat
    );
    roofCap.position.set(x, wallTopY + fh + (slim ? 0.04 : 0.08), z);
    roofCap.rotation.y = rotY;
    g.add(fascia, roofCap);
  };
  addSimpleWall(cx, minZ + 1, widthX, Math.PI);
  addSimpleWall(cx, maxZ - 1, widthX, 0, spec.doorSide === 'south');
  addSimpleWall(minX + 1, cz, depthZ, -Math.PI / 2);
  addSimpleWall(maxX - 1, cz, depthZ, Math.PI / 2);

  const rearDepth = Math.min(5.2, depthZ * 0.44);
  const rearWidth = widthX + 0.9;
  const rearCenterZ =
    spec.doorSide === 'south'
      ? minZ + rearDepth * 0.5 + 0.25
      : spec.doorSide === 'north'
      ? maxZ - rearDepth * 0.5 - 0.25
      : cz;
  const rearCenterX = spec.doorSide === 'east' ? minX + Math.min(5.0, widthX * 0.45) * 0.5 + 0.25 : cx;
  const gableW = spec.doorSide === 'east' ? Math.min(5.0, widthX * 0.45) : rearWidth;
  const gableD = spec.doorSide === 'east' ? depthZ + 0.9 : rearDepth;
  const roofPeakH = spec.hasSpire ? 3.2 : 2.35;
  const gableBox = new THREE.Mesh(
    new THREE.BoxGeometry(gableW, roofPeakH * 0.85, gableD),
    roofMat
  );
  gableBox.position.set(rearCenterX, eaveTopY + roofPeakH * 0.42, rearCenterZ);
  g.add(gableBox);

  if (spec.hasSpire) {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.9, 4.4, 4), roofMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(rearCenterX, eaveTopY + roofPeakH + 2.8, rearCenterZ);
    g.add(spire);
  }
  return g;
}

function buildBuildingLod2(spec: MedievalBuildingSpec, libs: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const baseY = levelToY(spec.level);
  const minX = spec.tx1 * TILE_SIZE;
  const maxX = (spec.tx2 + 1) * TILE_SIZE;
  const minZ = spec.tz1 * TILE_SIZE;
  const maxZ = (spec.tz2 + 1) * TILE_SIZE;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const widthX = maxX - minX;
  const depthZ = maxZ - minZ;
  const roofMat =
    spec.roofStyle === 'azure'
      ? libs.aetherRoofAzureMat
      : spec.roofStyle === 'slate'
      ? libs.roofSlate
      : libs.roofTile;
  const upperWallMat = spec.wallStyle === 'marble' ? libs.aetherMarbleMat : libs.plasterTimberMat;

  const block = new THREE.Mesh(new THREE.BoxGeometry(widthX, 3.6, depthZ), upperWallMat);
  block.position.set(cx, baseY + 1.8, cz);
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(widthX, depthZ) * 0.68, spec.hasSpire ? 4.8 : 2.2, 4),
    roofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(cx, baseY + 3.6 + (spec.hasSpire ? 2.4 : 1.1), cz);
  g.add(block, roof);
  return g;
}

function buildCentralFountain(
  libs: ProceduralMaterialLibrary,
  style: CityArchStyle = 'eldoria'
): THREE.Group {
  const g = new THREE.Group();
  const isAether = style === 'aetherport';
  const basinStoneMat = isAether ? libs.aetherMarbleMat : libs.carvedStoneMat;
  const trimStoneMat = isAether ? libs.aetherMarbleMat : libs.carvedTrimMat;

  const stepBaseGeo = new THREE.CylinderGeometry(3.2, 3.48, 0.28, 8);
  const stepUv = stepBaseGeo.attributes.uv;
  for (let i = 0; i < stepUv.count; i++) stepUv.setY(i, stepUv.getY(i) * 0.14);
  const stepBase = new THREE.Mesh(stepBaseGeo, trimStoneMat);
  stepBase.position.y = 0.14;
  stepBase.receiveShadow = true;

  const rimGeo = new THREE.CylinderGeometry(2.6, 2.78, 0.8, 8);
  const rimUv = rimGeo.attributes.uv;
  for (let i = 0; i < rimUv.count; i++) rimUv.setY(i, rimUv.getY(i) * 0.22);
  const rim = new THREE.Mesh(rimGeo, basinStoneMat);
  rim.position.y = 0.58;
  rim.castShadow = true;
  rim.receiveShadow = true;

  const rimCap = new THREE.Mesh(
    new THREE.TorusGeometry(2.48, 0.14, 6, 8),
    isAether ? libs.goldMetal : libs.carvedTrimMat
  );
  rimCap.rotation.x = Math.PI / 2;
  rimCap.rotation.z = Math.PI / 8;
  rimCap.position.y = 1.0;

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 8), libs.water);
  basin.position.y = 0.97;

  // Lathed carved stone fountain column & bowl
  const colPts = [
    new THREE.Vector2(0.88, 0.92),
    new THREE.Vector2(0.62, 1.35),
    new THREE.Vector2(0.42, 2.15),
    new THREE.Vector2(0.58, 2.48),
    new THREE.Vector2(1.22, 2.86),
    new THREE.Vector2(1.12, 2.98),
    new THREE.Vector2(0.28, 2.72),
    new THREE.Vector2(0.001, 2.72),
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(colPts, 12), basinStoneMat);
  pedestal.castShadow = true;

  const upperWater = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.06, 10), libs.water);
  upperWater.position.y = 2.94;

  // 4 arcing water jet streams spilling from upper bowl into lower basin
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const jet = new THREE.Mesh(
      createTaperedTubeGeo(
        [
          [cosA * 0.92, 2.88, sinA * 0.92],
          [cosA * 1.48, 2.55, sinA * 1.48],
          [cosA * 1.78, 1.72, sinA * 1.78],
          [cosA * 1.92, 0.98, sinA * 1.92],
        ],
        0.048,
        0.085,
        8,
        5
      ),
      libs.water
    );
    g.add(jet);
  }

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(isAether ? 0.54 : 0.48, 0),
    new THREE.MeshStandardMaterial({
      color: isAether ? 0x93c5fd : 0x67c3ea,
      emissive: isAether ? 0x0284c7 : 0x0b7fab,
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.3,
    })
  );
  crystal.position.y = 3.82;
  crystal.name = 'fountainCrystal';

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 8, 20), libs.goldMetal);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 3.82;
  halo.name = 'fountainHalo';

  // Animated water ripple ring shimmering on the main fountain basin surface
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const waterRipple = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.035, 6, 24), rippleMat);
  waterRipple.rotation.x = Math.PI / 2;
  waterRipple.position.y = 1.03;
  waterRipple.name = 'fountainRipple';

  // 4 carved stone buttress piers around the octagonal basin rim
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.9, 0.44), trimStoneMat);
    pier.position.set(Math.sin(ang) * 2.66, 0.56, Math.cos(ang) * 2.66);
    pier.rotation.y = ang;
    pier.castShadow = true;
    pier.receiveShadow = true;
    g.add(pier);
  }

  g.add(stepBase, rim, rimCap, basin, pedestal, upperWater, crystal, halo, waterRipple);
  return g;
}

function buildMarketStall(libs: ProceduralMaterialLibrary, stripeColor: number): THREE.Group {
  const g = new THREE.Group();
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.98, 1.08), libs.timber);
  counter.position.y = 0.49;
  counter.castShadow = true;
  counter.receiveShadow = true;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.1, 1.28), libs.woodFloor);
  counterTop.position.y = 1.0;
  g.add(counter, counterTop);

  const postGeo = new THREE.CylinderGeometry(0.065, 0.078, 2.55, 6);
  for (const sx of [-1.75, 1.75]) {
    for (const sz of [-0.42, 0.42]) {
      const post = new THREE.Mesh(postGeo, libs.timber);
      post.position.set(sx, 1.28, sz);
      post.castShadow = true;
      g.add(post);
    }
  }

  const awningMat = libs.clothMat.clone();
  awningMat.color.setHex(stripeColor);
  const awning = new THREE.Mesh(createCurvedCapeGeo(4.25, 4.35, 1.75, 0.05, 10, 4), awningMat);
  awning.position.set(0, 2.74, -0.78);
  awning.rotation.x = -Math.PI * 0.42;
  awning.castShadow = true;
  g.add(awning);

  // Hanging brass merchant lantern from front stall crossbeam
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), libs.lanternGlowMat);
  lantern.position.set(1.62, 2.15, 0.52);
  g.add(lantern);

  // Display crate, amphora jar, spice cloth roll, and potion vials
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.5), libs.timber);
  crate.position.set(-1.18, 1.24, 0);
  const clothRollMat = libs.clothMat.clone();
  clothRollMat.color.setHex(0xd97706);
  const clothRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.56, 8), clothRollMat);
  clothRoll.rotation.z = Math.PI / 2;
  clothRoll.position.set(-0.28, 1.18, -0.1);
  const vialMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });
  const manaVialMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });
  const vial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 7), vialMat);
  vial.position.set(0.92, 1.18, 0.08);
  const manaVial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 7), manaVialMat);
  manaVial.position.set(1.24, 1.16, 0.12);
  const vialNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 7), libs.goldMetal);
  vialNeck.position.set(0.92, 1.32, 0.08);
  const barrelProp = new THREE.Mesh(createLathedBarrelGeo(0.28, 0.68), libs.timber);
  barrelProp.position.set(-2.22, 0, 0.25);
  barrelProp.castShadow = true;
  g.add(crate, clothRoll, vial, manaVial, vialNeck, barrelProp);
  return g;
}

function buildGuildBanner(
  colorHex: number,
  libs: ProceduralMaterialLibrary,
  onBannerCloth?: (cloth: THREE.Object3D) => void
): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.7, 7), libs.darkIron);
  pole.position.y = 1.85;
  const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), libs.goldMetal);
  spearTip.position.y = 3.85;
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.32, 6), libs.goldMetal);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.y = 3.35;

  const bannerMat = libs.clothMat.clone();
  bannerMat.color.setHex(colorHex);
  const cloth = new THREE.Mesh(createCurvedCapeGeo(1.06, 1.02, 2.05, 0.065, 10, 8, true), bannerMat);
  cloth.position.set(0, 3.32, 0.08);
  cloth.rotation.y = Math.PI;
  cloth.castShadow = true;
  cloth.name = 'bannerSway';
  cloth.userData.phase = ((colorHex >> 4) & 0xff) * 0.07;
  cloth.userData.dynamicTransform = true;
  onBannerCloth?.(cloth);

  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), libs.goldMetal);
  crest.scale.set(0.85, 1.25, 0.26);
  crest.position.set(0, 2.48, 0.18);

  g.add(pole, spearTip, crossbar, cloth, crest);
  return g;
}

function buildSailingGalleon(libs: ProceduralMaterialLibrary, sailHex = 0xf5ebd6): THREE.Group {
  const ship = new THREE.Group();

  // Sculpted curved wooden naval hull & flush plank deck
  const hull = new THREE.Mesh(createCurvedNavalHullGeo(12.2, 4.3, 1.95, 12), libs.timber);
  hull.position.set(0, 0.72, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.16, 10.2), libs.woodFloor);
  deck.position.set(0, 1.66, -0.1);
  deck.receiveShadow = true;

  const quarterdeck = new THREE.Mesh(new THREE.BoxGeometry(3.65, 1.08, 3.5), libs.timber);
  quarterdeck.position.set(0, 2.15, -3.45);
  quarterdeck.castShadow = true;

  const sternWindow = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.62, 0.12), libs.litWindowMat);
  sternWindow.position.set(0, 2.18, -5.22);

  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 4.5, 6), libs.timber);
  bowsprit.rotation.x = Math.PI * 0.42;
  bowsprit.position.set(0, 2.38, 8.15);

  const prowCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), libs.goldMetal);
  prowCrest.scale.set(0.7, 1.35, 0.7);
  prowCrest.position.set(0, 1.72, 7.65);

  // Gunwale rails & coiled mooring ropes + deck cargo
  for (const sx of [-1.76, 1.76]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.44, 9.6), libs.darkIron);
    rail.position.set(sx, 1.9, -0.1);
    ship.add(rail);
  }
  const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 5, 10), libs.darkLeatherMat);
  ropeCoil.rotation.x = Math.PI / 2;
  ropeCoil.position.set(-1.1, 1.78, 3.1);
  const deckCrate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), libs.woodFloor);
  deckCrate.position.set(1.05, 2.08, 0.25);
  deckCrate.castShadow = true;

  // Twin oak masts with billowing curved canvas sails & staysail jib
  const sailMat = libs.clothMat.clone();
  sailMat.color.setHex(sailHex);
  const jibSail = new THREE.Mesh(createCurvedCapeGeo(0.25, 1.95, 3.6, 0.22, 6, 5), sailMat);
  jibSail.position.set(0, 4.95, 5.1);
  jibSail.rotation.x = -0.62;
  jibSail.castShadow = true;

  const mastConfigs: [number, number, number][] = [
    [1.6, 8.2, 4.2],
    [-2.4, 6.8, 3.4],
  ];
  for (const [mz, mh, sw] of mastConfigs) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, mh, 8), libs.timber);
    mast.position.set(0, 1.65 + mh * 0.5, mz);
    mast.castShadow = true;

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, sw + 0.6, 6), libs.timber);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, 1.65 + mh * 0.72, mz);

    const sail = new THREE.Mesh(createCurvedCapeGeo(sw, sw * 0.92, mh * 0.48, 0.35, 10, 8), sailMat);
    sail.position.set(0, 1.65 + mh * 0.72, mz + 0.22);
    sail.castShadow = true;

    const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.1, 4), libs.goldMetal);
    pennant.rotation.x = -Math.PI / 2;
    pennant.position.set(0, 1.65 + mh + 0.15, mz - 0.35);

    ship.add(mast, yard, sail, pennant);
  }

  // Stern Brass Lantern
  const sternLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), libs.flameGlowMat);
  sternLantern.position.set(0, 3.25, -5.3);

  ship.add(hull, deck, quarterdeck, sternWindow, bowsprit, prowCrest, ropeCoil, deckCrate, jibSail, sternLantern);
  return ship;
}

function buildLighthouseTower(libs: ProceduralMaterialLibrary, style: CityArchStyle = 'eldoria'): { group: THREE.Group; beacon: THREE.Mesh } {
  const g = new THREE.Group();
  const isAether = style === 'aetherport';
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(2.15, 2.6, 1.15, 8),
    isAether ? libs.aetherMarbleMat : libs.carvedTrimMat
  );
  base.position.y = 0.575;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.38, 1.98, 7.6, 8),
    isAether ? libs.aetherMarbleMat : libs.plasterTimberMat
  );
  shaft.position.y = 4.9;
  shaft.castShadow = true;
  if (isAether) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.1, 6, 16), libs.goldMetal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 6.4;
    g.add(ring);
  }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.86, 1.56, 0.44, 8), libs.darkIron);
  gallery.position.y = 8.9;
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.66, 0), libs.flameGlowMat);
  beacon.position.y = 9.75;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.82, 1.95, 8),
    isAether ? libs.aetherRoofAzureMat : libs.roofSlate
  );
  roof.position.y = 11.25;
  roof.castShadow = true;
  g.add(base, shaft, gallery, beacon, roof);
  return { group: g, beacon };
}

function buildAetherportFrigate(libs: ProceduralMaterialLibrary, sailHex = 0xfef3c7, trimHex = 0x0369a1): THREE.Group {
  const ship = new THREE.Group();

  // Sculpted flagship hull, raised forecastle, ornate stern captain's cabin & glowing gallery windows
  const keel = new THREE.Mesh(createCurvedNavalHullGeo(14.8, 4.9, 2.05, 14), libs.timber);
  keel.position.set(0, 0.72, 0);
  keel.castShadow = true;
  keel.receiveShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.18, 12.8), libs.woodFloor);
  deck.position.set(0, 1.7, -0.1);
  deck.receiveShadow = true;

  const forecastle = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.85, 3.2), libs.timber);
  forecastle.position.set(0, 2.1, 4.7);
  forecastle.castShadow = true;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.68, 4.0), libs.timber);
  cabin.position.set(0, 2.52, -4.5);
  cabin.castShadow = true;

  const trimBandMat = libs.clothMat.clone();
  trimBandMat.color.setHex(trimHex);
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.24, 4.25), trimBandMat);
  cabinRoof.position.set(0, 3.45, -4.5);

  // Captain's glowing mullioned stern gallery windows
  const sternWin = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.74, 0.14), libs.litWindowMat);
  sternWin.position.set(0, 2.65, -6.54);

  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 5.6, 7), libs.timber);
  bowsprit.rotation.x = Math.PI * 0.41;
  bowsprit.position.set(0, 2.75, 10.1);

  // Bulwark rails, brass portholes & coiled ropes
  for (const sx of [-2.02, 2.02]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 12.4), libs.darkIron);
    rail.position.set(sx, 2.02, -0.1);
    ship.add(rail);
    for (let pz = -4.6; pz <= 3.6; pz += 2.75) {
      const port = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 8), libs.goldMetal);
      port.rotation.z = Math.PI / 2;
      port.position.set(sx * 1.12, 1.25, pz);
      ship.add(port);
    }
  }
  const ropeCoil = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 5, 12), libs.darkLeatherMat);
  ropeCoil.rotation.x = Math.PI / 2;
  ropeCoil.position.set(-1.25, 1.82, 2.4);
  const cargoBarrel = new THREE.Mesh(createLathedBarrelGeo(0.32, 0.78), libs.timber);
  cargoBarrel.position.set(1.22, 1.78, -0.4);
  cargoBarrel.castShadow = true;

  // Triple rigged masts with crow's nests, yards, curved sails, jib staysail & rigging stays
  const sailMat = libs.clothMat.clone();
  sailMat.color.setHex(sailHex);
  const jibSail = new THREE.Mesh(createCurvedCapeGeo(0.3, 2.3, 4.4, 0.25, 6, 5), sailMat);
  jibSail.position.set(0, 5.6, 6.7);
  jibSail.rotation.x = -0.6;
  jibSail.castShadow = true;

  const mastConfigs: [number, number, number][] = [
    [4.4, 8.2, 4.0],
    [0.2, 10.6, 5.2],
    [-4.2, 7.6, 3.4],
  ];
  for (const [mz, mh, sw] of mastConfigs) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, mh, 8), libs.timber);
    mast.position.set(0, 1.7 + mh * 0.5, mz);
    mast.castShadow = true;

    const nest = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 0.48, 8), libs.timber);
    nest.position.set(0, 1.7 + mh * 0.78, mz);

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, sw + 0.7, 6), libs.timber);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, 1.7 + mh * 0.68, mz);

    const sail = new THREE.Mesh(createCurvedCapeGeo(sw, sw * 0.9, mh * 0.46, 0.42, 10, 8), sailMat);
    sail.position.set(0, 1.7 + mh * 0.68, mz + 0.24);
    sail.castShadow = true;

    const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 4), libs.goldMetal);
    pennant.rotation.x = -Math.PI / 2;
    pennant.position.set(0, 1.7 + mh + 0.18, mz - 0.38);

    // Port/starboard shrouds
    for (const sx of [-1.95, 1.95]) {
      const stay = new THREE.Mesh(
        createTaperedTubeGeo(
          [
            [sx, 2.0, mz],
            [0, 1.7 + mh * 0.76, mz],
          ],
          0.032,
          0.025,
          4,
          4
        ),
        libs.darkLeatherMat
      );
      ship.add(stay);
    }
    ship.add(mast, nest, yard, sail, pennant);
  }

  // Stern lantern & figurehead crest
  const sternLantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), libs.flameGlowMat);
  sternLantern.position.set(0, 4.15, -6.75);
  const prowCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), libs.goldMetal);
  prowCrest.scale.set(0.7, 1.4, 0.7);
  prowCrest.position.set(0, 1.85, 9.2);

  ship.add(keel, deck, forecastle, cabin, cabinRoof, sternWin, bowsprit, ropeCoil, cargoBarrel, jibSail, sternLantern, prowCrest);
  return ship;
}

function buildHarborCrane(libs: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 1.55), libs.stoneStairs);
  base.position.y = 0.275;
  const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), libs.carvedTrimMat);
  counterWeight.position.set(0, 0.9, -0.58);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 4.8, 7), libs.timber);
  mast.position.y = 2.65;
  mast.castShadow = true;
  const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 6, 10), libs.darkIron);
  pulley.rotation.y = Math.PI / 2;
  pulley.position.set(0, 4.95, 3.05);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 3.8), libs.timber);
  boom.position.set(0, 4.75, 1.45);
  boom.rotation.x = -0.26;
  boom.castShadow = true;
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), libs.timber);
  brace.position.set(0, 3.7, 0.85);
  brace.rotation.x = 0.72;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.65, 5), libs.darkIron);
  cable.position.set(0, 3.9, 3.05);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), libs.woodFloor);
  crate.position.set(0, 2.45, 3.05);
  crate.castShadow = true;
  g.add(base, counterWeight, mast, pulley, boom, brace, cable, crate);
  return g;
}

function buildGrandCanalBridgeArch(libs: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  for (const sz of [-5.2, 5.2]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.95, 0.52), libs.aetherMarbleMat);
    parapet.position.set(0, 0.48, sz);
    parapet.castShadow = true;
    parapet.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 0.68), libs.carvedTrimMat);
    cap.position.set(0, 1.0, sz);
    const archTrim = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.14, 6, 14, Math.PI), libs.goldMetal);
    archTrim.position.set(0, -0.35, sz);
    g.add(parapet, cap, archTrim);
    for (const sx of [-2.8, 0, 2.8]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.55, 0.76), libs.aetherMarbleMat);
      pier.position.set(sx, 0.78, sz);
      pier.castShadow = true;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 7),
        sx === 0 ? libs.lanternGlowMat : libs.goldMetal
      );
      orb.position.set(sx, 1.72, sz);
      g.add(pier, orb);
    }
  }
  return g;
}

function buildTrainingDummy(libs: ProceduralMaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.75, 6), libs.timber);
  post.position.y = 0.88;
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), libs.timber);
  cross.rotation.z = Math.PI / 2;
  cross.position.y = 1.32;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.72, 8), libs.leatherMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 7), libs.furMat);
  head.position.y = 1.76;
  head.castShadow = true;
  g.add(post, cross, torso, head);
  return g;
}

function buildStairPortalVisual(
  direction: 'down' | 'up',
  libs: ProceduralMaterialLibrary,
  floorId: FloorId = 0,
  toFloor: FloorId = -1,
  classic = false
): { group: THREE.Group; glow: THREE.Mesh; torchOffsets: Array<{ x: number; y: number; z: number }> } {
  const g = new THREE.Group();
  const torchOffsets: Array<{ x: number; y: number; z: number }> = [];

  if (classic) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.14, 6, 8), libs.carvedTrimMat);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 8;
    rim.position.y = 0.12;

    const postMat = direction === 'down' ? libs.darkIron : libs.goldMetal;
    for (const sx of [-0.72, 0.72]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6), postMat);
      pillar.position.set(sx, 0.95, -0.58);
      pillar.castShadow = true;
      g.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.22, 0.26), libs.timber);
    arch.position.set(0, 1.95, -0.58);

    const glowMat = direction === 'down' ? libs.flameGlowMat : libs.lanternGlowMat;
    const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
    glow.position.set(0, 2.34, -0.58);
    glow.name = 'stairBeacon';

    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.34), libs.stoneStairs);
      const stepY = direction === 'down' ? 0.28 - i * 0.16 : 0.16 + i * 0.22;
      step.position.set(0, stepY, 0.4 - i * 0.36);
      g.add(step);
    }
    g.add(rim, arch, glow);
    torchOffsets.push({ x: 0, y: 2.35, z: 0 });
    return { group: g, glow, torchOffsets };
  }

  const isSurfaceDescent = floorId === 0 && direction === 'down';
  const isLadderToSurface = toFloor === 0 && direction === 'up';
  const glowMat = isSurfaceDescent ? libs.flameGlowMat : libs.lanternGlowMat;

  // Soft pulsing flat threshold marker ring (never blocks sight, unmistakable at a glance)
  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.055, 8, 28), glowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.set(0, 0.09, 0.06);
  glow.name = 'stairBeacon';
  glow.userData.baseY = 0.09;
  glow.userData.isRingMarker = true;

  if (isSurfaceDescent) {
    // Carved stone stairwell descending into the earth
    const wellDarkMat = libs.caveObsidian;
    const wellFloor = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 2.25), wellDarkMat);
    wellFloor.position.set(0, -0.02, -0.08);
    g.add(wellFloor);

    // Thick stone coping foundation around shaft
    const copingRear = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.44, 0.42), libs.carvedTrimMat);
    copingRear.position.set(0, 0.22, -1.16);
    copingRear.castShadow = true;
    copingRear.receiveShadow = true;
    g.add(copingRear);

    for (const sx of [-1.1, 1.1]) {
      // Stepped stone side parapet walls
      const wallBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.92, 1.18), libs.carvedStoneMat);
      wallBack.position.set(sx, 0.46, -0.64);
      wallBack.castShadow = true;
      wallBack.receiveShadow = true;
      const wallMid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.66, 0.78), libs.carvedStoneMat);
      wallMid.position.set(sx, 0.33, 0.26);
      wallMid.castShadow = true;
      wallMid.receiveShadow = true;
      const capBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 1.24), libs.carvedTrimMat);
      capBack.position.set(sx, 0.96, -0.64);
      const capMid = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.84), libs.carvedTrimMat);
      capMid.position.set(sx, 0.7, 0.26);

      // Wrought-iron handrail
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.85), libs.darkIron);
      rail.position.set(sx * 0.84, 0.92, -0.02);
      rail.rotation.x = 0.22;
      const frontPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.88, 6), libs.darkIron);
      frontPost.position.set(sx * 0.84, 0.44, 0.78);
      frontPost.castShadow = true;

      // Entrance stone torch pillar + brazier bowl + flame
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.56, 0.36), libs.carvedTrimMat);
      pillar.position.set(sx * 1.02, 0.78, -1.16);
      pillar.castShadow = true;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.18, 8), libs.darkIron);
      bowl.position.set(sx * 1.02, 1.64, -1.16);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 7), libs.flameGlowMat);
      flame.position.set(sx * 1.02, 1.84, -1.16);
      g.add(wallBack, wallMid, capBack, capMid, rail, frontPost, pillar, bowl, flame);
      torchOffsets.push({ x: sx * 1.02, y: 1.9, z: -1.16 });
    }

    // Rear arched stone lintel beam framing the descent
    const header = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.28, 0.38), libs.carvedTrimMat);
    header.position.set(0, 1.72, -1.16);
    header.castShadow = true;
    g.add(header);

    // 7 crisp descending stone steps
    for (let i = 0; i < 7; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.13, 0.32), libs.stoneStairs);
      step.position.set(0, 0.2 - i * 0.055, 0.88 - i * 0.28);
      step.receiveShadow = true;
      g.add(step);
    }

    // Front entry threshold slab
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.44), libs.carvedTrimMat);
    apron.position.set(0, 0.04, 1.12);
    apron.receiveShadow = true;
    g.add(apron);
  } else if (isLadderToSurface) {
    // Sturdy wooden escape ladder climbing back up toward surface daylight
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.95), libs.woodFloor);
    deck.position.set(0, 0.07, 0.02);
    deck.receiveShadow = true;
    g.add(deck);

    // Low timber border rails on deck
    for (const sx of [-1.02, 1.02]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 1.95), libs.worldTimber);
      curb.position.set(sx, 0.16, 0.02);
      g.add(curb);
    }

    // Twin heavy oak ladder rails angled slightly backward
    const railPivot = new THREE.Group();
    railPivot.position.set(0, 0.08, -0.58);
    railPivot.rotation.x = -0.18;
    for (const sx of [-0.52, 0.52]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 3.6, 0.15), libs.worldTimber);
      sideRail.position.set(sx, 1.8, 0);
      sideRail.castShadow = true;
      railPivot.add(sideRail);
    }
    // 8 rounded oak rungs with wrought-iron lashings
    for (let i = 0; i < 8; i++) {
      const ry = 0.34 + i * 0.41;
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.04, 8), libs.timber);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, ry, 0.02);
      rung.castShadow = true;
      railPivot.add(rung);
      for (const sx of [-0.46, 0.46]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.18), libs.darkIron);
        strap.position.set(sx, ry, 0);
        railPivot.add(strap);
      }
    }
    g.add(railPivot);

    // Hanging iron lantern bracket illuminating the ladder
    for (const sx of [-0.88, 0.88]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.55, 6), libs.darkIron);
      post.position.set(sx, 0.84, 0.52);
      post.castShadow = true;
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.22), libs.lanternGlowMat);
      lantern.position.set(sx, 1.66, 0.52);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 4), libs.darkIron);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(sx, 1.86, 0.52);
      g.add(post, lantern, cap);
      torchOffsets.push({ x: sx, y: 1.72, z: 0.52 });
    }
  } else {
    // Underground ↔ Underground carved stone cave ramp/stairs with iron railings & twin sconces
    const basePad = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 2.35), libs.basaltGround);
    basePad.position.set(0, 0.07, 0);
    basePad.receiveShadow = true;
    g.add(basePad);

    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const stepY = direction === 'down' ? 0.58 - t * 0.44 : 0.16 + t * 0.62;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 0.38), libs.stoneStairs);
      step.position.set(0, stepY, 0.86 - i * 0.34);
      step.castShadow = true;
      step.receiveShadow = true;
      g.add(step);
    }

    for (const sx of [-1.02, 1.02]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 2.18), libs.carvedStoneMat);
      curb.position.set(sx, 0.34, 0);
      curb.castShadow = true;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 2.02), libs.bronzeMetal);
      rail.position.set(sx * 0.9, 1.02, 0);
      rail.rotation.x = direction === 'down' ? 0.18 : -0.18;
      const postA = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.05, 6), libs.darkIron);
      postA.position.set(sx * 0.9, 0.52, 0.82);
      const postB = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.38, 6), libs.darkIron);
      postB.position.set(sx * 0.9, 0.69, -0.78);
      const sconceFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.24, 6),
        direction === 'down' ? libs.flameGlowMat : libs.lanternGlowMat
      );
      sconceFlame.position.set(sx * 0.9, 1.5, -0.78);
      g.add(curb, rail, postA, postB, sconceFlame);
      torchOffsets.push({ x: sx * 0.9, y: 1.55, z: -0.78 });
    }
  }

  g.add(glow);
  return { group: g, glow, torchOffsets };
}

function npcIdToRole(id: string): NpcRole {
  if (id.startsWith('npc-dummy-')) return 'dummy';
  if (id.includes('quest') || id === 'npc-nile-anubis' || id === 'npc-nile-isis' || id === 'npc-nile-scribe' || id === 'npc-road-healer') return 'quest';
  if (id.includes('merchant') || id.includes('magic') || id.includes('food') || id === 'npc-nile-bazaar' || id === 'npc-road-trader' || id === 'npc-frozen-innkeeper') return 'merchant';
  if (id.includes('banker')) return 'banker';
  if (id.includes('depot')) return 'depot';
  if (id.includes('captain') || id.includes('harbor') || id === 'npc-nile-lighthouse') return 'captain';
  return 'trainer';
}

function npcRotationForId(id: string): number {
  if (
    id === 'npc-depot' ||
    id === 'npc-solis-banker' ||
    id === 'npc-solis-depot' ||
    id === 'npc-aether-banker' ||
    id === 'npc-aether-depot' ||
    id === 'npc-aether-trainer' ||
    id === 'npc-frozen-banker' ||
    id === 'npc-frozen-depot' ||
    id === 'npc-frozen-merchant' ||
    id === 'npc-egypt-depot' ||
    id === 'npc-egypt-banker' ||
    id === 'npc-nile-isis' ||
    id === 'npc-nile-scribe'
  ) {
    return Math.PI;
  }
  if (id === 'npc-banker' || id === 'npc-egypt-food' || id === 'npc-nile-arena') return Math.PI / 2;
  if (
    id === 'npc-captain-eldoria' ||
    id === 'npc-captain-solis' ||
    id === 'npc-solis-trainer' ||
    id === 'npc-captain-aetherport' ||
    id === 'npc-captain-frozen' ||
    id === 'npc-frozen-trainer' ||
    id === 'npc-nile-anubis' ||
    id === 'npc-nile-guild'
  ) {
    return -Math.PI / 2;
  }
  return 0;
}

/**
 * Builds the Multi-Floor Eternal Realms 3D World (-3..0) spanning Eldoria Mainland,
 * Eldoria West Harbor, Azure Sea, Port Solis Coastal City & 9 Subterranean Cave Networks.
 */
export function buildFantasyWorld(
  _renderer: THREE.WebGLRenderer,
  libs: ProceduralMaterialLibrary,
  quality: GraphicsQuality
): BuiltWorld {
  const group = new THREE.Group();
  const floorGroups: Record<FloorId, THREE.Group> = {
    0: new THREE.Group(),
    [-1]: new THREE.Group(),
    [-2]: new THREE.Group(),
    [-3]: new THREE.Group(),
    [-4]: new THREE.Group(),
    [-5]: new THREE.Group(),
  };
  const collidableMeshesByFloor: Record<FloorId, THREE.Object3D[]> = {
    0: [],
    [-1]: [],
    [-2]: [],
    [-3]: [],
    [-4]: [],
    [-5]: [],
  };
  const torchPositionsByFloor: Record<FloorId, THREE.Vector3[]> = {
    0: [],
    [-1]: [],
    [-2]: [],
    [-3]: [],
    [-4]: [],
    [-5]: [],
  };
  const caveLightNodesByFloor: Record<FloorId, CaveLightNode[]> = {
    0: [],
    [-1]: [],
    [-2]: [],
    [-3]: [],
    [-4]: [],
    [-5]: [],
  };
  const caveLampGroups: Partial<Record<FloorId, THREE.Group>> = {};

  const chunksByFloor: Record<FloorId, WorldChunkEntry[]> = {
    0: [],
    [-1]: [],
    [-2]: [],
    [-3]: [],
    [-4]: [],
    [-5]: [],
  };
  const chunkMapsByFloor: Record<FloorId, Map<string, WorldChunkEntry>> = {
    0: new Map(),
    [-1]: new Map(),
    [-2]: new Map(),
    [-3]: new Map(),
    [-4]: new Map(),
    [-5]: new Map(),
  };
  const builtFloors = new Set<FloorId>();

  for (const f of FLOOR_IDS) {
    floorGroups[f].visible = f === 0;
    group.add(floorGroups[f]);
  }

  const npcHitProxies: THREE.Mesh[] = [];
  const npcRigs: WorldNpcEntry[] = [];
  const buildingLods: BuildingLodEntry[] = [];
  const animatedProps: THREE.Object3D[] = [];
  const torchPositions: THREE.Vector3[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  const isHighPlus = quality === 'high' || quality === 'ultra';

  // Spatially partition static InstancedMeshes into 36m x 36m 2D grid chunks
  // so distant areas outside frustum or cull radius skip rendering entirely.
  const WORLD_CHUNK_SIZE = 36;
  const WORLD_CHUNK_RADIUS = Math.hypot(WORLD_CHUNK_SIZE * 0.5, WORLD_CHUNK_SIZE * 0.5) + 4;
  interface SpatialBucket<T> {
    chunkX: number;
    chunkZ: number;
    items: T[];
  }
  const bucketByChunk = <T extends { x: number; z: number }>(list: T[]): SpatialBucket<T>[] => {
    if (list.length === 0) return [];
    const map = new Map<string, SpatialBucket<T>>();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const cx = Math.floor(item.x / WORLD_CHUNK_SIZE);
      const cz = Math.floor(item.z / WORLD_CHUNK_SIZE);
      const key = `${cx},${cz}`;
      let b = map.get(key);
      if (!b) {
        b = { chunkX: cx, chunkZ: cz, items: [] };
        map.set(key, b);
      }
      b.items.push(item);
    }
    return Array.from(map.values());
  };
  const getOrCreateFloorChunk = (floorId: FloorId, chunkX: number, chunkZ: number): WorldChunkEntry => {
    const key = `${chunkX},${chunkZ}`;
    const cMap = chunkMapsByFloor[floorId];
    let entry = cMap.get(key);
    if (!entry) {
      const cGroup = new THREE.Group();
      cGroup.matrixAutoUpdate = false;
      cGroup.updateMatrix();
      floorGroups[floorId].add(cGroup);
      entry = {
        group: cGroup,
        cx: (chunkX + 0.5) * WORLD_CHUNK_SIZE,
        cz: (chunkZ + 0.5) * WORLD_CHUNK_SIZE,
        radius: WORLD_CHUNK_RADIUS,
      };
      cMap.set(key, entry);
      chunksByFloor[floorId].push(entry);
    }
    return entry;
  };

  const geoDetail = isHighPlus ? 1 : 0;
  const rockDetail = 0;

  // Shared instanced geometries
  const floorQuadGeo = new THREE.PlaneGeometry(TILE_SIZE + 0.015, TILE_SIZE + 0.015);
  floorQuadGeo.rotateX(-Math.PI / 2);
  const SLAB_DEPTH = 1.65;
  const floorSlabGeo = new THREE.BoxGeometry(TILE_SIZE + 0.01, SLAB_DEPTH, TILE_SIZE + 0.01);
  floorSlabGeo.translate(0, -SLAB_DEPTH * 0.5, 0);
  const caveCeilingGeo = new THREE.PlaneGeometry(TILE_SIZE + 0.08, TILE_SIZE + 0.08);
  caveCeilingGeo.rotateX(Math.PI / 2); // face downward cleanly
  const stepGeo = new THREE.BoxGeometry(TILE_SIZE - 0.04, 0.34, TILE_SIZE - 0.04);
  const waterGeo = new THREE.PlaneGeometry(TILE_SIZE + 0.02, TILE_SIZE + 0.02);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate(0, -0.18, 0);
  const wallGeo = new THREE.BoxGeometry(TILE_SIZE, 1, TILE_SIZE);
  wallGeo.translate(0, 0.5, 0);
  const stakeGeo = new THREE.ConeGeometry(0.46, 1.15, quality === 'low' ? 4 : 6);
  stakeGeo.translate(0, 0.52, 0);
  const cragGeo = createSculptedRockGeo(1.38, rockDetail, 0.28, 17);
  const buttressGeo = createSculptedRockGeo(0.95, rockDetail, 0.3, 29, [0.85, 1.85, 0.82]);
  buttressGeo.translate(0, 1.05, 0);
  const bioGeo = new THREE.OctahedronGeometry(0.36, 0);
  bioGeo.scale(0.62, 1.9, 0.62);
  const bioMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x0d9488,
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.15,
  });
  const colGeo = new THREE.CylinderGeometry(0.46, 0.56, 1.0, quality === 'low' ? 6 : 9);
  colGeo.translate(0, 0.5, 0);
  const spireGeo = createCaveSpireGeo(1.05, 2.35, 13);
  const merlonGeo = new THREE.BoxGeometry(1.18, 0.76, 1.18);
  merlonGeo.translate(0, 0.38, 0);
  const trunkGeo =
    quality === 'low'
      ? (() => {
          const g = new THREE.CylinderGeometry(0.18, 0.44, 3.0, 5);
          g.translate(0, 1.4, 0);
          return g;
        })()
      : createSculptedTreeTrunkGeo();
  const rawLowerCanopyGeo = createSculptedFoliageClusterGeo(
    [
      { pos: [0.0, 3.25, 0.0], rx: 1.52, ry: 1.02, rz: 1.48, seed: 3 },
      { pos: [0.92, 3.05, 0.45], rx: 0.96, ry: 0.78, rz: 0.94, seed: 9 },
      { pos: [-0.88, 3.2, 0.35], rx: 0.95, ry: 0.8, rz: 0.92, seed: 15 },
      { pos: [0.18, 3.35, -0.88], rx: 0.98, ry: 0.82, rz: 0.96, seed: 21 },
    ],
    geoDetail
  );
  const upperCanopyGeo = createSculptedFoliageClusterGeo(
    [
      { pos: [0.05, 4.45, -0.08], rx: 1.18, ry: 0.92, rz: 1.14, seed: 29 },
      { pos: [-0.42, 5.1, 0.22], rx: 0.76, ry: 0.68, rz: 0.74, seed: 37 },
    ],
    geoDetail
  );
  const lowerCanopyGeo =
    quality === 'medium'
      ? (() => {
          const merged = mergeGeometryGroup([rawLowerCanopyGeo, upperCanopyGeo]);
          rawLowerCanopyGeo.dispose();
          return merged;
        })()
      : rawLowerCanopyGeo;
  const tuftGeo = createMultiBladeGrassGeo();
  const tuftMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const shrubGeo = createSculptedFoliageClusterGeo(
    [
      { pos: [0, 0.32, 0], rx: 0.56, ry: 0.4, rz: 0.52, seed: 41 },
      { pos: [0.32, 0.25, 0.16], rx: 0.36, ry: 0.3, rz: 0.36, seed: 47 },
      { pos: [-0.28, 0.26, -0.18], rx: 0.38, ry: 0.32, rz: 0.35, seed: 53 },
    ],
    geoDetail
  );
  const rockGeo = createSculptedRockGeo(0.68, rockDetail, 0.3, 17, [1.22, 0.72, 0.98]);
  rockGeo.translate(0, 0.24, 0);
  const graveGeo =
    quality === 'low'
      ? (() => {
          const g = new THREE.BoxGeometry(0.65, 1.35, 0.16);
          g.translate(0, 0.675, 0);
          return g;
        })()
      : createArchedGravestoneGeo();

  const pineTrunkGeo =
    quality === 'low'
      ? trunkGeo
      : (() => {
          const g = new THREE.CylinderGeometry(0.14, 0.34, 3.6, 6);
          g.translate(0, 1.8, 0);
          return g;
        })();
  const pineCanopyGeo = createPineFoliageGeo(geoDetail);
  const palmTrunkGeo = createPalmTrunkGeo(quality === 'low' ? 5 : 7);
  const palmCanopyGeo = createPalmCanopyGeo();

  const frostCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.92,
    roughness: 0.12,
    metalness: 0.08,
    transmission: 0.18,
    thickness: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.9,
  });
  const frostSnowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f9ff,
    roughness: 0.86,
    metalness: 0.02,
  });
  const hexIceShardGeo = new THREE.CylinderGeometry(0.06, 0.25, 1.32, 6);
  hexIceShardGeo.translate(0, 0.66, 0);
  const hexIceTipGeo = new THREE.ConeGeometry(0.18, 0.48, 6);
  hexIceTipGeo.translate(0, 1.46, 0);
  const frostClusterGeo = mergeGeometryGroup([hexIceShardGeo, hexIceTipGeo]);
  hexIceShardGeo.dispose();
  hexIceTipGeo.dispose();
  const frostSnowCapGeo = new THREE.SphereGeometry(0.22, 6, 4);
  frostSnowCapGeo.scale(1.15, 0.42, 1.05);
  frostSnowCapGeo.translate(0, 0.12, 0);
  const calderaCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xea580c,
    emissiveIntensity: 1.65,
    roughness: 0.22,
    metalness: 0.18,
  });

  disposableGeos.push(
    floorQuadGeo,
    floorSlabGeo,
    caveCeilingGeo,
    stepGeo,
    waterGeo,
    wallGeo,
    stakeGeo,
    cragGeo,
    buttressGeo,
    bioGeo,
    frostClusterGeo,
    frostSnowCapGeo,
    colGeo,
    spireGeo,
    merlonGeo,
    trunkGeo,
    lowerCanopyGeo,
    upperCanopyGeo,
    pineCanopyGeo,
    palmTrunkGeo,
    palmCanopyGeo,
    tuftGeo,
    shrubGeo,
    rockGeo,
    graveGeo
  );
  if (pineTrunkGeo !== trunkGeo) disposableGeos.push(pineTrunkGeo);
  disposableMats.push(bioMat, tuftMat, frostCrystalMat, frostSnowCapMat, calderaCrystalMat);

  // Rolling multi-biome mountain-ring horizon terrain skirt on surface floor 0 beyond playable mainland/ocean/desert
  const skirtSegX = quality === 'low' ? 30 : quality === 'medium' ? 44 : 68;
  const skirtSegZ = quality === 'low' ? 24 : quality === 'medium' ? 34 : 52;
  const worldSpanX = WORLD_MAX_X - WORLD_MIN_X;
  const worldSpanZ = WORLD_MAX_Z - WORLD_MIN_Z;
  const worldCx = (WORLD_MIN_X + WORLD_MAX_X) * 0.5;
  const worldCz = (WORLD_MIN_Z + WORLD_MAX_Z) * 0.5;
  const skirtGeo = new THREE.PlaneGeometry(worldSpanX + 480, worldSpanZ + 440, skirtSegX, skirtSegZ);
  skirtGeo.rotateX(-Math.PI / 2);
  skirtGeo.translate(worldCx, 0, worldCz);
  const sPos = skirtGeo.attributes.position;
  const sColors = new Float32Array(sPos.count * 3);
  for (let i = 0; i < sPos.count; i++) {
    const vx = sPos.getX(i);
    const vz = sPos.getZ(i);
    const edgeDistX = Math.max(WORLD_MIN_X + 6 - vx, vx - (WORLD_MAX_X - 6));
    const edgeDistZ = Math.max(WORLD_MIN_Z + 6 - vz, vz - (WORLD_MAX_Z - 6));
    const edgeDist = Math.max(edgeDistX, edgeDistZ);
    let h = 0;
    if (edgeDist > 0) {
      const ridge =
        (Math.sin(vx * 0.032) * Math.cos(vz * 0.028) +
          0.55 * Math.sin((vx + vz) * 0.055) +
          0.35 * Math.cos((vx - vz) * 0.08)) *
          0.5 +
        0.5;
      h = Math.min(26, Math.pow(edgeDist / 42, 1.35) * (7 + ridge * 16));
      sPos.setY(i, -1.65 + h);
    } else {
      sPos.setY(i, -1.65);
    }
    // Biome mountain shading: North Desert golden dunes/cliffs, Frostpeak glacial snow, Caldera volcanic, Darkwood forest, Eldoria pine
    if (vz <= -114) {
      const ridgeShade = Math.min(1, h / 18);
      sColors[i * 3] = 0.68 - ridgeShade * 0.14;
      sColors[i * 3 + 1] = 0.52 - ridgeShade * 0.14;
      sColors[i * 3 + 2] = 0.28 - ridgeShade * 0.09;
    } else if (vx <= -20 && vz <= -25) {
      const snowMix = Math.min(1, h / 14);
      sColors[i * 3] = 0.24 + snowMix * 0.42;
      sColors[i * 3 + 1] = 0.34 + snowMix * 0.44;
      sColors[i * 3 + 2] = 0.44 + snowMix * 0.42;
    } else if (vz >= 25 && vx <= 120) {
      const ember = Math.max(0, 1 - h / 10) * 0.14;
      sColors[i * 3] = 0.20 + ember;
      sColors[i * 3 + 1] = 0.12 + ember * 0.35;
      sColors[i * 3 + 2] = 0.13;
    } else if (vx >= 410) {
      sColors[i * 3] = 0.09;
      sColors[i * 3 + 1] = 0.16;
      sColors[i * 3 + 2] = 0.14;
    } else {
      sColors[i * 3] = 0.12 + (h > 14 ? 0.12 : 0);
      sColors[i * 3 + 1] = 0.18 + (h > 14 ? 0.1 : 0);
      sColors[i * 3 + 2] = 0.15 + (h > 14 ? 0.12 : 0);
    }
  }
  skirtGeo.setAttribute('color', new THREE.BufferAttribute(sColors, 3));
  skirtGeo.computeVertexNormals();
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.03,
    flatShading: true,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = true;
  floorGroups[0].add(skirtMesh);
  disposableGeos.push(skirtGeo);
  disposableMats.push(skirtMat);

  const staticArchGroup = new THREE.Group();
  const farArchGroup = new THREE.Group();
  const skipStaticMerge = new Set<THREE.Object3D>();
  floorGroups[0].add(staticArchGroup, farArchGroup);

  const registerAnimProp = (obj: THREE.Object3D) => {
    obj.userData.baseY = obj.position.y;
    animatedProps.push(obj);
    skipStaticMerge.add(obj);
  };

  type TileInstance = { x: number; y: number; z: number; h?: number; color?: number; scale?: number; rot?: number; terrace?: boolean };

  // Shared materials & geometries used across per-floor interactive/underground props
  // so underground floors build cleanly on first visit without touching boot time.
  const secretPassageMeshes = new Map<string, THREE.Object3D>();
  const treasureChests: TreasureChestVisual[] = [];
  const egyptGoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.8 });
  const egyptLapisMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.36, metalness: 0.26 });
  const ropeBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const secretWallMat = new THREE.MeshStandardMaterial({
    color: 0xc29b59,
    emissive: 0x3b2408,
    emissiveIntensity: 0.25,
    roughness: 0.8,
  });
  const chestBodyMat = new THREE.MeshStandardMaterial({ color: 0x6b3a16, roughness: 0.65, metalness: 0.15 });
  const trapPlateMat = new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.72, metalness: 0.55 });
  const trapSpikeMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.65 });
  const trapPoisonMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  disposableMats.push(
    egyptGoldMat,
    egyptLapisMat,
    ropeBeamMat,
    secretWallMat,
    chestBodyMat,
    trapPlateMat,
    trapSpikeMat,
    trapPoisonMat
  );

  const ropeBeamGeo = new THREE.CylinderGeometry(0.95, 1.35, 7.5, 12, 1, true);
  const secretWallGeo = new THREE.BoxGeometry(TILE_SIZE * 1.02, 3.4, TILE_SIZE * 1.02);
  const secretRuneGeo = new THREE.BoxGeometry(TILE_SIZE * 0.72, 0.28, TILE_SIZE * 1.08);
  const chestBoxGeo = new THREE.BoxGeometry(1.35, 0.75, 0.95);
  chestBoxGeo.translate(0, 0.375, 0);
  // Positioned relative to rear hinge pivot at (0, 0.72, -0.48)
  const chestLidGeo = new THREE.BoxGeometry(1.4, 0.28, 1.0);
  chestLidGeo.translate(0, 0.14, 0.48);
  const chestLockGeo = new THREE.BoxGeometry(0.24, 0.24, 0.14);
  chestLockGeo.translate(0, -0.04, 0.98);
  const chestGlowGeo = new THREE.PlaneGeometry(1.18, 0.8);
  chestGlowGeo.rotateX(-Math.PI / 2);
  const trapPlateGeo = new THREE.BoxGeometry(1.55, 0.08, 1.55);
  trapPlateGeo.translate(0, 0.04, 0);
  const trapSpikeGeo = new THREE.ConeGeometry(0.08, 0.34, 4);
  trapSpikeGeo.translate(0, 0.21, 0);
  const trapVentGeo = new THREE.RingGeometry(0.28, 0.56, 10);
  trapVentGeo.rotateX(-Math.PI / 2);
  trapVentGeo.translate(0, 0.095, 0);
  disposableGeos.push(
    ropeBeamGeo,
    secretWallGeo,
    secretRuneGeo,
    chestBoxGeo,
    chestLidGeo,
    chestLockGeo,
    chestGlowGeo,
    trapPlateGeo,
    trapSpikeGeo,
    trapVentGeo
  );

  // ============================================================================
  // LAZY PER-FLOOR TERRAIN & NPC BUILDER (0 at boot, -1..-3 built on first visit)
  // ============================================================================
  const freezeFloorTransforms = (root: THREE.Object3D) => {
    const animSet = new Set<THREE.Object3D>(animatedProps);
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      if (!animSet.has(obj) && !obj.userData?.dynamicTransform) {
        obj.updateMatrix();
        obj.matrixAutoUpdate = false;
      }
    });
  };

  const ensureFloorBuilt = (floorId: FloorId): boolean => {
    if (builtFloors.has(floorId)) return false;
    builtFloors.add(floorId);
    const fGroup = floorGroups[floorId];
    const fColliders = collidableMeshesByFloor[floorId];
    const fTorches = torchPositionsByFloor[floorId];
    const cells = getGridCells(floorId);
    const isUnderground = floorId < 0;

    const floorCobble: TileInstance[] = [];
    const floorWood: TileInstance[] = [];
    const floorGrass: TileInstance[] = [];
    const floorDirt: TileInstance[] = [];
    const floorSandstone: TileInstance[] = [];
    const floorBasalt: TileInstance[] = [];
    const floorFrostSnow: TileInstance[] = [];
    const stairsList: TileInstance[] = [];
    const waterList: TileInstance[] = [];
    const cityWallList: TileInstance[] = [];
    const aetherWallList: TileInstance[] = [];
    const cityMerlonList: TileInstance[] = [];
    const aetherMerlonList: TileInstance[] = [];
    const fortWallList: TileInstance[] = [];
    const caveWallList: TileInstance[] = [];
    const frostWallList: TileInstance[] = [];
    const magmaWallList: TileInstance[] = [];
    const caveButtressList: TileInstance[] = [];
    const frostButtressList: TileInstance[] = [];
    const magmaButtressList: TileInstance[] = [];
    const caveSpireList: TileInstance[] = [];
    const frostSpireList: TileInstance[] = [];
    const magmaSpireList: TileInstance[] = [];
    const caveCeilingList: TileInstance[] = [];
    const stalactiteList: TileInstance[] = [];
    const bioCrystalList: TileInstance[] = [];
    const frostCrystalList: TileInstance[] = [];
    const calderaCrystalList: TileInstance[] = [];
    const ruinWallList: TileInstance[] = [];
    const ruinColumnList: TileInstance[] = [];
    const treeList: TileInstance[] = [];
    const pineTreeList: TileInstance[] = [];
    const palmTreeList: TileInstance[] = [];
    const darkwoodTreeList: TileInstance[] = [];
    const grassTuftList: TileInstance[] = [];
    const shrubList: TileInstance[] = [];
    const rockList: TileInstance[] = [];
    const gravestoneList: TileInstance[] = [];

    const needsFloorSlab = (gx: number, gz: number, y: number): boolean => {
      if (Math.abs(y) < 0.05) return false;
      const checkDrop = (nx: number, nz: number): boolean => {
        if (nx < 0 || nx >= GRID_WIDTH || nz < 0 || nz >= GRID_HEIGHT) return true;
        const nc = cells[nz * GRID_WIDTH + nx];
        if (!nc || nc.kind === 'water' || nc.kind === 'stairs') return true;
        return levelToY(nc.level) < y - 0.04;
      };
      return checkDrop(gx - 1, gz) || checkDrop(gx + 1, gz) || checkDrop(gx, gz - 1) || checkDrop(gx, gz + 1);
    };

    for (let gz = 0; gz < GRID_HEIGHT; gz++) {
      for (let gx = 0; gx < GRID_WIDTH; gx++) {
        const cell = cells[gz * GRID_WIDTH + gx];
        if (!cell) continue;
        const tx = gx + GRID_MIN_TX;
        const tz = gz + GRID_MIN_TZ;
        const { x, z } = gridToWorld(gx, gz);
        const y = levelToY(cell.level);
        const isTerrace = needsFloorSlab(gx, gz, y);
        const rnd = hash2d(tx, tz);

        // Underground floors: place dark rock ceiling + stalactites + sparse crystal/torch lights over walkable/water chambers
        if (isUnderground && cell.kind !== 'wall') {
          const ceilY = y + 4.35;
          caveCeilingList.push({ x, y: ceilY, z });
          if (rnd > 0.87) {
            stalactiteList.push({
              x: x + (rnd - 0.93) * 8,
              y: ceilY - 0.1,
              z: z + (hash2d(tx + 9, tz + 3) - 0.5) * 0.8,
              scale: 0.45 + (rnd - 0.87) * 3.6,
              rot: rnd * Math.PI * 2,
            });
          }
          if (hash2d(tx * 2 + floorId, tz * 3) > 0.985) {
            fTorches.push(new THREE.Vector3(x, y + 2.4, z));
          }
        }

        const isIceContinentTile = tx >= 355 && tz > -57;
        switch (cell.kind) {
          case 'cobble': {
            const isFrostFloor =
              !isUnderground &&
              (cell.landmark === 'Frostpeak Glacier' || cell.landmark === 'Throne of Ymir');
            if (isFrostFloor) {
              const drift = Math.sin(tx * 0.38 - tz * 0.29) * 0.5 + 0.5;
              const shade = 0.9 + rnd * 0.08 + drift * 0.07;
              const r = Math.min(255, Math.round(220 * shade));
              const gC = Math.min(255, Math.round(237 * shade));
              const b = Math.min(255, Math.round(252 * shade));
              floorFrostSnow.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
              break;
            }
            if (!isUnderground && isIceContinentTile) {
              const wave = Math.sin(tx * 0.42 + tz * 0.28) * 0.5 + 0.5;
              const shade = 0.88 + rnd * 0.1 + wave * 0.07;
              const r = Math.min(255, Math.round(206 * shade));
              const gC = Math.min(255, Math.round(226 * shade));
              const b = Math.min(255, Math.round(245 * shade));
              floorCobble.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
              break;
            }
            const distCenter = Math.hypot(x, z);
            const onRoad = Math.min(Math.abs(x), Math.abs(z)) < 4.5 || distCenter < 8.5;
            const wave = Math.sin(tx * 0.45 + tz * 0.25) * 0.5 + 0.5;
            const wear = onRoad ? 1.03 : 0.94;
            const shade = (0.87 + rnd * 0.13 + wave * 0.06) * wear * (isUnderground ? 0.85 : 1.0);
            const moss = !onRoad && wave < 0.32 ? 0.96 : 1.0;
            const r = Math.min(255, Math.round(234 * shade * moss));
            const gC = Math.min(255, Math.round(230 * shade));
            const b = Math.min(255, Math.round(218 * shade * (onRoad ? 0.98 : 1.02)));
            floorCobble.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
            break;
          }
          case 'floor_wood':
            floorWood.push({ x, y, z, terrace: isTerrace });
            break;
          case 'grass': {
            if (isIceContinentTile) {
              const drift = Math.sin(tx * 0.32 - tz * 0.26) * 0.5 + 0.5;
              const shade = 0.91 + rnd * 0.07 + drift * 0.06;
              const r = Math.min(255, Math.round(224 * shade));
              const gC = Math.min(255, Math.round(240 * shade));
              const b = Math.min(255, Math.round(255 * shade));
              floorFrostSnow.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
              const inFrozenHub = tx >= 362 && tx <= 394 && Math.abs(tz) <= 22;
              if (!inFrozenHub && rnd < 0.032 && Math.abs(tz) > 5) {
                rockList.push({
                  x: x + (rnd - 0.015) * 8,
                  y,
                  z,
                  scale: 0.48 + rnd * 8,
                  rot: rnd * 18,
                });
              }
              break;
            }
            const isDarkwood = tx >= 220;
            const macroWave =
              Math.sin(tx * 0.24 + tz * 0.18) * 0.045 +
              Math.cos(tx * 0.13 - tz * 0.29) * 0.035;
            const shade = (isDarkwood ? 0.88 : 0.96) + macroWave + (rnd - 0.5) * 0.04;
            const r = Math.min(255, Math.round((isDarkwood ? 182 : 222) * shade));
            const gC = Math.min(255, Math.round((isDarkwood ? 214 : 238) * shade));
            const b = Math.min(255, Math.round((isDarkwood ? 186 : 214) * shade));
            floorGrass.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
            const inEldoriaCity = Math.abs(tx) <= 14 && Math.abs(tz) <= 14;
            const inSolisCity = tx >= 74 && tx <= 103 && Math.abs(tz) <= 19;
            const inAetherCity = tx >= 169 && tx <= 218 && Math.abs(tz) <= 26;
            if (!inEldoriaCity && !inSolisCity && !inAetherCity) {
              if (rnd > 0.68) {
                grassTuftList.push({
                  x: x + (hash2d(tx + 3, tz) - 0.5) * 1.15,
                  y,
                  z: z + (hash2d(tx, tz + 5) - 0.5) * 1.15,
                  scale: 0.78 + hash2d(tx + 9, tz + 2) * 0.62,
                  rot: rnd * Math.PI * 2,
                });
              } else if (rnd > 0.61 && rnd <= 0.65 && Math.abs(tz) > 4) {
                shrubList.push({
                  x: x + (hash2d(tx + 5, tz) - 0.5) * 0.8,
                  y,
                  z: z + (hash2d(tx, tz + 7) - 0.5) * 0.8,
                  scale: 0.65 + rnd * 0.5,
                  rot: rnd * Math.PI * 2,
                });
              } else if (rnd < 0.05 && Math.abs(tz) > 5) {
                rockList.push({
                  x: x + (rnd - 0.025) * 10,
                  y,
                  z,
                  scale: 0.52 + rnd * 9,
                  rot: rnd * 20,
                });
              }
            }
            break;
          }
          case 'dirt': {
            if (!isUnderground && isIceContinentTile) {
              const shade = 0.92 + rnd * 0.08;
              const r = Math.min(255, Math.round(196 * shade));
              const gC = Math.min(255, Math.round(215 * shade));
              const b = Math.min(255, Math.round(235 * shade));
              floorDirt.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
              break;
            }
            const isDarkwood = tx >= 220;
            const macroWave =
              Math.sin(tx * 0.22 + tz * 0.16) * 0.04 +
              Math.cos(tx * 0.15 - tz * 0.25) * 0.03;
            const shade =
              ((isDarkwood ? 0.91 : 0.97) + macroWave + (rnd - 0.5) * 0.04) *
              (isUnderground ? 0.96 : 1.0);
            const r = Math.min(255, Math.round(234 * shade));
            const gC = Math.min(255, Math.round(222 * shade));
            const b = Math.min(255, Math.round(205 * shade));
            floorDirt.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
            if (rnd < 0.055 && (isUnderground || Math.abs(tx) > 19)) {
              rockList.push({ x: x + 0.45, y, z: z - 0.4, scale: 0.42 + rnd * 6.5, rot: rnd * 15 });
            }
            break;
          }
          case 'sandstone': {
            const shade = (0.88 + rnd * 0.2) * (isUnderground ? 0.96 : 1.0);
            const r = Math.min(255, Math.round(238 * shade));
            const gC = Math.min(255, Math.round(226 * shade));
            const b = Math.min(255, Math.round(200 * shade));
            floorSandstone.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
            if (rnd > 0.935 && tx <= -22 && Math.abs(tz) > 4) {
              gravestoneList.push({ x: x + 0.4, y, z: z + 0.3, rot: (rnd - 0.935) * 12 });
            }
            break;
          }
          case 'basalt': {
            const inReefCathedralTile = isUnderground && floorId <= -2 && x >= 268 && x <= 326 && z >= -28 && z <= 42;
            const shade = (0.9 + rnd * 0.24) * (isUnderground ? 1.06 : 1.0);
            const r = Math.min(255, Math.round((inReefCathedralTile ? 196 : 232) * shade));
            const gC = Math.min(255, Math.round((inReefCathedralTile ? 236 : 226) * shade));
            const b = Math.min(255, Math.round((inReefCathedralTile ? 250 : 246) * shade));
            floorBasalt.push({ x, y, z, color: (r << 16) | (gC << 8) | b, terrace: isTerrace });
            if (rnd < 0.065 && (isUnderground || tz > 21 || tx >= 75)) {
              rockList.push({ x, y, z, scale: 0.56 + rnd * 9, rot: rnd * 24 });
            }
            break;
          }
          case 'stairs':
            stairsList.push({ x, y, z });
            break;
          case 'water':
            waterList.push({ x, y: y - 0.22, z });
            break;
          case 'tree': {
            if (isIceContinentTile) {
              floorFrostSnow.push({ x, y, z, color: 0xddf2ff, terrace: isTerrace });
              pineTreeList.push({ x, y, z, scale: 0.95 + rnd * 0.48, rot: rnd * Math.PI * 2 });
              break;
            }
            const isDarkwood = tx >= 220;
            const isFrostPine = !isDarkwood && tz <= -15;
            const isPalm = !isDarkwood && !isFrostPine && tx >= 60 && Math.abs(tz) >= 14;
            floorGrass.push({ x, y, z, color: isDarkwood ? 0x627c69 : isFrostPine ? 0x9ab8b6 : 0xb8ccb2, terrace: isTerrace });
            const entry = { x, y, z, scale: (isDarkwood ? 1.08 : 0.86) + rnd * 0.42, rot: rnd * Math.PI * 2 };
            if (isDarkwood) {
              darkwoodTreeList.push(entry);
            } else if (isFrostPine) {
              pineTreeList.push(entry);
            } else if (isPalm) {
              palmTreeList.push(entry);
            } else {
              treeList.push(entry);
            }
            break;
          }
          case 'wall': {
            // On underground floors, cull deeply buried bedrock walls >2 tiles from any cavern opening
            if (isUnderground) {
              let nearOpen = false;
              for (let oz = -2; oz <= 2 && !nearOpen; oz++) {
                for (let ox = -2; ox <= 2; ox++) {
                  const ngx = gx + ox;
                  const ngz = gz + oz;
                  if (ngx < 0 || ngx >= GRID_WIDTH || ngz < 0 || ngz >= GRID_HEIGHT) continue;
                  const nb = cells[ngz * GRID_WIDTH + ngx];
                  if (nb && nb.kind !== 'wall') {
                    nearOpen = true;
                    break;
                  }
                }
              }
              if (!nearOpen) break;
            }

            const isOuterBorder = !isUnderground && (tz <= GRID_MIN_TZ + 2 || tz >= GRID_MAX_TZ - 2);
            const isFrozenTownWall =
              !isUnderground &&
              isIceContinentTile &&
              tx >= 362 &&
              tx <= 394 &&
              Math.abs(tz) <= 22;
            const isFrozenCitadelRuin =
              !isUnderground &&
              isIceContinentTile &&
              tx >= 444 &&
              tx <= 484 &&
              tz >= -46 &&
              tz <= -18;
            const isFrostWall =
              !isUnderground &&
              (cell.landmark === 'Frostpeak Glacier' ||
                cell.landmark === 'Throne of Ymir' ||
                (isIceContinentTile && !isFrozenTownWall && !isFrozenCitadelRuin && !isOuterBorder));
            const isMagmaWall =
              !isUnderground &&
              (cell.landmark === 'Embercrag Cavern' ||
                cell.landmark === 'Infernal Caldera' ||
                cell.landmark === 'Hellforge of Ignaroth' ||
                cell.landmark === 'Hellforge Altar');

            if (
              !isUnderground &&
              (cell.landmark === 'Ironjaw Bastion' || cell.landmark === 'Ironcrown Palisade')
            ) {
              fortWallList.push({ x, y, z, h: 3.1 + rnd * 0.35 });
            } else if (
              isUnderground ||
              isFrostWall ||
              isMagmaWall ||
              cell.landmark === 'Mireworm Hollow' ||
              cell.landmark === 'Venomfang Marsh' ||
              cell.landmark === 'Vileweb Nest' ||
              cell.landmark === 'Coral Arch' ||
              cell.landmark === 'Driftwood Cliff' ||
              cell.landmark === 'Basalt Spire' ||
              cell.landmark === 'North Coastal Cliffs' ||
              cell.landmark === 'South Coastal Cliffs' ||
              isOuterBorder
            ) {
              const h = isUnderground ? 4.35 : isOuterBorder ? 4.4 + rnd * 1.6 : 2.65 + rnd * 0.75;
              const targetWalls = isFrostWall ? frostWallList : isMagmaWall ? magmaWallList : caveWallList;
              const targetButtresses = isFrostWall
                ? frostButtressList
                : isMagmaWall
                ? magmaButtressList
                : caveButtressList;
              const targetSpires = isFrostWall ? frostSpireList : isMagmaWall ? magmaSpireList : caveSpireList;
              targetWalls.push({ x, y, z, h, rot: rnd * Math.PI * 2, scale: isOuterBorder ? 1.35 : 1.0 });
              if (!isOuterBorder) {
                const dirs: [number, number][] = [
                  [1, 0],
                  [-1, 0],
                  [0, 1],
                  [0, -1],
                ];
                for (const [dx, dz] of dirs) {
                  const ngx = gx + dx;
                  const ngz = gz + dz;
                  if (ngx < 0 || ngx >= GRID_WIDTH || ngz < 0 || ngz >= GRID_HEIGHT) continue;
                  const nb = cells[ngz * GRID_WIDTH + ngx];
                  if (nb && nb.kind !== 'wall' && (rnd > 0.32 || isUnderground || isMagmaWall)) {
                    targetButtresses.push({
                      x: x + dx * 0.62,
                      y,
                      z: z + dz * 0.62,
                      h: h * (isUnderground ? 0.92 : 0.85 + hash2d(ngx, ngz) * 0.25),
                      rot: Math.atan2(dx, dz) + (rnd - 0.5) * 0.45,
                      scale: 0.72 + hash2d(ngx + 3, ngz + 7) * 0.36,
                    });
                    if (
                      (isUnderground || isFrostWall || isMagmaWall || cell.landmark === 'Mireworm Hollow' || cell.landmark === 'Venomfang Marsh') &&
                      hash2d(tx * 3 + dx + floorId, tz * 5 + dz) > (isUnderground ? 0.84 : 0.78)
                    ) {
                      const targetCrystals =
                        isFrostWall || (isUnderground && isIceContinentTile)
                          ? frostCrystalList
                          : isMagmaWall
                          ? calderaCrystalList
                          : bioCrystalList;
                      targetCrystals.push({
                        x: x + dx * 0.86,
                        y: y + 0.55 + rnd * 0.85,
                        z: z + dz * 0.86,
                        rot: Math.atan2(dx, dz),
                        scale: 0.7 + rnd * 0.55,
                      });
                    }
                    break;
                  }
                }
              }
              if (!isUnderground && rnd > 0.78) {
                targetSpires.push({
                  x: x + (hash2d(tx + 5, tz) - 0.5) * 0.65,
                  y: y + h * 0.85,
                  z: z + (hash2d(tx, tz + 11) - 0.5) * 0.65,
                  scale: isOuterBorder ? 1.25 + (rnd - 0.78) * 3.0 : 0.85 + (rnd - 0.78) * 2.4,
                  rot: rnd * Math.PI * 2,
                });
              }
            } else if (
              isFrozenCitadelRuin ||
              cell.landmark === 'Ashen Necropolis' ||
              cell.landmark === 'Cursed Catacombs' ||
              cell.landmark === 'Sepulcher of Valthor' ||
              cell.landmark === 'Sunken Corsair Ruins' ||
              cell.landmark === 'Corsair Watchtower' ||
              cell.landmark === 'Darkwood Ruins' ||
              cell.landmark === 'Oathbreaker Bastion'
            ) {
              ruinWallList.push({ x, y, z, h: 2.3 + rnd * 0.95 });
              if (rnd > 0.72) {
                ruinColumnList.push({
                  x,
                  y: y + 2.3 + rnd * 0.95,
                  z,
                  h: 1.4 + rnd * 1.6,
                  rot: rnd * Math.PI,
                  scale: 0.9 + rnd * 0.25,
                });
              }
            } else if (
              isFrozenTownWall ||
              cell.landmark === 'Aetherport Wall' ||
              cell.landmark === 'Aetherport Cathedral' ||
              cell.landmark === 'Aetherport Guildhall' ||
              cell.landmark === 'Aetherport Market' ||
              cell.landmark === 'Aetherport Bank' ||
              cell.landmark === 'Aetherport Vault'
            ) {
              const isAetherWall = cell.landmark === 'Aetherport Wall' || cell.landmark === 'Frozen Harbor Wall';
              const h = isAetherWall ? 3.55 : 2.25;
              aetherWallList.push({ x, y, z, h });
              if (isAetherWall && (tx + tz) % 2 === 0) {
                aetherMerlonList.push({ x, y: y + h, z });
              }
            } else {
              const isCityPerimeter = cell.landmark === 'City Wall' || cell.landmark === 'Solis Wall';
              const h = isCityPerimeter ? 3.5 : 2.25;
              cityWallList.push({ x, y, z, h });
              if (isCityPerimeter && (tx + tz) % 2 === 0) {
                cityMerlonList.push({ x, y: y + h, z });
              }
            }
            break;
          }
        }
      }
    }

    const finalizeChunkInst = (
      inst: THREE.InstancedMesh,
      chunkX: number,
      chunkZ: number,
      isCollider = false
    ) => {
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingBox();
      inst.computeBoundingSphere();
      inst.matrixAutoUpdate = false;
      inst.updateMatrix();
      getOrCreateFloorChunk(floorId, chunkX, chunkZ).group.add(inst);
      if (isCollider) fColliders.push(inst);
    };

    const buildFloorMesh = (
      list: TileInstance[],
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      useColor: boolean
    ) => {
      if (list.length === 0) return;
      for (const bucket of bucketByChunk(list)) {
        const sector = bucket.items;
        const inst = new THREE.InstancedMesh(geo, mat, sector.length);
        inst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const it = sector[idx];
          dummy.position.set(it.x, it.y, it.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          if (useColor && it.color !== undefined) {
            cTmp.setHex(it.color);
            inst.setColorAt(idx, cTmp);
          }
        }
        finalizeChunkInst(inst, bucket.chunkX, bucket.chunkZ);
      }
    };

    const addFloorInst = (list: TileInstance[], mat: THREE.Material, useColor = false) => {
      if (list.length === 0) return;
      const flatTiles: TileInstance[] = [];
      const terraceTiles: TileInstance[] = [];
      for (let i = 0; i < list.length; i++) {
        if (list[i].terrace) terraceTiles.push(list[i]);
        else flatTiles.push(list[i]);
      }
      buildFloorMesh(flatTiles, floorQuadGeo, mat, useColor);
      buildFloorMesh(terraceTiles, floorSlabGeo, mat, useColor);
    };

    addFloorInst(floorCobble, libs.cobblestone, true);
    addFloorInst(floorWood, libs.woodFloor, false);
    addFloorInst(floorGrass, libs.grassGround, true);
    addFloorInst(floorDirt, libs.dirtGround, true);
    addFloorInst(floorSandstone, libs.sandGround, true);
    addFloorInst(floorBasalt, libs.basaltGround, true);
    addFloorInst(floorFrostSnow, libs.frostSnowFloor, true);

    const getUndergroundBiomeHex = (wx: number, wz: number, isCeilingOrStalactite = false): number => {
      if (wx >= 706 && wz > -114) {
        if (floorId === -3) return isCeilingOrStalactite ? 0x2c4f7a : 0x3e6fa8;
        if (floorId === -2) return isCeilingOrStalactite ? 0x426a94 : 0x5b92c4;
        return isCeilingOrStalactite ? 0x587ca1 : 0x7aa7cf;
      }
      if (floorId <= -5) return isCeilingOrStalactite ? 0x5c4261 : 0x7c5b82;
      if (floorId === -4) return isCeilingOrStalactite ? 0x615573 : 0x897aa1;
      const theme = classifyCaveTheme(wx, wz);
      if (theme === 'egypt_tomb') return isCeilingOrStalactite ? 0x9b8059 : 0xcfb082;
      if (theme === 'lava' || (floorId === -3 && theme === 'mine')) return isCeilingOrStalactite ? 0x593e43 : 0x7e5a60;
      if (theme === 'crystal') return isCeilingOrStalactite ? 0x567794 : 0x7ba8cf;
      if (theme === 'swamp') return isCeilingOrStalactite ? 0x4f695d : 0x729484;
      if (theme === 'bone_crypt') return isCeilingOrStalactite ? 0x646175 : 0x8f8ca8;
      if (floorId === -2) return isCeilingOrStalactite ? 0x576d82 : 0x7b98b3;
      return isCeilingOrStalactite ? 0x746e66 : 0xa39583;
    };

    // Underground Cave Ceilings (downward-facing rock underside only; no upward-facing capInst
    // slab above walkable tiles so top-down cameras & safe-mode fallbacks never get buried behind bricks)
    if (caveCeilingList.length > 0) {
      for (const bucket of bucketByChunk(caveCeilingList)) {
        const sector = bucket.items;
        const ceilInst = new THREE.InstancedMesh(caveCeilingGeo, libs.caveCeilingMat, sector.length);
        ceilInst.userData.isCaveCeiling = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const c = sector[idx];
          dummy.position.set(c.x, c.y, c.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          ceilInst.setMatrixAt(idx, dummy.matrix);
          cTmp.setHex(getUndergroundBiomeHex(c.x, c.z, true));
          ceilInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(ceilInst, bucket.chunkX, bucket.chunkZ, true);
      }
    }

    // Hanging Stalactites from Underground Ceilings
    if (stalactiteList.length > 0) {
      for (const bucket of bucketByChunk(stalactiteList)) {
        const sector = bucket.items;
        const stInst = new THREE.InstancedMesh(spireGeo, libs.caveCeilingMat, sector.length);
        for (let idx = 0; idx < sector.length; idx++) {
          const st = sector[idx];
          const s = st.scale ?? 0.65;
          dummy.position.set(st.x, st.y, st.z);
          dummy.rotation.set(Math.PI, st.rot ?? idx, 0);
          dummy.scale.set(s * 0.72, s * 0.85, s * 0.72);
          dummy.updateMatrix();
          stInst.setMatrixAt(idx, dummy.matrix);
          cTmp.setHex(getUndergroundBiomeHex(st.x, st.z, true));
          stInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(stInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    // Stepped Stone Stairs
    if (stairsList.length > 0) {
      for (const bucket of bucketByChunk(stairsList)) {
        const sector = bucket.items;
        const stairsInst = new THREE.InstancedMesh(stepGeo, libs.stoneStairs, sector.length * 3);
        stairsInst.receiveShadow = true;
        let sIdx = 0;
        for (const st of sector) {
          for (let step = 0; step < 3; step++) {
            dummy.position.set(st.x, st.y - 0.16 + step * 0.22, st.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1 - step * 0.11, 1, 1 - step * 0.11);
            dummy.updateMatrix();
            stairsInst.setMatrixAt(sIdx++, dummy.matrix);
          }
        }
        finalizeChunkInst(stairsInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    // Water Tiles
    if (waterList.length > 0) {
      for (const bucket of bucketByChunk(waterList)) {
        const sector = bucket.items;
        const waterInst = new THREE.InstancedMesh(waterGeo, libs.water, sector.length);
        for (let idx = 0; idx < sector.length; idx++) {
          const w = sector[idx];
          dummy.position.set(w.x, w.y, w.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          waterInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(waterInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    let sharedWallAoGeo: THREE.PlaneGeometry | null = null;
    if (libs.contactShadow) {
      sharedWallAoGeo = new THREE.PlaneGeometry(2.68, 2.68);
      sharedWallAoGeo.rotateX(-Math.PI / 2);
      disposableGeos.push(sharedWallAoGeo);
    }

    const addWallInst = (list: TileInstance[], mat: THREE.Material) => {
      if (list.length === 0) return;
      for (const bucket of bucketByChunk(list)) {
        const sector = bucket.items;
        const inst = new THREE.InstancedMesh(wallGeo, mat, sector.length);
        inst.castShadow = quality !== 'low' && !isUnderground;
        inst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const w = sector[idx];
          const h = w.h ?? 2.4;
          dummy.position.set(w.x, w.y - 0.4, w.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, h + 0.4, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          if (isUnderground && mat === libs.caveRockMat) {
            cTmp.setHex(getUndergroundBiomeHex(w.x, w.z, false));
            const shade = 0.92 + ((idx * 19) % 17) / 100;
            cTmp.multiplyScalar(shade);
            inst.setColorAt(idx, cTmp);
          }
        }
        finalizeChunkInst(inst, bucket.chunkX, bucket.chunkZ, true);
        // Grounded wall-base Ambient Occlusion shadow collar (reuses one shared geometry across all wall chunks)
        if (sharedWallAoGeo && libs.contactShadow && sector.length > 0) {
          const aoInst = new THREE.InstancedMesh(sharedWallAoGeo, libs.contactShadow, sector.length);
          aoInst.renderOrder = 1;
          for (let idx = 0; idx < sector.length; idx++) {
            const w = sector[idx];
            dummy.position.set(w.x, w.y + 0.036, w.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            aoInst.setMatrixAt(idx, dummy.matrix);
          }
          finalizeChunkInst(aoInst, bucket.chunkX, bucket.chunkZ, false);
        }
      }
    };

    addWallInst(cityWallList, libs.stoneWall);
    addWallInst(aetherWallList, libs.aetherMarbleMat);
    addWallInst(fortWallList, libs.worldTimber);
    addWallInst(caveWallList, libs.caveRockMat);
    addWallInst(frostWallList, libs.frostRockMat);
    addWallInst(magmaWallList, libs.magmaRockMat);
    addWallInst(ruinWallList, libs.ruinSandstone);

    if (fortWallList.length > 0 && quality !== 'low') {
      for (const bucket of bucketByChunk(fortWallList)) {
        const sector = bucket.items;
        const stakeInst = new THREE.InstancedMesh(stakeGeo, libs.worldBark, sector.length * 2);
        stakeInst.castShadow = quality === 'ultra';
        let k = 0;
        for (const fw of sector) {
          const topY = fw.y + (fw.h ?? 3.1);
          for (const off of [-0.46, 0.46]) {
            dummy.position.set(fw.x + off, topY - 0.08, fw.z);
            dummy.rotation.set(0, off * 2, 0);
            dummy.scale.set(1, 0.9 + Math.abs(off) * 0.25, 1);
            dummy.updateMatrix();
            stakeInst.setMatrixAt(k++, dummy.matrix);
          }
        }
        finalizeChunkInst(stakeInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    const addCragsFor = (walls: TileInstance[], mat: THREE.Material) => {
      if (walls.length === 0 || isUnderground || quality === 'low') return;
      for (const bucket of bucketByChunk(walls)) {
        const sector = bucket.items;
        const cragInst = new THREE.InstancedMesh(cragGeo, mat, sector.length);
        cragInst.castShadow = isHighPlus;
        cragInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const cw = sector[idx];
          const h = cw.h ?? 2.8;
          const baseS = cw.scale ?? 1.0;
          const jitter = (idx % 5) * 0.14;
          dummy.position.set(cw.x, cw.y + h * 0.78, cw.z);
          dummy.rotation.set(((idx % 3) - 1) * 0.14, cw.rot ?? idx * 1.1, ((idx % 4) - 1.5) * 0.1);
          dummy.scale.set((1.15 + jitter * 0.5) * baseS, (0.72 + jitter * 0.65) * baseS, (1.12 + jitter * 0.45) * baseS);
          dummy.updateMatrix();
          cragInst.setMatrixAt(idx, dummy.matrix);
          const shade = 0.84 + ((idx * 37) % 100) / 300;
          cTmp.setRGB(shade, shade * 1.01, shade * 1.04);
          cragInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(cragInst, bucket.chunkX, bucket.chunkZ);
      }
    };
    addCragsFor(caveWallList, libs.caveRockMat);
    addCragsFor(frostWallList, libs.frostRockMat);
    addCragsFor(magmaWallList, libs.magmaRockMat);

    const addButtressesFor = (list: TileInstance[], mat: THREE.Material) => {
      if (list.length === 0 || !isHighPlus) return;
      for (const bucket of bucketByChunk(list)) {
        const sector = bucket.items;
        const bInst = new THREE.InstancedMesh(buttressGeo, mat, sector.length);
        bInst.castShadow = !isUnderground;
        bInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const cb = sector[idx];
          const s = cb.scale ?? 1.0;
          const hRatio = (cb.h ?? 2.8) / 2.8;
          dummy.position.set(cb.x, cb.y - 0.25, cb.z);
          dummy.rotation.set(0.08, cb.rot ?? 0, ((idx % 3) - 1) * 0.08);
          dummy.scale.set(s, s * hRatio, s * 0.92);
          dummy.updateMatrix();
          bInst.setMatrixAt(idx, dummy.matrix);
          if (isUnderground && mat === libs.caveRockMat) {
            cTmp.setHex(getUndergroundBiomeHex(cb.x, cb.z, false));
            const shade = 0.85 + ((idx * 23) % 100) / 360;
            cTmp.multiplyScalar(shade);
          } else {
            const shade = 0.78 + ((idx * 23) % 100) / 360;
            cTmp.setRGB(shade * 0.96, shade * 0.98, shade * 1.05);
          }
          bInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(bInst, bucket.chunkX, bucket.chunkZ);
      }
    };
    addButtressesFor(caveButtressList, libs.caveRockMat);
    addButtressesFor(frostButtressList, libs.frostRockMat);
    addButtressesFor(magmaButtressList, libs.magmaRockMat);

    const addCrystalsFor = (
      list: TileInstance[],
      mat: THREE.Material,
      geo: THREE.BufferGeometry = bioGeo,
      addSnowCaps = false
    ) => {
      if (list.length === 0 || (quality === 'low' && !isUnderground)) return;
      for (const bucket of bucketByChunk(list)) {
        const sector = bucket.items;
        const bioInst = new THREE.InstancedMesh(geo, mat, sector.length * 3);
        const capInst = addSnowCaps
          ? new THREE.InstancedMesh(frostSnowCapGeo, frostSnowCapMat, sector.length)
          : null;
        let k = 0;
        for (let idx = 0; idx < sector.length; idx++) {
          const bc = sector[idx];
          const s = bc.scale ?? 0.9;
          const rot = bc.rot ?? 0;
          dummy.position.set(bc.x, bc.y - 0.12, bc.z);
          dummy.rotation.set(0.24, rot, -0.18);
          dummy.scale.set(s * 0.95, s * 1.12, s * 0.95);
          dummy.updateMatrix();
          bioInst.setMatrixAt(k++, dummy.matrix);

          dummy.position.set(bc.x + 0.22 * s, bc.y - 0.18, bc.z + 0.16 * s);
          dummy.rotation.set(-0.32, rot + 1.1, 0.36);
          dummy.scale.set(s * 0.68, s * 0.78, s * 0.68);
          dummy.updateMatrix();
          bioInst.setMatrixAt(k++, dummy.matrix);

          dummy.position.set(bc.x - 0.18 * s, bc.y - 0.2, bc.z + 0.12 * s);
          dummy.rotation.set(0.18, rot - 1.35, 0.42);
          dummy.scale.set(s * 0.56, s * 0.62, s * 0.56);
          dummy.updateMatrix();
          bioInst.setMatrixAt(k++, dummy.matrix);

          if (capInst) {
            dummy.position.set(bc.x, bc.y - 0.08, bc.z);
            dummy.rotation.set(0, rot * 0.5, 0);
            dummy.scale.set(s * 1.35, s * 0.95, s * 1.35);
            dummy.updateMatrix();
            capInst.setMatrixAt(idx, dummy.matrix);
          }

          if (idx % 3 === 0) {
            fTorches.push(new THREE.Vector3(bc.x, bc.y + 0.6, bc.z));
          }
        }
        finalizeChunkInst(bioInst, bucket.chunkX, bucket.chunkZ);
        if (capInst) finalizeChunkInst(capInst, bucket.chunkX, bucket.chunkZ);
      }
    };
    addCrystalsFor(bioCrystalList, bioMat);
    addCrystalsFor(frostCrystalList, frostCrystalMat, frostClusterGeo, true);
    addCrystalsFor(calderaCrystalList, calderaCrystalMat);

    if (ruinColumnList.length > 0) {
      for (const bucket of bucketByChunk(ruinColumnList)) {
        const sector = bucket.items;
        const colInst = new THREE.InstancedMesh(colGeo, libs.ruinSandstone, sector.length);
        colInst.castShadow = quality !== 'low';
        colInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const rc = sector[idx];
          dummy.position.set(rc.x, rc.y - 0.1, rc.z);
          dummy.rotation.set((idx % 2 === 0 ? 1 : -1) * 0.05, rc.rot ?? 0, ((idx % 3) - 1) * 0.04);
          dummy.scale.set(rc.scale ?? 1, rc.h ?? 1.8, rc.scale ?? 1);
          dummy.updateMatrix();
          colInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(colInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    const addSpiresFor = (list: TileInstance[], mat: THREE.Material) => {
      if (list.length === 0 || quality === 'low') return;
      for (const bucket of bucketByChunk(list)) {
        const sector = bucket.items;
        const spireInst = new THREE.InstancedMesh(spireGeo, mat, sector.length);
        spireInst.castShadow = isHighPlus;
        spireInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const sp = sector[idx];
          const s = sp.scale ?? 1.0;
          dummy.position.set(sp.x, sp.y, sp.z);
          dummy.rotation.set(((idx % 3) - 1) * 0.1, sp.rot ?? idx, (((idx + 1) % 3) - 1) * 0.1);
          dummy.scale.set(s * 1.05, s * (0.8 + (idx % 3) * 0.16), s * 1.05);
          dummy.updateMatrix();
          spireInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(spireInst, bucket.chunkX, bucket.chunkZ);
      }
    };
    addSpiresFor(caveSpireList, libs.caveRockMat);
    addSpiresFor(frostSpireList, libs.frostRockMat);
    addSpiresFor(magmaSpireList, libs.magmaRockMat);

    if (cityMerlonList.length > 0 && quality !== 'low') {
      for (const bucket of bucketByChunk(cityMerlonList)) {
        const sector = bucket.items;
        const merlonInst = new THREE.InstancedMesh(merlonGeo, libs.stoneStairs, sector.length);
        merlonInst.castShadow = quality === 'ultra';
        merlonInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const m = sector[idx];
          dummy.position.set(m.x, m.y, m.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          merlonInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(merlonInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (aetherMerlonList.length > 0 && quality !== 'low') {
      for (const bucket of bucketByChunk(aetherMerlonList)) {
        const sector = bucket.items;
        const merlonInst = new THREE.InstancedMesh(merlonGeo, libs.aetherMarbleMat, sector.length);
        merlonInst.castShadow = quality === 'ultra';
        merlonInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const m = sector[idx];
          dummy.position.set(m.x, m.y, m.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          merlonInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(merlonInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (treeList.length > 0) {
      for (const bucket of bucketByChunk(treeList)) {
        const sector = bucket.items;
        const trunks = new THREE.InstancedMesh(trunkGeo, libs.worldBark, sector.length);
        const cLow = new THREE.InstancedMesh(lowerCanopyGeo, libs.leafFoliageMat, sector.length);
        const cHigh = isHighPlus ? new THREE.InstancedMesh(upperCanopyGeo, libs.leafFoliageMat, sector.length) : null;
        trunks.castShadow = quality !== 'low';
        cLow.castShadow = quality !== 'low';
        if (cHigh) {
          cHigh.castShadow = true;
          cHigh.receiveShadow = true;
        }
        cLow.receiveShadow = true;

        for (let idx = 0; idx < sector.length; idx++) {
          const t = sector[idx];
          const s = t.scale ?? 1.0;
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rot ?? idx * 1.37, 0);
          dummy.scale.set(s, s * (0.94 + (idx % 3) * 0.09), s);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);
          cLow.setMatrixAt(idx, dummy.matrix);
          if (cHigh) cHigh.setMatrixAt(idx, dummy.matrix);

          const isAutumn = idx % 11 === 0;
          const hue = isAutumn ? 0.09 + (idx % 3) * 0.015 : 0.28 + ((idx % 7) - 3) * 0.015;
          const sat = isAutumn ? 0.56 : 0.44 + (idx % 3) * 0.06;
          const light = isAutumn ? 0.29 : 0.23 + (idx % 4) * 0.028;
          cTmp.setHSL(hue, sat, light);
          cLow.setColorAt(idx, cTmp);
          if (cHigh) {
            cTmp.offsetHSL(0.014, 0.04, 0.065);
            cHigh.setColorAt(idx, cTmp);
          }
        }
        finalizeChunkInst(trunks, bucket.chunkX, bucket.chunkZ, true);
        finalizeChunkInst(cLow, bucket.chunkX, bucket.chunkZ);
        if (cHigh) finalizeChunkInst(cHigh, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (pineTreeList.length > 0) {
      for (const bucket of bucketByChunk(pineTreeList)) {
        const sector = bucket.items;
        const trunks = new THREE.InstancedMesh(pineTrunkGeo, libs.worldBark, sector.length);
        const canopies = new THREE.InstancedMesh(pineCanopyGeo, libs.leafFoliageMat, sector.length);
        trunks.castShadow = quality !== 'low';
        canopies.castShadow = quality !== 'low';
        canopies.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const t = sector[idx];
          const s = t.scale ?? 1.0;
          const isGlacial = t.x < -28 || (t.x >= 706 && t.z > -114);
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rot ?? idx * 1.3, 0);
          dummy.scale.set(s, s * (1.02 + (idx % 3) * 0.08), s);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);
          canopies.setMatrixAt(idx, dummy.matrix);

          if (isGlacial) {
            cTmp.setHSL(0.49 + (idx % 3) * 0.02, 0.28, 0.36 + (idx % 3) * 0.05);
          } else {
            cTmp.setHSL(0.36 + (idx % 4) * 0.015, 0.42, 0.2 + (idx % 3) * 0.03);
          }
          canopies.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(trunks, bucket.chunkX, bucket.chunkZ, true);
        finalizeChunkInst(canopies, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (palmTreeList.length > 0) {
      for (const bucket of bucketByChunk(palmTreeList)) {
        const sector = bucket.items;
        const trunks = new THREE.InstancedMesh(palmTrunkGeo, libs.worldBark, sector.length);
        const canopies = new THREE.InstancedMesh(palmCanopyGeo, libs.leafFoliageMat, sector.length);
        trunks.castShadow = quality !== 'low';
        canopies.castShadow = quality !== 'low';
        canopies.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const t = sector[idx];
          const s = t.scale ?? 1.0;
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rot ?? idx * 1.9, 0);
          dummy.scale.set(s, s * (0.95 + (idx % 3) * 0.07), s);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);
          canopies.setMatrixAt(idx, dummy.matrix);

          cTmp.setHSL(0.24 + (idx % 3) * 0.018, 0.52, 0.28 + (idx % 3) * 0.03);
          canopies.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(trunks, bucket.chunkX, bucket.chunkZ, true);
        finalizeChunkInst(canopies, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (darkwoodTreeList.length > 0) {
      for (const bucket of bucketByChunk(darkwoodTreeList)) {
        const sector = bucket.items;
        const trunks = new THREE.InstancedMesh(trunkGeo, libs.mossBarkMat, sector.length);
        const cLow = new THREE.InstancedMesh(lowerCanopyGeo, libs.leafFoliageMat, sector.length);
        const cHigh = isHighPlus ? new THREE.InstancedMesh(upperCanopyGeo, libs.leafFoliageMat, sector.length) : null;
        trunks.castShadow = quality !== 'low';
        cLow.castShadow = quality !== 'low';
        if (cHigh) {
          cHigh.castShadow = true;
          cHigh.receiveShadow = true;
        }
        cLow.receiveShadow = true;

        for (let idx = 0; idx < sector.length; idx++) {
          const t = sector[idx];
          const s = t.scale ?? 1.2;
          dummy.position.set(t.x, t.y, t.z);
          dummy.rotation.set(0, t.rot ?? idx * 1.71, 0);
          dummy.scale.set(s * 1.12, s * (1.06 + (idx % 3) * 0.11), s * 1.12);
          dummy.updateMatrix();
          trunks.setMatrixAt(idx, dummy.matrix);
          cLow.setMatrixAt(idx, dummy.matrix);
          if (cHigh) cHigh.setMatrixAt(idx, dummy.matrix);

          const hue = 0.38 + ((idx % 5) - 2) * 0.025;
          const sat = 0.36 + (idx % 3) * 0.05;
          const light = 0.14 + (idx % 4) * 0.022;
          cTmp.setHSL(hue, sat, light);
          cLow.setColorAt(idx, cTmp);
          if (cHigh) {
            cTmp.offsetHSL(-0.015, 0.04, 0.045);
            cHigh.setColorAt(idx, cTmp);
          }
        }
        finalizeChunkInst(trunks, bucket.chunkX, bucket.chunkZ, true);
        finalizeChunkInst(cLow, bucket.chunkX, bucket.chunkZ);
        if (cHigh) finalizeChunkInst(cHigh, bucket.chunkX, bucket.chunkZ);
      }
    }

    const tuftRatio = quality === 'low' ? 0 : quality === 'medium' ? 0.15 : 1.0;
    const tuftCap = Math.floor(grassTuftList.length * tuftRatio);
    if (tuftCap > 0) {
      for (const bucket of bucketByChunk(grassTuftList.slice(0, tuftCap))) {
        const sector = bucket.items;
        const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, sector.length);
        for (let i = 0; i < sector.length; i++) {
          const gt = sector[i];
          dummy.position.set(gt.x, gt.y, gt.z);
          dummy.rotation.set(0, gt.rot ?? 0, 0);
          dummy.scale.set(gt.scale ?? 1, (gt.scale ?? 1) * 0.95, gt.scale ?? 1);
          dummy.updateMatrix();
          tuftInst.setMatrixAt(i, dummy.matrix);
          cTmp.setHSL(0.27 + (i % 5) * 0.014, 0.46, 0.24 + (i % 3) * 0.04);
          tuftInst.setColorAt(i, cTmp);
        }
        finalizeChunkInst(tuftInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    const shrubCap =
      quality === 'low'
        ? 0
        : quality === 'medium'
        ? Math.floor(shrubList.length * 0.25)
        : shrubList.length;
    if (shrubCap > 0) {
      for (const bucket of bucketByChunk(shrubList.slice(0, shrubCap))) {
        const sector = bucket.items;
        const shrubInst = new THREE.InstancedMesh(shrubGeo, libs.leafFoliageMat, sector.length);
        shrubInst.castShadow = quality === 'ultra';
        shrubInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const sh = sector[idx];
          const s = sh.scale ?? 0.85;
          dummy.position.set(sh.x, sh.y, sh.z);
          dummy.rotation.set(0, sh.rot ?? idx, 0);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          shrubInst.setMatrixAt(idx, dummy.matrix);
          cTmp.setHSL(0.29 + (idx % 4) * 0.015, 0.46, 0.22 + (idx % 3) * 0.03);
          shrubInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(shrubInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    const rockCap =
      quality === 'low'
        ? 0
        : quality === 'medium'
        ? Math.floor(rockList.length * 0.25)
        : rockList.length;
    if (rockCap > 0) {
      const rockPalette = [0xc9c4b8, 0xb6beb0, 0xbfb3a2, 0xa8aeb6, 0xc3b9a8];
      for (const bucket of bucketByChunk(rockList.slice(0, rockCap))) {
        const sector = bucket.items;
        const rockInst = new THREE.InstancedMesh(rockGeo, libs.rockMat, sector.length);
        rockInst.castShadow = quality === 'ultra' && !isUnderground;
        rockInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const rk = sector[idx];
          const s = rk.scale ?? 0.65;
          dummy.position.set(rk.x, rk.y - 0.04, rk.z);
          dummy.rotation.set((idx % 3 - 1) * 0.05, rk.rot ?? idx, (idx % 2 === 0 ? 1 : -1) * 0.04);
          const wRatio = 0.92 + (idx % 4) * 0.06;
          const hRatio = 0.84 + (idx % 3) * 0.09;
          const dRatio = 0.94 + ((idx + 1) % 3) * 0.06;
          dummy.scale.set(s * wRatio, s * hRatio, s * dRatio);
          dummy.updateMatrix();
          rockInst.setMatrixAt(idx, dummy.matrix);
          cTmp.setHex(rockPalette[(idx + Math.abs(Math.floor(rk.x))) % rockPalette.length]);
          rockInst.setColorAt(idx, cTmp);
        }
        finalizeChunkInst(rockInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    if (gravestoneList.length > 0 && quality !== 'low') {
      for (const bucket of bucketByChunk(gravestoneList)) {
        const sector = bucket.items;
        const graveInst = new THREE.InstancedMesh(graveGeo, libs.ruinSandstone, sector.length);
        graveInst.castShadow = quality === 'ultra';
        graveInst.receiveShadow = true;
        for (let idx = 0; idx < sector.length; idx++) {
          const gv = sector[idx];
          dummy.position.set(gv.x, gv.y, gv.z);
          dummy.rotation.set(((idx % 3) - 1) * 0.08, gv.rot ?? 0, (((idx + 1) % 3) - 1) * 0.06);
          dummy.scale.set(1, 0.85 + (idx % 3) * 0.16, 1);
          dummy.updateMatrix();
          graveInst.setMatrixAt(idx, dummy.matrix);
        }
        finalizeChunkInst(graveInst, bucket.chunkX, bucket.chunkZ);
      }
    }

    // Add interactive Stair Portal archways & beacons on this floor
    const floorStairs = getWorldStairs(floorId);
    for (const stair of floorStairs) {
      const sy = tileElevationY(stair.fromX, stair.fromZ, floorId);
      const { group: stGroup, glow, torchOffsets } = buildStairPortalVisual(
        stair.direction,
        libs,
        floorId,
        stair.toFloor
      );
      stGroup.position.set(stair.fromX, sy, stair.fromZ);
      registerAnimProp(glow);
      disposableGeos.push(...mergeStaticChildrenByMaterial(stGroup, new Set([glow]), true));
      fGroup.add(stGroup);
      for (const tOff of torchOffsets) {
        const tx = stair.fromX + tOff.x;
        const ty = sy + tOff.y;
        const tz = stair.fromZ + tOff.z;
        fTorches.push(new THREE.Vector3(tx, ty, tz));
        if (isUnderground) {
          caveLightNodesByFloor[floorId].push({
            x: tx,
            y: ty + 0.3,
            z: tz,
            colorHex: floorId <= -5 ? 0xfb7185 : floorId === -4 ? 0xc084fc : 0xffb156,
            intensity: 4.0,
            distance: 21,
            kind: 'torch',
          });
        }
      }
    }

    // Spawn NPCs belonging to this floor
    for (const npc of WORLD_NPCS) {
      if (npc.floor !== floorId) continue;
      const role = npcIdToRole(npc.id);
      const npcRig = createNpcModel(role, libs, npc.id, true);
      const ny = tileElevationY(npc.x, npc.z, npc.floor);
      npcRig.group.position.set(npc.x, ny, npc.z);
      const baseRotY = npcRotationForId(npc.id);
      npcRig.group.rotation.y = baseRotY;
      npcRig.group.userData.dynamicTransform = true;
      const marker = npcRig.group.getObjectByName('npcMarker');
      if (marker) {
        marker.userData.baseY = marker.position.y;
        animatedProps.push(marker);
      }
      disposableGeos.push(
        ...mergeStaticChildrenByMaterial(
          npcRig.group,
          marker ? new Set([marker]) : undefined,
          true
        )
      );
      fGroup.add(npcRig.group);
      npcHitProxies.push(npcRig.hitProxy);
      npcRigs.push({
        group: npcRig.group,
        hitProxy: npcRig.hitProxy,
        x: npc.x,
        z: npc.z,
        floor: npc.floor,
        baseRotY,
      });
    }

    // Per-floor rope spots, secret passages, hidden chests & floor traps (built lazily when floor is first visited)
    for (const rs of WORLD_ROPE_SPOTS) {
      if (rs.floor !== floorId) continue;
      const beam = new THREE.Mesh(ropeBeamGeo, ropeBeamMat);
      beam.position.set(rs.x, 3.75, rs.z);
      fGroup.add(beam);
    }

    for (const sp of WORLD_SECRET_PASSAGES) {
      if (sp.floor !== floorId) continue;
      const blk = new THREE.Mesh(secretWallGeo, secretWallMat);
      blk.position.set(sp.x, 1.7, sp.z);
      blk.visible = !isSecretPassageOpen(sp.id);
      const runeBar = new THREE.Mesh(secretRuneGeo, egyptGoldMat);
      runeBar.position.set(0, 0.2, 0);
      blk.add(runeBar);
      secretPassageMeshes.set(sp.id, blk);
      fGroup.add(blk);
    }

    for (const ch of WORLD_TREASURE_CHESTS) {
      if (ch.floor !== floorId) continue;
      const cg = new THREE.Group();
      const box = new THREE.Mesh(chestBoxGeo, chestBodyMat);
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.72, -0.48);
      lidPivot.userData.dynamicTransform = true;
      const lid = new THREE.Mesh(chestLidGeo, egyptGoldMat);
      const lock = new THREE.Mesh(chestLockGeo, egyptLapisMat);
      lid.userData.dynamicTransform = true;
      lock.userData.dynamicTransform = true;
      lidPivot.add(lid, lock);

      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      disposableMats.push(glowMat);
      const glowMesh = new THREE.Mesh(chestGlowGeo, glowMat);
      glowMesh.position.set(0, 0.76, 0);
      glowMesh.visible = false;
      glowMesh.userData.dynamicTransform = true;

      cg.add(box, lidPivot, glowMesh);
      cg.position.set(ch.x, 0, ch.z);
      fGroup.add(cg);
      treasureChests.push({
        id: ch.id,
        floor: ch.floor,
        x: ch.x,
        z: ch.z,
        group: cg,
        lidPivot,
        glowMesh,
        openProgress: 0,
        opened: false,
      });
    }

    for (const tr of WORLD_TRAPS) {
      if (tr.floor !== floorId) continue;
      const tg = new THREE.Group();
      const plate = new THREE.Mesh(trapPlateGeo, trapPlateMat);
      tg.add(plate);
      if (tr.kind === 'spikes') {
        for (const ox of [-0.4, 0, 0.4]) {
          for (const oz of [-0.4, 0, 0.4]) {
            const spk = new THREE.Mesh(trapSpikeGeo, trapSpikeMat);
            spk.position.set(ox, 0, oz);
            tg.add(spk);
          }
        }
      } else {
        const vent = new THREE.Mesh(trapVentGeo, trapPoisonMat);
        tg.add(vent);
      }
      tg.position.set(tr.x, 0, tr.z);
      fGroup.add(tg);
    }

    if (isUnderground) {
      const lampGrp = new THREE.Group();
      lampGrp.name = `caveLamps_floor_${floorId}`;
      fGroup.add(lampGrp);
      caveLampGroups[floorId] = lampGrp;
      try {
        populateCaveBeautification({
          floorId,
          targetGroup: fGroup,
          lampTargetGroup: lampGrp,
          caveWalls: caveWallList,
          bioCrystals: bioCrystalList,
          torchPositions: fTorches,
          quality,
          rockMat: libs.caveRockMat,
          disposableGeos,
          disposableMats,
          disposableTexs,
        });
      } catch (err) {
        console.warn(`Skipped cave beautification on floor ${floorId}:`, err);
      }
      if (isUnderground) {
        const floorLightNodes = caveLightNodesByFloor[floorId];
        // Add Sunken Reef Cathedral bioluminescent light nodes so Floor -2 reef sanctum glows cleanly
        if (floorId === -2) {
          for (const [rx, rz] of [
            [278, -14], [296, -14], [314, -14],
            [278, 6], [296, 6], [314, 6],
            [278, 26], [296, 26], [314, 26],
          ] as const) {
            floorLightNodes.push({
              x: rx,
              y: 2.35,
              z: rz,
              colorHex: 0x38bdf8,
              intensity: 4.1,
              distance: 22,
              kind: 'crystal',
            });
          }
        }
        try {
          populateRichCaveDecorations({
            floorId,
            quality,
            libs,
            getChunkGroup: (cx, cz) => getOrCreateFloorChunk(floorId, cx, cz).group,
            lampTargetGroup: lampGrp,
            torchPositions: fTorches,
            lightNodes: floorLightNodes,
            deferPointLightsToPool: true,
            maxAniso: _renderer?.capabilities?.getMaxAnisotropy?.() ?? 4,
            allowKeyLights: false,
            disposableGeos,
            disposableMats,
            disposableTexs,
          });
        } catch (err) {
          console.warn(`Skipped rich cave decorations on floor ${floorId}:`, err);
        }
        try {
          const rimeBundle = buildRimepeakCaveProps(floorId, quality, lampGrp, true);
          if (rimeBundle) {
            fGroup.add(rimeBundle.group);
            floorLightNodes.push(...rimeBundle.lightNodes);
            disposableGeos.push(...rimeBundle.disposableGeos);
            disposableMats.push(...rimeBundle.disposableMats);
          }
        } catch (err) {
          console.warn(`Skipped Rimepeak cave props on floor ${floorId}:`, err);
        }
      }
      freezeFloorTransforms(fGroup);
    }
    try {
      const catBundle = buildCathedralFloorProps(floorId);
      if (catBundle) {
        catBundle.group.name = `forgottenCathedral_floor_${floorId}`;
        fGroup.add(catBundle.group);
        if (isUnderground && catBundle.lightNodes.length > 0) {
          caveLightNodesByFloor[floorId].push(...catBundle.lightNodes);
        }
        disposableGeos.push(...catBundle.disposableGeos);
        disposableMats.push(...catBundle.disposableMats);
        disposableTexs.push(...catBundle.disposableTexs);
      }
    } catch (err) {
      console.warn(`Skipped cathedral architecture on floor ${floorId}:`, err);
    }
    return true;
  };

  // Only build Surface Floor (0) eagerly on boot; underground floors (-1..-3) build lazily on first visit.
  ensureFloorBuilt(0);

  // ============================================================================
  // SURFACE ARCHITECTURE: REGION-CHUNKED BUILDINGS, 3-LEVEL LODs & INSTANCING
  // ============================================================================
  const harborArchGroup = new THREE.Group();
  const solisArchGroup = new THREE.Group();
  const aetherArchGroup = new THREE.Group();
  const darkwoodArchGroup = new THREE.Group();
  const iceContinentArchGroup = new THREE.Group();
  const fiveCitiesArchGroup = new THREE.Group();
  const egyptArchGroup = new THREE.Group();
  const egyptSouthGroup = new THREE.Group(); // Desert approach & oases (z > -290)
  const egyptMidGroup = new THREE.Group(); // Ruins & central desert (-415 < z <= -290)
  const egyptNorthGroup = new THREE.Group(); // Egypt city, Nile, Pyramids & Sphinx (z <= -415)
  egyptArchGroup.add(egyptSouthGroup, egyptMidGroup, egyptNorthGroup);
  floorGroups[0].add(harborArchGroup, solisArchGroup, aetherArchGroup, darkwoodArchGroup, iceContinentArchGroup, fiveCitiesArchGroup, egyptArchGroup);

  const egyptChunkForZ = (wz: number): THREE.Group => {
    if (wz <= -415) return egyptNorthGroup;
    if (wz <= -290) return egyptMidGroup;
    return egyptSouthGroup;
  };

  const regionGroupForX = (wx: number, wz = 0): THREE.Group => {
    if ((wx >= 706 && wz <= -118) || wx >= 996) return fiveCitiesArchGroup;
    if (wz <= -114) return egyptChunkForZ(wz);
    if (wx >= 706) return iceContinentArchGroup;
    if (wx <= -90) return harborArchGroup;
    if (wx >= 440) return darkwoodArchGroup;
    if (wx >= 300) return aetherArchGroup;
    if (wx >= 100) return solisArchGroup;
    return staticArchGroup;
  };

  const libMatSet = new Set<THREE.Material>([
    libs.cobblestone,
    libs.stoneWall,
    libs.timber,
    libs.woodFloor,
    libs.roofTile,
    libs.roofSlate,
    libs.ruinSandstone,
    libs.caveObsidian,
    libs.bark,
    libs.grassGround,
    libs.dirtGround,
    libs.sandGround,
    libs.basaltGround,
    libs.stoneStairs,
    libs.rockMat,
    libs.water,
    libs.contactShadow,
    libs.goldMetal,
    libs.steelMetal,
    libs.darkIron,
    libs.furMat,
    libs.trollHideMat,
    libs.orcSkinMat,
    libs.leatherMat,
    libs.chainmailMat,
    libs.clothMat,
    libs.plasterTimberMat,
    libs.litWindowMat,
    libs.leafFoliageMat,
    libs.caveRockMat,
    libs.lanternGlowMat,
    libs.flameGlowMat,
    libs.carvedStoneMat,
    libs.carvedTrimMat,
    libs.worldTimber,
    libs.worldBark,
    libs.caveCeilingMat,
    libs.aetherMarbleMat,
    libs.aetherRoofAzureMat,
    libs.mossBarkMat,
    libs.frostRockMat,
    libs.magmaRockMat,
  ]);
  const seenLocalMats = new Set<THREE.Material>(disposableMats);
  const trackDynamicMaterialsIn = (root: THREE.Object3D) => {
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        if (quality === 'low') (o as THREE.Mesh).castShadow = false;
        const m = (o as THREE.Mesh).material;
        if (!Array.isArray(m) && !libMatSet.has(m) && !m.userData?.sharedCached && !seenLocalMats.has(m)) {
          seenLocalMats.add(m);
          disposableMats.push(m);
        }
      }
    });
  };

  const surfaceBuildings: MedievalBuildingSpec[] = [
    // Eldoria Citadel
    { tx1: -11, tz1: -11, tx2: -4, tz2: -5, level: 1, doorSide: 'south', signColor: 0x1e40af, roofStyle: 'slate', hasSpire: true },
    { tx1: 4, tz1: -11, tx2: 11, tz2: -5, level: 0, doorSide: 'south', signColor: 0x882020, roofStyle: 'clay', hasChimney: true },
    { tx1: -11, tz1: 4, tx2: -4, tz2: 10, level: 0, doorSide: 'north', signColor: 0x6b3a16, roofStyle: 'clay', hasChimney: true },
    { tx1: -11, tz1: -3, tx2: -6, tz2: 2, level: 0, doorSide: 'east', signColor: 0x92400e, roofStyle: 'slate', hasChimney: true },
    { tx1: 4, tz1: 4, tx2: 11, tz2: 11, level: 1, doorSide: 'north', signColor: 0x581c87, roofStyle: 'clay', hasChimney: true },
    // Eldoria West Harbor
    { tx1: -53, tz1: -27, tx2: -48, tz2: -24, level: 0, doorSide: 'south', signColor: 0x0e7490, roofStyle: 'slate', hasChimney: true },
    // Port Solis Coastal City
    { tx1: 78, tz1: -15, tx2: 85, tz2: -9, level: 1, doorSide: 'south', signColor: 0x0284c7, roofStyle: 'slate', hasSpire: true },
    { tx1: 92, tz1: -15, tx2: 99, tz2: -9, level: 0, doorSide: 'south', signColor: 0xb45309, roofStyle: 'clay', hasChimney: true },
    { tx1: 78, tz1: 9, tx2: 85, tz2: 15, level: 0, doorSide: 'north', signColor: 0x047857, roofStyle: 'slate', hasChimney: true },
    { tx1: 92, tz1: 9, tx2: 99, tz2: 15, level: 0, doorSide: 'north', signColor: 0x475569, roofStyle: 'clay', hasChimney: true },
    { tx1: 78, tz1: 3, tx2: 84, tz2: 7, level: 1, doorSide: 'east', signColor: 0x6d28d9, roofStyle: 'clay', hasChimney: true },
    // Aetherport Harbor & Showcase City
    { tx1: 173, tz1: -21, tx2: 179, tz2: -15, level: 0, doorSide: 'south', signColor: 0x0e7490, roofStyle: 'slate', wallStyle: 'timber', hasChimney: true },
    { tx1: 187, tz1: -22, tx2: 195, tz2: -13, level: 1, doorSide: 'south', signColor: 0x0369a1, roofStyle: 'azure', wallStyle: 'marble', hasSpire: true },
    { tx1: 204, tz1: -22, tx2: 213, tz2: -14, level: 0, doorSide: 'south', signColor: 0xb45309, roofStyle: 'azure', wallStyle: 'marble', hasChimney: true },
    { tx1: 187, tz1: 13, tx2: 195, tz2: 22, level: 1, doorSide: 'north', signColor: 0x1d4ed8, roofStyle: 'azure', wallStyle: 'marble', hasSpire: true },
    { tx1: 204, tz1: 13, tx2: 209, tz2: 21, level: 0, doorSide: 'north', signColor: 0xd97706, roofStyle: 'slate', wallStyle: 'marble', hasChimney: true },
    { tx1: 210, tz1: 13, tx2: 215, tz2: 21, level: 0, doorSide: 'north', signColor: 0x334155, roofStyle: 'slate', wallStyle: 'marble', hasChimney: true },
    // Frozen Harbor Town (Premium Ice Continent Hub) & 5 Player Houses
    { tx1: 364, tz1: -18, tx2: 371, tz2: -11, level: 1, doorSide: 'south', signColor: 0x0284c7, roofStyle: 'azure', wallStyle: 'marble', hasSpire: true },
    { tx1: 364, tz1: 11, tx2: 371, tz2: 18, level: 0, doorSide: 'north', signColor: 0x0ea5e9, roofStyle: 'slate', wallStyle: 'marble', hasChimney: true },
    { tx1: 378, tz1: -18, tx2: 384, tz2: -11, level: 0, doorSide: 'south', signColor: 0xd97706, roofStyle: 'slate', wallStyle: 'timber', hasChimney: true },
    { tx1: 378, tz1: 11, tx2: 384, tz2: 18, level: 0, doorSide: 'north', signColor: 0x0369a1, roofStyle: 'azure', wallStyle: 'marble', hasChimney: true },
    { tx1: 387, tz1: -19, tx2: 392, tz2: -13, level: 0, doorSide: 'west', signColor: 0x0284c7, roofStyle: 'slate', wallStyle: 'timber', hasChimney: true },
    { tx1: 387, tz1: -11, tx2: 392, tz2: -4, level: 0, doorSide: 'west', signColor: 0x0ea5e9, roofStyle: 'slate', wallStyle: 'timber', hasChimney: true },
    { tx1: 387, tz1: 4, tx2: 392, tz2: 11, level: 0, doorSide: 'west', signColor: 0x2563eb, roofStyle: 'azure', wallStyle: 'marble', hasChimney: true },
    { tx1: 387, tz1: 13, tx2: 392, tz2: 20, level: 0, doorSide: 'west', signColor: 0x38bdf8, roofStyle: 'azure', wallStyle: 'marble', hasChimney: true },
    { tx1: 364, tz1: -9, tx2: 371, tz2: -4, level: 0, doorSide: 'east', signColor: 0x1d4ed8, roofStyle: 'azure', wallStyle: 'marble', hasSpire: true },
  ];
  const buildingLod1Dist = quality === 'low' ? 11 : quality === 'medium' ? 15 : quality === 'ultra' ? 32 : 26;
  const buildingLod2Dist = quality === 'low' ? 20 : quality === 'medium' ? 32 : quality === 'ultra' ? 68 : 58;

  for (const spec of surfaceBuildings) {
    const cx = ((spec.tx1 + spec.tx2 + 1) * TILE_SIZE) * 0.5;
    const cz = ((spec.tz1 + spec.tz2 + 1) * TILE_SIZE) * 0.5;

    const lod0 = buildMedievalBuildingSuperstructure(spec, libs);
    trackDynamicMaterialsIn(lod0);
    lod0.position.set(-cx, 0, -cz);
    lod0.updateMatrixWorld(true);
    disposableGeos.push(...mergeStaticChildrenByMaterial(lod0, undefined, true));

    const lod1 = buildBuildingLod1(spec, libs);
    lod1.position.set(-cx, 0, -cz);
    lod1.updateMatrixWorld(true);
    disposableGeos.push(...mergeStaticChildrenByMaterial(lod1, undefined, true));

    const lod2 = buildBuildingLod2(spec, libs);
    lod2.position.set(-cx, 0, -cz);
    lod2.updateMatrixWorld(true);

    const bLod = new THREE.LOD();
    bLod.autoUpdate = false;
    bLod.position.set(cx, 0, cz);
    bLod.addLevel(lod0, 0);
    bLod.addLevel(lod1, buildingLod1Dist);
    bLod.addLevel(lod2, buildingLod2Dist);
    floorGroups[0].add(bLod);
    collidableMeshesByFloor[0].push(lod0);
    buildingLods.push({ lod: bLod, x: cx, z: cz });
  }

  // Protection Zone Boundary Lines: Eldoria Citadel, West Harbor & Port Solis
  const pzMat = new THREE.LineBasicMaterial({ color: 0xd9a443, transparent: true, opacity: 0.42 });
  disposableMats.push(pzMat);
  const addSafeZoneBorder = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(minX, 0.08, minZ),
      new THREE.Vector3(maxX, 0.08, minZ),
      new THREE.Vector3(maxX, 0.08, maxZ),
      new THREE.Vector3(minX, 0.08, maxZ),
      new THREE.Vector3(minX, 0.08, minZ),
    ]);
    disposableGeos.push(geo);
    floorGroups[0].add(new THREE.Line(geo, pzMat));
  };
  addSafeZoneBorder(-ELDORIA_SAFE_RADIUS, ELDORIA_SAFE_RADIUS, -ELDORIA_SAFE_RADIUS, ELDORIA_SAFE_RADIUS);
  addSafeZoneBorder(-134, -94, -56, -28);
  addSafeZoneBorder(134, 205, -36, 36);
  addSafeZoneBorder(322, 436, -50, 50);
  addSafeZoneBorder(52, 238, -550, -412); // Stage 1: Safe City "Egypt" & Nile Harbor
  addSafeZoneBorder(710, 790, -44, 44); // Frozen Harbor Town Safe Hub

  // ============================================================================
  // STAGE 1: EGYPT SANDSTONE ARCHITECTURE, SIGNPOSTS, DIG/ROPE, SECRET WALLS & CHESTS
  // ============================================================================
  let egyptPack: EgyptMaterialPack | null = null;
  try {
    const maxAniso = Math.min(8, _renderer.capabilities.getMaxAnisotropy());
    egyptPack = createEgyptMaterialPack(maxAniso);
  } catch (err) {
    console.warn('Skipped procedural Egypt textures (falling back to solid colors):', err);
    egyptPack = null;
  }
  const lanternPools: LanternPoolEntry[] = [];

  const egyptStoneMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0xd6b67c,
    map: egyptPack?.stoneMap ?? null,
    bumpMap: egyptPack?.stoneBump ?? null,
    bumpScale: 0.08,
    roughness: 0.84,
    metalness: 0.05,
  });
  const egyptDarkTrimMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0x9c7a45,
    map: egyptPack?.trimMap ?? null,
    roughness: 0.78,
    metalness: 0.12,
  });
  const egyptAwningRed = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0xb91c1c,
    map: egyptPack?.awningRedMap ?? null,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const egyptAwningBlue = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0x0369a1,
    map: egyptPack?.awningBlueMap ?? null,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const egyptAwningGold = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0xd97706,
    map: egyptPack?.awningGoldMap ?? null,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  disposableMats.push(egyptStoneMat, egyptDarkTrimMat, egyptAwningRed, egyptAwningBlue, egyptAwningGold);

  const addEgyptFacade = (opts: {
    tx1: number; tz1: number; tx2: number; tz2: number; level: -1 | 0 | 1;
    doorSide: 'north' | 'south' | 'east' | 'west'; accentColor?: 'gold' | 'lapis'; tallPylons?: boolean;
  }) => {
    const minX = opts.tx1 * TILE_SIZE;
    const maxX = (opts.tx2 + 1) * TILE_SIZE;
    const minZ = opts.tz1 * TILE_SIZE;
    const maxZ = (opts.tz2 + 1) * TILE_SIZE;
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const y0 = levelToY(opts.level);
    const accent = opts.accentColor === 'lapis' ? egyptLapisMat : egyptGoldMat;

    const g = new THREE.Group();
    const h = opts.tallPylons ? 5.2 : 3.4;
    // Flat stepped sandstone cornice rim around building perimeter (open interior for camera)
    const rimT = 0.7;
    const nRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.55, rimT), egyptDarkTrimMat);
    nRim.position.set(cx, y0 + h, minZ + 0.35);
    const sRim = nRim.clone(); sRim.position.z = maxZ - 0.35;
    const wRim = new THREE.Mesh(new THREE.BoxGeometry(rimT, 0.55, d + 0.6), egyptDarkTrimMat);
    wRim.position.set(minX + 0.35, y0 + h, cz);
    const eRim = wRim.clone(); eRim.position.x = maxX - 0.35;
    g.add(nRim, sRim, wRim, eRim);

    // Ornamental band along cornice
    const nBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.75, 0.24, 0.85), accent);
    nBand.position.set(cx, y0 + h - 0.28, minZ + 0.35);
    const sBand = nBand.clone(); sBand.position.z = maxZ - 0.35;
    g.add(nBand, sBand);

    // Corner obelisk-capped sandstone pilasters
    const corners: [number, number][] = [[minX + 0.4, minZ + 0.4], [maxX - 0.4, minZ + 0.4], [minX + 0.4, maxZ - 0.4], [maxX - 0.4, maxZ - 0.4]];
    for (const [px, pz] of corners) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, h + 0.8, 1.15), egyptStoneMat);
      col.position.set(px, y0 + (h + 0.8) * 0.5, pz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.76, opts.tallPylons ? 1.8 : 0.85, 4), accent);
      cap.position.set(px, y0 + h + (opts.tallPylons ? 1.7 : 1.22), pz);
      cap.rotation.y = Math.PI / 4;
      g.add(col, cap);
    }

    // Twin entrance pylons flanking door
    const doorZ = opts.doorSide === 'south' ? maxZ + 0.2 : opts.doorSide === 'north' ? minZ - 0.2 : cz;
    const doorX = opts.doorSide === 'east' ? maxX + 0.2 : opts.doorSide === 'west' ? minX - 0.2 : cx;
    if (opts.doorSide === 'north' || opts.doorSide === 'south') {
      for (const sx of [-2.4, 2.4]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.4, h + 1.2, 1.4), egyptStoneMat);
        pylon.position.set(cx + sx, y0 + (h + 1.2) * 0.5, doorZ);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.36, 1.58), accent);
        cap.position.set(cx + sx, y0 + h + 1.25, doorZ);
        g.add(pylon, cap);
      }
    } else {
      for (const sz of [-2.2, 2.2]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.4, h + 1.0, 1.4), egyptStoneMat);
        pylon.position.set(doorX, y0 + (h + 1.0) * 0.5, cz + sz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.34, 1.58), accent);
        cap.position.set(doorX, y0 + h + 1.05, cz + sz);
        g.add(pylon, cap);
      }
    }

    egyptNorthGroup.add(g);
  };

  // Egypt Royal Palace, Temples (Sun, Anubis, Isis), Grand Library, Coliseum, Guild Hall, Depot, Bank, Armory, Magic Shop, Bakery, Harbor Villas & 6 Courtyard Houses
  addEgyptFacade({ tx1: 58, tz1: -256, tx2: 78, tz2: -244, level: 1, doorSide: 'south', accentColor: 'gold', tallPylons: true });
  addEgyptFacade({ tx1: 32, tz1: -256, tx2: 48, tz2: -244, level: 1, doorSide: 'south', accentColor: 'lapis', tallPylons: true });
  addEgyptFacade({ tx1: 31, tz1: -267, tx2: 41, tz2: -259, level: 1, doorSide: 'east', accentColor: 'gold', tallPylons: true });
  addEgyptFacade({ tx1: 90, tz1: -267, tx2: 100, tz2: -259, level: 1, doorSide: 'south', accentColor: 'lapis', tallPylons: true });
  addEgyptFacade({ tx1: 103, tz1: -267, tx2: 113, tz2: -259, level: 0, doorSide: 'south', accentColor: 'lapis' });
  addEgyptFacade({ tx1: 51, tz1: -267, tx2: 56, tz2: -262, level: 0, doorSide: 'east', accentColor: 'gold' });
  addEgyptFacade({ tx1: 82, tz1: -267, tx2: 88, tz2: -262, level: 0, doorSide: 'west', accentColor: 'lapis' });
  addEgyptFacade({ tx1: 60, tz1: -233, tx2: 65, tz2: -223, level: 0, doorSide: 'east', accentColor: 'gold', tallPylons: true });
  addEgyptFacade({ tx1: 105, tz1: -222, tx2: 116, tz2: -208, level: 0, doorSide: 'west', accentColor: 'gold', tallPylons: true });
  addEgyptFacade({ tx1: 32, tz1: -234, tx2: 44, tz2: -222, level: 0, doorSide: 'north', accentColor: 'gold' });
  addEgyptFacade({ tx1: 48, tz1: -234, tx2: 58, tz2: -222, level: 0, doorSide: 'north', accentColor: 'lapis' });
  addEgyptFacade({ tx1: 84, tz1: -256, tx2: 96, tz2: -246, level: 0, doorSide: 'south', accentColor: 'gold' });
  addEgyptFacade({ tx1: 100, tz1: -256, tx2: 112, tz2: -246, level: 0, doorSide: 'south', accentColor: 'lapis' });
  addEgyptFacade({ tx1: 102, tz1: -234, tx2: 112, tz2: -224, level: 0, doorSide: 'west', accentColor: 'gold' });
  // 6 Residential Courtyard Houses
  addEgyptFacade({ tx1: 32, tz1: -217, tx2: 39, tz2: -210, level: 0, doorSide: 'north' });
  addEgyptFacade({ tx1: 43, tz1: -217, tx2: 50, tz2: -210, level: 0, doorSide: 'north' });
  addEgyptFacade({ tx1: 54, tz1: -217, tx2: 61, tz2: -210, level: 0, doorSide: 'north' });
  addEgyptFacade({ tx1: 75, tz1: -216, tx2: 82, tz2: -210, level: 0, doorSide: 'north' });
  addEgyptFacade({ tx1: 86, tz1: -216, tx2: 93, tz2: -210, level: 0, doorSide: 'north' });
  addEgyptFacade({ tx1: 97, tz1: -216, tx2: 104, tz2: -210, level: 0, doorSide: 'north' });

  // Egypt Grand Bazaar: 12 Instanced Shaded Bazaar Stalls (only 6 draw calls total!)
  const bazaarStalls: [number, number, 0 | 1 | 2][] = [
    [154, -460, 0], [162, -460, 1], [182, -460, 2], [190, -460, 0],
    [154, -452, 1], [162, -452, 2], [182, -452, 0], [190, -452, 1],
    [154, -444, 2], [162, -444, 0], [182, -444, 1], [190, -444, 2],
  ];
  const stallCanopyGeo = new THREE.BoxGeometry(5.2, 0.16, 3.2);
  const stallCounterGeo = new THREE.BoxGeometry(4.4, 1.0, 1.2);
  const stallPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6);
  disposableGeos.push(stallCanopyGeo, stallCounterGeo, stallPostGeo);
  const stallMats = [egyptAwningRed, egyptAwningBlue, egyptAwningGold];
  const stallCounterInst = new THREE.InstancedMesh(stallCounterGeo, libs.worldTimber, bazaarStalls.length);
  const stallPostInst = new THREE.InstancedMesh(stallPostGeo, libs.worldTimber, bazaarStalls.length * 4);
  const stallCanopiesByColor: THREE.InstancedMesh[] = stallMats.map(
    (m) => new THREE.InstancedMesh(stallCanopyGeo, m, 4)
  );
  const stallDummy = new THREE.Object3D();
  const canopyIndices = [0, 0, 0];
  let postIdx = 0;
  for (let i = 0; i < bazaarStalls.length; i++) {
    const [sx, sz, colorIdx] = bazaarStalls[i];
    stallDummy.position.set(sx, 0.5, sz);
    stallDummy.rotation.set(0, 0, 0);
    stallDummy.scale.set(1, 1, 1);
    stallDummy.updateMatrix();
    stallCounterInst.setMatrixAt(i, stallDummy.matrix);

    stallDummy.position.set(sx, 2.7, sz);
    stallDummy.updateMatrix();
    stallCanopiesByColor[colorIdx].setMatrixAt(canopyIndices[colorIdx]++, stallDummy.matrix);

    for (const px of [-2.2, 2.2]) {
      for (const pz of [-1.2, 1.2]) {
        stallDummy.position.set(sx + px, 1.35, sz + pz);
        stallDummy.updateMatrix();
        stallPostInst.setMatrixAt(postIdx++, stallDummy.matrix);
      }
    }
  }
  stallCounterInst.instanceMatrix.needsUpdate = true;
  stallPostInst.instanceMatrix.needsUpdate = true;
  stallCounterInst.computeBoundingSphere();
  stallPostInst.computeBoundingSphere();
  egyptNorthGroup.add(stallCounterInst, stallPostInst);
  for (const cm of stallCanopiesByColor) {
    cm.instanceMatrix.needsUpdate = true;
    cm.computeBoundingSphere();
    egyptNorthGroup.add(cm);
  }

  // Pharos Lighthouse on the Nile (rotating golden beacon overlooking Egypt Harbor)
  {
    const pharos = new THREE.Group();
    pharos.position.set(96, 0, -546);
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 4.2), egyptDarkTrimMat);
    basePlinth.position.y = 1.6;
    const midTier = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 6.2, 8), egyptStoneMat);
    midTier.position.y = 6.3;
    const topTier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 3.4, 8), egyptStoneMat);
    topTier.position.y = 11.1;
    const trimRing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.38, 0.35, 8), egyptGoldMat);
    trimRing.position.y = 12.8;
    const domeCap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.1, 8), egyptGoldMat);
    domeCap.position.y = 15.2;
    const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), libs.flameGlowMat);
    lanternCore.position.y = 13.7;
    const beamPivot = new THREE.Group();
    beamPivot.name = 'beaconPivot';
    beamPivot.position.y = 13.7;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposableMats.push(beamMat);
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 15, 10, 1, true), beamMat);
    beamCone.rotation.x = Math.PI / 2;
    beamCone.position.z = 7.8;
    beamPivot.add(beamCone);
    registerAnimProp(beamPivot);
    pharos.add(basePlinth, midTier, topTier, trimRing, domeCap, lanternCore, beamPivot);
    egyptNorthGroup.add(pharos);
  }

  // Pharaoh's Lotus Garden Twin Fountains (animated turquoise crystal jets)
  for (const [fx, fz] of [[103, -503], [111, -495]] as [number, number][]) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0, fz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.55, 10), egyptDarkTrimMat);
    rim.position.y = 0.275;
    const basinWater = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.42, 10), libs.water);
    basinWater.position.y = 0.36;
    const lotusPed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.25, 8), egyptGoldMat);
    lotusPed.position.y = 0.85;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), egyptLapisMat);
    crystal.name = 'fountainCrystal';
    crystal.position.y = 1.95;
    registerAnimProp(crystal);
    fg.add(rim, basinWater, lotusPed, crystal);
    egyptNorthGroup.add(fg);
  }

  // Instanced Egypt Obelisks (West Obelisk Square, Bazaar Square, Palace Forecourt & South Gate -> 3 draw calls total!)
  const cityObelisks: [number, number, number][] = [
    [87, -531, 0.9], [97, -531, 0.9], [87, -521, 0.9], [97, -521, 0.9], // West Obelisk Square
    [171, -463, 1.05], // Bazaar Obelisk
    [129, -482, 0.85], [145, -482, 0.85], // Royal Palace Forecourt
    [129, -417, 0.9], [145, -417, 0.9], // South Gate Obelisks
    [107, -488, 0.72], // Lotus Garden center obelisk
  ];
  const obPlinthGeo = new THREE.BoxGeometry(1.6, 0.75, 1.6);
  const obShaftGeo = new THREE.CylinderGeometry(0.32, 0.52, 6.2, 4);
  const obCapGeo = new THREE.ConeGeometry(0.48, 1.15, 4);
  disposableGeos.push(obPlinthGeo, obShaftGeo, obCapGeo);
  const obPlinthInst = new THREE.InstancedMesh(obPlinthGeo, egyptDarkTrimMat, cityObelisks.length);
  const obShaftInst = new THREE.InstancedMesh(obShaftGeo, egyptStoneMat, cityObelisks.length);
  const obCapInst = new THREE.InstancedMesh(obCapGeo, egyptGoldMat, cityObelisks.length);
  for (let i = 0; i < cityObelisks.length; i++) {
    const [ox, oz, sc] = cityObelisks[i];
    stallDummy.position.set(ox, 0.375 * sc, oz);
    stallDummy.rotation.set(0, 0, 0);
    stallDummy.scale.setScalar(sc);
    stallDummy.updateMatrix();
    obPlinthInst.setMatrixAt(i, stallDummy.matrix);

    stallDummy.position.set(ox, (0.75 + 3.1) * sc, oz);
    stallDummy.rotation.set(0, Math.PI / 4, 0);
    stallDummy.updateMatrix();
    obShaftInst.setMatrixAt(i, stallDummy.matrix);

    stallDummy.position.set(ox, (0.75 + 6.2 + 0.57) * sc, oz);
    stallDummy.updateMatrix();
    obCapInst.setMatrixAt(i, stallDummy.matrix);
  }
  obPlinthInst.instanceMatrix.needsUpdate = true;
  obShaftInst.instanceMatrix.needsUpdate = true;
  obCapInst.instanceMatrix.needsUpdate = true;
  obPlinthInst.computeBoundingSphere();
  obShaftInst.computeBoundingSphere();
  obCapInst.computeBoundingSphere();
  egyptNorthGroup.add(obPlinthInst, obShaftInst, obCapInst);

  // Instanced Monumental Guardian Statues flanking Egypt Temples, Gates & Coliseum (3 draw calls total!)
  const cityStatues: [number, number, number][] = [
    [82, -521, Math.PI / 2], [82, -529, Math.PI / 2], // Anubis Temple East Steps
    [187, -518, Math.PI], [195, -518, Math.PI], // Isis Temple South Steps
    [125, -490, 0], [149, -490, 0], // Royal Palace Steps
    [209, -434, -Math.PI / 2], [209, -426, -Math.PI / 2], // Sun Coliseum West Gate
    [60, -475, Math.PI / 2], [60, -483, Math.PI / 2], // West Nile Gate
    [228, -475, -Math.PI / 2], [228, -483, -Math.PI / 2], // East Sphinx Gate
  ];
  const stBaseGeo = new THREE.BoxGeometry(1.5, 0.9, 1.5);
  const stBodyGeo = new THREE.BoxGeometry(0.95, 2.5, 0.8);
  const stCrownGeo = new THREE.ConeGeometry(0.46, 0.95, 4);
  disposableGeos.push(stBaseGeo, stBodyGeo, stCrownGeo);
  const stBaseInst = new THREE.InstancedMesh(stBaseGeo, egyptDarkTrimMat, cityStatues.length);
  const stBodyInst = new THREE.InstancedMesh(stBodyGeo, egyptStoneMat, cityStatues.length);
  const stCrownInst = new THREE.InstancedMesh(stCrownGeo, egyptLapisMat, cityStatues.length);
  for (let i = 0; i < cityStatues.length; i++) {
    const [sx, sz, ry] = cityStatues[i];
    stallDummy.position.set(sx, 0.45, sz);
    stallDummy.rotation.set(0, ry, 0);
    stallDummy.scale.set(1, 1, 1);
    stallDummy.updateMatrix();
    stBaseInst.setMatrixAt(i, stallDummy.matrix);

    stallDummy.position.set(sx, 2.15, sz);
    stallDummy.updateMatrix();
    stBodyInst.setMatrixAt(i, stallDummy.matrix);

    stallDummy.position.set(sx, 3.85, sz);
    stallDummy.rotation.set(0, ry + Math.PI / 4, 0);
    stallDummy.updateMatrix();
    stCrownInst.setMatrixAt(i, stallDummy.matrix);
  }
  stBaseInst.instanceMatrix.needsUpdate = true;
  stBodyInst.instanceMatrix.needsUpdate = true;
  stCrownInst.instanceMatrix.needsUpdate = true;
  stBaseInst.computeBoundingSphere();
  stBodyInst.computeBoundingSphere();
  stCrownInst.computeBoundingSphere();
  egyptNorthGroup.add(stBaseInst, stBodyInst, stCrownInst);

  // Carved Hieroglyph Relief Walls (1 CanvasTexture + 1 InstancedMesh across perimeter & temple corridors!)
  {
    const hCanvas = document.createElement('canvas');
    hCanvas.width = 512;
    hCanvas.height = 128;
    const hCtx = hCanvas.getContext('2d');
    if (hCtx) {
      hCtx.fillStyle = '#c29b59';
      hCtx.fillRect(0, 0, 512, 128);
      hCtx.strokeStyle = '#7c5326';
      hCtx.lineWidth = 4;
      hCtx.strokeRect(4, 4, 504, 120);
      hCtx.fillStyle = '#1d4ed8';
      hCtx.fillRect(8, 12, 496, 10);
      hCtx.fillRect(8, 106, 496, 10);
      hCtx.fillStyle = '#451a03';
      hCtx.strokeStyle = '#f59e0b';
      hCtx.lineWidth = 2.5;
      for (let k = 0; k < 8; k++) {
        const gx = 32 + k * 62;
        hCtx.beginPath();
        hCtx.arc(gx, 46, 10, 0, Math.PI * 2);
        hCtx.stroke();
        hCtx.beginPath();
        hCtx.moveTo(gx, 56);
        hCtx.lineTo(gx, 86);
        hCtx.moveTo(gx - 12, 66);
        hCtx.lineTo(gx + 12, 66);
        hCtx.stroke();
        hCtx.fillRect(gx + 22, 40, 10, 44);
      }
    }
    let hieroMat: THREE.MeshStandardMaterial;
    if (egyptPack) {
      hieroMat = new THREE.MeshStandardMaterial({
        map: egyptPack.hieroMap,
        bumpMap: egyptPack.hieroBump,
        bumpScale: 0.09,
        roughness: 0.78,
        metalness: 0.1,
      });
    } else {
      const hieroTex = new THREE.CanvasTexture(hCanvas);
      hieroTex.colorSpace = THREE.SRGBColorSpace;
      hieroMat = new THREE.MeshStandardMaterial({ map: hieroTex, roughness: 0.82, metalness: 0.08 });
    }
    disposableMats.push(hieroMat);
    const hieroPanels: [number, number, number][] = [
      [104, -415, 0], [118, -415, 0], [156, -415, 0], [172, -415, 0], // South inner perimeter wall
      [55, -456, Math.PI / 2], [55, -504, Math.PI / 2], // West inner perimeter wall
      [233, -456, Math.PI / 2], [233, -504, Math.PI / 2], // East inner perimeter wall
      [74, -515, 0], [92, -515, 0], [186, -515, 0], [216, -515, 0], // North Temple Avenue friezes
    ];
    const hieroGeo = new THREE.BoxGeometry(7.2, 2.2, 0.35);
    disposableGeos.push(hieroGeo);
    const hieroInst = new THREE.InstancedMesh(hieroGeo, hieroMat, hieroPanels.length);
    for (let i = 0; i < hieroPanels.length; i++) {
      const [hx, hz, ry] = hieroPanels[i];
      stallDummy.position.set(hx, 1.45, hz);
      stallDummy.rotation.set(0, ry, 0);
      stallDummy.scale.set(1, 1, 1);
      stallDummy.updateMatrix();
      hieroInst.setMatrixAt(i, stallDummy.matrix);
    }
    hieroInst.instanceMatrix.needsUpdate = true;
    hieroInst.computeBoundingSphere();
    egyptNorthGroup.add(hieroInst);
  }

  // Sun Coliseum Arena Tiered Bleachers & Banners + Grand Library Scroll Racks
  {
    const coliseumBanners: [number, number, number][] = [
      [212, -442, 0x991b1b], [230, -442, 0x1d4ed8], [212, -418, 0xd97706], [230, -418, 0x991b1b],
    ];
    for (const [bx, bz, col] of coliseumBanners) {
      const banner = buildGuildBanner(col, libs, registerAnimProp);
      banner.position.set(bx, 0, bz);
      egyptNorthGroup.add(banner);
    }
    const tierMat = egyptDarkTrimMat;
    const nTier = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 2.2), tierMat);
    nTier.position.set(221, 0.55, -441);
    const sTier = nTier.clone();
    sTier.position.z = -419;
    egyptNorthGroup.add(nTier, sTier);

    // Grand Library Papyrus Scroll Shelves (InstancedMesh)
    const shelfGeo = new THREE.BoxGeometry(2.8, 2.6, 0.65);
    disposableGeos.push(shelfGeo);
    const shelfCoords: [number, number][] = [
      [210, -531], [217, -531], [224, -531], [210, -521], [224, -521],
    ];
    const shelfInst = new THREE.InstancedMesh(shelfGeo, libs.worldTimber, shelfCoords.length);
    for (let i = 0; i < shelfCoords.length; i++) {
      stallDummy.position.set(shelfCoords[i][0], 1.3, shelfCoords[i][1]);
      stallDummy.rotation.set(0, 0, 0);
      stallDummy.scale.set(1, 1, 1);
      stallDummy.updateMatrix();
      shelfInst.setMatrixAt(i, stallDummy.matrix);
    }
    shelfInst.instanceMatrix.needsUpdate = true;
    shelfInst.computeBoundingSphere();
    egyptNorthGroup.add(shelfInst);
  }

  // Readable CanvasTexture Signposts (including 'Recommended level 50+' at North Desert Pass!)
  const makeSignpost = (title: string, wx: number, wz: number, accentHex: string) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.9, 6), libs.worldTimber);
    post.position.set(wx, 1.45, wz);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#2b1e10';
      ctx.fillRect(0, 0, 512, 160);
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 144);
      ctx.fillStyle = '#fff5d6';
      ctx.font = 'bold 38px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 256, 82);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.05 });
    disposableMats.push(boardMat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.18, 0.18), boardMat);
    board.position.set(wx, 2.45, wz);
    const g = new THREE.Group();
    g.add(post, board);
    return g;
  };
  for (const sp of WORLD_SIGNPOSTS) {
    const isWarn = sp.id === 'sign_desert_entrance';
    const sg = makeSignpost(sp.title, sp.x + 2.4, sp.z, isWarn ? '#f59e0b' : '#eab308');
    if (sp.z <= -114) egyptArchGroup.add(sg);
    else staticArchGroup.add(sg);
  }

  // Dig spots (loose sand seams on Floor 0)
  const digMat = new THREE.MeshStandardMaterial({ color: 0x7c5326, roughness: 0.96, metalness: 0.02 });
  const digRingMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  disposableMats.push(digMat, digRingMat);
  for (const ds of WORLD_DIG_SPOTS) {
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 0.18, 10), digMat);
    mound.position.set(ds.x, 0.09, ds.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.45, 16), digRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ds.x, 0.11, ds.z);
    egyptArchGroup.add(mound, ring);
  }

  // (Rope spots, secret passages, treasure chests & underground floor traps now build lazily per-floor inside ensureFloorBuilt)

  // ============================================================================
  // STAGE 2: ANIMATED NILE, FELUCCAS, BRIDGES, PALMS, PYRAMIDS, SPHINX, RUINS & DUNES
  // ============================================================================
  const nileRippleMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const feluccaHullMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1e, roughness: 0.86, metalness: 0.04 });
  const feluccaTrimMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78, metalness: 0.08 });
  const feluccaSailMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5332, roughness: 0.94, metalness: 0.02 });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    color: 0x2f6f3b,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const pyramidMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0xd9b36c,
    map: egyptPack?.pyramidMap ?? null,
    bumpMap: egyptPack?.stoneBump ?? null,
    bumpScale: 0.1,
    roughness: 0.88,
    metalness: 0.04,
  });
  const pyramidStepMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xe7cfa0 : 0xc29850,
    map: egyptPack?.pyramidMap ?? null,
    roughness: 0.9,
    metalness: 0.03,
  });
  const duneMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xffffff : 0xdfb972,
    map: egyptPack?.duneMap ?? null,
    bumpMap: egyptPack?.duneBump ?? null,
    bumpScale: 0.11,
    roughness: 0.94,
    metalness: 0.02,
  });
  const sphinxBodyMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xf5deb3 : 0xd2ac69,
    map: egyptPack?.stoneMap ?? null,
    bumpMap: egyptPack?.stoneBump ?? null,
    bumpScale: 0.07,
    roughness: 0.86,
    metalness: 0.04,
  });
  const ruinStoneMat = new THREE.MeshStandardMaterial({
    color: egyptPack ? 0xd8c198 : 0xb9965d,
    map: egyptPack?.stoneMap ?? null,
    bumpMap: egyptPack?.stoneBump ?? null,
    bumpScale: 0.09,
    roughness: 0.9,
    metalness: 0.03,
  });
  disposableMats.push(
    nileRippleMat,
    feluccaHullMat,
    feluccaTrimMat,
    feluccaSailMat,
    palmTrunkMat,
    palmFrondMat,
    pyramidMat,
    pyramidStepMat,
    duneMat,
    sphinxBodyMat,
    ruinStoneMat
  );

  // Animated Nile River shimmer strips (shared material, parented to egyptNorthGroup for chunk culling)
  const nileRippleGeo = new THREE.PlaneGeometry(18, 2.2);
  nileRippleGeo.rotateX(-Math.PI / 2);
  disposableGeos.push(nileRippleGeo);
  const nileRippleXs = [48, 86, 128, 174, 218, 260];
  for (let i = 0; i < nileRippleXs.length; i++) {
    const rip = new THREE.Mesh(nileRippleGeo, nileRippleMat);
    rip.name = 'nileRipple';
    rip.position.set(nileRippleXs[i], 0.04, i % 2 === 0 ? -544 : -548);
    rip.userData.baseX = rip.position.x;
    rip.userData.phase = i * 1.15;
    registerAnimProp(rip);
    egyptNorthGroup.add(rip);
  }

  // 3 Composite Wooden Nile Felucca Sailboats with Lateen Sails
  const buildFelucca = (fx: number, fz: number, drift: number, phase: number, speed: number) => {
    const boat = new THREE.Group();
    boat.name = 'nileBoat';
    const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 2.0), feluccaHullMat);
    hull.position.y = 0.24;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.1, 4), feluccaHullMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.65, 1, 1.0);
    bow.position.set(3.55, 0.34, 0);
    const stern = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.5, 4), feluccaHullMat);
    stern.rotation.z = Math.PI / 2;
    stern.rotation.x = Math.PI / 4;
    stern.scale.set(0.6, 1, 0.95);
    stern.position.set(-3.2, 0.34, 0);
    const gunwale = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.16, 2.16), feluccaTrimMat);
    gunwale.position.y = 0.62;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.75), egyptAwningRed);
    canopy.position.set(-1.3, 1.48, 0);
    for (const px of [-2.05, -0.55]) {
      for (const pz of [-0.75, 0.75]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 5), feluccaHullMat);
        post.position.set(px, 1.04, pz);
        boat.add(post);
      }
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 6), feluccaHullMat);
    mast.position.set(0.7, 3.0, 0);
    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5.6, 5), feluccaHullMat);
    yard.position.set(0.95, 4.1, 0.05);
    yard.rotation.z = -0.68;
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          -1.0, 2.0, 0.08,
          2.6, 5.5, 0.12,
          2.2, 1.85, 0.52,
        ]),
        3
      )
    );
    sailGeo.computeVertexNormals();
    disposableGeos.push(sailGeo);
    const sail = new THREE.Mesh(sailGeo, feluccaSailMat);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.28, 0.05), egyptGoldMat);
    flag.position.set(0.32, 5.5, 0);
    boat.add(hull, bow, stern, gunwale, canopy, mast, yard, sail, flag);
    // Merge static hull/mast/canopy meshes inside each boat into minimal draw calls
    disposableGeos.push(...mergeStaticChildrenByMaterial(boat, undefined, true));
    boat.position.set(fx, -0.05, fz);
    boat.userData.baseX = fx;
    boat.userData.baseY = -0.05;
    boat.userData.drift = drift;
    boat.userData.phase = phase;
    boat.userData.speed = speed;
    registerAnimProp(boat);
    egyptNorthGroup.add(boat);
  };
  buildFelucca(76, -546, 18, 0.2, 0.12);
  buildFelucca(196, -545, 22, 2.1, 0.1);
  buildFelucca(134, -550.5, 16, 4.0, 0.14);

  // Twin Arched Stone Nile Bridges (west & east of Egypt, spanning z:-552..-536)
  const buildNileBridgeArch = (bx: number) => {
    const bg = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.45, 16.5), egyptStoneMat);
    deck.position.set(bx, 0.12, -544);
    bg.add(deck);
    for (const sx of [-5.0, 5.0]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 16.5), egyptDarkTrimMat);
      parapet.position.set(bx + sx, 0.78, -544);
      bg.add(parapet);
      for (const pz of [-551.8, -544, -536.2]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.85, 1.1), egyptStoneMat);
        pillar.position.set(bx + sx, 1.15, pz);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.75, 4), egyptGoldMat);
        cap.rotation.y = Math.PI / 4;
        cap.position.set(bx + sx, 2.45, pz);
        bg.add(pillar, cap);
      }
    }
    egyptNorthGroup.add(bg);
  };
  buildNileBridgeArch(37);
  buildNileBridgeArch(249);

  // Composite Date Palms (curved segmented trunk + swaying radial frond canopy)
  const palmSegGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.55, 6);
  const palmFrondGeo = new THREE.ConeGeometry(0.55, 3.3, 4);
  palmFrondGeo.scale(1.0, 1.0, 0.22);
  palmFrondGeo.translate(0, 1.65, 0);
  disposableGeos.push(palmSegGeo, palmFrondGeo);
  const addDatePalm = (px: number, pz: number, scale = 1.0, phase = 0) => {
    const leanX = Math.sin(phase) * 0.28;
    const leanZ = Math.cos(phase * 1.3) * 0.22;
    const trunkGroup = new THREE.Group();
    trunkGroup.position.set(px, 0, pz);
    let cx = 0;
    let cy = 0.7;
    let cz = 0;
    const segs = quality === 'low' ? 3 : 4;
    for (let s = 0; s < segs; s++) {
      const seg = new THREE.Mesh(palmSegGeo, palmTrunkMat);
      seg.position.set(cx, cy, cz);
      seg.rotation.z = -leanX * 0.25 * (s + 1) * 0.45;
      seg.rotation.x = leanZ * 0.25 * (s + 1) * 0.45;
      seg.scale.setScalar(scale * (1 - s * 0.08));
      trunkGroup.add(seg);
      cx += leanX * 0.38 * scale;
      cz += leanZ * 0.38 * scale;
      cy += 1.25 * scale;
    }
    const palmParent = egyptChunkForZ(pz);
    palmParent.add(trunkGroup);

    // Swaying crown registered separately so trunk stays merged & crisp, parented to spatial chunk for culling
    const crown = new THREE.Group();
    crown.name = 'palmSway';
    crown.position.set(px + cx, cy - 0.1 * scale, pz + cz);
    crown.userData.phase = phase;
    const frondCount = quality === 'low' ? 5 : 7;
    for (let f = 0; f < frondCount; f++) {
      const a = (f / frondCount) * Math.PI * 2 + phase * 0.3;
      const frond = new THREE.Mesh(palmFrondGeo, palmFrondMat);
      frond.scale.setScalar(scale);
      frond.rotation.y = a;
      frond.rotation.x = 1.12 + (f % 2) * 0.18;
      crown.add(frond);
    }
    // Merge all fronds in a palm crown into ONE draw call!
    disposableGeos.push(...mergeStaticChildrenByMaterial(crown, undefined, true));
    registerAnimProp(crown);
    palmParent.add(crown);
  };
  const palmGroves: [number, number, number][] = [
    // Nile South & North Banks outside Egypt walls
    [16, -533, 1.05], [26, -531, 0.95], [46, -532, 1.08], [244, -531, 1.0],
    [258, -533, 1.12], [272, -532, 0.92], [282, -534, 1.02],
    // Oasis clusters
    [231, -172, 1.05], [249, -168, 0.95], [181, -267, 1.0], [204, -271, 0.98],
    [186, -275, 0.92], [243, -175, 0.9],
    // Royal Harbor accents
    [104, -522, 0.96], [170, -522, 0.96],
  ];
  for (let i = 0; i < palmGroves.length; i++) {
    const [gx, gz, sc] = palmGroves[i];
    addDatePalm(gx, gz, sc, i * 0.91);
  }

  // 3 Monumental Stepped Pyramids with Golden Pyramidion Capstones
  const addMonumentPyramid = (cx: number, cz: number, baseSize: number, tiers: number) => {
    const pg = new THREE.Group();
    let curSize = baseSize;
    let curY = 0;
    const tierH = (baseSize * 0.56) / tiers;
    for (let t = 0; t < tiers; t++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(curSize, tierH + 0.12, curSize),
        t % 2 === 0 ? pyramidMat : pyramidStepMat
      );
      m.position.set(cx, curY + tierH * 0.5, cz);
      pg.add(m);
      curY += tierH;
      curSize *= 0.84;
    }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(curSize * 0.68, tierH * 1.9, 4), egyptGoldMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(cx, curY + tierH * 0.9, cz);
    pg.add(cap);
    // Entrance vestibule frame on south face
    const portalFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.2, 3.2), egyptDarkTrimMat);
    portalFrame.position.set(cx, 2.6, cz + baseSize * 0.5 + 0.6);
    const portalVoid = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.8, 3.35), libs.darkIron);
    portalVoid.position.set(cx, 1.9, cz + baseSize * 0.5 + 0.68);
    pg.add(portalFrame, portalVoid);
    egyptNorthGroup.add(pg);
  };
  addMonumentPyramid(324, -464, 42, quality === 'low' ? 6 : 9); // Great Pyramid of Horus
  addMonumentPyramid(-24, -464, 34, quality === 'low' ? 5 : 7); // Middle Pyramid of Anubis
  addMonumentPyramid(408, -444, 26, quality === 'low' ? 4 : 6); // Twin Sun Pyramid

  // Great Desert Sphinx (framing caravan approach east of Egypt)
  const addGreatSphinx = (sx: number, sz: number) => {
    const sp = new THREE.Group();
    sp.position.set(sx, 0, sz);
    // Stepped sandstone pedestal
    const base = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.85, 22.0), egyptDarkTrimMat);
    base.position.set(0, 0.425, 0);
    // Recumbent lion torso & haunches
    const torso = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 12.0), sphinxBodyMat);
    torso.position.set(0, 3.0, -2.0);
    const backSlope = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.4, 4.6), sphinxBodyMat);
    backSlope.position.set(0, 2.5, -7.2);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(6.4, 5.0, 4.2), sphinxBodyMat);
    chest.position.set(0, 3.4, 3.8);
    // Twin outstretched front paws
    for (const px of [-2.4, 2.4]) {
      const paw = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.65, 7.6), sphinxBodyMat);
      paw.position.set(px, 1.65, 7.2);
      const claw = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.9, 1.6), egyptDarkTrimMat);
      claw.position.set(px, 1.25, 10.6);
      sp.add(paw, claw);
    }
    // Royal nemes striped headdress & sculpted head
    const neck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.0, 3.2), sphinxBodyMat);
    neck.position.set(0, 6.2, 3.9);
    const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 3.2), sphinxBodyMat);
    head.position.set(0, 8.2, 4.3);
    const nemesTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.6, 4.4), egyptLapisMat);
    nemesTop.position.set(0, 9.7, 3.8);
    const nemesLeft = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.6, 2.4), egyptLapisMat);
    nemesLeft.position.set(-2.45, 7.6, 3.7);
    const nemesRight = nemesLeft.clone();
    nemesRight.position.x = 2.45;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.55, 2.8), egyptGoldMat);
    collar.position.set(0, 5.8, 4.4);
    const uraeus = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.15, 5), egyptGoldMat);
    uraeus.position.set(0, 10.6, 5.65);
    const eyeGeo = new THREE.BoxGeometry(0.55, 0.25, 0.25);
    disposableGeos.push(eyeGeo);
    const eyeL = new THREE.Mesh(eyeGeo, egyptLapisMat);
    eyeL.position.set(-0.85, 8.65, 5.92);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.85;
    sp.add(base, torso, backSlope, chest, neck, head, nemesTop, nemesLeft, nemesRight, collar, uraeus, eyeL, eyeR);
    egyptNorthGroup.add(sp);
  };
  addGreatSphinx(264, -424);

  // Ancient Fallen Sandstone Colonnades, Obelisks & Ruined Arches
  const addObelisk = (ox: number, oz: number, h = 9.5, broken = false) => {
    const ob = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 2.6), egyptDarkTrimMat);
    plinth.position.set(ox, 0.6, oz);
    const shaftH = broken ? h * 0.58 : h;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.5, shaftH, 1.5), ruinStoneMat);
    shaft.position.set(ox, 1.2 + shaftH * 0.5, oz);
    ob.add(plinth, shaft);
    if (!broken) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.8, 4), egyptGoldMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(ox, 1.2 + shaftH + 0.9, oz);
      ob.add(cap);
    } else {
      const fallen = new THREE.Mesh(new THREE.BoxGeometry(1.4, h * 0.36, 1.4), ruinStoneMat);
      fallen.position.set(ox + 2.6, 0.72, oz + 0.8);
      fallen.rotation.z = Math.PI / 2 - 0.08;
      fallen.rotation.y = 0.35;
      ob.add(fallen);
    }
    egyptChunkForZ(oz).add(ob);
  };
  addObelisk(112, -168, 9.2, false);
  addObelisk(286, -246, 10.0, true);
  addObelisk(132, -324, 9.8, false);
  addObelisk(298, -422, 11.2, false);
  addObelisk(232, -422, 11.2, false);
  addObelisk(368, -464, 10.5, true);
  addObelisk(20, -464, 10.2, false);

  // Ruined sandstone colonnade pillars (Terrace 2 & 3 ruins)
  const colonnadeSpots: [number, number, number][] = [
    [90, -276, 4.8], [96, -276, 3.2], [102, -276, 5.2], [108, -276, 2.4],
    [126, -320, 5.4], [138, -320, 3.8], [126, -328, 4.2], [138, -328, 5.6],
    [396, -264, 4.6], [406, -264, 3.4], [396, -274, 2.9], [406, -274, 4.8],
  ];
  for (const [rx, rz, rh] of colonnadeSpots) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, rh, 8), ruinStoneMat);
    col.position.set(rx, rh * 0.5, rz);
    egyptChunkForZ(rz).add(col);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.9, 1.5), egyptDarkTrimMat);
  lintel.position.set(132, 5.8, -328);
  egyptMidGroup.add(lintel);

  // Rolling Golden Sand Dune Ridges across the Great North Desert
  const duneGeo = new THREE.SphereGeometry(1, 10, 6);
  disposableGeos.push(duneGeo);
  const dunes: [number, number, number, number, number, number][] = [
    [164, -184, 18, 3.2, 8, 0.2], [296, -192, 22, 3.8, 9, -0.15],
    [40, -238, 16, 2.9, 7, 0.3], [360, -242, 20, 3.6, 8, -0.25],
    [22, -318, 22, 3.4, 9, 0.12], [272, -328, 24, 4.1, 10, -0.18],
    [-82, -398, 26, 4.5, 11, 0.22], [396, -392, 22, 3.9, 9, -0.12],
    [462, -492, 28, 4.8, 12, 0.16], [-72, -502, 26, 4.2, 11, -0.2],
  ];
  const duneLimit = quality === 'low' ? 6 : dunes.length;
  for (let i = 0; i < duneLimit; i++) {
    const [dx, dz, sx, sy, sz, ry] = dunes[i];
    const dm = new THREE.Mesh(duneGeo, duneMat);
    dm.scale.set(sx, sy, sz);
    dm.position.set(dx, -0.6, dz);
    dm.rotation.y = ry;
    egyptChunkForZ(dz).add(dm);
  }

  // Shared Flame Instances (Watchtower beacons + Street lantern flames + Road campfires = 1 single draw call!)
  const flameEntries: { x: number; y: number; z: number; scale: number }[] = [];

  // Part 3: Road to Egypt Living Scenery (camps, ruined watchtowers, abandoned caravans, Rest Oasis, instanced dunes/rocks/dead trees/skeletons)
  {
    const boneMat = libs.weatheredBoneMat;
    const roadDummy = new THREE.Object3D();

    // Instanced weathered desert boulders flanking the winding trail
    const boulderCoords: [number, number, number][] = [
      [52, -168, 1.3], [96, -152, 1.5], [140, -169, 1.8], [220, -150, 1.4],
      [278, -168, 1.9], [344, -150, 1.6], [420, -168, 2.1], [472, -184, 1.7],
      [488, -214, 1.9], [442, -264, 1.6], [368, -248, 1.8], [250, -266, 1.4],
      [158, -248, 1.7], [58, -266, 1.5], [-20, -248, 1.9], [-92, -278, 2.0],
      [-76, -326, 1.5], [10, -348, 1.7], [96, -328, 1.6], [190, -350, 2.0],
      [284, -328, 1.8], [388, -352, 1.6], [268, -404, 1.7], [196, -388, 1.5],
    ];
    const boulderGeo = new THREE.DodecahedronGeometry(1.0, 0);
    disposableGeos.push(boulderGeo);
    const boulderInst = new THREE.InstancedMesh(boulderGeo, ruinStoneMat, boulderCoords.length);
    for (let i = 0; i < boulderCoords.length; i++) {
      const [bx, bz, sc] = boulderCoords[i];
      roadDummy.position.set(bx, sc * 0.42, bz);
      roadDummy.rotation.set(i * 0.4, i * 1.1, 0);
      roadDummy.scale.set(sc * 1.25, sc * 0.72, sc * 1.0);
      roadDummy.updateMatrix();
      boulderInst.setMatrixAt(i, roadDummy.matrix);
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    boulderInst.computeBoundingSphere();
    egyptArchGroup.add(boulderInst);

    // Instanced bleached dead acacia trees along the trail
    const deadTreeCoords: [number, number][] = [
      [62, -168], [134, -152], [238, -168], [326, -150], [456, -168],
      [488, -238], [392, -264], [218, -248], [94, -264], [14, -264],
      [-92, -304], [42, -348], [212, -328], [352, -348], [296, -404],
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.24, 3.2, 5);
    const branchGeo = new THREE.CylinderGeometry(0.06, 0.11, 1.6, 4);
    disposableGeos.push(trunkGeo, branchGeo);
    const deadTrunkInst = new THREE.InstancedMesh(trunkGeo, palmTrunkMat, deadTreeCoords.length);
    const deadBranchInst = new THREE.InstancedMesh(branchGeo, palmTrunkMat, deadTreeCoords.length * 2);
    for (let i = 0; i < deadTreeCoords.length; i++) {
      const [tx, tz] = deadTreeCoords[i];
      const ry = i * 1.37;
      roadDummy.position.set(tx, 1.5, tz);
      roadDummy.rotation.set(0.08 * ((i % 3) - 1), ry, 0.1 * ((i % 2) ? 1 : -1));
      roadDummy.scale.set(1, 0.85 + (i % 3) * 0.18, 1);
      roadDummy.updateMatrix();
      deadTrunkInst.setMatrixAt(i, roadDummy.matrix);

      for (let b = 0; b < 2; b++) {
        roadDummy.position.set(tx + Math.cos(ry + b * 2.4) * 0.45, 2.35 + b * 0.35, tz + Math.sin(ry + b * 2.4) * 0.45);
        roadDummy.rotation.set(0.65, ry + b * 2.4, b === 0 ? 0.65 : -0.65);
        roadDummy.scale.set(1, 1, 1);
        roadDummy.updateMatrix();
        deadBranchInst.setMatrixAt(i * 2 + b, roadDummy.matrix);
      }
    }
    deadTrunkInst.instanceMatrix.needsUpdate = true;
    deadBranchInst.instanceMatrix.needsUpdate = true;
    deadTrunkInst.computeBoundingSphere();
    deadBranchInst.computeBoundingSphere();
    egyptArchGroup.add(deadTrunkInst, deadBranchInst);

    // Instanced sun-bleached skeleton remains (ribcage arcs + skulls) along the Bone Gorge & passes
    const boneCoords: [number, number][] = [
      [88, -166], [198, -153], [292, -165], [474, -206], [428, -262],
      [274, -249], [102, -264], [-78, -296], [76, -346], [262, -332],
      [374, -372], [218, -402],
    ];
    const ribGeo = new THREE.TorusGeometry(0.46, 0.06, 4, 8, Math.PI);
    const skullGeo = new THREE.SphereGeometry(0.22, 6, 5);
    disposableGeos.push(ribGeo, skullGeo);
    const ribInst = new THREE.InstancedMesh(ribGeo, boneMat, boneCoords.length * 3);
    const skullInst = new THREE.InstancedMesh(skullGeo, boneMat, boneCoords.length);
    for (let i = 0; i < boneCoords.length; i++) {
      const [kx, kz] = boneCoords[i];
      const ry = i * 0.92;
      for (let r = 0; r < 3; r++) {
        roadDummy.position.set(kx + Math.cos(ry) * (r * 0.34), 0.14, kz + Math.sin(ry) * (r * 0.34));
        roadDummy.rotation.set(0, ry + Math.PI / 2, 0);
        roadDummy.scale.set(1, 0.85, 1);
        roadDummy.updateMatrix();
        ribInst.setMatrixAt(i * 3 + r, roadDummy.matrix);
      }
      roadDummy.position.set(kx + Math.cos(ry) * 1.15, 0.18, kz + Math.sin(ry) * 1.15);
      roadDummy.rotation.set(0.15, ry, 0);
      roadDummy.scale.set(1.15, 0.85, 0.9);
      roadDummy.updateMatrix();
      skullInst.setMatrixAt(i, roadDummy.matrix);
    }
    ribInst.instanceMatrix.needsUpdate = true;
    skullInst.instanceMatrix.needsUpdate = true;
    ribInst.computeBoundingSphere();
    skullInst.computeBoundingSphere();
    egyptArchGroup.add(ribInst, skullInst);

    // Helper: Raider Camp with campfire, rock ring & canvas tents
    const addRaiderCamp = (cx: number, cz: number) => {
      const cg = new THREE.Group();
      cg.position.set(cx, 0, cz);
      const pit = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.18, 6, 9), ruinStoneMat);
      pit.rotation.x = Math.PI / 2;
      pit.position.y = 0.14;
      cg.add(pit);
      for (const [tx, tz, ry] of [[-4.2, 2.2, 0.5], [4.0, 2.4, -0.5]] as [number, number, number][]) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.35, 4), egyptAwningRed);
        tent.position.set(tx, 1.18, tz);
        tent.rotation.y = ry + Math.PI / 4;
        cg.add(tent);
      }
      egyptChunkForZ(cz).add(cg);
      flameEntries.push({ x: cx, y: 0.55, z: cz, scale: 1.45 });
      torchPositionsByFloor[0].push(new THREE.Vector3(cx, 1.25, cz));
    };
    addRaiderCamp(169, -147);
    addRaiderCamp(33, -241);

    // Helper: Ruined Watchtower
    const addRuinedWatchtower = (wx: number, wz: number) => {
      const tg = new THREE.Group();
      tg.position.set(wx, 0, wz);
      const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 5.6), egyptDarkTrimMat);
      base.position.y = 0.6;
      const wallA = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.4, 4.6), ruinStoneMat);
      wallA.position.set(-2.2, 3.2, 0);
      const wallB = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 4.2), ruinStoneMat);
      wallB.position.set(2.2, 2.3, 0.2);
      const rubble = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.8), egyptStoneMat);
      rubble.position.set(0.4, 0.45, 2.9);
      rubble.rotation.y = 0.4;
      tg.add(base, wallA, wallB, rubble);
      egyptChunkForZ(wz).add(tg);
    };
    addRuinedWatchtower(385, -145);
    addRuinedWatchtower(57, -321);

    // Helper: Abandoned Caravan Wreck
    const addCaravanWreck = (vx: number, vz: number, rotY: number) => {
      const vg = new THREE.Group();
      vg.position.set(vx, 0, vz);
      vg.rotation.y = rotY;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.36, 1.9), feluccaHullMat);
      bed.position.set(0, 0.65, 0);
      bed.rotation.z = 0.12;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 5, 8, Math.PI), feluccaSailMat);
      arch.position.set(-0.9, 0.95, 0);
      arch.rotation.y = Math.PI / 2;
      const wheel1 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 8), libs.worldTimber);
      wheel1.rotation.x = Math.PI / 2;
      wheel1.position.set(-1.1, 0.48, 1.12);
      const wheel2 = wheel1.clone();
      wheel2.position.set(1.3, 0.1, -1.2);
      wheel2.rotation.x = 0.22;
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.95), libs.worldTimber);
      crate.position.set(2.3, 0.36, 0.5);
      crate.rotation.y = 0.5;
      vg.add(bed, arch, wheel1, wheel2, crate);
      egyptChunkForZ(vz).add(vg);
    };
    addCaravanWreck(301, -149, 0.35);
    addCaravanWreck(317, -352, -0.45);

    // Rest Oasis shelter canopies & extra palms
    for (const [ox, oz] of [[121, -247], [129, -247]] as [number, number][]) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 2.8), egyptLapisMat);
      canopy.position.set(ox, 2.55, oz);
      egyptMidGroup.add(canopy);
      for (const px of [-1.45, 1.45]) {
        for (const pz of [-1.15, 1.15]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.55, 5), libs.worldTimber);
          post.position.set(ox + px, 1.275, oz + pz);
          egyptMidGroup.add(post);
        }
      }
    }
    addDatePalm(116, -244, 1.05, 0.4);
    addDatePalm(133, -244, 1.0, 1.7);
    addDatePalm(116, -236, 0.92, 2.5);
    addDatePalm(133, -236, 0.98, 3.8);
    flameEntries.push({ x: 125, y: 0.52, z: -246, scale: 1.15 });
  }


  // Central Fountain (Eldoria), Solis Fountain (Port Solis), and Aetherport Celestial Fountain
  const addFountainAt = (fx: number, fz: number, style: CityArchStyle) => {
    const fountain = buildCentralFountain(libs, style);
    fountain.position.set(fx, 0, fz);
    const fCrystal = fountain.getObjectByName('fountainCrystal');
    if (fCrystal) registerAnimProp(fCrystal);
    const fHalo = fountain.getObjectByName('fountainHalo');
    if (fHalo) registerAnimProp(fHalo);
    const fRipple = fountain.getObjectByName('fountainRipple');
    if (fRipple) registerAnimProp(fRipple);
    trackDynamicMaterialsIn(fountain);
    disposableGeos.push(...mergeStaticChildrenByMaterial(fountain, skipStaticMerge, true));
    regionGroupForX(fx).add(fountain);
  };
  addFountainAt(0, 0, 'eldoria');
  addFountainAt(178, 0, 'solis');
  addFountainAt(399, -1, 'aetherport');

  // Corner Citadel Watchtowers (Eldoria + Port Solis + Aetherport) wrapped in 3-level LOD
  const towerCoords: [number, number][] = [
    [-25, -25],
    [25, -25],
    [-25, 25],
    [25, 25],
    [151, -35],
    [205, -35],
    [151, 35],
    [205, 35],
    [371, -49],
    [435, -49],
    [371, 49],
    [435, 49],
  ];
  const towerLod1ShaftGeo = new THREE.CylinderGeometry(2.15, 2.5, 6.8, 8);
  const towerLod1RoofGeo = new THREE.ConeGeometry(3.05, 3.2, 8);
  const towerLod2ShaftGeo = new THREE.CylinderGeometry(2.2, 2.5, 7.0, 5);
  const towerLod2RoofGeo = new THREE.ConeGeometry(3.0, 3.2, 5);
  disposableGeos.push(towerLod1ShaftGeo, towerLod1RoofGeo, towerLod2ShaftGeo, towerLod2RoofGeo);
  for (const [cx, cz] of towerCoords) {
    const twStyle: CityArchStyle = cx >= 360 ? 'aetherport' : cx >= 140 ? 'solis' : 'eldoria';
    const twShaftMat = twStyle === 'aetherport' ? libs.aetherMarbleMat : libs.stoneWall;
    const twRoofMat =
      twStyle === 'aetherport' ? libs.aetherRoofAzureMat : twStyle === 'solis' ? libs.roofSlate : libs.roofTile;
    const { group: twLod0, flameLocalY } = buildCornerWatchtower(libs, twStyle);
    trackDynamicMaterialsIn(twLod0);
    disposableGeos.push(...mergeStaticChildrenByMaterial(twLod0, undefined, true));

    const twLod1 = new THREE.Group();
    const s1 = new THREE.Mesh(towerLod1ShaftGeo, twShaftMat);
    s1.position.y = 3.4;
    const r1 = new THREE.Mesh(towerLod1RoofGeo, twRoofMat);
    r1.position.y = 8.4;
    twLod1.add(s1, r1);

    const twLod2 = new THREE.Group();
    const s2 = new THREE.Mesh(towerLod2ShaftGeo, twShaftMat);
    s2.position.y = 3.5;
    const r2 = new THREE.Mesh(towerLod2RoofGeo, twRoofMat);
    r2.position.y = 8.5;
    twLod2.add(s2, r2);

    const tLod = new THREE.LOD();
    tLod.autoUpdate = false;
    tLod.position.set(cx, 0, cz);
    tLod.addLevel(twLod0, 0);
    tLod.addLevel(twLod1, buildingLod1Dist);
    tLod.addLevel(twLod2, buildingLod2Dist);
    floorGroups[0].add(tLod);
    collidableMeshesByFloor[0].push(twLod0);
    buildingLods.push({ lod: tLod, x: cx, z: cz });
    flameEntries.push({ x: cx, y: flameLocalY, z: cz, scale: 1.0 });
  }

  // City Gatehouses (Eldoria + Port Solis + Aetherport) wrapped in 3-level LOD
  const gates = [
    { x: 0, z: -25, rotY: 0 },
    { x: 0, z: 25, rotY: Math.PI },
    { x: -25, z: 0, rotY: Math.PI / 2 },
    { x: 25, z: 0, rotY: -Math.PI / 2 },
    { x: 179, z: -35, rotY: 0 },
    { x: 179, z: 35, rotY: Math.PI },
    { x: 151, z: 0, rotY: Math.PI / 2 },
    { x: 205, z: 0, rotY: -Math.PI / 2 },
    { x: 400, z: -49, rotY: 0 },
    { x: 400, z: 49, rotY: Math.PI },
    { x: 371, z: 0, rotY: Math.PI / 2 },
    { x: 435, z: 0, rotY: -Math.PI / 2 },
  ];
  const gatePillarLodGeo = new THREE.BoxGeometry(1.75, 5.6, 1.75);
  const gateLintelLodGeo = new THREE.BoxGeometry(8.3, 1.4, 2.05);
  const gateRoofLodGeo = new THREE.ConeGeometry(5.6, 2.1, 4);
  disposableGeos.push(gatePillarLodGeo, gateLintelLodGeo, gateRoofLodGeo);
  for (const gc of gates) {
    const gStyle: CityArchStyle = gc.x >= 360 ? 'aetherport' : gc.x >= 140 ? 'solis' : 'eldoria';
    const gPillarMat = gStyle === 'aetherport' ? libs.aetherMarbleMat : libs.stoneWall;
    const gLintelMat = gStyle === 'aetherport' ? libs.aetherMarbleMat : libs.plasterTimberMat;
    const gRoofMat =
      gStyle === 'aetherport' ? libs.aetherRoofAzureMat : gStyle === 'solis' ? libs.roofSlate : libs.roofTile;
    const gateLod0 = buildCityGateArch(libs, gStyle);
    trackDynamicMaterialsIn(gateLod0);
    disposableGeos.push(...mergeStaticChildrenByMaterial(gateLod0, undefined, true));

    const gateLod1 = new THREE.Group();
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(gatePillarLodGeo, gPillarMat);
      p.position.set(s * 3.15, 2.8, 0);
      gateLod1.add(p);
    }
    const gLintel = new THREE.Mesh(gateLintelLodGeo, gLintelMat);
    gLintel.position.set(0, 5.55, 0);
    const gRoof = new THREE.Mesh(gateRoofLodGeo, gRoofMat);
    gRoof.rotation.y = Math.PI / 4;
    gRoof.scale.set(1.12, 1, 0.48);
    gRoof.position.set(0, 7.25, 0);
    gateLod1.add(gLintel, gRoof);
    disposableGeos.push(...mergeStaticChildrenByMaterial(gateLod1, undefined, true));

    const gateLod2 = new THREE.Group();
    const gBridge2 = new THREE.Mesh(gateLintelLodGeo, gPillarMat);
    gBridge2.position.set(0, 5.4, 0);
    const gRoof2 = new THREE.Mesh(gateRoofLodGeo, gRoofMat);
    gRoof2.rotation.y = Math.PI / 4;
    gRoof2.scale.set(1.12, 1, 0.48);
    gRoof2.position.set(0, 7.1, 0);
    gateLod2.add(gBridge2, gRoof2);

    const gLod = new THREE.LOD();
    gLod.autoUpdate = false;
    gLod.position.set(gc.x, 0, gc.z);
    gLod.rotation.y = gc.rotY;
    gLod.addLevel(gateLod0, 0);
    gLod.addLevel(gateLod1, buildingLod1Dist);
    gLod.addLevel(gateLod2, buildingLod2Dist);
    floorGroups[0].add(gLod);
    collidableMeshesByFloor[0].push(gateLod0);
    buildingLods.push({ lod: gLod, x: gc.x, z: gc.z });
    torchPositionsByFloor[0].push(new THREE.Vector3(gc.x, 3.8, gc.z));
  }

  // Temple Interiors (Eldoria Temple & Port Solis Sanctuary)
  const altarClothMat = libs.clothMat.clone();
  altarClothMat.color.setHex(0x881b1b);
  disposableMats.push(altarClothMat);
  const addSanctuaryAltar = (ax: number, ay: number, az: number) => {
    const rGrp = regionGroupForX(ax);
    const altarStep = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 2.0), libs.stoneStairs);
    altarStep.position.set(ax, ay + 0.12, az);
    const altar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.05, 1.42), libs.stoneStairs);
    altar.position.set(ax, ay + 0.72, az);
    altar.castShadow = true;
    const altarCloth = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.52), altarClothMat);
    altarCloth.position.set(ax, ay + 1.26, az);
    const altarTrim = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.05, 1.56), libs.goldMetal);
    altarTrim.position.set(ax, ay + 1.32, az);
    rGrp.add(altarStep, altar, altarCloth, altarTrim);
    for (const sx of [-1.05, 1.05]) {
      const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 0.56, 7), libs.goldMetal);
      cand.position.set(ax + sx, ay + 1.6, az);
      const cFlame = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), libs.flameGlowMat);
      cFlame.position.set(ax + sx, ay + 1.96, az);
      registerAnimProp(cFlame);
      rGrp.add(cand, cFlame);
    }
  };
  addSanctuaryAltar(-15, 1.5, -18.8);
  addSanctuaryAltar(163, 1.5, -26.8);
  addSanctuaryAltar(382, 1.5, -40.5);

  // Market Stalls (Eldoria Armory, Port Solis Grand Bazaar & Aetherport Grand Market Plaza)
  const stall1 = buildMarketStall(libs, 0x8b2622);
  stall1.position.set(15, 0, -17.6);
  staticArchGroup.add(stall1);
  const stall2 = buildMarketStall(libs, 0x0e7490);
  stall2.position.set(191, 0, -25.6);
  solisArchGroup.add(stall2);
  const aetherStallColors = [0x0369a1, 0xb45309, 0x047857];
  const aetherStallPos: [number, number][] = [
    [411, -21],
    [417, -21],
    [423, -21],
  ];
  for (let i = 0; i < aetherStallPos.length; i++) {
    const ast = buildMarketStall(libs, aetherStallColors[i]);
    ast.position.set(aetherStallPos[i][0], 0, aetherStallPos[i][1]);
    aetherArchGroup.add(ast);
  }

  // Instanced Repeated Props (Barrels, Benches & Vault Lockers)
  const barrelClusters: { x: number; y: number; z: number; rotY: number }[] = [
    { x: 10.5, y: 0, z: -18.5, rotY: 0 },
    { x: -10.2, y: 0, z: 14.5, rotY: 1.1 },
    { x: -125.5, y: 0, z: -44, rotY: 0 },
    { x: 139, y: 0, z: -2.5, rotY: 0 },
    { x: 350, y: 0, z: -38, rotY: 0.4 },
    { x: 344, y: 0, z: -6, rotY: 1.2 },
    { x: 346, y: 0, z: 12, rotY: 0.7 },
    { x: 329, y: 0, z: -26, rotY: 0.2 },
    { x: 329, y: 0, z: 26, rotY: 1.9 },
  ];
  const instBarrelGeo =
    quality === 'low'
      ? (() => {
          const g = new THREE.CylinderGeometry(0.35, 0.35, 0.84, 8);
          g.translate(0, 0.42, 0);
          return g;
        })()
      : createLathedBarrelGeo(0.35, 0.84);
  disposableGeos.push(instBarrelGeo);
  const barrelBodyOffsets: [number, number, number][] = [
    [0, 0, 0],
    [0.68, 0, 0.28],
    [0.26, 0, 0.68],
  ];
  const barrelBodyInst = new THREE.InstancedMesh(instBarrelGeo, libs.timber, barrelClusters.length * 3);
  barrelBodyInst.castShadow = quality !== 'low';
  barrelBodyInst.receiveShadow = true;
  let barrelBandInst: THREE.InstancedMesh | null = null;
  if (quality !== 'low') {
    const instBandGeo = new THREE.TorusGeometry(0.345, 0.022, 5, 10);
    instBandGeo.rotateX(Math.PI / 2);
    disposableGeos.push(instBandGeo);
    barrelBandInst = new THREE.InstancedMesh(instBandGeo, libs.darkIron, barrelClusters.length * 6);
  }
  let bBodyIdx = 0;
  let bBandIdx = 0;
  for (const bc of barrelClusters) {
    const cosR = Math.cos(bc.rotY);
    const sinR = Math.sin(bc.rotY);
    for (const [ox, oy, oz] of barrelBodyOffsets) {
      const wx = bc.x + ox * cosR + oz * sinR;
      const wz = bc.z - ox * sinR + oz * cosR;
      const wy = bc.y + oy;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, bc.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      barrelBodyInst.setMatrixAt(bBodyIdx++, dummy.matrix);
      if (barrelBandInst) {
        for (const hy of [0.22, 0.62]) {
          dummy.position.set(wx, wy + hy, wz);
          dummy.updateMatrix();
          barrelBandInst.setMatrixAt(bBandIdx++, dummy.matrix);
        }
      }
    }
  }
  barrelBodyInst.instanceMatrix.needsUpdate = true;
  barrelBodyInst.computeBoundingSphere();
  floorGroups[0].add(barrelBodyInst);
  if (barrelBandInst) {
    barrelBandInst.instanceMatrix.needsUpdate = true;
    barrelBandInst.computeBoundingSphere();
    floorGroups[0].add(barrelBandInst);
  }

  const benchSpecs: { x: number; y: number; z: number; rotY: number }[] = [
    { x: 9.6, y: 0, z: -7.2, rotY: 0 },
    { x: -9.1, y: 0, z: 4.1, rotY: Math.PI / 2 },
    { x: 172, y: 0, z: -7, rotY: 0 },
    { x: 184, y: 0, z: 7, rotY: Math.PI },
    { x: 393, y: 0, z: -7, rotY: 0 },
    { x: 407, y: 0, z: -7, rotY: 0 },
    { x: 393, y: 0, z: 7, rotY: Math.PI },
    { x: 407, y: 0, z: 7, rotY: Math.PI },
  ];
  const benchSeatPart = new THREE.BoxGeometry(1.75, 0.1, 0.52);
  benchSeatPart.translate(0, 0.48, 0);
  const benchBackPart = new THREE.BoxGeometry(1.75, 0.34, 0.08);
  benchBackPart.rotateX(-0.14);
  benchBackPart.translate(0, 0.78, -0.22);
  const benchWoodGeo = mergeGeometryGroup([benchSeatPart, benchBackPart]);
  benchSeatPart.dispose();
  benchBackPart.dispose();

  const benchLegGeo = new THREE.BoxGeometry(0.18, 0.46, 0.46);
  const benchPostGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  disposableGeos.push(benchWoodGeo, benchLegGeo, benchPostGeo);
  const benchWoodInst = new THREE.InstancedMesh(benchWoodGeo, libs.timber, benchSpecs.length);
  const benchLegInst = new THREE.InstancedMesh(benchLegGeo, libs.carvedTrimMat, benchSpecs.length * 2);
  const benchPostInst =
    quality !== 'low' ? new THREE.InstancedMesh(benchPostGeo, libs.darkIron, benchSpecs.length * 2) : null;
  benchWoodInst.castShadow = quality !== 'low';
  benchWoodInst.receiveShadow = true;
  benchLegInst.castShadow = quality !== 'low';
  benchLegInst.receiveShadow = true;
  let bLegIdx = 0;
  for (let i = 0; i < benchSpecs.length; i++) {
    const b = benchSpecs[i];
    const cosR = Math.cos(b.rotY);
    const sinR = Math.sin(b.rotY);
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    benchWoodInst.setMatrixAt(i, dummy.matrix);

    for (const sx of [-0.66, 0.66]) {
      dummy.position.set(b.x + sx * cosR, b.y + 0.23, b.z - sx * sinR);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.updateMatrix();
      benchLegInst.setMatrixAt(bLegIdx, dummy.matrix);

      if (benchPostInst) {
        dummy.position.set(b.x + sx * cosR - 0.2 * sinR, b.y + 0.68, b.z - sx * sinR - 0.2 * cosR);
        dummy.updateMatrix();
        benchPostInst.setMatrixAt(bLegIdx, dummy.matrix);
      }
      bLegIdx++;
    }
  }
  benchWoodInst.instanceMatrix.needsUpdate = true;
  benchLegInst.instanceMatrix.needsUpdate = true;
  benchWoodInst.computeBoundingSphere();
  benchLegInst.computeBoundingSphere();
  floorGroups[0].add(benchWoodInst, benchLegInst);
  if (benchPostInst) {
    benchPostInst.instanceMatrix.needsUpdate = true;
    benchPostInst.computeBoundingSphere();
    floorGroups[0].add(benchPostInst);
  }

  // Vault Lockers & Bank Chests (Eldoria, Port Solis & Aetherport Treasury)
  const lockerSpecs: { x: number; y: number; z: number; rotY: number; sx: number; sy: number; sz: number }[] = [];
  for (let i = 0; i < 4; i++) {
    lockerSpecs.push({ x: -18.5 + i * 2.4, y: 0, z: 18.2, rotY: Math.PI, sx: 1, sy: 1, sz: 1 });
    lockerSpecs.push({ x: 187.5 + i * 2.4, y: 0, z: 27.6, rotY: Math.PI, sx: 1, sy: 1, sz: 1 });
  }
  for (let i = 0; i < 3; i++) {
    lockerSpecs.push({ x: 422.5 + i * 2.4, y: 0, z: 39.5, rotY: Math.PI, sx: 1, sy: 1, sz: 1 });
  }
  lockerSpecs.push({ x: -19.2, y: 0, z: -1, rotY: Math.PI / 2, sx: 1.25, sy: 1.2, sz: 1.2 });
  lockerSpecs.push({ x: 163, y: 0, z: 27.5, rotY: Math.PI, sx: 1.25, sy: 1.2, sz: 1.2 });
  lockerSpecs.push({ x: 413, y: 0, z: 39.5, rotY: Math.PI, sx: 1.25, sy: 1.2, sz: 1.2 });
  const lockerBaseGeo = new THREE.BoxGeometry(1.42, 0.92, 1.0);
  const lockerLidGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.46, quality === 'low' ? 6 : 10, 1, false, 0, Math.PI);
  lockerLidGeo.rotateZ(Math.PI / 2);
  const lockerTrimPart = new THREE.BoxGeometry(1.5, 0.1, 1.06);
  const lockerClaspPart = new THREE.BoxGeometry(0.22, 0.28, 0.12);
  lockerClaspPart.translate(0, -0.06, 0.52);
  const lockerGoldGeo = mergeGeometryGroup([lockerTrimPart, lockerClaspPart]);
  lockerTrimPart.dispose();
  lockerClaspPart.dispose();
  disposableGeos.push(lockerBaseGeo, lockerLidGeo, lockerGoldGeo);
  const lBaseInst = new THREE.InstancedMesh(lockerBaseGeo, libs.timber, lockerSpecs.length);
  const lLidInst = new THREE.InstancedMesh(lockerLidGeo, libs.darkIron, lockerSpecs.length);
  const lGoldInst = new THREE.InstancedMesh(lockerGoldGeo, libs.goldMetal, lockerSpecs.length);
  lBaseInst.castShadow = quality !== 'low';
  lLidInst.castShadow = quality !== 'low';
  for (let i = 0; i < lockerSpecs.length; i++) {
    const lk = lockerSpecs[i];
    dummy.rotation.set(0, lk.rotY, 0);
    dummy.scale.set(lk.sx, lk.sy, lk.sz);

    dummy.position.set(lk.x, lk.y + 0.46 * lk.sy, lk.z);
    dummy.updateMatrix();
    lBaseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lk.x, lk.y + 0.92 * lk.sy, lk.z);
    dummy.updateMatrix();
    lLidInst.setMatrixAt(i, dummy.matrix);
    lGoldInst.setMatrixAt(i, dummy.matrix);
  }
  lBaseInst.instanceMatrix.needsUpdate = true;
  lLidInst.instanceMatrix.needsUpdate = true;
  lGoldInst.instanceMatrix.needsUpdate = true;
  lBaseInst.computeBoundingSphere();
  lLidInst.computeBoundingSphere();
  lGoldInst.computeBoundingSphere();
  floorGroups[0].add(lBaseInst, lLidInst, lGoldInst);

  // Port Solis Combat Training Yard Dummies
  for (const dz of [-4.5, 4.5]) {
    const dummyTarget = buildTrainingDummy(libs);
    dummyTarget.position.set(197.5, 0, dz);
    dummyTarget.rotation.y = -Math.PI / 2;
    solisArchGroup.add(dummyTarget);
  }

  // Guild Hall Heraldic Banners (Eldoria & Port Solis)
  const banner1 = buildGuildBanner(0x881b1b, libs, registerAnimProp);
  banner1.position.set(11.5, 1.5, 19.5);
  const banner2 = buildGuildBanner(0x1d3f7a, libs, registerAnimProp);
  banner2.position.set(18.5, 1.5, 19.5);
  staticArchGroup.add(banner1, banner2);
  const solisBanner1 = buildGuildBanner(0x0284c7, libs, registerAnimProp);
  solisBanner1.position.set(166.5, 1.5, 7.5);
  const solisBanner2 = buildGuildBanner(0xd97706, libs, registerAnimProp);
  solisBanner2.position.set(166.5, 1.5, 13.5);
  solisArchGroup.add(solisBanner1, solisBanner2);

  // Aetherport Royal Banners, Grand Canal Bridge Arch, Lighthouse, Flagship Galleons & Harbor Cranes
  const aetherBanner1 = buildGuildBanner(0x0369a1, libs, registerAnimProp);
  aetherBanner1.position.set(378, 1.5, 22);
  const aetherBanner2 = buildGuildBanner(0xf59e0b, libs, registerAnimProp);
  aetherBanner2.position.set(388, 1.5, 22);
  const aetherWarTable = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.8), libs.timber);
  aetherWarTable.position.set(383, 1.92, 36);
  aetherWarTable.castShadow = true;
  const aetherBridge = buildGrandCanalBridgeArch(libs);
  aetherBridge.position.set(366, 0, 0);
  trackDynamicMaterialsIn(aetherBridge);
  disposableGeos.push(...mergeStaticChildrenByMaterial(aetherBridge, undefined, true));

  const crane1 = buildHarborCrane(libs);
  crane1.position.set(341, 0, -30);
  crane1.rotation.y = -Math.PI / 2;
  trackDynamicMaterialsIn(crane1);
  disposableGeos.push(...mergeStaticChildrenByMaterial(crane1, undefined, true));

  const crane2 = buildHarborCrane(libs);
  crane2.position.set(342, 0, 22);
  crane2.rotation.y = -Math.PI * 0.7;
  trackDynamicMaterialsIn(crane2);
  disposableGeos.push(...mergeStaticChildrenByMaterial(crane2, undefined, true));

  const { group: aetherBeacon, beacon: aetherBeaconFlame } = buildLighthouseTower(libs, 'aetherport');
  aetherBeacon.position.set(350, 1.5, 36);
  registerAnimProp(aetherBeaconFlame);
  trackDynamicMaterialsIn(aetherBeacon);
  disposableGeos.push(...mergeStaticChildrenByMaterial(aetherBeacon, skipStaticMerge, true));

  const aetherFlagship = buildAetherportFrigate(libs, 0xfef3c7, 0x0369a1);
  aetherFlagship.position.set(317, -0.25, -24);
  aetherFlagship.rotation.y = 0.08;
  trackDynamicMaterialsIn(aetherFlagship);
  disposableGeos.push(...mergeStaticChildrenByMaterial(aetherFlagship, undefined, true));

  const aetherMerchantShip = buildAetherportFrigate(libs, 0xe0f2fe, 0xb45309);
  aetherMerchantShip.position.set(318, -0.25, 26);
  aetherMerchantShip.rotation.y = Math.PI - 0.1;
  trackDynamicMaterialsIn(aetherMerchantShip);
  disposableGeos.push(...mergeStaticChildrenByMaterial(aetherMerchantShip, undefined, true));

  const seaBrigantine = buildSailingGalleon(libs, 0xf1f5f9);
  seaBrigantine.position.set(298, -0.25, -14);
  seaBrigantine.rotation.y = 0.55;
  trackDynamicMaterialsIn(seaBrigantine);
  disposableGeos.push(...mergeStaticChildrenByMaterial(seaBrigantine, undefined, true));

  aetherArchGroup.add(
    aetherBanner1,
    aetherBanner2,
    aetherWarTable,
    aetherBridge,
    crane1,
    crane2,
    aetherBeacon,
    aetherFlagship,
    aetherMerchantShip,
    seaBrigantine
  );

  // Darkwood Forest (Lv 50+) Ancient Ruins Archway, Ironcrown Warlord Camp Banners & Campfire Braziers
  const dwArch = buildCityGateArch(libs, 'darkwood');
  dwArch.position.set(488, 0, 0);
  dwArch.rotation.y = Math.PI / 2;
  trackDynamicMaterialsIn(dwArch);
  disposableGeos.push(...mergeStaticChildrenByMaterial(dwArch, undefined, true));
  const dwBanner1 = buildGuildBanner(0x7f1d1d, libs, registerAnimProp);
  dwBanner1.position.set(498, 1.5, 67);
  const dwBanner2 = buildGuildBanner(0x7f1d1d, libs, registerAnimProp);
  dwBanner2.position.set(512, 1.5, 79);
  darkwoodArchGroup.add(dwArch, dwBanner1, dwBanner2);

  const dwCampfires: [number, number, number][] = [
    [496, 0, 74],
    [511, 0, 62],
    [495, 0, -2],
    [512, 0, 10],
  ];
  for (const [fx, fy, fz] of dwCampfires) {
    const pit = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.16, 6, 8), libs.rockMat);
    pit.rotation.x = Math.PI / 2;
    pit.position.set(fx, fy + 0.14, fz);
    darkwoodArchGroup.add(pit);
    flameEntries.push({ x: fx, y: fy + 0.52, z: fz, scale: 1.35 });
    torchPositionsByFloor[0].push(new THREE.Vector3(fx, fy + 1.15, fz));
  }

  // Eldoria Harbor Lighthouse + Two Moored Sailing Galleons
  const { group: lighthouse, beacon: lhBeacon } = buildLighthouseTower(libs, 'eldoria');
  lighthouse.position.set(-112, 1.5, -33);
  registerAnimProp(lhBeacon);
  harborArchGroup.add(lighthouse);

  const eldoriaGalleon = buildSailingGalleon(libs, 0xf5ebd6);
  eldoriaGalleon.position.set(-134.5, -0.25, -42);
  trackDynamicMaterialsIn(eldoriaGalleon);
  disposableGeos.push(...mergeStaticChildrenByMaterial(eldoriaGalleon, undefined, true));
  harborArchGroup.add(eldoriaGalleon);

  const solisGalleon = buildSailingGalleon(libs, 0xe0f2fe);
  solisGalleon.position.set(130.5, -0.25, 0);
  trackDynamicMaterialsIn(solisGalleon);
  disposableGeos.push(...mergeStaticChildrenByMaterial(solisGalleon, undefined, true));
  solisArchGroup.add(solisGalleon);

  // Ashen Necropolis Runic Obelisk (in farArchGroup so Eldoria plaza batch stays compact)
  const obGroup = new THREE.Group();
  const obBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 2.8), libs.ruinSandstone);
  obBase.position.y = 0.425;
  const obShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.92, 5.8, 4), libs.ruinSandstone);
  obShaft.position.y = 3.7;
  obShaft.castShadow = true;
  const obCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.65,
    roughness: 0.18,
  });
  disposableMats.push(obCrystalMat);
  const obCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), obCrystalMat);
  obCrystal.position.y = 7.25;
  registerAnimProp(obCrystal);
  obGroup.add(obBase, obShaft, obCrystal);
  obGroup.position.set(-79, 1.5, 0);
  farArchGroup.add(obGroup);

  // Embercrag Cavern Volcanic Magma Crystal Clusters
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xea580c,
    emissiveIntensity: 1.85,
    roughness: 0.22,
  });
  disposableMats.push(magmaMat);
  const magmaCoords: [number, number, number][] = [
    [-12, 0, 74],
    [12, 0, 74],
    [-16, -1.2, 60],
    [16, -1.2, 60],
    [-22, 0, 84],
    [22, 0, 84],
  ];
  for (const [mx, my, mz] of magmaCoords) {
    const cluster = new THREE.Group();
    cluster.position.set(mx, my, mz);
    const basaltPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 0.72, 7), libs.caveObsidian);
    basaltPlinth.position.y = 0.36;
    const mainC = new THREE.Mesh(new THREE.OctahedronGeometry(0.88, 0), magmaMat);
    mainC.scale.set(0.65, 2.45, 0.65);
    mainC.position.y = 1.65;
    const sub1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), magmaMat);
    sub1.scale.set(0.6, 1.8, 0.6);
    sub1.position.set(0.55, 1.15, 0.25);
    sub1.rotation.z = -0.32;
    const sub2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), magmaMat);
    sub2.scale.set(0.6, 1.5, 0.6);
    sub2.position.set(-0.48, 0.98, -0.3);
    sub2.rotation.z = 0.28;
    const darkSpike = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.85, 5), libs.caveObsidian);
    darkSpike.position.set(-0.62, 0.9, 0.45);
    darkSpike.rotation.set(0.18, 0, 0.24);
    cluster.add(basaltPlinth, mainC, sub1, sub2, darkSpike);
    farArchGroup.add(cluster);
    torchPositionsByFloor[0].push(new THREE.Vector3(mx, my + 2.4, mz));
  }

  // City, Harbor & Port Solis Wrought-Iron Street Lanterns (Instanced across all 23 posts -> 2 draw calls!)
  const torchCoords: [number, number, number, number][] = [
    [-5.5, 0, -5.5, Math.PI * 0.25],
    [5.5, 0, -5.5, -Math.PI * 0.25],
    [-5.5, 0, 5.5, Math.PI * 0.75],
    [5.5, 0, 5.5, -Math.PI * 0.75],
    [-10.5, 0, -7.2, 0],
    [12, 0, -13, 0],
    [41, 0, -5, -Math.PI / 2],
    [41, 0, 5, -Math.PI / 2],
    [-7, 0, -45, 0],
    [7, 0, -45, 0],
    [-43, 0, -5, Math.PI / 2],
    [-43, 0, 5, Math.PI / 2],
    [-5, 0, 45, Math.PI],
    [5, 0, 45, Math.PI],
    // Eldoria West Harbor lanterns
    [-114, 0, -45, 0],
    [-128, 0, -44, -Math.PI / 2],
    // Port Solis lanterns
    [144, 0, -3.5, Math.PI / 2],
    [172, 0, -6, Math.PI * 0.25],
    [184, 0, -6, -Math.PI * 0.25],
    [172, 0, 6, Math.PI * 0.75],
    [184, 0, 6, -Math.PI * 0.75],
    [164, 1.5, -19, 0],
    [190, 0, -19, 0],
    // Aetherport Harbor & Showcase Square lanterns
    [338, 0, -28, Math.PI / 2],
    [338, 0, -2, Math.PI / 2],
    [338, 0, 28, Math.PI / 2],
    [352, 0, -14, 0],
    [352, 0, 14, Math.PI],
    [364, 0, -4, 0],
    [364, 0, 4, Math.PI],
    [392, 0, -6, Math.PI * 0.25],
    [406, 0, -6, -Math.PI * 0.25],
    [392, 0, 6, Math.PI * 0.75],
    [406, 0, 6, -Math.PI * 0.75],
    [382, 1.5, -26, 0],
    [416, 0, -26, 0],
    [382, 1.5, 26, Math.PI],
    [416, 0, 26, Math.PI],
  ];
  const lPlinthGeo = new THREE.CylinderGeometry(0.22, 0.3, 0.32, quality === 'low' ? 6 : 8);
  lPlinthGeo.translate(0, 0.16, 0);
  const lPostPart = createTaperedTubeGeo(
    [
      [0, 0.28, 0],
      [0, 1.85, 0],
      [0, 2.75, 0.04],
      [0, 3.02, 0.34],
      [0, 2.86, 0.54],
    ],
    0.085,
    0.036,
    quality === 'low' ? 7 : 14,
    quality === 'low' ? 5 : 7
  );
  const lCapPart = new THREE.ConeGeometry(0.25, 0.22, quality === 'low' ? 5 : 6);
  lCapPart.translate(0, 2.78, 0.54);
  const lCupPart = new THREE.ConeGeometry(0.15, 0.14, quality === 'low' ? 5 : 6);
  lCupPart.rotateX(Math.PI);
  lCupPart.translate(0, 2.28, 0.54);
  const lIronGeo = mergeGeometryGroup([lPostPart, lCapPart, lCupPart]);
  lPostPart.dispose();
  lCapPart.dispose();
  lCupPart.dispose();
  disposableGeos.push(lPlinthGeo, lIronGeo);

  const lPlinthInst = new THREE.InstancedMesh(lPlinthGeo, libs.stoneStairs, torchCoords.length);
  const lIronInst = new THREE.InstancedMesh(lIronGeo, libs.darkIron, torchCoords.length);
  lIronInst.castShadow = quality !== 'low';
  for (let i = 0; i < torchCoords.length; i++) {
    const [tx, ty, tz, rotY] = torchCoords[i];
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lPlinthInst.setMatrixAt(i, dummy.matrix);
    lIronInst.setMatrixAt(i, dummy.matrix);
    const sinR = Math.sin(rotY);
    const cosR = Math.cos(rotY);
    flameEntries.push({
      x: tx + 0.54 * sinR,
      y: ty + 2.52,
      z: tz + 0.54 * cosR,
      scale: 0.78,
    });
    torchPositionsByFloor[0].push(new THREE.Vector3(tx, ty + 2.65, tz));
    lanternPools.push({ x: tx + 0.4 * sinR, y: ty + 0.055, z: tz + 0.4 * cosR, radius: 5.4 });
  }
  lPlinthInst.instanceMatrix.needsUpdate = true;
  lIronInst.instanceMatrix.needsUpdate = true;
  lPlinthInst.computeBoundingSphere();
  lIronInst.computeBoundingSphere();
  floorGroups[0].add(lPlinthInst, lIronInst);

  // Part (b) & (c) Additive visual beautification for Eldoria, Egypt, and all other cities/regions (strictly non-colliding, instanced)
  let lanternPoolMat: THREE.MeshBasicMaterial | undefined;
  try {
    populateEldoriaBeautification(staticArchGroup, quality, disposableGeos, disposableMats);
    if (egyptPack) {
      populateEgyptBeautification(
        egyptNorthGroup,
        egyptPack,
        egyptGoldMat,
        egyptDarkTrimMat,
        quality,
        flameEntries,
        lanternPools,
        registerAnimProp,
        disposableGeos,
        disposableMats
      );
    }
    populateOtherRegionsBeautification(
      {
        solis: solisArchGroup,
        aether: aetherArchGroup,
        harbor: harborArchGroup,
        darkwood: darkwoodArchGroup,
        far: farArchGroup,
      },
      egyptPack,
      egyptGoldMat,
      egyptDarkTrimMat,
      quality,
      flameEntries,
      lanternPools,
      registerAnimProp,
      disposableGeos,
      disposableMats
    );
  } catch (err) {
    console.warn('Skipped world beautification props:', err);
  }

  let updateAurora: ((elapsedSec: number) => void) | undefined;
  let iceAuroraGroup: THREE.Object3D | undefined;
  try {
    const iceProps = buildIceContinentProps(quality);
    iceContinentArchGroup.add(iceProps.group, iceProps.auroraGroup);
    iceAuroraGroup = iceProps.auroraGroup;
    updateAurora = iceProps.updateAurora;
    flameEntries.push(...iceProps.flameEntries);
    lanternPools.push(...iceProps.lanternPools);
    disposableGeos.push(...iceProps.disposableGeos);
    disposableMats.push(...iceProps.disposableMats);
  } catch (err) {
    console.warn('Skipped Ice Continent surface props:', err);
  }

  try {
    const fiveProps = buildFiveCitiesProps(quality);
    fiveCitiesArchGroup.add(fiveProps.group);
    flameEntries.push(...fiveProps.flameEntries);
    lanternPools.push(...fiveProps.lanternPools);
    disposableGeos.push(...fiveProps.disposableGeos);
    disposableMats.push(...fiveProps.disposableMats);
  } catch (err) {
    console.warn('Skipped Five Premium Cities surface props:', err);
  }

  try {
    const poolMap = egyptPack?.lanternPoolMap ?? (() => {
      const fallbackTex = createCaveGlowPoolTexture();
      disposableTexs.push(fallbackTex);
      return fallbackTex;
    })();
    const poolBundle = buildLanternGlowPools(lanternPools, poolMap, disposableGeos, disposableMats);
    if (poolBundle) {
      floorGroups[0].add(poolBundle.mesh);
      lanternPoolMat = poolBundle.mat;
    }
  } catch (err) {
    console.warn('Skipped lantern glow pool build:', err);
  }

  // Single InstancedMesh for ALL watchtower + street lantern flames (1 draw call total!)
  let instancedFlames: InstancedFlamesBundle | undefined;
  if (flameEntries.length > 0) {
    const sharedFlameGeo = new THREE.OctahedronGeometry(0.24, 0);
    disposableGeos.push(sharedFlameGeo);
    const flameMesh = new THREE.InstancedMesh(sharedFlameGeo, libs.flameGlowMat, flameEntries.length);
    for (let i = 0; i < flameEntries.length; i++) {
      const fe = flameEntries[i];
      dummy.position.set(fe.x, fe.y, fe.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(fe.scale);
      dummy.updateMatrix();
      flameMesh.setMatrixAt(i, dummy.matrix);
    }
    flameMesh.instanceMatrix.needsUpdate = true;
    flameMesh.frustumCulled = false;
    floorGroups[0].add(flameMesh);
    instancedFlames = { mesh: flameMesh, entries: flameEntries };
  }

  // Surface NPCs already spawned by ensureFloorBuilt(0); underground NPCs spawn lazily per floor.

  try {
    const ifBundle = buildIronfistCampProps();
    darkwoodArchGroup.add(ifBundle.group);
    disposableGeos.push(...ifBundle.disposableGeos);
    disposableMats.push(...ifBundle.disposableMats);
    disposableTexs.push(...ifBundle.disposableTexs);
  } catch (err) {
    console.warn('Skipped Ironfist Giant Camp props:', err);
  }

  trackDynamicMaterialsIn(staticArchGroup);
  trackDynamicMaterialsIn(farArchGroup);
  trackDynamicMaterialsIn(harborArchGroup);
  trackDynamicMaterialsIn(solisArchGroup);
  trackDynamicMaterialsIn(aetherArchGroup);
  trackDynamicMaterialsIn(darkwoodArchGroup);
  trackDynamicMaterialsIn(iceContinentArchGroup);
  trackDynamicMaterialsIn(fiveCitiesArchGroup);
  trackDynamicMaterialsIn(egyptArchGroup);

  disposableGeos.push(...mergeStaticChildrenByMaterial(staticArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(farArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(harborArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(solisArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(aetherArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(darkwoodArchGroup, skipStaticMerge, true));
  if (iceAuroraGroup) skipStaticMerge.add(iceAuroraGroup);
  disposableGeos.push(...mergeStaticChildrenByMaterial(iceContinentArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(fiveCitiesArchGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(egyptSouthGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(egyptMidGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(egyptNorthGroup, skipStaticMerge, true));
  disposableGeos.push(...mergeStaticChildrenByMaterial(egyptArchGroup, skipStaticMerge, true));
  collidableMeshesByFloor[0].push(
    staticArchGroup,
    farArchGroup,
    harborArchGroup,
    solisArchGroup,
    aetherArchGroup,
    darkwoodArchGroup,
    iceContinentArchGroup,
    fiveCitiesArchGroup,
    egyptArchGroup
  );
  torchPositions.push(...torchPositionsByFloor[0]);

  // Invisible Ground Raycast Plane (layer 2) covering [WORLD_MIN_X..WORLD_MAX_X] x [WORLD_MIN_Z..WORLD_MAX_Z]
  const groundW = GRID_WIDTH * TILE_SIZE;
  const groundH = GRID_HEIGHT * TILE_SIZE;
  const groundPlaneGeo = new THREE.PlaneGeometry(groundW, groundH);
  groundPlaneGeo.rotateX(-Math.PI / 2);
  const groundPlaneMat = new THREE.MeshBasicMaterial({ visible: false });
  const groundPlane = new THREE.Mesh(groundPlaneGeo, groundPlaneMat);
  groundPlane.position.set((WORLD_MIN_X + WORLD_MAX_X) * 0.5, 0, (WORLD_MIN_Z + WORLD_MAX_Z) * 0.5);
  groundPlane.layers.set(2);
  group.add(groundPlane);
  disposableGeos.push(groundPlaneGeo);
  disposableMats.push(groundPlaneMat);

  // Precompute world matrices once and freeze surface Floor 0 transforms (skipping animatedProps)
  freezeFloorTransforms(floorGroups[0]);

  return {
    group,
    floorGroups,
    chunksByFloor,
    ensureFloorBuilt,
    isFloorBuilt: (floorId: FloorId) => builtFloors.has(floorId),
    regionArchGroups: {
      static: staticArchGroup,
      far: farArchGroup,
      harbor: harborArchGroup,
      solis: solisArchGroup,
      aether: aetherArchGroup,
      darkwood: darkwoodArchGroup,
      iceContinent: iceContinentArchGroup,
      fiveCities: fiveCitiesArchGroup,
      egypt: egyptArchGroup,
      egyptSouth: egyptSouthGroup,
      egyptMid: egyptMidGroup,
      egyptNorth: egyptNorthGroup,
    },
    updateAurora,
    setSecretPassageVisual: (id: string, open: boolean) => {
      const m = secretPassageMeshes.get(id);
      if (m) m.visible = !open;
    },
    collidableMeshesByFloor,
    npcHitProxies,
    npcRigs,
    buildingLods,
    instancedFlames,
    groundPlane,
    animatedProps,
    treasureChests,
    torchPositions,
    torchPositionsByFloor,
    caveLightNodesByFloor,
    lanternPoolMat,
    caveLampGroups,
    dispose: () => {
      const disposedSet = new Set<THREE.BufferGeometry>(disposableGeos);
      disposableGeos.forEach((g) => g.dispose());
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const geo = (o as THREE.Mesh).geometry;
          if (geo && !disposedSet.has(geo)) {
            disposedSet.add(geo);
            geo.dispose();
          }
        }
      });
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
      egyptPack?.dispose();
    },
  };
}
