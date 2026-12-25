import * as THREE from 'three';
import { ITEMS, type VocationId } from '../shared/gameData';
import type { ProceduralMaterialLibrary } from './materials';
import { tryHydrateWeaponGltf } from './monsterManifest';
import {
  createBeveledAxeBladeGeo,
  createBeveledSwordBladeGeo,
  createCurvedCapeGeo,
  createFacetedGemGeo,
  createForgedSwordBladeGeo,
  createHeraldicShieldGeo,
  createOpenHoodGeo,
  createOrganicLoftGeo,
  createTaperedTubeGeo,
  createWrappedGripGeo,
} from './sculptGeo';

function markSharedGeo<T extends THREE.BufferGeometry>(g: T): T {
  g.userData = { ...g.userData, sharedCached: true };
  return g;
}

function markSharedMat<T extends THREE.Material>(m: T): T {
  m.userData = { ...m.userData, sharedCached: true };
  return m;
}

const sharedGeoCache = new Map<string, THREE.BufferGeometry>();
function cachedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = sharedGeoCache.get(key);
  if (!g) {
    g = markSharedGeo(factory());
    sharedGeoCache.set(key, g);
  }
  return g;
}

const SHARED_LOOT_HIT_GEO = markSharedGeo(new THREE.CylinderGeometry(1, 1, 1, 8));
const SHARED_LOOT_HIT_MAT = markSharedMat(new THREE.MeshBasicMaterial({ visible: false }));
const SHARED_RING_GEO_STD = markSharedGeo(new THREE.RingGeometry(0.55, 0.72, 24));
const SHARED_RING_GEO_RARE = markSharedGeo(new THREE.RingGeometry(0.62, 0.84, 24));

interface EquipmentAccentMats {
  sunsteelBlade: THREE.MeshStandardMaterial;
  emberBlade: THREE.MeshStandardMaterial;
  legendaryCore: THREE.MeshStandardMaterial;
  fireAxeMat: THREE.MeshStandardMaterial;
  necromancerGlow: THREE.MeshStandardMaterial;
  sapphireGem: THREE.MeshStandardMaterial;
  rubyGem: THREE.MeshStandardMaterial;
  emeraldGem: THREE.MeshStandardMaterial;
  amethystGem: THREE.MeshStandardMaterial;
  infernoGem: THREE.MeshStandardMaterial;
  vortexGem: THREE.MeshStandardMaterial;
  bowstring: THREE.MeshStandardMaterial;
  fletchRed: THREE.MeshStandardMaterial;
  fletchGreen: THREE.MeshStandardMaterial;
  potionHealth: THREE.MeshStandardMaterial;
  potionMana: THREE.MeshStandardMaterial;
  glassVial: THREE.MeshStandardMaterial;
  scrollParchment: THREE.MeshStandardMaterial;
  antler: THREE.MeshStandardMaterial;
  lootSackCommon: THREE.MeshStandardMaterial;
  lootSackRare: THREE.MeshStandardMaterial;
}

const accentMatCache = new WeakMap<ProceduralMaterialLibrary, EquipmentAccentMats>();

function getAccentMats(libs: ProceduralMaterialLibrary): EquipmentAccentMats {
  let cached = accentMatCache.get(libs);
  if (cached) return cached;
  cached = {
    sunsteelBlade: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.42,
        roughness: 0.14,
        metalness: 0.92,
      })
    ),
    emberBlade: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x384354,
        emissive: 0xea580c,
        emissiveIntensity: 0.42,
        roughness: 0.22,
        metalness: 0.9,
      })
    ),
    legendaryCore: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.85,
      })
    ),
    fireAxeMat: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xf97316,
        emissiveIntensity: 0.9,
        roughness: 0.24,
        metalness: 0.8,
      })
    ),
    necromancerGlow: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xe9d5ff,
        emissive: 0x9333ea,
        emissiveIntensity: 1.05,
        roughness: 0.28,
        metalness: 0.3,
      })
    ),
    sapphireGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.15,
        roughness: 0.08,
        metalness: 0.25,
      })
    ),
    rubyGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xb91c1c,
        emissiveIntensity: 1.05,
        roughness: 0.08,
        metalness: 0.25,
      })
    ),
    emeraldGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 1.1,
        roughness: 0.09,
        metalness: 0.24,
      })
    ),
    amethystGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x7e22ce,
        emissiveIntensity: 1.1,
        roughness: 0.1,
        metalness: 0.24,
      })
    ),
    infernoGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 1.45,
        roughness: 0.08,
        metalness: 0.28,
      })
    ),
    vortexGem: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.45,
        roughness: 0.08,
        metalness: 0.28,
      })
    ),
    bowstring: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.55,
      })
    ),
    fletchRed: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
    ),
    fletchGreen: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
    ),
    potionHealth: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    ),
    potionMana: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.8,
        roughness: 0.2,
      })
    ),
    glassVial: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.52,
      })
    ),
    scrollParchment: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xe5d3b3,
        roughness: 0.88,
      })
    ),
    antler: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x8d6e4c,
        roughness: 0.74,
      })
    ),
    lootSackCommon: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x8c5b2c,
        map: libs.leatherMat.map,
        roughness: 0.8,
      })
    ),
    lootSackRare: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0x5b21b6,
        map: libs.leatherMat.map,
        roughness: 0.65,
      })
    ),
  };
  accentMatCache.set(libs, cached);
  return cached;
}

/**
 * Builds an independent Weapon 3D Group oriented along +Z (origin at grip center).
 * Used both for attaching to character hands and for dropped items on the ground.
 */
export interface BuiltWeaponResult {
  group: THREE.Group;
  hand: 'left' | 'right';
  bowString?: THREE.Mesh;
  drawnAmmo?: THREE.Group;
}

export type EquipmentVisualTier = 'basic' | 'mid' | 'rare' | 'epic' | 'legendary';

export function getEquipmentVisualTier(itemId?: string): EquipmentVisualTier {
  const rarity = itemId ? ITEMS[itemId]?.rarity : undefined;
  if (rarity === 'legendary') return 'legendary';
  if (rarity === 'epic') return 'epic';
  if (rarity === 'rare') return 'rare';
  if (rarity === 'uncommon') return 'mid';
  return 'basic';
}

function getTierMetalMat(tier: EquipmentVisualTier, libs: ProceduralMaterialLibrary): THREE.Material {
  if (tier === 'legendary' || tier === 'epic') return libs.goldMetal;
  if (tier === 'rare') return libs.silverSteel;
  if (tier === 'mid') return libs.steelMetal;
  return libs.bronzeMetal || libs.steelMetal;
}

function getTierRuneMat(tier: EquipmentVisualTier, acc: EquipmentAccentMats): THREE.Material {
  if (tier === 'legendary') return acc.legendaryCore;
  if (tier === 'epic') return acc.amethystGem;
  if (tier === 'rare') return acc.sapphireGem;
  return acc.emeraldGem;
}

function applyWeaponCraftTier(
  g: THREE.Group,
  weaponId: string,
  libs: ProceduralMaterialLibrary,
  acc: EquipmentAccentMats
) {
  const tier = getEquipmentVisualTier(weaponId);
  if (tier === 'basic') return;
  const trimMat = getTierMetalMat(tier, libs);
  const rivetGeo = cachedGeo('eq_rivet_tiny', () => new THREE.SphereGeometry(0.012, 6, 5));
  const collarGeo = cachedGeo('eq_grip_collar', () => new THREE.TorusGeometry(0.029, 0.006, 5, 10));
  const gemGeo = cachedGeo('eq_bezel_gem', () => new THREE.OctahedronGeometry(0.022, 0));

  // Grip brass/silver wrap collar
  const collar = new THREE.Mesh(collarGeo, trimMat);
  collar.position.set(0, 0, -0.055);
  g.add(collar);

  // Crossguard edge rivets
  for (const s of [-1, 1]) {
    const rivet = new THREE.Mesh(rivetGeo, trimMat);
    rivet.position.set(s * 0.085, 0, 0.085);
    g.add(rivet);
  }

  if (tier === 'rare' || tier === 'epic' || tier === 'legendary') {
    const runeMat = getTierRuneMat(tier, acc);
    const pommelGem = new THREE.Mesh(gemGeo, runeMat);
    pommelGem.position.set(0, 0, -0.155);
    g.add(pommelGem);
    const fullerInlay = new THREE.Mesh(
      cachedGeo('eq_fuller_inlay', () => new THREE.BoxGeometry(0.014, 0.026, 0.34)),
      runeMat
    );
    fullerInlay.position.set(0, 0, 0.34);
    g.add(fullerInlay);
  }

  if (tier === 'legendary') {
    const halo = new THREE.Mesh(
      cachedGeo('eq_legend_weapon_halo', () => new THREE.TorusGeometry(0.095, 0.007, 6, 18)),
      acc.legendaryCore
    );
    halo.position.set(0, 0, 0.14);
    g.add(halo);
    for (const s of [-1, 1]) {
      const finial = new THREE.Mesh(
        cachedGeo('eq_legend_finial', () => new THREE.ConeGeometry(0.016, 0.068, 4)),
        libs.goldMetal
      );
      finial.rotation.z = -s * Math.PI / 2;
      finial.position.set(s * 0.155, 0, 0.09);
      g.add(finial);
    }
  }
}

function applyShieldCraftTier(
  g: THREE.Group,
  shieldId: string,
  libs: ProceduralMaterialLibrary,
  acc: EquipmentAccentMats
) {
  const tier = getEquipmentVisualTier(shieldId);
  const trimMat = getTierMetalMat(tier, libs);
  const rivetGeo = cachedGeo('eq_shield_rivet', () => new THREE.SphereGeometry(0.015, 6, 5));
  const count = tier === 'basic' ? 4 : tier === 'mid' ? 6 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const stud = new THREE.Mesh(rivetGeo, trimMat);
    stud.position.set(-0.044, 0.05 + Math.sin(a) * 0.25, Math.cos(a) * 0.17);
    g.add(stud);
  }
  if (tier === 'rare' || tier === 'epic' || tier === 'legendary') {
    const bossGem = new THREE.Mesh(
      cachedGeo('eq_shield_boss_gem', () => new THREE.OctahedronGeometry(0.036, 0)),
      getTierRuneMat(tier, acc)
    );
    bossGem.scale.set(0.55, 1.0, 1.0);
    bossGem.position.set(-0.072, 0.09, 0);
    g.add(bossGem);
  }
  if (tier === 'epic' || tier === 'legendary') {
    const crestRing = new THREE.Mesh(
      cachedGeo('eq_shield_crest_ring', () => new THREE.TorusGeometry(0.115, 0.009, 6, 16)),
      tier === 'legendary' ? acc.legendaryCore : libs.goldMetal
    );
    crestRing.rotation.y = Math.PI / 2;
    crestRing.position.set(-0.048, 0.09, 0);
    g.add(crestRing);
  }
}

