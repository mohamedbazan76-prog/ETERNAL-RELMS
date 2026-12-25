import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';
import type { FloorId } from '../shared/worldGrid';
import type { CaveLightNode } from '../shared/caveDecorationPlan';

export interface IceContinentPropBundle {
  group: THREE.Group;
  auroraGroup: THREE.Group;
  updateAurora: (elapsedSec: number) => void;
  flameEntries: { x: number; y: number; z: number; scale: number }[];
  lanternPools: { x: number; y: number; z: number; radius: number }[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
}

export interface RimepeakCavePropBundle {
  group: THREE.Group;
  lightNodes: CaveLightNode[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
}

/**
 * Builds surface landmarks, Frozen Harbor pier & crystal lantern props, Citadel & Sanctum
 * monoliths, frozen statues, Nordic rune stones, and animated Aurora Borealis ribbons for the
 * Premium Ice Continent (world x 706..992, z -110..110).
 */
export function buildIceContinentProps(quality: GraphicsQuality): IceContinentPropBundle {
  const group = new THREE.Group();
  group.name = 'iceContinent_surfaceProps';
  const auroraGroup = new THREE.Group();
  auroraGroup.name = 'iceContinent_aurora';
  auroraGroup.userData.dynamicTransform = true;

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const flameEntries: { x: number; y: number; z: number; scale: number }[] = [];
  const lanternPools: { x: number; y: number; z: number; radius: number }[] = [];

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.05,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.88,
  });
  const runeStoneMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.84,
    metalness: 0.14,
  });
  const runeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const iceStatueMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.24,
    roughness: 0.24,
    metalness: 0.22,
  });
  const pierWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c422c,
    roughness: 0.86,
    metalness: 0.05,
  });
  const lanternPostMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.65,
  });
  disposableMats.push(crystalMat, runeStoneMat, runeGlowMat, iceStatueMat, pierWoodMat, lanternPostMat);

  // ── 1. Glowing Ice Crystal Spires across Ridge, Citadel, Sanctum & Fountain ──
  const spireGeo = new THREE.ConeGeometry(0.45, 2.8, 6);
  spireGeo.translate(0, 1.35, 0);
  disposableGeos.push(spireGeo);

  const spireCoords: [number, number, number, number][] = [
    // Aurora Mirror Fountain centerpiece (tx 374..375, tz -1..0 => x ~ 750, z ~ 0)
    [750, 0.05, 0, 1.55],
    [749.3, 0.05, 0.55, 0.95],
    [750.7, 0.05, -0.5, 0.95],
    // Glacial Ridge crystals
    [744, 0, -56, 1.15],
    [766, 0, -78, 1.25],
    [794, 0, -68, 1.1],
    [820, 0, -82, 1.3],
    // Frostwood & Rimepeak surface mouth crystals
    [830, 0, 42, 1.28],
    [840, 0, 48, 1.22],
    [828, 0, 49, 0.96],
    // Citadel & Sanctum crystal framing
    [920, 0, -64, 1.4],
    [928, 0, -48, 1.25],
    [922, 0, -2, 1.3],
    [922, 0, 2, 1.3],
    [940, 1.5, 36, 1.55],
    [940, 1.5, 52, 1.55],
    [962, 1.5, 44, 1.85],
  ];
  const spireInst = new THREE.InstancedMesh(spireGeo, crystalMat, spireCoords.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spireCoords.length; i++) {
    const [sx, sy, sz, sc] = spireCoords[i];
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(((i % 3) - 1) * 0.08, i * 1.1, ((i % 2) - 0.5) * 0.08);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    spireInst.setMatrixAt(i, dummy.matrix);
  }
  spireInst.instanceMatrix.needsUpdate = true;
  group.add(spireInst);

  // ── 2. Nordic Rune Stones (Harbor Gates, Glacial Ridge, Frostwood, Citadel) ──
  const slabGeo = new THREE.BoxGeometry(0.95, 2.55, 0.42);
  slabGeo.translate(0, 1.27, 0);
  const runeInlayGeo = new THREE.BoxGeometry(0.32, 1.75, 0.46);
  runeInlayGeo.translate(0, 1.32, 0);
  disposableGeos.push(slabGeo, runeInlayGeo);

  const runeCoords: [number, number, number][] = [
    [747, -47, 0],
    [749, -1, 1.57],
    [793, 1, 1.57],
    [833, 41, 0.25],
    [852, -28, 0.78],
    [892, 12, 1.57],
    [934, 44, 1.57],
  ];
  const runeStoneInst = new THREE.InstancedMesh(slabGeo, runeStoneMat, runeCoords.length);
  const runeGlowInst = new THREE.InstancedMesh(runeInlayGeo, runeGlowMat, runeCoords.length);
  for (let i = 0; i < runeCoords.length; i++) {
    const [rx, rz, rot] = runeCoords[i];
    dummy.position.set(rx, 0, rz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    runeStoneInst.setMatrixAt(i, dummy.matrix);
    runeGlowInst.setMatrixAt(i, dummy.matrix);
  }
  runeStoneInst.instanceMatrix.needsUpdate = true;
  runeGlowInst.instanceMatrix.needsUpdate = true;
  group.add(runeStoneInst, runeGlowInst);

  // ── 3. Frozen Harbor Pier Bollards & Glacial Sentinel Statues ──────────────────
  const bollardGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.95, 6);
  bollardGeo.translate(0, 0.48, 0);
  const pedestalGeo = new THREE.BoxGeometry(1.4, 0.95, 1.4);
  pedestalGeo.translate(0, 0.48, 0);
  const guardianTorsoGeo = new THREE.CylinderGeometry(0.32, 0.46, 1.85, 6);
  guardianTorsoGeo.translate(0, 1.85, 0);
  const guardianHelmGeo = new THREE.OctahedronGeometry(0.36, 0);
  guardianHelmGeo.translate(0, 3.05, 0);
  disposableGeos.push(bollardGeo, pedestalGeo, guardianTorsoGeo, guardianHelmGeo);

  const bollardCoords: [number, number][] = [
    [712, -5.5], [718, -5.5], [724, -5.5],
    [712, 6.5], [718, 6.5], [724, 6.5],
  ];
  const bollardInst = new THREE.InstancedMesh(bollardGeo, pierWoodMat, bollardCoords.length);
  for (let i = 0; i < bollardCoords.length; i++) {
    dummy.position.set(bollardCoords[i][0], 0, bollardCoords[i][1]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(i, dummy.matrix);
  }
  bollardInst.instanceMatrix.needsUpdate = true;
  group.add(bollardInst);

  const statueCoords: [number, number, number][] = [
    [746, 0, -5],
    [754, 0, 5],
    [914, 0, -64],
    [938, 1.5, 40],
    [938, 1.5, 48],
  ];
  const statuePedInst = new THREE.InstancedMesh(pedestalGeo, runeStoneMat, statueCoords.length);
  const statueBodyInst = new THREE.InstancedMesh(guardianTorsoGeo, iceStatueMat, statueCoords.length);
  const statueHelmInst = new THREE.InstancedMesh(guardianHelmGeo, iceStatueMat, statueCoords.length);
  for (let i = 0; i < statueCoords.length; i++) {
    const [sx, sy, sz] = statueCoords[i];
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(0, sx < 800 ? 0 : -Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    statuePedInst.setMatrixAt(i, dummy.matrix);
    statueBodyInst.setMatrixAt(i, dummy.matrix);
    statueHelmInst.setMatrixAt(i, dummy.matrix);
  }
  statuePedInst.instanceMatrix.needsUpdate = true;
  statueBodyInst.instanceMatrix.needsUpdate = true;
  statueHelmInst.instanceMatrix.needsUpdate = true;
  group.add(statuePedInst, statueBodyInst, statueHelmInst);

  // ── 4. Frozen Harbor Town Emissive Boreal Street Lanterns ──────────────────────
  const postGeo = new THREE.CylinderGeometry(0.08, 0.12, 2.7, 6);
  postGeo.translate(0, 1.35, 0);
  disposableGeos.push(postGeo);
  const harborLanterns: [number, number, number][] = [
    [722, 0, -3.5],
    [722, 0, 3.5],
    [736, 0, -18],
    [736, 0, 18],
    [762, 0, -18],
    [762, 0, 18],
    [774, 0, -6],
    [774, 0, 6],
  ];
  const postInst = new THREE.InstancedMesh(postGeo, lanternPostMat, harborLanterns.length);
  for (let i = 0; i < harborLanterns.length; i++) {
    const [lx, ly, lz] = harborLanterns[i];
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
    flameEntries.push({ x: lx, y: ly + 2.82, z: lz, scale: 0.72 });
    lanternPools.push({ x: lx, y: ly + 0.055, z: lz, radius: 5.2 });
  }
  postInst.instanceMatrix.needsUpdate = true;
  group.add(postInst);

  // ── 5. Shimmering Aurora Borealis Sky Ribbons ────────────────────────────────
  const auroraRibbons: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number }[] = [];
  if (quality !== 'low') {
    const auroraMatA = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const auroraMatB = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ribbonGeo = new THREE.PlaneGeometry(165, 14, 18, 2);
    const pos = ribbonGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const wave = Math.sin(px * 0.045) * 9.5 + Math.cos(px * 0.09) * 3.8;
      pos.setZ(i, wave);
    }
    ribbonGeo.computeVertexNormals();
    disposableGeos.push(ribbonGeo);
    disposableMats.push(auroraMatA, auroraMatB);

    const ribbonConfigs: [number, number, number, number, THREE.Material][] = [
      [815, 42, -52, 0.14, auroraMatA],
      [865, 48, 8, -0.18, auroraMatB],
      [915, 45, 56, 0.11, auroraMatA],
    ];
    for (let i = 0; i < ribbonConfigs.length; i++) {
      const [ax, ay, az, ry, mat] = ribbonConfigs[i];
      const m = new THREE.Mesh(ribbonGeo, mat);
      m.position.set(ax, ay, az);
      m.rotation.set(0.28, ry, 0);
      m.userData.dynamicTransform = true;
      auroraGroup.add(m);
      auroraRibbons.push({ mesh: m, baseX: ax, baseZ: az, phase: i * 1.9 });
    }
  }

  const updateAurora = (elapsedSec: number) => {
    for (let i = 0; i < auroraRibbons.length; i++) {
      const r = auroraRibbons[i];
      r.mesh.position.z = r.baseZ + Math.sin(elapsedSec * 0.22 + r.phase) * 4.5;
      r.mesh.rotation.z = Math.sin(elapsedSec * 0.18 + r.phase) * 0.04;
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.17 + (Math.sin(elapsedSec * 0.45 + r.phase) * 0.5 + 0.5) * 0.12;
    }
  };

  return {
    group,
    auroraGroup,
    updateAurora,
    flameEntries,
    lanternPools,
    disposableGeos,
    disposableMats,
  };
}