export function buildWeaponMeshGroup(
  weaponId: string,
  libs: ProceduralMaterialLibrary,
  lowDetail = false
): BuiltWeaponResult {
  const acc = getAccentMats(libs);
  const g = new THREE.Group();
  const detailSuffix = lowDetail ? '_ld' : '_hd';

  // --- BOWS & CROSSBOWS (Parameterized Family Builder) ---
  if (
    weaponId === 'bow' ||
    weaponId === 'elvish_bow' ||
    weaponId === 'composite_hornbow' ||
    weaponId === 'windforce_longbow' ||
    weaponId === 'sovereign_warbow' ||
    weaponId === 'shadowfang_bow'
  ) {
    const isHorn = weaponId === 'composite_hornbow';
    const isElvish = weaponId === 'elvish_bow';
    const isWindforce = weaponId === 'windforce_longbow';
    const isSovereign = weaponId === 'sovereign_warbow';
    const isShadowfang = weaponId === 'shadowfang_bow';
    const tier = isShadowfang ? 5 : isSovereign ? 4 : isWindforce ? 3 : isHorn || isElvish ? 2 : 1;

    const bowMat = isShadowfang
      ? libs.obsidianSteel
      : isSovereign
      ? libs.darkLeatherMat
      : isWindforce
      ? libs.silverSteel
      : isHorn
      ? libs.weatheredBoneMat
      : isElvish
      ? libs.timber
      : libs.bark;
    const h = isShadowfang ? 0.72 : isSovereign || isWindforce ? 0.7 : isHorn ? 0.64 : isElvish ? 0.6 : 0.54;
    const limbTubeSegs = lowDetail ? 12 : 18;
    const limbRadSegs = lowDetail ? 6 : 8;

    // Tier-distinct limb curves: D-stave -> leaf-recurve -> deep setback Asiatic hornbow -> heavy warbow/blade-bow
    const limbPts: [number, number, number][] = isHorn
      ? [
          [0, -h, -0.2],
          [0, -h * 0.78, 0.06],
          [0, -h * 0.42, 0.14],
          [0, -h * 0.14, -0.02],
          [0, 0, 0.012],
          [0, h * 0.14, -0.02],
          [0, h * 0.42, 0.14],
          [0, h * 0.78, 0.06],
          [0, h, -0.2],
        ]
      : tier >= 3
      ? [
          [0, -h, -0.19],
          [0, -h * 0.72, 0.07],
          [0, -h * 0.32, 0.13],
          [0, 0, 0.018],
          [0, h * 0.32, 0.13],
          [0, h * 0.72, 0.07],
          [0, h, -0.19],
        ]
      : isElvish
      ? [
          [0, -h, -0.15],
          [0, -h * 0.62, 0.08],
          [0, -h * 0.25, 0.08],
          [0, 0, 0.015],
          [0, h * 0.25, 0.08],
          [0, h * 0.62, 0.08],
          [0, h, -0.15],
        ]
      : [
          [0, -h, -0.125],
          [0, -h * 0.52, 0.065],
          [0, 0, 0.012],
          [0, h * 0.52, 0.065],
          [0, h, -0.125],
        ];

    const limbGeo = cachedGeo(`bow_limb_v3_${weaponId}${detailSuffix}`, () =>
      createTaperedTubeGeo(
        limbPts,
        tier >= 4 ? 0.02 : tier >= 2 ? 0.016 : 0.014,
        0.008,
        limbTubeSegs,
        limbRadSegs,
        (t) => 0.38 + Math.sin(t * Math.PI) * 0.62
      )
    );
    const limbs = new THREE.Mesh(limbGeo, bowMat);
    limbs.castShadow = true;

    // Laminated backing strip along outer limb face on Tier 2+ for material contrast
    if (tier >= 2 && !lowDetail) {
      const backingMat = isShadowfang
        ? libs.bladeDamascusMat
        : isSovereign
        ? libs.goldMetal
        : isWindforce
        ? libs.timber
        : isHorn
        ? libs.darkLeatherMat
        : libs.mossBarkMat;
      const backingGeo = cachedGeo(`bow_backing_v3_${weaponId}`, () =>
        createTaperedTubeGeo(
          limbPts.map(([px, py, pz]) => [px, py, pz + 0.009] as [number, number, number]),
          0.012,
          0.004,
          14,
          5,
          (t) => Math.sin(t * Math.PI)
        )
      );
      g.add(new THREE.Mesh(backingGeo, backingMat));
    }

    // Ergonomic sculpted riser grip + arrow rest shelf
    const riserGeo = cachedGeo(`bow_riser_v3_${tier}${detailSuffix}`, () =>
      createOrganicLoftGeo(
        [
          { pos: [0, -0.11, 0.012], rx: 0.02, rz: 0.028 },
          { pos: [0, -0.045, 0.015], rx: 0.026, rz: 0.036 },
          { pos: [0, 0.02, 0.018], rx: 0.029, rz: 0.038, frontBulge: 0.012 },
          { pos: [0, 0.085, 0.014], rx: 0.024, rz: 0.034 },
          { pos: [0, 0.125, 0.01], rx: 0.019, rz: 0.026 },
        ],
        lowDetail ? 6 : 8
      )
    );
    const riser = new THREE.Mesh(
      riserGeo,
      isShadowfang ? libs.crimsonSteel : isSovereign ? libs.crimsonSteel : libs.darkLeatherMat
    );

    // Arrow rest / cutout sight bracket on Tier 2+
    const ferruleMat =
      isShadowfang || isSovereign || isHorn ? libs.goldMetal : isWindforce ? libs.silverSteel : isElvish ? libs.bronzeMetal : libs.darkIron;
    const shelfMesh = new THREE.Mesh(
      cachedGeo('bow_shelf_v3', () => new THREE.BoxGeometry(0.038, 0.014, 0.044)),
      ferruleMat
    );
    shelfMesh.position.set(0.022, 0.028, 0.022);
    g.add(shelfMesh);

    const ferruleGeo = cachedGeo('bow_ferrule_v3', () => new THREE.CylinderGeometry(0.025, 0.022, 0.026, 8));
    for (const sy of [-0.115, 0.125]) {
      const fer = new THREE.Mesh(ferruleGeo, ferruleMat);
      fer.position.set(0, sy, 0.014);
      g.add(fer);
    }

    // Tier 3-5 silhouette extensions: forward sight-guard, limb-pocket wings, or obsidian outer blades
    if (tier >= 3) {
      const wingMat = isShadowfang ? libs.bladeDamascusMat : isSovereign ? libs.goldMetal : libs.silverSteel;
      const limbBladeGeo = cachedGeo(`bow_wing_v3_${tier}`, () =>
        createBeveledSwordBladeGeo(tier >= 5 ? 0.24 : 0.16, tier >= 5 ? 0.052 : 0.038, 0.1, 0.008)
      );
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(limbBladeGeo, wingMat);
        wing.position.set(0, s * h * 0.56, 0.085);
        wing.rotation.x = s * -0.95;
        g.add(wing);
      }
      if (isShadowfang || isSovereign) {
        const focusCrystal = new THREE.Mesh(
          cachedGeo('bow_riser_gem_v3', () => createFacetedGemGeo(0.026, 1.5, 6)),
          isShadowfang ? acc.amethystGem : acc.rubyGem
        );
        focusCrystal.position.set(0, 0.078, 0.052);
        focusCrystal.rotation.x = 0.25;
        g.add(focusCrystal);
      }
    }

    const strAnchorZ = isHorn ? -0.195 : tier >= 3 ? -0.185 : isElvish ? -0.145 : -0.12;
    const stringGeo = cachedGeo(`bow_string_v3_${weaponId}`, () =>
      createTaperedTubeGeo(
        [
          [0, -h, strAnchorZ],
          [0, 0, strAnchorZ],
          [0, h, strAnchorZ],
        ],
        0.0042,
        0.0042,
        6,
        4
      )
    );
    const bowString = new THREE.Mesh(
      stringGeo,
      isShadowfang ? acc.amethystGem : isWindforce ? acc.vortexGem : acc.bowstring
    );
    bowString.name = 'bowString';
    bowString.userData.baseZ = strAnchorZ;

    // Nocked arrow group
    const drawnAmmo = new THREE.Group();
    drawnAmmo.name = 'drawnAmmo';

    const arrowShaft = new THREE.Mesh(
      cachedGeo('nocked_arrow_shaft_v3', () =>
        createTaperedTubeGeo(
          [
            [0.026, 0.028, strAnchorZ - 0.015],
            [0.026, 0.028, 0.54],
          ],
          0.0068,
          0.0055,
          4,
          6
        )
      ),
      isShadowfang ? libs.obsidianSteel : isSovereign ? libs.goldMetal : libs.timber
    );
    const arrowhead = new THREE.Mesh(
      cachedGeo('nocked_arrow_head_v3', () =>
        createForgedSwordBladeGeo({ length: 0.115, baseWidth: 0.042, tipLength: 0.095, thickness: 0.007, fuller: false, slices: 5 })
      ),
      isShadowfang
        ? acc.amethystGem
        : isWindforce
        ? acc.sapphireGem
        : isHorn || isSovereign
        ? libs.goldMetal
        : libs.bladeDamascusMat
    );
    arrowhead.position.set(0.026, 0.028, 0.48);

    const vaneMat = isElvish ? acc.fletchGreen : acc.fletchRed;
    const vaneGeo = cachedGeo('arrow_vane_v3', () => new THREE.PlaneGeometry(0.095, 0.032));
    for (const ang of [0, 2.09, 4.18]) {
      const vane = new THREE.Mesh(vaneGeo, vaneMat);
      vane.position.set(0.026, 0.028, strAnchorZ + 0.05);
      vane.rotation.y = Math.PI / 2;
      vane.rotation.x = ang;
      drawnAmmo.add(vane);
    }
    drawnAmmo.add(arrowShaft, arrowhead);

    // Carved horn / siyah tip caps on all bows (tier changes shape & finish)
    const tipMat = isShadowfang
      ? acc.amethystGem
      : isSovereign
      ? libs.goldMetal
      : isWindforce
      ? acc.sapphireGem
      : isHorn
      ? libs.boneMat
      : isElvish
      ? libs.emeraldScaleMat
      : libs.weatheredBoneMat;
    const nockGeo = cachedGeo(`bow_nock_tip_v3_${tier >= 2 ? 'recurve' : 'self'}`, () =>
      createTaperedTubeGeo(
        tier >= 2
          ? [
              [0, 0, 0],
              [0, 0.04, -0.04],
              [0, 0.082, -0.092],
            ]
          : [
              [0, 0, 0],
              [0, 0.042, -0.028],
            ],
        0.016,
        0.005,
        5,
        6
      )
    );
    for (const s of [-1, 1]) {
      const nock = new THREE.Mesh(nockGeo, tipMat);
      nock.position.set(0, s * h * 0.94, strAnchorZ + 0.028);
      if (s < 0) nock.scale.y = -1;
      g.add(nock);
    }

    g.add(limbs, riser, bowString, drawnAmmo);
    tryHydrateWeaponGltf(weaponId, g);
    return { group: g, hand: 'left', bowString, drawnAmmo };
  }

  if (weaponId === 'crossbow' || weaponId === 'arbalest_of_dawn' || weaponId === 'starlight_crossbow') {
    const isDawn = weaponId === 'arbalest_of_dawn';
    const isStar = weaponId === 'starlight_crossbow';
    const stock = new THREE.Mesh(
      cachedGeo('xbow_stock', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0, -0.26], rx: 0.038, rz: 0.065 },
            { pos: [0, 0.02, 0.06], rx: 0.045, rz: 0.052 },
            { pos: [0, 0.025, 0.44], rx: 0.036, rz: 0.042 },
          ],
          8,
          'z'
        )
      ),
      isStar ? libs.obsidianSteel : isDawn ? libs.crimsonSteel : libs.timber
    );
    stock.castShadow = true;

    const prod = new THREE.Mesh(
      cachedGeo('xbow_prod', () =>
        createTaperedTubeGeo(
          [
            [-0.42, 0.03, 0.24],
            [-0.2, 0.03, 0.43],
            [0, 0.03, 0.46],
            [0.2, 0.03, 0.43],
            [0.42, 0.03, 0.24],
          ],
          0.02,
          0.02,
          12,
          6,
          (t) => 0.45 + Math.sin(t * Math.PI) * 0.55
        )
      ),
      isStar ? acc.sapphireGem : isDawn ? libs.goldMetal : libs.steelMetal
    );
    prod.castShadow = true;

    const stringMesh = new THREE.Mesh(
      cachedGeo('xbow_string', () =>
        createTaperedTubeGeo(
          [
            [-0.4, 0.03, 0.24],
            [0, 0.03, 0.06],
            [0.4, 0.03, 0.24],
          ],
          0.008,
          0.008,
          6,
          4
        )
      ),
      isStar ? acc.vortexGem : isDawn ? acc.legendaryCore : acc.bowstring
    );

    const stirrup = new THREE.Mesh(
      cachedGeo('xbow_stirrup', () => new THREE.TorusGeometry(0.065, 0.012, 5, 10)),
      isDawn ? libs.goldMetal : libs.darkIron
    );
    stirrup.rotation.x = Math.PI / 2;
    stirrup.position.set(0, 0.02, 0.5);

    const boltShaft = new THREE.Mesh(
      cachedGeo('xbow_bolt', () => new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6)),
      isStar ? acc.vortexGem : isDawn ? acc.legendaryCore : libs.silverSteel
    );
    boltShaft.rotation.x = Math.PI / 2;
    boltShaft.position.set(0, 0.062, 0.28);

    const latch = new THREE.Mesh(
      cachedGeo('xbow_latch', () => new THREE.BoxGeometry(0.04, 0.03, 0.1)),
      isStar ? libs.silverSteel : libs.bronzeMetal
    );
    latch.position.set(0, 0.04, 0.05);

    g.add(stock, prod, stringMesh, stirrup, boltShaft, latch);
    return { group: g, hand: 'right' };
  }

  // --- SPEARS & THROWING WEAPONS (1H Paladin Ranged) ---
  if (weaponId === 'hunting_spear' || weaponId === 'elven_javelin') {
    const isElven = weaponId === 'elven_javelin';
    const shaft = new THREE.Mesh(
      cachedGeo(`spear_shaft_${weaponId}`, () =>
        createTaperedTubeGeo(
          [
            [0, 0, -0.58],
            [0, 0, 0.92],
          ],
          0.028,
          0.024,
          6,
          7
        )
      ),
      isElven ? libs.goldMetal : libs.timber
    );
    shaft.castShadow = true;
    const tip = new THREE.Mesh(
      cachedGeo(`spear_tip_${weaponId}`, () => createBeveledSwordBladeGeo(0.36, 0.095, 0.28, 0.016)),
      isElven ? acc.emeraldGem : libs.steelMetal
    );
    tip.position.set(0, 0, 0.88);
    const grip = new THREE.Mesh(
      cachedGeo('spear_grip', () => new THREE.CylinderGeometry(0.034, 0.034, 0.24, 8)),
      libs.leatherMat
    );
    grip.rotation.x = Math.PI / 2;
    g.add(shaft, tip, grip);
    return { group: g, hand: 'right' };
  }

  if (weaponId === 'royal_throwing_knives' || weaponId === 'enchanted_shuriken') {
    const isStar = weaponId === 'enchanted_shuriken';
    if (isStar) {
      const ring = new THREE.Mesh(
        cachedGeo('shuriken_ring', () => new THREE.TorusGeometry(0.075, 0.018, 6, 12)),
        libs.goldMetal
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0, 0.14);
      const bladeGeo = cachedGeo('shuriken_point', () => createBeveledSwordBladeGeo(0.16, 0.06, 0.14, 0.01));
      for (let i = 0; i < 4; i++) {
        const pt = new THREE.Mesh(bladeGeo, acc.legendaryCore);
        pt.position.set(0, 0, 0.14);
        pt.rotation.y = (i / 4) * Math.PI * 2;
        g.add(pt);
      }
      g.add(ring);
    } else {
      const bladeGeo = cachedGeo('tknife_blade', () => createBeveledSwordBladeGeo(0.34, 0.058, 0.12, 0.01));
      for (const s of [-0.18, 0, 0.18]) {
        const knife = new THREE.Mesh(bladeGeo, libs.silverSteel);
        knife.position.set(s * 0.35, 0, 0.06);
        knife.rotation.y = s;
        g.add(knife);
      }
    }
    return { group: g, hand: 'right' };
  }

  // --- WANDS, RODS & TWO-HANDED ARCHSTAVES ---
  if (
    weaponId === 'wand_of_vortex' ||
    weaponId === 'ember_wand' ||
    weaponId === 'chronoweaver_wand' ||
    weaponId === 'wand_of_inferno' ||
    weaponId === 'glacial_wand' ||
    weaponId === 'snakebite_rod' ||
    weaponId === 'verdant_rod' ||
    weaponId === 'hailstorm_rod' ||
    weaponId === 'astral_staff' ||
    weaponId === 'voidfire_archstaff' ||
    weaponId === 'elderbranch_staff' ||
    weaponId === 'frostbloom_staff' ||
    weaponId === 'yggdrasil_staff' ||
    weaponId === 'hellfire_staff' ||
    weaponId === 'voidcrest_staff'
  ) {
    const isTwoHandStaff =
      weaponId === 'astral_staff' ||
      weaponId === 'voidfire_archstaff' ||
      weaponId === 'elderbranch_staff' ||
      weaponId === 'frostbloom_staff' ||
      weaponId === 'yggdrasil_staff' ||
      weaponId === 'hellfire_staff' ||
      weaponId === 'voidcrest_staff';
    const isDruidRod =
      weaponId === 'snakebite_rod' ||
      weaponId === 'verdant_rod' ||
      weaponId === 'hailstorm_rod' ||
      weaponId === 'elderbranch_staff' ||
      weaponId === 'frostbloom_staff' ||
      weaponId === 'yggdrasil_staff';
    const isInferno =
      weaponId === 'wand_of_inferno' ||
      weaponId === 'ember_wand' ||
      weaponId === 'voidfire_archstaff' ||
      weaponId === 'hellfire_staff';
    const isHailstorm =
      weaponId === 'hailstorm_rod' || weaponId === 'glacial_wand' || weaponId === 'frostbloom_staff';
    const isVortex =
      weaponId === 'wand_of_vortex' ||
      weaponId === 'astral_staff' ||
      weaponId === 'chronoweaver_wand' ||
      weaponId === 'voidcrest_staff';
    const isTopTier =
      weaponId === 'voidcrest_staff' ||
      weaponId === 'voidfire_archstaff' ||
      weaponId === 'hellfire_staff' ||
      weaponId === 'yggdrasil_staff';
    const shaftMat = isHailstorm
      ? libs.silverSteel
      : isInferno || weaponId === 'voidcrest_staff'
      ? libs.obsidianSteel
      : isVortex
      ? libs.darkLeatherMat
      : weaponId === 'yggdrasil_staff'
      ? libs.timber
      : libs.bark;

    const staffInner = new THREE.Group();
    staffInner.rotation.x = 0.2;

    const topY = isTwoHandStaff ? 1.18 : 0.88;
    const botY = isTwoHandStaff ? -0.78 : -0.64;
    const shaftSegs = lowDetail ? 8 : 12;
    const shaftRad = lowDetail ? 6 : 7;

    const shaft = new THREE.Mesh(
      cachedGeo(`${isDruidRod ? 'druid' : 'arcane'}_shaft_v3_${isTwoHandStaff ? '2h' : '1h'}${detailSuffix}`, () =>
        createTaperedTubeGeo(
          isDruidRod
            ? [
                [0, botY, 0],
                [0.016, -0.26, -0.014],
                [-0.018, 0.24, 0.016],
                [0.024, topY * 0.72, -0.012],
                [-0.028, topY - 0.05, 0.022],
                [0.012, topY + 0.04, 0.01],
              ]
            : [
                [0, botY, 0],
                [0.008, -0.26, -0.006],
                [-0.006, 0.24, 0.008],
                [0, topY, 0],
              ],
          isTwoHandStaff ? 0.025 : 0.021,
          isTwoHandStaff ? 0.018 : 0.016,
          shaftSegs,
          shaftRad
        )
      ),
      shaftMat
    );
    shaft.castShadow = true;

    // Wrapped leather grip with rib rings
    const gripWrap = new THREE.Mesh(
      cachedGeo(`caster_grip_v3${detailSuffix}`, () => createWrappedGripGeo(-0.12, 0.12, 0.024, 0.024, 5, lowDetail ? 6 : 7)),
      libs.darkLeatherMat
    );
    gripWrap.rotation.x = Math.PI / 2;

    const headMetalMat = isHailstorm ? libs.silverSteel : isDruidRod ? libs.bronzeMetal : libs.goldMetal;
    const buttCap = new THREE.Mesh(
      cachedGeo('caster_butt_v3', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.04, 0], rx: 0.025, rz: 0.025 },
            { pos: [0, 0.0, 0], rx: 0.028, rz: 0.028 },
            { pos: [0, -0.06, 0], rx: 0.007, rz: 0.007 },
          ],
          6
        )
      ),
      headMetalMat
    );
    buttCap.position.set(0, botY - 0.015, 0);

    // Fluted ferrule rings along upper shaft on Two-Handed / Top-Tier staves
    if (isTwoHandStaff) {
      const bandGeo = cachedGeo('caster_band_v3', () => new THREE.TorusGeometry(0.025, 0.006, 4, 8));
      for (const ry of [0.35, topY - 0.22]) {
        const band = new THREE.Mesh(bandGeo, headMetalMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, ry, 0);
        staffInner.add(band);
      }
    }

    const collar = new THREE.Mesh(
      cachedGeo(`${isDruidRod ? 'druid' : 'arcane'}_collar_v3_${isTwoHandStaff ? '2h' : '1h'}`, () =>
        createOrganicLoftGeo(
          [
            { pos: [0, topY - 0.08, 0.005], rx: 0.024, rz: 0.024 },
            { pos: [0, topY - 0.01, 0.005], rx: 0.044, rz: 0.044 },
            { pos: [0, topY + 0.025, 0.005], rx: 0.056, rz: 0.056 },
            { pos: [0, topY + 0.055, 0.005], rx: 0.034, rz: 0.034 },
          ],
          lowDetail ? 6 : 7
        )
      ),
      headMetalMat
    );

    const gemMat =
      weaponId === 'chronoweaver_wand' || weaponId === 'voidcrest_staff'
        ? acc.amethystGem
        : isInferno
        ? acc.infernoGem
        : isHailstorm
        ? acc.sapphireGem
        : isVortex
        ? acc.vortexGem
        : acc.emeraldGem;

    const crystalGeo = cachedGeo(`caster_gem_v3_${isTwoHandStaff ? '2h' : '1h'}${detailSuffix}`, () =>
      createFacetedGemGeo(isTwoHandStaff ? 0.072 : 0.054, isTwoHandStaff ? 1.75 : 1.55, lowDetail ? 6 : 7)
    );

    if (isDruidRod) {
      // Sculpted asymmetrical crooked bough cradling a faceted nature/frost prism + sprouting leaves or frost-petals
      const crook = new THREE.Mesh(
        cachedGeo(`druid_crook_v3_${isTwoHandStaff ? '2h' : '1h'}${detailSuffix}`, () =>
          createTaperedTubeGeo(
            [
              [0.01, topY + 0.02, 0.005],
              [0.095, topY + 0.14, 0.026],
              [0.05, topY + 0.31, -0.02],
              [-0.075, topY + 0.28, -0.01],
              [-0.068, topY + 0.15, 0.032],
            ],
            0.024,
            0.006,
            lowDetail ? 10 : 12,
            lowDetail ? 5 : 6
          )
        ),
        isHailstorm ? libs.silverSteel : libs.mossBarkMat
      );
      crook.castShadow = true;

      const secondaryTwig = new THREE.Mesh(
        cachedGeo(`druid_twig_v3${detailSuffix}`, () =>
          createTaperedTubeGeo(
            [
              [-0.012, topY + 0.02, 0.005],
              [-0.088, topY + 0.13, -0.022],
              [-0.042, topY + 0.22, 0.012],
            ],
            0.016,
            0.005,
            7,
            5
          )
        ),
        isHailstorm ? libs.frostRockMat : libs.bark
      );
      const orb = new THREE.Mesh(crystalGeo, gemMat);
      orb.position.set(0.0, topY + 0.17, 0.005);
      staffInner.add(crook, secondaryTwig, orb);

      // Sprouting leaf fins / frost petals / yggdrasil sacred halo
      if (isTwoHandStaff) {
        const leafGeo = cachedGeo('druid_petal_v3', () =>
          createBeveledSwordBladeGeo(0.11, 0.036, 0.07, 0.005)
        );
        const petalMat = isHailstorm ? libs.frostRockMat : libs.leafFoliageMat;
        for (let i = 0; i < 3; i++) {
          const petal = new THREE.Mesh(leafGeo, petalMat);
          const ang = (i / 3) * Math.PI * 2 + 0.4;
          petal.position.set(Math.cos(ang) * 0.042, topY + 0.065, 0.005 + Math.sin(ang) * 0.042);
          petal.rotation.y = ang;
          petal.rotation.x = -0.65;
          staffInner.add(petal);
        }
        if (weaponId === 'yggdrasil_staff') {
          const halo = new THREE.Mesh(
            cachedGeo('ygg_halo_v3', () => new THREE.TorusGeometry(0.165, 0.011, 5, 14)),
            libs.goldMetal
          );
          halo.position.set(0, topY + 0.17, 0.005);
          halo.rotation.x = 0.25;
          staffInner.add(halo);
        }
      }
    } else {
      // Arcane / Inferno staves: tier-driven silhouette (claws -> dual gimbal astrolabe -> crescent moonblade horns)
      const isCrescent = weaponId === 'voidcrest_staff';
      const isTrident = weaponId === 'hellfire_staff' || weaponId === 'voidfire_archstaff';
      const clawCount = isCrescent ? 2 : isTwoHandStaff ? 4 : 3;
      const clawGeo = cachedGeo(
        `caster_claw_v3_${isCrescent ? 'horn' : isTwoHandStaff ? '2h' : '1h'}${detailSuffix}`,
        () =>
          createTaperedTubeGeo(
            isCrescent
              ? [
                  [0.026, topY + 0.02, 0.005],
                  [0.14, topY + 0.14, 0.005],
                  [0.095, topY + 0.31, 0.005],
                  [0.018, topY + 0.37, 0.005],
                ]
              : isTrident
              ? [
                  [0.026, topY + 0.02, 0.005],
                  [0.125, topY + 0.11, 0.005],
                  [0.085, topY + 0.29, 0.005],
                ]
              : [
                  [0.026, topY + 0.02, 0.005],
                  [0.105, topY + 0.13, 0.005],
                  [0.055, topY + 0.25, 0.005],
                ],
            isCrescent ? 0.022 : 0.016,
            0.004,
            lowDetail ? 6 : 8,
            5
          )
      );
      for (let i = 0; i < clawCount; i++) {
        const claw = new THREE.Mesh(clawGeo, isCrescent ? libs.goldMetal : headMetalMat);
        claw.rotation.y = (i / clawCount) * Math.PI * 2;
        staffInner.add(claw);
      }

      if (isTrident) {
        const centerSpear = new THREE.Mesh(
          cachedGeo('caster_trident_spear_v3', () =>
            createForgedSwordBladeGeo({ length: 0.17, baseWidth: 0.044, tipLength: 0.11, thickness: 0.01, fuller: false, slices: 6 })
          ),
          libs.bladeDamascusMat
        );
        centerSpear.position.set(0, topY + 0.23, 0.005);
        centerSpear.rotation.x = -Math.PI / 2;
        staffInner.add(centerSpear);
      }

      const orb = new THREE.Mesh(crystalGeo, gemMat);
      orb.position.set(0, topY + 0.17, 0.005);

      const haloRing = new THREE.Mesh(
        cachedGeo(`caster_halo_v3_${isTwoHandStaff ? '2h' : '1h'}`, () =>
          new THREE.TorusGeometry(isTwoHandStaff ? 0.14 : 0.105, 0.012, 5, 13)
        ),
        headMetalMat
      );
      haloRing.position.set(0, topY + 0.17, 0.005);
      haloRing.rotation.x = 0.45;
      staffInner.add(orb, haloRing);

      if (isTwoHandStaff) {
        const innerRing = new THREE.Mesh(
          cachedGeo('caster_inner_ring_v3', () => new THREE.TorusGeometry(0.112, 0.008, 4, 12)),
          isTopTier ? gemMat : headMetalMat
        );
        innerRing.position.set(0, topY + 0.17, 0.005);
        innerRing.rotation.y = Math.PI / 2;
        innerRing.rotation.x = -0.45;
        staffInner.add(innerRing);
      }
    }

    staffInner.add(shaft, gripWrap, buttCap, collar);
    g.add(staffInner);
    tryHydrateWeaponGltf(weaponId, g);
    return { group: g, hand: 'right' };
  }

  // --- AXES & SCYTHES ---
  if (
    weaponId === 'hand_axe' ||
    weaponId === 'battle_axe' ||
    weaponId === 'dwarven_axe' ||
    weaponId === 'steel_axe' ||
    weaponId === 'two_handed_axe' ||
    weaponId === 'fire_axe' ||
    weaponId === 'war_axe' ||
    weaponId === 'skullsplitter_axe' ||
    weaponId === 'minotaur_executioner' ||
    weaponId === 'deathcaller_scythe'
  ) {
    const isTwoHand =
      weaponId === 'two_handed_axe' ||
      weaponId === 'war_axe' ||
      weaponId === 'skullsplitter_axe' ||
      weaponId === 'minotaur_executioner' ||
      weaponId === 'deathcaller_scythe';
    const isDoubleBit =
      weaponId === 'battle_axe' ||
      weaponId === 'fire_axe' ||
      weaponId === 'war_axe' ||
      weaponId === 'skullsplitter_axe' ||
      weaponId === 'minotaur_executioner';
    const isFire = weaponId === 'fire_axe';
    const isWar = weaponId === 'war_axe' || weaponId === 'skullsplitter_axe' || weaponId === 'minotaur_executioner';
    const isScythe = weaponId === 'deathcaller_scythe';
    const isHand = weaponId === 'hand_axe';
    const isSteel = weaponId === 'steel_axe';

    const haftLen = isTwoHand ? 1.28 : isHand ? 0.62 : 0.94;
    const haft = new THREE.Mesh(
      cachedGeo(`axe_haft_${isTwoHand ? '2h' : isHand ? '1h_s' : '1h'}`, () =>
        createTaperedTubeGeo(
          [
            [0, 0, -0.2],
            [0, 0.02, haftLen * 0.3],
            [0, -0.01, haftLen],
          ],
          isTwoHand ? 0.04 : 0.034,
          isTwoHand ? 0.036 : 0.03,
          10,
          7
        )
      ),
      isWar || isScythe ? libs.obsidianSteel : isTwoHand ? libs.darkLeatherMat : libs.timber
    );
    haft.castShadow = true;

    const wrap = new THREE.Mesh(
      cachedGeo('axe_wrap', () => new THREE.CylinderGeometry(0.042, 0.04, 0.24, 8)),
      isWar || isScythe ? libs.darkLeatherMat : libs.leatherMat
    );
    wrap.rotation.x = Math.PI / 2;
    wrap.position.set(0, 0, 0.02);

    const bladeMat = isFire
      ? acc.fireAxeMat
      : isScythe
      ? acc.necromancerGlow
      : weaponId === 'minotaur_executioner'
      ? libs.bronzeMetal
      : isWar
      ? libs.obsidianSteel
      : isSteel
      ? libs.silverSteel
      : isTwoHand
      ? libs.steelMetal
      : isHand
      ? libs.darkIron
      : libs.steelMetal;

    if (isScythe) {
      const scytheCurve = new THREE.Mesh(
        cachedGeo('scythe_blade', () =>
          createTaperedTubeGeo(
            [
              [0, 0, haftLen - 0.04],
              [0.24, 0, haftLen + 0.12],
              [0.54, 0, haftLen + 0.02],
              [0.74, 0, haftLen - 0.26],
            ],
            0.055,
            0.008,
            10,
            6
          )
        ),
        bladeMat
      );
      scytheCurve.castShadow = true;
      g.add(haft, wrap, scytheCurve);
      return { group: g, hand: 'right' };
    }

    const bladeH = isWar ? 0.7 : isTwoHand ? 0.66 : isHand ? 0.34 : isDoubleBit ? 0.54 : 0.5;
    const bladeR = isWar ? 0.38 : isTwoHand ? 0.36 : isHand ? 0.2 : 0.31;
    const blade = new THREE.Mesh(
      cachedGeo(`axe_blade_${weaponId}`, () =>
        createBeveledAxeBladeGeo(bladeH, bladeR, isTwoHand ? 0.028 : 0.022, isDoubleBit, isWar)
      ),
      bladeMat
    );
    blade.position.set(0, 0, haftLen - 0.16);
    blade.castShadow = true;

    const collarMat = isWar ? libs.bronzeMetal : isFire || weaponId === 'dwarven_axe' ? libs.goldMetal : libs.darkIron;
    const collar = new THREE.Mesh(
      cachedGeo('axe_collar', () => new THREE.CylinderGeometry(0.056, 0.056, 0.18, 8)),
      collarMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0, haftLen - 0.16);

    g.add(haft, wrap, blade, collar);

    if (!isHand) {
      const finial = new THREE.Mesh(
        cachedGeo('axe_finial', () => createBeveledSwordBladeGeo(0.24, 0.075, 0.2, 0.018)),
        isWar ? libs.bronzeMetal : libs.goldMetal
      );
      finial.position.set(0, 0, haftLen - 0.04);
      g.add(finial);
    }
    if (isWar || weaponId === 'two_handed_axe') {
      const pommelSpike = new THREE.Mesh(
        cachedGeo('axe_pommel_spike', () => new THREE.ConeGeometry(0.042, 0.12, 6)),
        collarMat
      );
      pommelSpike.rotation.x = -Math.PI / 2;
      pommelSpike.position.set(0, 0, -0.24);
      g.add(pommelSpike);
    }

    return { group: g, hand: 'right' };
  }

  // --- CLUBS & HAMMERS (6 distinct silhouettes) ---
  if (
    weaponId === 'wooden_club' ||
    weaponId === 'iron_hammer' ||
    weaponId === 'morning_star' ||
    weaponId === 'battle_hammer' ||
    weaponId === 'skull_staff' ||
    weaponId === 'heavy_war_hammer'
  ) {
    if (weaponId === 'wooden_club') {
      const clubBody = new THREE.Mesh(
        cachedGeo('wooden_club_body', () =>
          createOrganicLoftGeo(
            [
              { pos: [0, 0, -0.18], rx: 0.03, rz: 0.03 },
              { pos: [0, 0, 0.14], rx: 0.04, rz: 0.04 },
              { pos: [0, 0, 0.46], rx: 0.072, rz: 0.072 },
              { pos: [0, 0, 0.78], rx: 0.11, rz: 0.105 },
              { pos: [0, 0, 0.88], rx: 0.065, rz: 0.065 },
            ],
            9,
            'z'
          )
        ),
        libs.bark
      );
      clubBody.castShadow = true;
      const band1 = new THREE.Mesh(
        cachedGeo('club_band1', () => new THREE.TorusGeometry(0.088, 0.016, 6, 10)),
        libs.darkIron
      );
      band1.position.set(0, 0, 0.62);
      const band2 = new THREE.Mesh(
        cachedGeo('club_band2', () => new THREE.TorusGeometry(0.106, 0.016, 6, 10)),
        libs.darkIron
      );
      band2.position.set(0, 0, 0.77);
      g.add(clubBody, band1, band2);
      return { group: g, hand: 'right' };
    }

    if (weaponId === 'morning_star' || weaponId === 'skull_staff') {
      const isOssuary = weaponId === 'skull_staff';
      const haftLen = isOssuary ? 1.15 : 0.86;
      const haft = new THREE.Mesh(
        cachedGeo(`mace_haft_${weaponId}`, () =>
          createTaperedTubeGeo(
            [
              [0, 0, -0.18],
              [0, 0, haftLen],
            ],
            0.036,
            0.032,
            6,
            7
          )
        ),
        isOssuary ? libs.obsidianSteel : libs.timber
      );
      haft.castShadow = true;
      g.add(haft);

      const core = new THREE.Mesh(
        cachedGeo('mace_core', () => new THREE.IcosahedronGeometry(0.15, 1)),
        isOssuary ? libs.boneMat : libs.steelMetal
      );
      core.position.set(0, 0, haftLen + 0.06);
      core.castShadow = true;
      g.add(core);

      if (isOssuary) {
        const soulOrb = new THREE.Mesh(
          cachedGeo('skull_staff_glow', () => new THREE.OctahedronGeometry(0.08, 0)),
          acc.necromancerGlow
        );
        soulOrb.position.set(0, 0.14, haftLen + 0.06);
        g.add(soulOrb);
      }

      const flangeGeo = cachedGeo('mace_flange', () =>
        createBeveledSwordBladeGeo(0.16, 0.06, 0.14, 0.015)
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const flange = new THREE.Mesh(flangeGeo, isOssuary ? libs.darkIron : libs.goldMetal);
        flange.position.set(Math.cos(a) * 0.1, Math.sin(a) * 0.1, haftLen + 0.06);
        flange.rotation.y = Math.PI / 2;
        flange.rotation.x = a;
        g.add(flange);
      }
      return { group: g, hand: 'right' };
    }

    // Hammers: iron_hammer, battle_hammer, heavy_war_hammer
    const isHeavy = weaponId === 'heavy_war_hammer';
    const isBattle = weaponId === 'battle_hammer';
    const haftLen = isHeavy ? 1.24 : isBattle ? 0.96 : 0.82;
    const haft = new THREE.Mesh(
      cachedGeo(`hammer_haft_${weaponId}`, () =>
        createTaperedTubeGeo(
          [
            [0, 0, -0.2],
            [0, 0, haftLen],
          ],
          isHeavy ? 0.044 : 0.036,
          isHeavy ? 0.04 : 0.033,
          6,
          7
        )
      ),
      isHeavy ? libs.darkLeatherMat : libs.timber
    );
    haft.castShadow = true;

    const headMat = isHeavy ? libs.obsidianSteel : isBattle ? libs.silverSteel : libs.darkIron;
    const headLen = isHeavy ? 0.56 : isBattle ? 0.42 : 0.34;
    const headThickness = isHeavy ? 0.24 : isBattle ? 0.18 : 0.15;
    const hammerHead = new THREE.Mesh(
      cachedGeo(`hammer_head_${weaponId}`, () =>
        new THREE.BoxGeometry(headLen, headThickness, headThickness)
      ),
      headMat
    );
    hammerHead.position.set(0, 0, haftLen - 0.05);
    hammerHead.castShadow = true;

    const capMat = isHeavy ? libs.bronzeMetal : isBattle ? libs.goldMetal : libs.steelMetal;
    const capGeo = cachedGeo(`hammer_cap_${weaponId}`, () =>
      new THREE.CylinderGeometry(headThickness * 0.58, headThickness * 0.52, 0.055, 6)
    );
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(s * (headLen * 0.5 + 0.015), 0, haftLen - 0.05);
      g.add(cap);
    }

    if (isBattle || isHeavy) {
      const topSpike = new THREE.Mesh(
        cachedGeo('hammer_top_spike', () => createBeveledSwordBladeGeo(0.24, 0.08, 0.2, 0.02)),
        capMat
      );
      topSpike.position.set(0, 0, haftLen + 0.04);
      g.add(topSpike);
    }

    const grip = new THREE.Mesh(
      cachedGeo('hammer_grip', () => new THREE.CylinderGeometry(0.045, 0.043, 0.25, 8)),
      libs.leatherMat
    );
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0, 0.02);

    g.add(haft, grip, hammerHead);
    return { group: g, hand: 'right' };
  }

  // --- SWORDS & DAGGERS (Parameterized Tier-Differentiated Builder) ---
  const isDagger = weaponId === 'dagger' || weaponId === 'venomfang_dagger';
  const isCutlass = weaponId === 'corsair_cutlass';
  const isShort = weaponId === 'short_sword' || isCutlass;
  const isLong = weaponId === 'long_sword';
  const isSpike = weaponId === 'spike_sword';
  const isSteel = weaponId === 'steel_sword';
  const isAethersteel = weaponId === 'aethersteel_greatsword';
  const isKraken = weaponId === 'kraken_greatsword';
  const isTwoHand = weaponId === 'two_handed_sword' || isKraken || isAethersteel;
  const isKnight = weaponId === 'knight_sword' || weaponId === 'vampire_fangblade';
  const isBright = weaponId === 'bright_sword' || weaponId === 'frostfire_blade';
  const isDragon = weaponId === 'dragon_slayer';
  const isLegendary = weaponId === 'legendary_sword' || isKraken || isAethersteel;
  const swordTier = isLegendary ? 5 : isDragon || isTwoHand || isBright ? 4 : isKnight ? 3 : isSteel || isSpike || isCutlass ? 2 : 1;

  // Ergonomic leather-wrapped grip along Z
  const gripStartZ = isTwoHand || isDragon || isLegendary ? -0.25 : isDagger ? -0.12 : -0.17;
  const grip = new THREE.Mesh(
    cachedGeo(`sword_grip_v3_${isTwoHand || isDragon || isLegendary ? '2h' : isDagger ? 'dag' : '1h'}${detailSuffix}`, () =>
      createWrappedGripGeo(
        gripStartZ,
        0.04,
        isTwoHand ? 0.022 : 0.02,
        isTwoHand ? 0.025 : 0.023,
        isTwoHand ? 8 : isDagger ? 4 : 6,
        lowDetail ? 6 : 8
      )
    ),
    swordTier >= 3 ? libs.darkLeatherMat : libs.leatherMat
  );

  // Brass/steel wire collar bands at grip ends
  const guardMat = isKraken
    ? libs.weatheredBoneMat
    : swordTier >= 5 || isKnight || isBright
    ? libs.goldMetal
    : isDragon || isSteel
    ? libs.bronzeMetal
    : swordTier === 2
    ? libs.steelMetal
    : libs.darkIron;

  const gripCollarGeo = cachedGeo('sword_grip_collar_v3', () => new THREE.CylinderGeometry(0.027, 0.027, 0.018, 8));
  for (const cz of [gripStartZ + 0.015, 0.032]) {
    const col = new THREE.Mesh(gripCollarGeo, guardMat);
    col.rotation.x = Math.PI / 2;
    col.position.z = cz;
    g.add(col);
  }

  // Tier-distinct Crossguard silhouette
  const guardSpan = isLegendary ? 0.23 : isDragon ? 0.21 : isTwoHand ? 0.18 : isDagger ? 0.078 : isShort ? 0.108 : isKnight ? 0.155 : 0.14;
  const guardPts: [number, number, number][] = isCutlass
    ? [
        [0, -0.025, gripStartZ + 0.01],
        [0.055, -0.01, -0.04],
        [0.068, 0, 0.045],
        [-0.085, 0, 0.055],
      ]
    : swordTier >= 4
    ? [
        [-guardSpan, 0, 0.135],
        [-guardSpan * 0.56, 0, 0.052],
        [0, 0, 0.042],
        [guardSpan * 0.56, 0, 0.052],
        [guardSpan, 0, 0.135],
      ]
    : swordTier >= 3
    ? [
        [-guardSpan, 0, 0.105],
        [-guardSpan * 0.48, 0, 0.048],
        [0, 0, 0.042],
        [guardSpan * 0.48, 0, 0.048],
        [guardSpan, 0, 0.105],
      ]
    : swordTier === 2
    ? [
        [-guardSpan, 0, 0.072],
        [-guardSpan * 0.4, 0, 0.046],
        [0, 0, 0.044],
        [guardSpan * 0.4, 0, 0.046],
        [guardSpan, 0, 0.072],
      ]
    : [
        [-guardSpan, 0, 0.046],
        [0, 0, 0.044],
        [guardSpan, 0, 0.046],
      ];

  const crossguard = new THREE.Mesh(
    cachedGeo(`sword_guard_v3_${weaponId}${detailSuffix}`, () =>
      createTaperedTubeGeo(
        guardPts,
        swordTier >= 4 ? 0.019 : 0.014,
        0.008,
        lowDetail ? 8 : 12,
        lowDetail ? 5 : 6,
        (t) => 0.45 + Math.sin(t * Math.PI) * 0.55
      )
    ),
    guardMat
  );

  // Forged quillon finial studs on crossguard tips for realistic blacksmith silhouette
  if (!lowDetail && !isCutlass) {
    const capGeo = cachedGeo('sword_quillon_cap_v3', () => new THREE.SphereGeometry(0.018, 7, 6));
    const endTipZ = swordTier >= 4 ? 0.135 : swordTier >= 3 ? 0.105 : swordTier === 2 ? 0.072 : 0.046;
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, guardMat);
      cap.scale.setScalar(swordTier >= 4 ? 1.18 : 0.92);
      cap.position.set(s * guardSpan, 0, endTipZ);
      g.add(cap);
    }
  }

  // Sculpted beveled rain-guard / hilt chape seating blade cleanly into guard
  const rainGuard = new THREE.Mesh(
    cachedGeo(`sword_rainguard_v3_${swordTier >= 3 ? 'arched' : 'std'}`, () =>
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0.035], rx: swordTier >= 3 ? 0.056 : 0.044, rz: 0.022 },
          { pos: [0, 0, 0.058], rx: swordTier >= 3 ? 0.048 : 0.038, rz: 0.018 },
          { pos: [0, 0, 0.088], rx: swordTier >= 3 ? 0.026 : 0.018, rz: 0.01 },
        ],
        6,
        'z'
      )
    ),
    isKnight || isBright || isLegendary ? libs.goldMetal : guardMat
  );

  const bladeLen = isAethersteel
    ? 1.3
    : isKraken
    ? 1.26
    : isLegendary
    ? 1.2
    : isDragon
    ? 1.14
    : isTwoHand
    ? 1.08
    : isKnight || isBright
    ? 0.94
    : isSteel || isLong
    ? 0.88
    : isDagger
    ? 0.44
    : isShort
    ? 0.7
    : 0.84;
  const bladeWidth = isAethersteel
    ? 0.112
    : isKraken
    ? 0.108
    : isLegendary
    ? 0.098
    : isDragon
    ? 0.096
    : isTwoHand
    ? 0.086
    : isDagger
    ? 0.048
    : isShort
    ? 0.072
    : isLong
    ? 0.06
    : 0.068;

  const bladeMat = isAethersteel
    ? acc.sunsteelBlade
    : isKraken
    ? libs.obsidianSteel
    : weaponId === 'vampire_fangblade'
    ? libs.crimsonSteel
    : weaponId === 'venomfang_dagger'
    ? libs.emeraldScaleMat
    : weaponId === 'frostfire_blade'
    ? acc.sunsteelBlade
    : isBright
    ? acc.sunsteelBlade
    : isLegendary
    ? libs.silverSteel
    : isDragon
    ? libs.obsidianSteel
    : swordTier >= 2
    ? libs.bladeDamascusMat
    : libs.steelMetal;

  const blade = new THREE.Mesh(
    cachedGeo(`sword_blade_v3_${weaponId}${detailSuffix}`, () =>
      createForgedSwordBladeGeo({
        length: bladeLen,
        baseWidth: bladeWidth,
        tipLength: isShort ? 0.16 : 0.24,
        thickness: isDragon || isLegendary ? 0.024 : 0.018,
        fuller: !isDagger,
        fullerLenFrac: isTwoHand ? 0.66 : 0.62,
        singleEdgedCurve: isCutlass ? 0.12 : 0,
        flambergeWaves: isAethersteel ? 2.5 : 0,
        slices: lowDetail ? 9 : 14,
      })
    ),
    bladeMat
  );
  blade.position.set(0, 0, 0.056);
  blade.castShadow = true;

  // Tier 2+ structural accents (parrying schilt lugs on 2H/Dragon, quillon wings on Knight/Legendary, recessed rune spine on Tier 4/5)
  if (isSpike || swordTier >= 4) {
    const lugGeo = cachedGeo('sword_ricasso_lug_v3', () => new THREE.ConeGeometry(0.015, 0.042, 4));
    const lugCount = isSpike ? 3 : 1;
    const lugMat = isDragon ? libs.bronzeMetal : isAethersteel ? libs.goldMetal : libs.darkIron;
    for (let i = 0; i < lugCount; i++) {
      const zPos = isSpike ? 0.2 + i * 0.13 : 0.18;
      for (const s of [-1, 1]) {
        const lug = new THREE.Mesh(lugGeo, lugMat);
        lug.rotation.z = -s * (Math.PI / 2 - 0.32);
        lug.position.set(s * (bladeWidth * 0.48), 0, zPos);
        g.add(lug);
      }
    }
  }

  // Subtle metallic/magical inlay core on Knight (gold fuller accent), Dragon Slayer (crimson/ember rune ridge), Legendary (crystal core)
  if (swordTier >= 3 && !isCutlass) {
    const inlayMat = isAethersteel || isKraken
      ? acc.vortexGem
      : weaponId === 'frostfire_blade'
      ? acc.infernoGem
      : isDragon || weaponId === 'vampire_fangblade'
      ? libs.crimsonSteel
      : libs.goldMetal;
    const inlay = new THREE.Mesh(
      cachedGeo(`sword_inlay_v3_${weaponId}`, () =>
        createTaperedTubeGeo(
          [
            [0, 0, 0.09],
            [0, 0, 0.09 + bladeLen * 0.48],
          ],
          0.0055,
          0.0028,
          6,
          4
        )
      ),
      inlayMat
    );
    g.add(inlay);
  }

  // Faceted / Wheel Pommel (shape scales by tier!)
  const pommel = new THREE.Mesh(
    cachedGeo(`sword_pommel_v3_${swordTier >= 3 ? 'scent' : 'wheel'}`, () =>
      swordTier >= 3
        ? createFacetedGemGeo(0.036, 1.35, 6)
        : new THREE.CylinderGeometry(0.034, 0.03, 0.026, 8)
    ),
    isLegendary || isKnight || isBright ? libs.goldMetal : isDragon ? libs.bronzeMetal : libs.steelMetal
  );
  pommel.rotation.x = Math.PI / 2;
  pommel.position.set(0, 0, gripStartZ - 0.022);

  if (swordTier >= 3) {
    const pommelGem = new THREE.Mesh(
      cachedGeo('sword_pommel_gem_v3', () => createFacetedGemGeo(0.017, 1.3, 6)),
      isAethersteel || isLegendary ? acc.sapphireGem : isDragon || weaponId === 'vampire_fangblade' ? acc.rubyGem : libs.goldMetal
    );
    pommelGem.rotation.x = Math.PI / 2;
    pommelGem.position.set(0, 0, gripStartZ - 0.056);
    g.add(pommelGem);
  }

  if (isDragon || isLegendary || weaponId === 'frostfire_blade') {
    const coreGem = new THREE.Mesh(
      cachedGeo('sword_guard_gem_v3', () => createFacetedGemGeo(0.024, 1.25, 6)),
      isAethersteel || isKraken
        ? acc.vortexGem
        : weaponId === 'frostfire_blade'
        ? acc.infernoGem
        : isLegendary
        ? acc.sapphireGem
        : acc.rubyGem
    );
    coreGem.position.set(0, 0, 0.06);
    g.add(coreGem);

    const wingGeo = cachedGeo('sword_guard_wing_v3', () =>
      createForgedSwordBladeGeo({ length: 0.145, baseWidth: 0.044, tipLength: 0.1, thickness: 0.01, fuller: false, slices: 6 })
    );
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(
        wingGeo,
        isAethersteel ? acc.vortexGem : isKraken ? libs.weatheredBoneMat : isDragon ? libs.bronzeMetal : libs.goldMetal
      );
      wing.position.set(s * (guardSpan * 0.88), 0, 0.125);
      wing.rotation.y = -s * 0.55;
      g.add(wing);
    }
  }

  g.add(grip, crossguard, rainGuard, blade, pommel);
  applyWeaponCraftTier(g, weaponId, libs, acc);
  tryHydrateWeaponGltf(weaponId, g);
  return { group: g, hand: 'right' };
}

export function attachEquipmentWeapon(
  weaponId: string | undefined,
  leftMount: THREE.Group,
  rightMount: THREE.Group,
  libs: ProceduralMaterialLibrary,
  lowDetail = false
): { bowString?: THREE.Mesh; drawnAmmo?: THREE.Group } {
  if (!weaponId || !ITEMS[weaponId]) return {};
  const built = buildWeaponMeshGroup(weaponId, libs, lowDetail);
  const subType = ITEMS[weaponId]?.subType;
  if (built.hand === 'left') {
    // Bow gripped vertically in left hand, angled slightly outward so limbs clear torso & thigh
    built.group.position.set(0.01, -0.02, 0.015);
    built.group.rotation.set(0.08, -0.08, 0.14);
    leftMount.add(built.group);
  } else if (subType === 'wand' || subType === 'rod' || subType === 'staff') {
    // Staff / wand clenched naturally inside right fist
    built.group.position.set(0.012, -0.015, 0.01);
    built.group.rotation.set(0.06, 0.0, -0.08);
    rightMount.add(built.group);
  } else {
    // Melee weapon gripped cleanly in right hand angled forward & slightly outward
    built.group.position.set(0.01, -0.018, 0.02);
    built.group.rotation.set(0.18, 0.14, 0.0);
    rightMount.add(built.group);
  }
  return {
    bowString: built.bowString,
    drawnAmmo: built.drawnAmmo,
  };
}