/**
 * Builds icy cave crystals, hanging ceiling icicles, frozen monolith pillars, and capped
 * cyan crystal PointLights (0 low / 2 medium / 4 high) for Rimepeak Caverns (-1, -2, -3).
 */
export function buildRimepeakCaveProps(
  floorId: FloorId,
  quality: GraphicsQuality,
  lampGrp: THREE.Group,
  deferPointLightsToPool = false
): RimepeakCavePropBundle | null {
  if (floorId >= 0) return null;
  const group = new THREE.Group();
  group.name = `rimepeakCaveProps_floor_${floorId}`;
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const lightNodes: CaveLightNode[] = [];

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.24,
  });
  const icicleMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x0284c7,
    emissiveIntensity: 0.34,
    roughness: 0.22,
    metalness: 0.15,
  });
  disposableMats.push(crystalMat, icicleMat);

  const crystalGeo = new THREE.OctahedronGeometry(0.62, 0);
  crystalGeo.scale(0.65, 1.85, 0.65);
  const icicleGeo = new THREE.ConeGeometry(0.24, 1.45, 5);
  icicleGeo.rotateX(Math.PI);
  disposableGeos.push(crystalGeo, icicleGeo);

  const crystalNodesByFloor: Record<number, [number, number][]> = {
    [-1]: [
      [838, 44], [858, 36], [872, 62], [898, 52],
      [908, -28], [916, 4], [932, -46], [948, -45],
    ],
    [-2]: [
      [852, -14], [866, 16], [888, 36], [912, 16],
      [924, 58], [874, 62], [896, -8], [930, 32],
    ],
    [-3]: [
      [860, 10], [876, 36], [898, 44], [920, 44],
      [914, 18], [932, 60], [868, 64], [938, 42],
    ],
  };
  const nodes = crystalNodesByFloor[floorId] ?? [];
  const dummy = new THREE.Object3D();

  if (nodes.length > 0) {
    const cryInst = new THREE.InstancedMesh(crystalGeo, crystalMat, nodes.length);
    const icicleInst = new THREE.InstancedMesh(icicleGeo, icicleMat, nodes.length * 2);
    for (let i = 0; i < nodes.length; i++) {
      const [cx, cz] = nodes[i];
      dummy.position.set(cx, 1.0, cz);
      dummy.rotation.set(0, i * 0.9, ((i % 3) - 1) * 0.14);
      dummy.scale.set(1.1, 1.25, 1.1);
      dummy.updateMatrix();
      cryInst.setMatrixAt(i, dummy.matrix);
      lightNodes.push({
        x: cx,
        y: 2.35,
        z: cz,
        colorHex: 0x7dd3fc,
        intensity: 3.8,
        distance: 23,
        kind: 'crystal',
      });

      for (let k = 0; k < 2; k++) {
        dummy.position.set(cx + (k === 0 ? -1.4 : 1.4), 3.7, cz + (k === 0 ? 1.1 : -1.1));
        dummy.rotation.set(0, (i + k) * 0.7, 0);
        dummy.scale.set(1, 0.9 + k * 0.25, 1);
        dummy.updateMatrix();
        icicleInst.setMatrixAt(i * 2 + k, dummy.matrix);
      }
    }
    cryInst.instanceMatrix.needsUpdate = true;
    icicleInst.instanceMatrix.needsUpdate = true;
    group.add(cryInst, icicleInst);
  }

  // Only add raw static PointLights if caller does not use the pooled cave PointLight rig.
  if (!deferPointLightsToPool) {
    const lightCap = quality === 'low' ? 0 : quality === 'medium' ? 2 : 4;
    for (let i = 0; i < Math.min(lightCap, nodes.length); i++) {
      const idx = Math.floor((i * nodes.length) / Math.max(1, lightCap));
      const [lx, lz] = nodes[idx];
      const light = new THREE.PointLight(0x7dd3fc, 2.8, 26, 1.4);
      light.position.set(lx, 2.75, lz);
      light.castShadow = false;
      lampGrp.add(light);
    }
  }

  return { group, lightNodes, disposableGeos, disposableMats };
}