export function buildShieldMeshGroup(
  shieldId: string,
  libs: ProceduralMaterialLibrary
): THREE.Group {
  const acc = getAccentMats(libs);
  const g = new THREE.Group();

  const addShieldRivetsAndStrap = (
    parent: THREE.Group,
    rivetMat: THREE.Material,
    pts: [number, number, number][],
    withStrap = true
  ) => {
    const rivetGeo = cachedGeo('shield_rivet_v3', () => new THREE.SphereGeometry(0.012, 6, 5));
    for (const [rx, ry, rz] of pts) {
      const r = new THREE.Mesh(rivetGeo, rivetMat);
      r.position.set(rx, ry, rz);
      parent.add(r);
    }
    if (withStrap) {
      const strap = new THREE.Mesh(
        cachedGeo('shield_strap_v2', () => new THREE.BoxGeometry(0.032, 0.18, 0.065)),
        libs.darkLeatherMat
      );
      strap.position.set(0.03, 0.02, 0);
      parent.add(strap);
    }
  };

  if (shieldId === 'wooden_shield') {
    const buckler = new THREE.Mesh(
      cachedGeo('shield_wood_disc_v2', () => new THREE.CylinderGeometry(0.27, 0.27, 0.042, 18)),
      libs.timber
    );
    buckler.rotation.z = Math.PI / 2;
    buckler.castShadow = true;
    const rim = new THREE.Mesh(
      cachedGeo('shield_wood_rim_v2', () => new THREE.TorusGeometry(0.27, 0.024, 8, 18)),
      libs.darkIron
    );
    rim.rotation.y = Math.PI / 2;
    const crossBand = new THREE.Mesh(
      cachedGeo('shield_wood_band_v2', () => new THREE.BoxGeometry(0.048, 0.5, 0.042)),
      libs.darkIron
    );
    const boss = new THREE.Mesh(
      cachedGeo('shield_wood_boss_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0, 0], rx: 0.092, rz: 0.092 },
            { pos: [0, 0.052, 0], rx: 0.056, rz: 0.056 },
            { pos: [0, 0.082, 0], rx: 0.012, rz: 0.012 },
          ],
          10
        )
      ),
      libs.steelMetal
    );
    boss.rotation.z = Math.PI / 2;
    boss.position.x = -0.02;
    const strap = new THREE.Mesh(
      cachedGeo('shield_strap_v2', () => new THREE.BoxGeometry(0.032, 0.18, 0.065)),
      libs.leatherMat
    );
    strap.position.set(0.028, 0, 0);
    g.add(buckler, rim, crossBand, boss, strap);
    addShieldRivetsAndStrap(
      g,
      libs.steelMetal,
      [
        [-0.024, 0.24, 0],
        [-0.024, -0.24, 0],
        [-0.024, 0, 0.24],
        [-0.024, 0, -0.24],
      ],
      false
    );
    return g;
  }

  if (shieldId === 'iron_shield') {
    const frame = new THREE.Mesh(
      cachedGeo('shield_heater_frame_v2', () => createHeraldicShieldGeo(0.44, 0.62, 0.036, 'heater')),
      libs.darkIron
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      cachedGeo('shield_heater_face_v2', () => createHeraldicShieldGeo(0.38, 0.56, 0.046, 'heater')),
      libs.steelMetal
    );
    face.position.x = -0.006;
    const boss = new THREE.Mesh(
      cachedGeo('shield_iron_boss_v2', () => new THREE.SphereGeometry(0.068, 8, 6)),
      libs.darkIron
    );
    boss.scale.set(0.45, 1.0, 1.0);
    boss.position.set(-0.048, 0.06, 0);
    g.add(frame, face, boss);
    addShieldRivetsAndStrap(g, libs.silverSteel, [
      [-0.034, 0.23, 0.15],
      [-0.034, 0.23, -0.15],
      [-0.034, 0.06, 0.165],
      [-0.034, 0.06, -0.165],
      [-0.034, -0.12, 0.105],
      [-0.034, -0.12, -0.105],
    ]);
    return g;
  }

  if (shieldId === 'steel_shield') {
    const frame = new THREE.Mesh(
      cachedGeo('shield_kite_frame_v2', () => createHeraldicShieldGeo(0.46, 0.68, 0.038, 'kite')),
      libs.darkIron
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      cachedGeo('shield_kite_face_v2', () => createHeraldicShieldGeo(0.4, 0.62, 0.046, 'kite')),
      libs.silverSteel
    );
    face.position.x = -0.006;
    const chevron = new THREE.Mesh(
      cachedGeo('shield_steel_chevron_v2', () => new THREE.BoxGeometry(0.02, 0.44, 0.046)),
      libs.bronzeMetal
    );
    chevron.position.set(-0.038, 0.02, 0);
    g.add(frame, face, chevron);
    addShieldRivetsAndStrap(g, libs.goldMetal, [
      [-0.034, 0.26, 0.16],
      [-0.034, 0.26, -0.16],
      [-0.034, 0.07, 0.175],
      [-0.034, 0.07, -0.175],
      [-0.034, -0.14, 0.11],
      [-0.034, -0.14, -0.11],
    ]);
    return g;
  }

  if (shieldId === 'knight_shield') {
    const frame = new THREE.Mesh(
      cachedGeo('shield_heater_frame_v2', () => createHeraldicShieldGeo(0.44, 0.62, 0.036, 'heater')),
      libs.goldMetal
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      cachedGeo('shield_heater_face_v2', () => createHeraldicShieldGeo(0.38, 0.56, 0.046, 'heater')),
      libs.crimsonSteel
    );
    face.position.x = -0.006;
    const crest = new THREE.Mesh(
      cachedGeo('shield_knight_crest_v2', () => new THREE.OctahedronGeometry(0.088, 0)),
      libs.goldMetal
    );
    crest.scale.set(0.42, 1.35, 0.9);
    crest.position.set(-0.045, 0.06, 0);
    g.add(frame, face, crest);
    addShieldRivetsAndStrap(g, libs.goldMetal, [
      [-0.034, 0.23, 0.15],
      [-0.034, 0.23, -0.15],
      [-0.034, 0.06, 0.165],
      [-0.034, 0.06, -0.165],
      [-0.034, -0.12, 0.105],
      [-0.034, -0.12, -0.105],
    ]);
    return g;
  }

  if (shieldId === 'dragon_shield') {
    const frame = new THREE.Mesh(
      cachedGeo('shield_dragon_frame_v2', () => createHeraldicShieldGeo(0.48, 0.7, 0.042, 'kite')),
      libs.goldMetal
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      cachedGeo('shield_dragon_face_v2', () => createHeraldicShieldGeo(0.42, 0.64, 0.05, 'kite')),
      libs.crimsonSteel
    );
    face.position.x = -0.006;
    const boss = new THREE.Mesh(
      cachedGeo('shield_dragon_boss_v2', () => new THREE.OctahedronGeometry(0.11, 0)),
      libs.goldMetal
    );
    boss.scale.set(0.45, 1.35, 0.9);
    boss.position.set(-0.054, 0.04, 0);
    g.add(frame, face, boss);
    addShieldRivetsAndStrap(g, libs.goldMetal, [
      [-0.038, 0.27, 0.17],
      [-0.038, 0.27, -0.17],
      [-0.038, 0.08, 0.185],
      [-0.038, 0.08, -0.185],
      [-0.038, -0.14, 0.115],
      [-0.038, -0.14, -0.115],
    ]);
    return g;
  }

  if (
    shieldId === 'mastermind_shield' ||
    shieldId === 'aegis_tower_shield' ||
    shieldId === 'shield_of_the_abyss' ||
    shieldId === 'bulwark_of_aetherport'
  ) {
    const isAbyss = shieldId === 'shield_of_the_abyss';
    const isAegis = shieldId === 'aegis_tower_shield';
    const isBulwark = shieldId === 'bulwark_of_aetherport';
    const frame = new THREE.Mesh(
      cachedGeo('shield_tower_frame_v2', () => createHeraldicShieldGeo(0.52, 0.78, 0.045, 'tower')),
      isAbyss ? acc.amethystGem : libs.goldMetal
    );
    frame.castShadow = true;
    const face = new THREE.Mesh(
      cachedGeo('shield_tower_face_v2', () => createHeraldicShieldGeo(0.44, 0.7, 0.054, 'tower')),
      isBulwark ? libs.aetherRoofAzureMat : isAegis ? libs.silverSteel : libs.obsidianSteel
    );
    face.position.x = -0.008;
    const core = new THREE.Mesh(
      cachedGeo('shield_mastermind_core_v2', () => new THREE.OctahedronGeometry(0.11, 0)),
      isBulwark ? acc.vortexGem : isAbyss ? acc.infernoGem : isAegis ? acc.legendaryCore : acc.sapphireGem
    );
    core.scale.set(0.45, 1.2, 0.85);
    core.position.set(-0.056, 0.05, 0);
    g.add(frame, face, core);
    if (isBulwark) {
      const tridentShaft = new THREE.Mesh(
        cachedGeo('shield_bulwark_trident', () => new THREE.BoxGeometry(0.02, 0.48, 0.03)),
        libs.goldMetal
      );
      tridentShaft.position.set(-0.045, 0.02, 0);
      const tridentBar = new THREE.Mesh(
        cachedGeo('shield_bulwark_bar', () => new THREE.BoxGeometry(0.02, 0.03, 0.24)),
        libs.goldMetal
      );
      tridentBar.position.set(-0.045, 0.16, 0);
      g.add(tridentShaft, tridentBar);
    }
    addShieldRivetsAndStrap(g, libs.goldMetal, [
      [-0.04, 0.3, 0.19],
      [-0.04, 0.3, -0.19],
      [-0.04, 0.1, 0.2],
      [-0.04, 0.1, -0.2],
      [-0.04, -0.14, 0.16],
      [-0.04, -0.14, -0.16],
    ]);
    return g;
  }

  // Default: dwarven_shield (Ironcrest Heater Shield)
  const frame = new THREE.Mesh(
    cachedGeo('shield_dwarven_frame_v2', () => createHeraldicShieldGeo(0.46, 0.64, 0.036, 'heater')),
    libs.darkIron
  );
  frame.castShadow = true;
  const face = new THREE.Mesh(
    cachedGeo('shield_dwarven_face_v2', () => createHeraldicShieldGeo(0.4, 0.58, 0.046, 'heater')),
    libs.steelMetal
  );
  face.position.x = -0.006;
  const vBand = new THREE.Mesh(
    cachedGeo('shield_vband_v2', () => new THREE.BoxGeometry(0.02, 0.52, 0.042)),
    libs.darkIron
  );
  vBand.position.set(-0.036, -0.01, 0);
  const hBand = new THREE.Mesh(
    cachedGeo('shield_hband_v2', () => new THREE.BoxGeometry(0.02, 0.042, 0.35)),
    libs.darkIron
  );
  hBand.position.set(-0.036, 0.09, 0);
  const bossRing = new THREE.Mesh(
    cachedGeo('shield_bossring_v2', () => new THREE.TorusGeometry(0.074, 0.015, 6, 12)),
    libs.goldMetal
  );
  bossRing.rotation.y = Math.PI / 2;
  bossRing.position.set(-0.043, 0.09, 0);
  const bossDome = new THREE.Mesh(
    cachedGeo('shield_bossdome_v2', () => new THREE.SphereGeometry(0.06, 8, 6)),
    libs.silverSteel
  );
  bossDome.scale.set(0.45, 1.0, 1.0);
  bossDome.position.set(-0.053, 0.09, 0);
  const strap = new THREE.Mesh(
    cachedGeo('shield_strap_v2', () => new THREE.BoxGeometry(0.032, 0.18, 0.065)),
    libs.leatherMat
  );
  strap.position.set(0.028, 0.02, 0);
  g.add(frame, face, vBand, hBand, bossRing, bossDome, strap);
  applyShieldCraftTier(g, shieldId, libs, acc);
  return g;
}

export function attachEquipmentOffhand(
  shieldId: string | undefined,
  weaponId: string | undefined,
  vocation: VocationId,
  leftForearmMount: THREE.Group,
  torso: THREE.Group,
  libs: ProceduralMaterialLibrary,
  ammoId?: string
) {
  const acc = getAccentMats(libs);
  const shieldDef = shieldId ? ITEMS[shieldId] : undefined;
  const legacyShieldIsAmmo = shieldDef?.subType === 'arrow' || shieldDef?.subType === 'bolt';
  const resolvedAmmoId = ammoId || (legacyShieldIsAmmo ? shieldId : undefined);
  const ammoDef = resolvedAmmoId ? ITEMS[resolvedAmmoId] : undefined;
  const isAmmo = Boolean(ammoDef && (ammoDef.subType === 'arrow' || ammoDef.subType === 'bolt'));
  const weaponDef = weaponId ? ITEMS[weaponId] : undefined;
  const usesRangedQuiver =
    isAmmo ||
    weaponDef?.subType === 'bow' ||
    weaponDef?.subType === 'crossbow' ||
    vocation === 'paladin';

  // Render back/shoulder quiver flush over back cloak/pack when equipping arrows/bolts or wielding a bow/crossbow
  if (usesRangedQuiver && (isAmmo || weaponDef?.usesAmmo || vocation === 'paladin')) {
    const isBolts = ammoDef?.subType === 'bolt' || weaponDef?.usesAmmo === 'bolt';
    const isSunfire = resolvedAmmoId === 'sunfire_arrows' || resolvedAmmoId === 'adamant_bolts';
    const isPiercingOrSilver = resolvedAmmoId === 'piercing_arrows' || resolvedAmmoId === 'silver_bolts';
    const quiverGroup = new THREE.Group();
    quiverGroup.position.set(-0.14, 0.34, -0.16);
    quiverGroup.rotation.z = -0.36;
    quiverGroup.rotation.x = 0.14;

    const bodyQ = new THREE.Mesh(
      cachedGeo('quiver_body_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, -0.24, 0], rx: 0.052, rz: 0.052 },
            { pos: [0, 0.04, 0], rx: 0.072, rz: 0.068 },
            { pos: [0, 0.27, 0], rx: 0.082, rz: 0.076 },
          ],
          10
        )
      ),
      isSunfire ? libs.crimsonSteel : isBolts ? libs.darkLeatherMat : libs.leatherMat
    );
    const qRim = new THREE.Mesh(
      cachedGeo('quiver_rim_v2', () => new THREE.TorusGeometry(0.08, 0.014, 5, 10)),
      isBolts ? libs.silverSteel : libs.goldMetal
    );
    qRim.rotation.x = Math.PI / 2;
    qRim.position.y = 0.26;
    quiverGroup.add(bodyQ, qRim);

    const shaftGeo = cachedGeo('quiver_shaft_v2', () => new THREE.CylinderGeometry(0.008, 0.008, 0.2, 5));
    const fletchGeo = cachedGeo('quiver_fletch_v2', () => new THREE.ConeGeometry(0.022, 0.065, 4));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const ax = Math.cos(a) * 0.036;
      const az = Math.sin(a) * 0.036;
      const shaft = new THREE.Mesh(shaftGeo, isBolts ? libs.silverSteel : libs.timber);
      shaft.position.set(ax, 0.34, az);
      const fletch = new THREE.Mesh(
        fletchGeo,
        isSunfire
          ? acc.legendaryCore
          : isPiercingOrSilver
          ? acc.sapphireGem
          : isBolts
          ? libs.bronzeMetal
          : i % 2 === 0
          ? acc.fletchRed
          : libs.goldMetal
      );
      fletch.rotation.x = Math.PI;
      fletch.position.set(ax, 0.43, az);
      quiverGroup.add(shaft, fletch);
    }
    torso.add(quiverGroup);
  }

  // Physical shield strapped on outer left forearm (hidden if two-handed weapon or quiver ammo occupies slot)
  if (!shieldId || isAmmo || weaponDef?.twoHanded) return;
  const shieldGroup = buildShieldMeshGroup(shieldId, libs);
  shieldGroup.position.set(-0.072, -0.135, 0.018);
  shieldGroup.rotation.set(0.08, 0.28, 0.04);
  leftForearmMount.add(shieldGroup);
}

export function attachEquipmentHeadgear(
  headId: string | undefined,
  vocation: VocationId,
  headGroup: THREE.Group,
  hairMat: THREE.MeshStandardMaterial,
  cloakMat: THREE.MeshStandardMaterial,
  libs: ProceduralMaterialLibrary
) {
  const acc = getAccentMats(libs);

  // Realistic human skull scale: rx ~ 0.10, rz ~ 0.116, chin y = 0.085, eyes y = 0.215, crown y = 0.335
  const addLayeredHairLocks = (isShortWarrior: boolean) => {
    const scalpCap = new THREE.Mesh(
      cachedGeo(isShortWarrior ? 'hair_crown_short_v3' : 'hair_crown_med_v3', () =>
        createOrganicLoftGeo(
          isShortWarrior
            ? [
                { pos: [0, 0.185, -0.028], rx: 0.104, rz: 0.12 },
                { pos: [0, 0.258, -0.006], rx: 0.108, rz: 0.125, frontBulge: 0.012 },
                { pos: [0, 0.315, -0.008], rx: 0.088, rz: 0.102, frontBulge: 0.008 },
                { pos: [0, 0.348, -0.01], rx: 0.034, rz: 0.042 },
              ]
            : [
                { pos: [0, 0.125, -0.048], rx: 0.102, rz: 0.096 },
                { pos: [0, 0.215, -0.022], rx: 0.11, rz: 0.124 },
                { pos: [0, 0.285, -0.008], rx: 0.108, rz: 0.124, frontBulge: 0.01 },
                { pos: [0, 0.344, -0.01], rx: 0.04, rz: 0.046 },
              ],
          12
        )
      ),
      hairMat
    );
    scalpCap.castShadow = true;
    headGroup.add(scalpCap);

    // Swept side-parted temple locks framing forehead naturally
    const lockPtsList: [number, number, number][][] = isShortWarrior
      ? [
          [
            [-0.008, 0.322, 0.078],
            [-0.062, 0.286, 0.094],
            [-0.096, 0.228, 0.056],
          ],
          [
            [0.014, 0.322, 0.08],
            [0.066, 0.284, 0.092],
            [0.098, 0.226, 0.054],
          ],
          [
            [-0.058, 0.288, -0.06],
            [-0.072, 0.21, -0.094],
            [-0.052, 0.142, -0.088],
          ],
          [
            [0.058, 0.288, -0.06],
            [0.072, 0.21, -0.094],
            [0.052, 0.142, -0.088],
          ],
        ]
      : [
          [
            [-0.008, 0.312, 0.08],
            [-0.066, 0.28, 0.096],
            [-0.1, 0.21, 0.062],
            [-0.09, 0.142, 0.024],
          ],
          [
            [0.012, 0.312, 0.082],
            [0.068, 0.278, 0.094],
            [0.101, 0.205, 0.058],
            [0.09, 0.14, 0.022],
          ],
          [
            [-0.06, 0.282, -0.064],
            [-0.078, 0.185, -0.1],
            [-0.06, 0.085, -0.096],
          ],
          [
            [0.06, 0.282, -0.064],
            [0.078, 0.185, -0.1],
            [0.06, 0.085, -0.096],
          ],
        ];
    for (let li = 0; li < lockPtsList.length; li++) {
      const pts = lockPtsList[li];
      const lockMesh = new THREE.Mesh(
        cachedGeo(`hair_lock_${isShortWarrior ? 's3' : 'm3'}_${li}`, () =>
          createTaperedTubeGeo(pts, 0.023, 0.008, 7, 6)
        ),
        hairMat
      );
      headGroup.add(lockMesh);
    }
  };

  if (
    headId === 'crown_helmet' ||
    headId === 'knight_helmet' ||
    headId === 'sovereign_helm' ||
    headId === 'marksman_helmet' ||
    headId === 'aether_crown'
  ) {
    const isAetherCrown = headId === 'aether_crown';
    const isCrown = headId === 'crown_helmet' || isAetherCrown;
    const isSovereign = headId === 'sovereign_helm';
    const isMarksman = headId === 'marksman_helmet';
    const aventail = new THREE.Mesh(
      cachedGeo('helm_aventail_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, -0.02, -0.004], rx: 0.092, rz: 0.088 },
            { pos: [0, 0.065, 0.0], rx: 0.076, rz: 0.078 },
            { pos: [0, 0.14, 0.0], rx: 0.096, rz: 0.105 },
          ],
          12
        )
      ),
      libs.chainmailMat
    );
    const helmDome = new THREE.Mesh(
      cachedGeo('helm_close_dome_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.11, -0.015], rx: 0.108, rz: 0.125, backBulge: 0.022 },
            { pos: [0, 0.205, -0.005], rx: 0.114, rz: 0.128, frontBulge: 0.028, backBulge: 0.012 },
            { pos: [0, 0.285, -0.008], rx: 0.108, rz: 0.122, frontBulge: 0.014 },
            { pos: [0, 0.34, -0.008], rx: 0.074, rz: 0.085 },
            { pos: [0, 0.365, -0.008], rx: 0.024, rz: 0.03 },
          ],
          14
        )
      ),
      isAetherCrown
        ? libs.obsidianSteel
        : isSovereign
        ? libs.goldMetal
        : isCrown || isMarksman
        ? libs.silverSteel
        : libs.steelMetal
    );
    helmDome.castShadow = true;

    if (!isMarksman) {
      const visorProw = new THREE.Mesh(
        cachedGeo('helm_visor_prow_v2', () =>
          createOrganicLoftGeo(
            [
              { pos: [0, 0.095, 0.068], rx: 0.076, rz: 0.056, frontBulge: 0.034 },
              { pos: [0, 0.16, 0.08], rx: 0.094, rz: 0.068, frontBulge: 0.052 },
              { pos: [0, 0.205, 0.074], rx: 0.096, rz: 0.056, frontBulge: 0.04 },
            ],
            10
          )
        ),
        isSovereign ? libs.goldMetal : isCrown ? libs.silverSteel : libs.steelMetal
      );
      const visorSlit = new THREE.Mesh(
        cachedGeo('helm_visor_slit_v2', () => new THREE.BoxGeometry(0.125, 0.018, 0.08)),
        libs.darkIron
      );
      visorSlit.position.set(0, 0.214, 0.112);
      const visorRidge = new THREE.Mesh(
        cachedGeo('helm_visor_ridge_v2', () => new THREE.BoxGeometry(0.014, 0.095, 0.028)),
        libs.darkIron
      );
      visorRidge.position.set(0, 0.16, 0.15);
      headGroup.add(visorProw, visorSlit, visorRidge);
    } else {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(
          cachedGeo('helm_marksman_wing_v2', () => new THREE.BoxGeometry(0.016, 0.13, 0.075)),
          libs.goldMetal
        );
        wing.position.set(s * 0.122, 0.285, -0.015);
        wing.rotation.z = -s * 0.35;
        wing.rotation.x = -0.35;
        headGroup.add(wing);
      }
    }
    const browGuard = new THREE.Mesh(
      cachedGeo('helm_brow_guard_v2', () =>
        createTaperedTubeGeo(
          [
            [-0.104, 0.23, 0.04],
            [0, 0.242, 0.145],
            [0.104, 0.23, 0.04],
          ],
          0.01,
          0.01,
          10,
          6
        )
      ),
      libs.goldMetal
    );
    const bevorRim = new THREE.Mesh(
      cachedGeo('helm_bevor_rim_v2', () =>
        createTaperedTubeGeo(
          [
            [-0.1, 0.135, 0.03],
            [0, 0.108, 0.138],
            [0.1, 0.135, 0.03],
          ],
          0.008,
          0.008,
          10,
          6
        )
      ),
      libs.goldMetal
    );
    headGroup.add(aventail, helmDome, browGuard, bevorRim);

    if (isCrown || isSovereign) {
      const crownRing = new THREE.Mesh(
        cachedGeo('helm_crown_ring_v2', () => new THREE.TorusGeometry(0.112, 0.016, 7, 16)),
        libs.goldMetal
      );
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 0.302;
      headGroup.add(crownRing);
      const spireGeo = cachedGeo('helm_crown_spire_v2', () => new THREE.ConeGeometry(0.018, 0.088, 5));
      for (let i = 0; i < 5; i++) {
        const a = ((i - 2) / 2.2) * 1.15;
        const spire = new THREE.Mesh(spireGeo, libs.goldMetal);
        spire.position.set(Math.sin(a) * 0.11, 0.348, Math.cos(a) * 0.11);
        headGroup.add(spire);
      }
      if (isAetherCrown) {
        const browCrystal = new THREE.Mesh(
          cachedGeo('aether_crown_gem', () => new THREE.OctahedronGeometry(0.026, 0)),
          acc.vortexGem
        );
        browCrystal.position.set(0, 0.255, 0.145);
        headGroup.add(browCrystal);
        for (const s of [-1, 1]) {
          const wing = new THREE.Mesh(
            cachedGeo('helm_marksman_wing_v2', () => new THREE.BoxGeometry(0.016, 0.13, 0.075)),
            libs.goldMetal
          );
          wing.position.set(s * 0.125, 0.305, -0.015);
          wing.rotation.z = -s * 0.38;
          wing.rotation.x = -0.35;
          headGroup.add(wing);
        }
      }
    }
    if (!isCrown && !isMarksman) {
      const comb = new THREE.Mesh(
        cachedGeo('helm_comb_v2', () =>
          createTaperedTubeGeo(
            [
              [0, 0.32, 0.08],
              [0, 0.375, 0.0],
              [0, 0.335, -0.1],
            ],
            0.013,
            0.013,
            10,
            6
          )
        ),
        libs.goldMetal
      );
      const plume = new THREE.Mesh(
        cachedGeo('helm_plume_v2', () =>
          createTaperedTubeGeo(
            [
              [0, 0.365, -0.015],
              [0, 0.4, -0.105],
              [0, 0.315, -0.21],
              [0, 0.175, -0.25],
            ],
            0.034,
            0.008,
            12,
            7
          )
        ),
        libs.crimsonSteel
      );
      plume.castShadow = true;
      headGroup.add(comb, plume);
    }
    return;
  }

  if (
    headId === 'arcane_diadem' ||
    headId === 'crown_of_embers' ||
    headId === 'glacial_crown' ||
    headId === 'antler_circlet' ||
    headId === 'sovereign_flora_crown'
  ) {
    addLayeredHairLocks(false);
    const isEmber = headId === 'crown_of_embers';
    const isGlacial = headId === 'glacial_crown';
    const isAntler = headId === 'antler_circlet';
    const isFlora = headId === 'sovereign_flora_crown';

    const circlet = new THREE.Mesh(
      cachedGeo('mage_circlet_ring_v2', () => new THREE.TorusGeometry(0.114, 0.012, 6, 16)),
      isEmber
        ? libs.obsidianSteel
        : isGlacial
        ? libs.silverSteel
        : isAntler || isFlora
        ? libs.goldMetal
        : libs.silverSteel
    );
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 0.275;

    const frontGem = new THREE.Mesh(
      cachedGeo('mage_circlet_gem_v2', () => new THREE.OctahedronGeometry(0.03, 0)),
      isEmber ? acc.infernoGem : isGlacial ? acc.vortexGem : isAntler || isFlora ? acc.emeraldGem : acc.sapphireGem
    );
    frontGem.position.set(0, 0.285, 0.122);
    headGroup.add(circlet, frontGem);

    if (isEmber || isGlacial || isFlora) {
      const spireGeo = cachedGeo('helm_crown_spire_v2', () => new THREE.ConeGeometry(0.018, 0.088, 5));
      for (let i = 0; i < 5; i++) {
        const a = ((i - 2) / 2.2) * 1.15;
        const spire = new THREE.Mesh(
          spireGeo,
          isEmber ? acc.infernoGem : isGlacial ? acc.sapphireGem : acc.emeraldGem
        );
        spire.position.set(Math.sin(a) * 0.11, 0.33, Math.cos(a) * 0.11);
        headGroup.add(spire);
      }
    }
    if (isAntler || isFlora) {
      const beamGeo = cachedGeo('druid_antler_beam_v2', () =>
        createTaperedTubeGeo(
          [
            [0.08, 0.295, 0.01],
            [0.16, 0.4, -0.015],
            [0.22, 0.53, -0.04],
            [0.19, 0.64, 0.015],
          ],
          0.022,
          0.006,
          10,
          6
        )
      );
      for (const s of [-1, 1]) {
        const mainBeam = new THREE.Mesh(beamGeo, isFlora ? libs.goldMetal : acc.antler);
        if (s < 0) mainBeam.scale.x = -1;
        headGroup.add(mainBeam);
      }
    }
    return;
  }

  if (headId === 'scholar_hat') {
    addLayeredHairLocks(false);
    const hatMat = libs.crimsonSteel;
    const brim = new THREE.Mesh(
      cachedGeo('sorc_brim_v2', () =>
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.102, 0.012),
            new THREE.Vector2(0.19, 0.002),
            new THREE.Vector2(0.285, -0.022),
            new THREE.Vector2(0.295, -0.008),
            new THREE.Vector2(0.19, 0.018),
            new THREE.Vector2(0.102, 0.026),
          ],
          20
        )
      ),
      hatMat
    );
    brim.position.set(0, 0.272, -0.008);
    brim.castShadow = true;
    const hatSpire = new THREE.Mesh(
      cachedGeo('sorc_spire_v2', () =>
        createTaperedTubeGeo(
          [
            [0, 0.275, -0.008],
            [0, 0.41, -0.032],
            [0.028, 0.54, -0.095],
            [0.09, 0.62, -0.195],
          ],
          0.125,
          0.009,
          14,
          10
        )
      ),
      hatMat
    );
    hatSpire.castShadow = true;
    const hatBand = new THREE.Mesh(
      cachedGeo('sorc_band_v2', () => new THREE.TorusGeometry(0.122, 0.016, 7, 16)),
      libs.goldMetal
    );
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.set(0, 0.296, -0.008);
    const gem = new THREE.Mesh(
      cachedGeo('sorc_gem_v2', () => new THREE.OctahedronGeometry(0.028, 0)),
      acc.infernoGem
    );
    gem.position.set(0, 0.3, 0.122);
    headGroup.add(brim, hatSpire, hatBand, gem);
    return;
  }

  if (headId === 'moonleaf_hood' || headId === 'ranger_hood') {
    addLayeredHairLocks(false);
    const isMoon = headId === 'moonleaf_hood';
    const hood = new THREE.Mesh(
      cachedGeo(isMoon ? 'open_hood_druid_v2' : 'open_hood_paladin_v2', () =>
        createOpenHoodGeo(0.132, 0.245, 0.145)
      ),
      isMoon ? libs.silverSteel : libs.emeraldScaleMat
    );
    hood.position.set(0, 0.075, -0.005);
    hood.castShadow = true;
    const band = new THREE.Mesh(
      cachedGeo('hood_trim_band_v2', () => new THREE.TorusGeometry(0.118, 0.01, 6, 14)),
      isMoon ? acc.sapphireGem : libs.leatherMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.272;
    headGroup.add(hood, band);
    return;
  }

  if (headId === 'steel_helmet' || headId === 'iron_helmet') {
    const isSteel = headId === 'steel_helmet';
    const dome = new THREE.Mesh(
      cachedGeo('helm_open_dome_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.185, -0.012], rx: 0.116, rz: 0.128, backBulge: 0.018 },
            { pos: [0, 0.28, -0.006], rx: 0.119, rz: 0.132 },
            { pos: [0, 0.345, -0.008], rx: 0.078, rz: 0.088 },
            { pos: [0, 0.368, -0.008], rx: 0.026, rz: 0.028 },
          ],
          14
        )
      ),
      isSteel ? libs.silverSteel : libs.darkIron
    );
    dome.castShadow = true;
    const noseGuard = new THREE.Mesh(
      cachedGeo('helm_nasal_v2', () => new THREE.BoxGeometry(0.02, 0.088, 0.022)),
      isSteel ? libs.silverSteel : libs.darkIron
    );
    noseGuard.position.set(0, 0.222, 0.13);

    const browBand = new THREE.Mesh(
      cachedGeo('helm_brow_band_v2', () => new THREE.TorusGeometry(0.12, 0.011, 6, 14)),
      isSteel ? libs.bronzeMetal : libs.steelMetal
    );
    browBand.rotation.x = Math.PI / 2;
    browBand.position.y = 0.252;

    if (isSteel) {
      const cheekGeo = cachedGeo('helm_cheek_v2', () => new THREE.BoxGeometry(0.02, 0.095, 0.076));
      for (const s of [-1, 1]) {
        const cheek = new THREE.Mesh(cheekGeo, libs.silverSteel);
        cheek.position.set(s * 0.105, 0.168, 0.045);
        headGroup.add(cheek);
      }
    }
    headGroup.add(dome, noseGuard, browBand);
    return;
  }

  if (headId === 'leather_helmet') {
    const coif = new THREE.Mesh(
      cachedGeo('helm_leather_coif_v2', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.185, -0.012], rx: 0.116, rz: 0.128 },
            { pos: [0, 0.28, -0.006], rx: 0.119, rz: 0.132 },
            { pos: [0, 0.345, -0.008], rx: 0.078, rz: 0.088 },
            { pos: [0, 0.365, -0.008], rx: 0.024, rz: 0.026 },
          ],
          12
        )
      ),
      libs.leatherMat
    );
    const trimBand = new THREE.Mesh(
      cachedGeo('helm_leather_band_v2', () => new THREE.TorusGeometry(0.118, 0.01, 5, 12)),
      libs.darkLeatherMat
    );
    trimBand.rotation.x = Math.PI / 2;
    trimBand.position.y = 0.242;
    const noseGuard = new THREE.Mesh(
      cachedGeo('helm_nasal_v2', () => new THREE.BoxGeometry(0.02, 0.088, 0.022)),
      libs.darkIron
    );
    noseGuard.position.set(0, 0.218, 0.13);
    headGroup.add(coif, trimBand, noseGuard);
    return;
  }

  // No helmet equipped -> genuinely bare head per vocation (hair/facial hair only; equip helmets/hats to wear headgear)
  if (vocation === 'sorcerer') {
    addLayeredHairLocks(true);
    const jawBeard = new THREE.Mesh(
      cachedGeo('sorc_beard_v3', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.052, 0.066], rx: 0.028, rz: 0.03, frontBulge: 0.012 },
            { pos: [0, 0.096, 0.05], rx: 0.066, rz: 0.068, frontBulge: 0.014 },
            { pos: [0, 0.142, 0.044], rx: 0.084, rz: 0.076, frontBulge: 0.008 },
          ],
          10
        )
      ),
      hairMat
    );
    const mustache = new THREE.Mesh(
      cachedGeo('sorc_mustache_v3', () =>
        createTaperedTubeGeo(
          [
            [-0.04, 0.132, 0.092],
            [0, 0.148, 0.112],
            [0.04, 0.132, 0.092],
          ],
          0.011,
          0.011,
          8,
          5,
          (t) => 0.45 + Math.sin(t * Math.PI) * 0.55
        )
      ),
      hairMat
    );
    headGroup.add(jawBeard, mustache);
  } else if (vocation === 'paladin') {
    addLayeredHairLocks(true);
    const cowlCollar = new THREE.Mesh(
      cachedGeo('paladin_scarf_v3', () => new THREE.TorusGeometry(0.096, 0.018, 7, 14)),
      libs.darkLeatherMat
    );
    cowlCollar.rotation.x = Math.PI / 2 + 0.12;
    cowlCollar.position.set(0, 0.008, 0.004);
    headGroup.add(cowlCollar);
  } else {
    addLayeredHairLocks(true);
  }
}

export function attachEquipmentAccessories(
  amuletId: string | undefined,
  ringId: string | undefined,
  torso: THREE.Group,
  rightHandMount: THREE.Group,
  libs: ProceduralMaterialLibrary
) {
  const acc = getAccentMats(libs);

  if (amuletId && ITEMS[amuletId]) {
    const chainMat =
      amuletId === 'dragon_amulet' || amuletId === 'quiverfang_amulet'
        ? libs.goldMetal
        : amuletId === 'platinum_amulet' || amuletId === 'manaheart_amulet' || amuletId === 'frost_gem_amulet'
        ? libs.silverSteel
        : libs.leatherMat;
    const cord = new THREE.Mesh(
      cachedGeo('amulet_cord_v2', () => new THREE.TorusGeometry(0.095, 0.008, 5, 14)),
      chainMat
    );
    cord.rotation.x = Math.PI / 2 + 0.18;
    cord.position.set(0, 0.565, 0.02);

    const charmMat =
      amuletId === 'dragon_amulet'
        ? acc.rubyGem
        : amuletId === 'platinum_amulet' || amuletId === 'manaheart_amulet' || amuletId === 'frost_gem_amulet' || amuletId === 'amulet_of_safeguard'
        ? acc.sapphireGem
        : amuletId === 'spiritjade_amulet' || amuletId === 'amulet_of_loss'
        ? acc.emeraldGem
        : amuletId === 'quiverfang_amulet'
        ? acc.legendaryCore
        : libs.boneMat;
    const charm = new THREE.Mesh(
      cachedGeo('amulet_charm_v2', () => new THREE.OctahedronGeometry(0.03, 0)),
      charmMat
    );
    charm.scale.set(0.85, 1.35, 0.55);
    charm.position.set(0, 0.495, 0.155);
    torso.add(cord, charm);
    const amuletTier = getEquipmentVisualTier(amuletId);
    if (amuletId === 'amulet_of_safeguard' || amuletTier === 'rare' || amuletTier === 'epic' || amuletTier === 'legendary') {
      const wardHalo = new THREE.Mesh(
        cachedGeo('safeguard_ward_halo', () => new THREE.TorusGeometry(0.044, 0.007, 6, 14)),
        amuletTier === 'legendary' ? acc.legendaryCore : libs.goldMetal
      );
      wardHalo.position.set(0, 0.495, 0.156);
      torso.add(wardHalo);
      // Twin gilded chain clasps
      const claspGeo = cachedGeo('eq_amulet_clasp', () => new THREE.SphereGeometry(0.011, 6, 5));
      for (const s of [-1, 1]) {
        const clasp = new THREE.Mesh(claspGeo, libs.goldMetal);
        clasp.position.set(s * 0.055, 0.535, 0.11);
        torso.add(clasp);
      }
    }
  }

  if (ringId && ITEMS[ringId]) {
    const bandMat = ringId === 'silver_ring' ? libs.silverSteel : libs.goldMetal;
    const band = new THREE.Mesh(
      cachedGeo('signet_band_v2', () => new THREE.TorusGeometry(0.038, 0.008, 5, 10)),
      bandMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, -0.028, 0.015);
    rightHandMount.add(band);

    if (ringId !== 'silver_ring') {
      const gemMat =
        ringId === 'power_ring' || ringId === 'spellfire_ring' || ringId === 'ring_of_the_inferno'
          ? acc.rubyGem
          : ringId === 'eagle_eye_ring'
          ? acc.sapphireGem
          : acc.emeraldGem;
      const gem = new THREE.Mesh(
        cachedGeo('signet_gem_v2', () => new THREE.OctahedronGeometry(0.016, 0)),
        gemMat
      );
      gem.position.set(0.032, -0.028, 0.028);
      rightHandMount.add(gem);
    }
  }
}

export function buildBackpackMeshGroup(
  backpackId: string,
  libs: ProceduralMaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  const isDragon = backpackId === 'dragonhide_backpack';
  const isExp = backpackId === 'expedition_backpack';
  const bodyMat = isDragon
    ? libs.emeraldScaleMat
    : isExp
    ? libs.darkLeatherMat
    : libs.leatherMat;
  const trimMat = isDragon ? libs.goldMetal : isExp ? libs.bronzeMetal : libs.darkIron;

  const packBody = new THREE.Mesh(
    cachedGeo(`bp_body_v2_${backpackId}`, () =>
      createOrganicLoftGeo(
        [
          { pos: [0, 0, 0], rx: isDragon ? 0.15 : 0.13, rz: isDragon ? 0.085 : 0.072 },
          { pos: [0, 0.16, -0.015], rx: isDragon ? 0.17 : 0.145, rz: isDragon ? 0.098 : 0.085 },
          { pos: [0, 0.31, 0], rx: isDragon ? 0.135 : 0.115, rz: isDragon ? 0.072 : 0.065 },
        ],
        10
      )
    ),
    bodyMat
  );
  const flap = new THREE.Mesh(
    cachedGeo('bp_flap_v2', () => new THREE.BoxGeometry(0.23, 0.11, 0.13)),
    isExp ? libs.leatherMat : bodyMat
  );
  flap.position.set(0, 0.26, -0.022);
  const clasp = new THREE.Mesh(
    cachedGeo('bp_clasp_v2', () => new THREE.BoxGeometry(0.056, 0.065, 0.028)),
    trimMat
  );
  clasp.position.set(0, 0.21, -0.092);
  g.add(packBody, flap, clasp);

  if (isExp || isDragon) {
    const roll = new THREE.Mesh(
      cachedGeo('bp_roll_v2', () => new THREE.CylinderGeometry(0.048, 0.048, 0.27, 8)),
      isDragon ? libs.crimsonSteel : libs.clothMat
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.35, -0.015);
    g.add(roll);
  }
  return g;
}

export function attachEquipmentBackpack(
  backpackId: string | undefined,
  torso: THREE.Group,
  libs: ProceduralMaterialLibrary
) {
  if (!backpackId || !ITEMS[backpackId]) return;
  const pack = buildBackpackMeshGroup(backpackId, libs);
  pack.position.set(0, 0.16, -0.145);
  torso.add(pack);
}

/**
 * Builds distinct 3D world models for dropped inventory items and monster corpses.
 */
export function buildLootOrDroppedItemModel(
  libs: ProceduralMaterialLibrary,
  bagId: string,
  hasRare = false,
  droppedItemId?: string,
  isPlayerCorpse = false
): { group: THREE.Group; hitProxy: THREE.Mesh; ring: THREE.Mesh } {
  const acc = getAccentMats(libs);
  const group = new THREE.Group();

  const itemDef = droppedItemId ? ITEMS[droppedItemId] : undefined;
  const isLegendary = itemDef?.rarity === 'legendary';
  const isRareItem =
    hasRare ||
    itemDef?.rarity === 'rare' ||
    itemDef?.rarity === 'epic' ||
    isLegendary;

  const ringColor = isPlayerCorpse
    ? 0xef4444
    : isLegendary
    ? 0xf97316
    : isRareItem
    ? 0xc084fc
    : 0xfbbf24;
  const ring = new THREE.Mesh(
    isRareItem || isPlayerCorpse ? SHARED_RING_GEO_RARE : SHARED_RING_GEO_STD,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isPlayerCorpse || isRareItem ? 0.96 : 0.84,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);

  if (itemDef) {
    if (itemDef.category === 'weapon') {
      const { group: wep } = buildWeaponMeshGroup(itemDef.id, libs);
      wep.position.set(0, 0.14, -0.2);
      wep.rotation.set(0.18, 0.4, Math.PI / 2 - 0.15);
      wep.scale.setScalar(0.85);
      group.add(wep);
    } else if (itemDef.category === 'shield' && itemDef.subType !== 'arrow' && itemDef.subType !== 'bolt') {
      const sh = buildShieldMeshGroup(itemDef.id, libs);
      sh.rotation.set(0, 0.4, Math.PI / 2 - 0.35);
      sh.position.set(0, 0.18, 0);
      sh.scale.setScalar(0.82);
      group.add(sh);
    } else if (itemDef.subType === 'arrow' || itemDef.subType === 'bolt') {
      const isBolt = itemDef.subType === 'bolt';
      const isSunfire = itemDef.id === 'sunfire_arrows' || itemDef.id === 'adamant_bolts';
      const q = new THREE.Mesh(
        cachedGeo('drop_quiver', () => new THREE.CylinderGeometry(0.11, 0.09, 0.44, 8)),
        isSunfire ? libs.crimsonSteel : isBolt ? libs.darkLeatherMat : libs.leatherMat
      );
      q.rotation.z = Math.PI / 2 - 0.25;
      q.position.set(0, 0.14, 0);
      const tip = new THREE.Mesh(
        cachedGeo('drop_quiver_tip', () => new THREE.ConeGeometry(0.06, 0.16, 6)),
        isSunfire ? acc.legendaryCore : isBolt ? libs.silverSteel : acc.fletchRed
      );
      tip.rotation.z = -Math.PI / 2 + 0.25;
      tip.position.set(0.24, 0.2, 0);
      group.add(q, tip);
    } else if (itemDef.category === 'head' || itemDef.slot === 'head') {
      const helmWrap = new THREE.Group();
      attachEquipmentHeadgear(itemDef.id, 'knight', helmWrap, libs.clothMat, libs.clothMat, libs);
      helmWrap.position.set(0, -0.1, 0);
      helmWrap.scale.setScalar(1.65);
      group.add(helmWrap);
    } else if (itemDef.category === 'armor') {
      const isDragon = itemDef.id === 'dragon_armor' || itemDef.id === 'pyromancer_robe' || itemDef.id === 'sunfire_cuirass';
      const isScale =
        itemDef.id === 'dragon_scale_mail' ||
        itemDef.id === 'scale_armor' ||
        itemDef.id === 'grovekeeper_vestment' ||
        itemDef.id === 'mossweave_robe' ||
        itemDef.id === 'elderfang_mantle' ||
        itemDef.id === 'darkwood_warden_mantle';
      const isRobe =
        itemDef.id === 'blue_robe' ||
        itemDef.id === 'apprentice_robe' ||
        itemDef.id === 'astral_sovereign_mantle' ||
        itemDef.id === 'silkspun_robe';
      const isLeather =
        itemDef.id === 'leather_armor' ||
        itemDef.id === 'studded_armor' ||
        itemDef.id === 'ranger_scale_hauberk';
      const mat =
        itemDef.id === 'aetherforged_plate'
          ? libs.aetherRoofAzureMat
          : itemDef.id === 'sunfire_cuirass'
          ? acc.infernoGem
          : itemDef.id === 'sovereign_plate' || itemDef.id === 'celestial_hunter_mail'
          ? libs.goldMetal
          : itemDef.id === 'shadow_mail'
          ? libs.obsidianSteel
          : itemDef.id === 'astral_sovereign_mantle' || itemDef.id === 'blue_robe'
          ? acc.sapphireGem
          : itemDef.id === 'silkspun_robe'
          ? acc.amethystGem
          : isDragon
          ? libs.crimsonSteel
          : isScale
          ? libs.emeraldScaleMat
          : isRobe
          ? acc.rubyGem
          : isLeather
          ? libs.leatherMat
          : itemDef.id === 'knight_armor'
          ? libs.silverSteel
          : libs.steelMetal;
      const cuirass = new THREE.Mesh(
        cachedGeo('drop_armor', () =>
          createOrganicLoftGeo(
            [
              { pos: [0, 0.06, 0], rx: 0.28, rz: 0.16 },
              { pos: [0, 0.22, 0], rx: 0.34, rz: 0.2 },
              { pos: [0, 0.36, 0], rx: 0.24, rz: 0.14 },
            ],
            10
          )
        ),
        mat
      );
      cuirass.castShadow = true;
      const trimMat =
        itemDef.id === 'aetherforged_plate' ||
        itemDef.id === 'sovereign_plate' ||
        itemDef.id === 'knight_armor' ||
        itemDef.id === 'dragon_armor'
          ? libs.goldMetal
          : isLeather
          ? libs.darkLeatherMat
          : libs.darkIron;
      const belt = new THREE.Mesh(
        cachedGeo('drop_armor_belt', () => new THREE.CylinderGeometry(0.28, 0.29, 0.06, 10)),
        trimMat
      );
      belt.scale.set(1.0, 1.0, 0.62);
      belt.position.y = 0.11;
      const pauldronGeo = cachedGeo('drop_armor_pauldron', () => new THREE.SphereGeometry(0.13, 8, 6));
      for (const s of [-1, 1]) {
        const p = new THREE.Mesh(pauldronGeo, isRobe ? trimMat : mat);
        p.scale.set(1.05, 0.68, 0.9);
        p.position.set(s * 0.29, 0.32, 0);
        group.add(p);
      }
      group.add(cuirass, belt);
    } else if (itemDef.category === 'legs') {
      const mat =
        itemDef.id === 'leather_legs'
          ? libs.leatherMat
          : itemDef.id === 'manaweave_legs'
          ? acc.sapphireGem
          : itemDef.id === 'grove_legs'
          ? libs.emeraldScaleMat
          : itemDef.id === 'sovereign_greaves'
          ? libs.goldMetal
          : itemDef.id === 'hunter_greaves'
          ? libs.bronzeMetal
          : itemDef.id === 'knight_legs'
          ? libs.silverSteel
          : libs.steelMetal;
      const legGeo = cachedGeo('drop_leg', () => new THREE.CylinderGeometry(0.11, 0.09, 0.44, 8));
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.rotation.x = Math.PI / 2;
        leg.rotation.z = s * 0.15;
        leg.position.set(s * 0.13, 0.11, 0);
        group.add(leg);
      }
    } else if (itemDef.category === 'boots') {
      const mat =
        itemDef.id === 'boots_of_haste'
          ? libs.crimsonSteel
          : itemDef.id === 'astral_boots'
          ? acc.sapphireGem
          : itemDef.id === 'grove_boots'
          ? libs.emeraldScaleMat
          : itemDef.id === 'swiftwind_boots'
          ? libs.goldMetal
          : itemDef.id === 'steel_boots' || itemDef.id === 'sovereign_sabatons'
          ? libs.silverSteel
          : libs.leatherMat;
      const bootGeo = cachedGeo('drop_boot', () => new THREE.BoxGeometry(0.14, 0.16, 0.3));
      for (const s of [-1, 1]) {
        const boot = new THREE.Mesh(bootGeo, mat);
        boot.position.set(s * 0.12, 0.09, s * 0.03);
        boot.rotation.y = s * 0.22;
        group.add(boot);
      }
    } else if (itemDef.category === 'amulet') {
      const cord = new THREE.Mesh(
        cachedGeo('drop_amulet_cord', () => new THREE.TorusGeometry(0.18, 0.018, 6, 14)),
        itemDef.id === 'dragon_amulet' ||
          itemDef.id === 'amulet_of_loss' ||
          itemDef.id === 'amulet_of_safeguard' ||
          itemDef.id === 'quiverfang_amulet'
          ? libs.goldMetal
          : libs.silverSteel
      );
      cord.rotation.x = Math.PI / 2;
      cord.position.y = 0.08;
      const gem = new THREE.Mesh(
        cachedGeo('drop_amulet_gem', () => new THREE.OctahedronGeometry(0.1, 0)),
        itemDef.id === 'amulet_of_loss' || itemDef.id === 'spiritjade_amulet'
          ? acc.emeraldGem
          : itemDef.id === 'dragon_amulet'
          ? acc.rubyGem
          : itemDef.id === 'platinum_amulet' ||
              itemDef.id === 'manaheart_amulet' ||
              itemDef.id === 'frost_gem_amulet' ||
              itemDef.id === 'amulet_of_safeguard'
          ? acc.sapphireGem
          : itemDef.id === 'quiverfang_amulet'
          ? acc.legendaryCore
          : libs.boneMat
      );
      gem.position.set(0, 0.13, 0.18);
      group.add(cord, gem);
      if (itemDef.id === 'amulet_of_safeguard') {
        const dropHalo = new THREE.Mesh(
          cachedGeo('drop_safeguard_halo', () => new THREE.TorusGeometry(0.145, 0.018, 6, 16)),
          libs.goldMetal
        );
        dropHalo.position.set(0, 0.13, 0.18);
        group.add(dropHalo);
      }
    } else if (itemDef.category === 'ring') {
      const band = new THREE.Mesh(
        cachedGeo('drop_ring_band', () => new THREE.TorusGeometry(0.14, 0.035, 7, 14)),
        itemDef.id === 'silver_ring' ? libs.silverSteel : libs.goldMetal
      );
      band.position.y = 0.18;
      group.add(band);
      if (itemDef.id !== 'silver_ring') {
        const gem = new THREE.Mesh(
          cachedGeo('drop_ring_gem', () => new THREE.OctahedronGeometry(0.06, 0)),
          itemDef.id === 'power_ring' || itemDef.id === 'spellfire_ring' || itemDef.id === 'ring_of_the_inferno'
            ? acc.rubyGem
            : itemDef.id === 'eagle_eye_ring'
            ? acc.sapphireGem
            : acc.emeraldGem
        );
        gem.position.set(0, 0.33, 0);
        group.add(gem);
      }
    } else if (itemDef.category === 'backpack') {
      const bp = buildBackpackMeshGroup(itemDef.id, libs);
      bp.position.set(0, 0.06, 0.04);
      bp.rotation.x = -0.35;
      bp.scale.setScalar(1.05);
      group.add(bp);
    } else if (itemDef.id === 'rat_meat' || itemDef.id === 'fish' || itemDef.id === 'golden_fish') {
      const isMeat = itemDef.id === 'rat_meat';
      const bodyMesh = new THREE.Mesh(
        cachedGeo(`drop_food_${itemDef.id}`, () => new THREE.SphereGeometry(0.18, 8, 6)),
        itemDef.id === 'golden_fish' ? libs.goldMetal : isMeat ? libs.crimsonSteel : libs.silverSteel
      );
      bodyMesh.scale.set(1.4, 0.65, 0.9);
      bodyMesh.position.y = 0.14;
      group.add(bodyMesh);
    } else if (
      itemDef.id === 'wolf_pelt' ||
      itemDef.id === 'troll_hide' ||
      itemDef.id === 'frost_wolf_pelt' ||
      itemDef.id === 'shadow_wolf_pelt'
    ) {
      const pelt = new THREE.Mesh(
        cachedGeo('drop_pelt', () => new THREE.CylinderGeometry(0.28, 0.32, 0.08, 8)),
        itemDef.id === 'troll_hide'
          ? libs.trollHideMat
          : itemDef.id === 'frost_wolf_pelt'
          ? libs.silverSteel
          : itemDef.id === 'shadow_wolf_pelt'
          ? libs.obsidianSteel
          : libs.furMat
      );
      pelt.position.y = 0.08;
      group.add(pelt);
    } else if (itemDef.category === 'potion') {
      const isGreater = itemDef.id.startsWith('greater_');
      const liquidMat = itemDef.healMp && !itemDef.healHp ? acc.potionMana : acc.potionHealth;
      const flask = new THREE.Mesh(
        cachedGeo(isGreater ? 'drop_flask_lg_v2' : 'drop_flask_v2', () =>
          isGreater
            ? createOrganicLoftGeo(
                [
                  { pos: [0, 0.03, 0], rx: 0.14, rz: 0.14 },
                  { pos: [0, 0.16, 0], rx: 0.2, rz: 0.2 },
                  { pos: [0, 0.3, 0], rx: 0.16, rz: 0.16 },
                  { pos: [0, 0.38, 0], rx: 0.075, rz: 0.075 },
                ],
                12
              )
            : createOrganicLoftGeo(
                [
                  { pos: [0, 0.03, 0], rx: 0.11, rz: 0.11 },
                  { pos: [0, 0.14, 0], rx: 0.155, rz: 0.155 },
                  { pos: [0, 0.27, 0], rx: 0.125, rz: 0.125 },
                  { pos: [0, 0.33, 0], rx: 0.065, rz: 0.065 },
                ],
                10
              )
        ),
        liquidMat
      );
      const neck = new THREE.Mesh(
        cachedGeo('drop_flask_neck', () => new THREE.CylinderGeometry(0.055, 0.08, 0.1, 8)),
        acc.glassVial
      );
      neck.position.y = isGreater ? 0.42 : 0.36;
      const cork = new THREE.Mesh(
        cachedGeo('drop_flask_cork', () => new THREE.CylinderGeometry(0.05, 0.045, 0.06, 8)),
        isGreater ? libs.goldMetal : libs.bark
      );
      cork.position.y = isGreater ? 0.49 : 0.43;
      group.add(flask, neck, cork);
      if (isGreater) {
        const collar = new THREE.Mesh(
          cachedGeo('drop_flask_collar_v2', () => new THREE.TorusGeometry(0.082, 0.018, 6, 12)),
          libs.goldMetal
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.37;
        group.add(collar);
      }
    } else if (itemDef.id === 'fishing_rod') {
      const rod = new THREE.Mesh(
        cachedGeo('drop_rod', () => new THREE.CylinderGeometry(0.02, 0.032, 0.72, 6)),
        libs.timber
      );
      rod.rotation.z = Math.PI / 2 - 0.15;
      rod.position.y = 0.12;
      const reel = new THREE.Mesh(
        cachedGeo('drop_rod_reel', () => new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8)),
        libs.bronzeMetal
      );
      reel.position.set(-0.14, 0.1, 0);
      group.add(rod, reel);
    } else if (
      itemDef.id === 'pearl_shard' ||
      itemDef.id === 'glacial_ice_shard' ||
      itemDef.id === 'demon_essence' ||
      itemDef.id === 'magma_core' ||
      itemDef.id === 'slime_essence' ||
      itemDef.id === 'venom_sac'
    ) {
      const crystalMat =
        itemDef.id === 'pearl_shard'
          ? libs.silverSteel
          : itemDef.id === 'glacial_ice_shard'
          ? acc.vortexGem
          : itemDef.id === 'slime_essence' || itemDef.id === 'venom_sac'
          ? acc.emeraldGem
          : acc.infernoGem;
      const shard = new THREE.Mesh(
        cachedGeo(`drop_crystal_${itemDef.id}`, () => new THREE.OctahedronGeometry(0.18, 1)),
        crystalMat
      );
      shard.position.y = 0.2;
      group.add(shard);
    } else if (
      itemDef.id === 'minotaur_horn' ||
      itemDef.id === 'orc_tooth' ||
      itemDef.id === 'ghoul_claw' ||
      itemDef.id === 'ancient_bone'
    ) {
      const horn = new THREE.Mesh(
        cachedGeo('drop_horn', () => new THREE.ConeGeometry(0.1, 0.42, 7)),
        itemDef.id === 'minotaur_horn' ? libs.bronzeMetal : libs.boneMat
      );
      horn.rotation.z = Math.PI / 2 - 0.28;
      horn.position.y = 0.14;
      group.add(horn);
    } else if (
      itemDef.id === 'kraken_tentacle' ||
      itemDef.id === 'rat_tail' ||
      itemDef.id === 'marsh_reed'
    ) {
      const tendril = new THREE.Mesh(
        cachedGeo('drop_tendril', () =>
          createTaperedTubeGeo(
            [
              [-0.22, 0.08, 0],
              [0, 0.16, 0.08],
              [0.24, 0.1, -0.06],
            ],
            0.075,
            0.018,
            8,
            6
          )
        ),
        itemDef.id === 'kraken_tentacle'
          ? acc.amethystGem
          : itemDef.id === 'marsh_reed'
          ? acc.emeraldGem
          : libs.leatherMat
      );
      group.add(tendril);
    } else if (itemDef.id === 'spider_silk') {
      const spool = new THREE.Mesh(
        cachedGeo('drop_silk_spool_v2', () => new THREE.TorusGeometry(0.16, 0.058, 7, 14)),
        libs.silverSteel
      );
      spool.rotation.x = Math.PI / 2;
      spool.position.y = 0.09;
      const strandGeo = cachedGeo('drop_silk_strand_v2', () => new THREE.CylinderGeometry(0.012, 0.012, 0.34, 5));
      for (const ang of [0, Math.PI / 3, -Math.PI / 3]) {
        const strand = new THREE.Mesh(strandGeo, acc.bowstring);
        strand.rotation.z = Math.PI / 2;
        strand.rotation.y = ang;
        strand.position.y = 0.12;
        group.add(strand);
      }
      group.add(spool);
    } else if (itemDef.id === 'spectral_shroud') {
      const clothFold = new THREE.Mesh(
        cachedGeo('drop_shroud_cloth_v2', () =>
          createOrganicLoftGeo(
            [
              { pos: [0, 0.04, 0], rx: 0.3, rz: 0.22 },
              { pos: [0.02, 0.14, 0], rx: 0.22, rz: 0.16 },
              { pos: [-0.01, 0.23, 0], rx: 0.12, rz: 0.1 },
            ],
            10
          )
        ),
        acc.amethystGem
      );
      group.add(clothFold);
    } else if (itemDef.id === 'hydra_scale') {
      const scaleGeo = cachedGeo('drop_hydra_scale_v2', () => createHeraldicShieldGeo(0.24, 0.32, 0.036, 'kite'));
      for (let i = 0; i < 2; i++) {
        const sc = new THREE.Mesh(scaleGeo, i === 0 ? libs.emeraldScaleMat : libs.goldMetal);
        sc.rotation.x = -Math.PI / 2 + 0.18;
        sc.rotation.z = i === 0 ? -0.25 : 0.32;
        sc.position.set(i === 0 ? -0.05 : 0.06, 0.07 + i * 0.03, 0);
        group.add(sc);
      }
    } else if (itemDef.id === 'vampire_dust') {
      const mound = new THREE.Mesh(
        cachedGeo('drop_dust_mound_v2', () => new THREE.ConeGeometry(0.24, 0.18, 9)),
        libs.crimsonSteel
      );
      mound.position.y = 0.09;
      const ember = new THREE.Mesh(
        cachedGeo('drop_seal', () => new THREE.OctahedronGeometry(0.07, 0)),
        acc.rubyGem
      );
      ember.position.y = 0.2;
      group.add(mound, ember);
    } else {
      // Remaining embossed medallions & seals (corsair_insignia, ironcrown_seal, etc.)
      const disc = new THREE.Mesh(
        cachedGeo('drop_trophy_medallion', () => new THREE.CylinderGeometry(0.2, 0.2, 0.08, 10)),
        itemDef.id === 'corsair_insignia'
          ? libs.goldMetal
          : itemDef.id === 'ironcrown_seal'
          ? libs.obsidianSteel
          : libs.silverSteel
      );
      disc.position.y = 0.08;
      const jewel = new THREE.Mesh(
        cachedGeo('drop_seal', () => new THREE.OctahedronGeometry(0.08, 0)),
        itemDef.id === 'ironcrown_seal'
          ? acc.rubyGem
          : isRareItem
          ? acc.amethystGem
          : libs.goldMetal
      );
      jewel.position.y = 0.18;
      group.add(disc, jewel);
    }
  } else {
    // Monster corpse loot pouch OR player death corpse bag
    const pouch = new THREE.Mesh(
      cachedGeo('loot_pouch_geo', () =>
        createOrganicLoftGeo(
          [
            { pos: [0, 0.02, 0], rx: 0.26, rz: 0.26 },
            { pos: [0, 0.24, 0], rx: 0.36, rz: 0.34 },
            { pos: [0, 0.48, 0], rx: 0.22, rz: 0.22 },
            { pos: [0, 0.56, 0], rx: 0.13, rz: 0.13 },
            { pos: [0, 0.68, 0], rx: 0.21, rz: 0.21 },
          ],
          12
        )
      ),
      isPlayerCorpse
        ? libs.crimsonSteel
        : hasRare
        ? acc.lootSackRare
        : acc.lootSackCommon
    );

    const neck = new THREE.Mesh(
      cachedGeo('loot_pouch_neck', () => new THREE.TorusGeometry(0.15, 0.036, 6, 12)),
      libs.goldMetal
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.y = 0.55;

    if (isPlayerCorpse) {
      const skull = new THREE.Mesh(
        cachedGeo('corpse_bag_skull', () => new THREE.DodecahedronGeometry(0.16, 0)),
        libs.boneMat
      );
      skull.position.y = 0.94;
      group.add(pouch, neck, skull);
    } else {
      const gem = new THREE.Mesh(
        cachedGeo('loot_pouch_gem', () => new THREE.OctahedronGeometry(0.13, 0)),
        hasRare ? acc.amethystGem : acc.legendaryCore
      );
      gem.position.y = hasRare ? 1.02 : 0.94;
      group.add(pouch, neck, gem);
    }
  }

  // Keep small ground items shadow-free to avoid shadow-map draw-call spikes
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false;
    }
  });

  const hitProxy = new THREE.Mesh(SHARED_LOOT_HIT_GEO, SHARED_LOOT_HIT_MAT);
  hitProxy.scale.set(1.05, 1.35, 1.05);
  hitProxy.position.y = 0.675;
  hitProxy.layers.set(1);
  hitProxy.userData = {
    entityType: 'loot',
    entityId: bagId,
  };
  group.add(hitProxy);

  return { group, hitProxy, ring };
}

// Re-export createCurvedCapeGeo touch so import stays clean if extended later
export { createCurvedCapeGeo };
