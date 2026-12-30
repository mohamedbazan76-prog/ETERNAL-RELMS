import * as THREE from 'three';
import { createMaterialLibrary } from './materials';
import { createMonsterModel, disposeActorRig } from './models';
import { buildFantasyWorld } from './worldBuilder';
import { groundHeightAt } from '../shared/gameData';
import { FLOOR_IDS, type FloorId } from '../shared/worldGrid';

export interface SceneShotSpec {
  id: string;
  floor: FloorId;
  target: [number, number];
  camOffset: [number, number, number];
  monsters?: { id: string; x: number; z: number; yaw?: number }[];
  lighting?: 'daylight' | 'cathedral' | 'cavern';
}

export const LOCATION_SCENE_SPECS: SceneShotSpec[] = [
  // Forgotten Cathedral sub-areas (underground ceilings sit at y + 4.35m, so keep cameras at y + 3.1m..3.4m)
  {
    id: 'cathedral_main_nave',
    floor: -1,
    target: [451, -11],
    camOffset: [-5.5, 3.2, 10.5],
    lighting: 'cathedral',
    monsters: [
      { id: 'cathedral_acolyte', x: 449.5, z: -12, yaw: 0.35 },
      { id: 'cathedral_bone_guard', x: 452.5, z: -10, yaw: -0.45 },
    ],
  },
  {
    id: 'cathedral_forgotten_halls',
    floor: -2,
    target: [445, 5],
    camOffset: [-6.5, 3.3, 11.5],
    lighting: 'cathedral',
    monsters: [
      { id: 'cathedral_void_mage', x: 443, z: 4, yaw: 0.5 },
      { id: 'cathedral_weeping_spirit', x: 447.5, z: 6.5, yaw: -0.35 },
    ],
  },
  {
    id: 'cathedral_bone_crypts',
    floor: -1,
    target: [489, -43],
    camOffset: [-8.5, 3.25, 6.5],
    lighting: 'cathedral',
    monsters: [
      { id: 'cathedral_bone_colossus', x: 488.5, z: -42.5, yaw: -0.6 },
      { id: 'cathedral_corrupted_monk', x: 486.5, z: -44.5, yaw: -0.35 },
    ],
  },
  {
    id: 'cathedral_ancient_catacombs',
    floor: -4,
    target: [441, 4],
    camOffset: [-6.5, 3.35, 11],
    lighting: 'cathedral',
    monsters: [
      { id: 'cathedral_vampire_lord', x: 439.5, z: 3, yaw: 0.45 },
      { id: 'cathedral_abyss_knight', x: 443.5, z: 5.5, yaw: -0.4 },
    ],
  },
  {
    id: 'cathedral_forbidden_sanctum',
    floor: -5,
    target: [441, 59],
    camOffset: [-6.5, 3.4, -12.5],
    lighting: 'cathedral',
    monsters: [
      { id: 'cathedral_arch_confessor', x: 441, z: 58.5, yaw: 3.0 },
      { id: 'cathedral_blood_cleric', x: 437.5, z: 56, yaw: 2.6 },
    ],
  },

  // Ironfist Giant Camp (100% Outdoor Floor 0 daylight)
  {
    id: 'ironfist_gate',
    floor: 0,
    target: [543, 1],
    camOffset: [-11.5, 8.5, 10.5],
    lighting: 'daylight',
    monsters: [
      { id: 'ironfist_guard', x: 545, z: -2, yaw: -0.7 },
      { id: 'ironfist_giant', x: 548, z: 4, yaw: -0.5 },
    ],
  },
  {
    id: 'ironfist_scout_outpost',
    floor: 0,
    target: [535, -9],
    camOffset: [-10.5, 7.8, 10],
    lighting: 'daylight',
    monsters: [
      { id: 'ember_wasp', x: 540, z: -12, yaw: -0.6 },
    ],
  },
  {
    id: 'ironfist_blacksmith_forge_yard',
    floor: 0,
    target: [628, -54],
    camOffset: [-11.5, 8.8, 11.5],
    lighting: 'daylight',
    monsters: [
      { id: 'ironfist_forgehand', x: 626, z: -53, yaw: 0.5 },
      { id: 'ironfist_forgehand', x: 631, z: -56, yaw: -0.6 },
    ],
  },
  {
    id: 'ironfist_ruined_caravan_battlefield',
    floor: 0,
    target: [572, 62],
    camOffset: [-11, 8.5, 11],
    lighting: 'daylight',
    monsters: [
      { id: 'pale_wisp', x: 570, z: 60, yaw: 0.4 },
      { id: 'ironfist_brute', x: 575, z: 64, yaw: -0.5 },
    ],
  },
  {
    id: 'ironfist_giant_sparring_ground',
    floor: 0,
    target: [628, 52],
    camOffset: [-11, 8.8, 11.5],
    lighting: 'daylight',
    monsters: [
      { id: 'ironfist_giant', x: 626, z: 50, yaw: 0.6 },
      { id: 'ironfist_guard', x: 631, z: 54, yaw: -0.7 },
    ],
  },
  {
    id: 'ironfist_hidden_highland_shelf',
    floor: 0,
    target: [648, -72],
    camOffset: [9.5, 8.2, 10.5],
    lighting: 'daylight',
    monsters: [
      { id: 'ember_wasp', x: 646, z: -71, yaw: 0.4 },
      { id: 'ironfist_brute', x: 650, z: -74, yaw: -0.6 },
    ],
  },
  {
    id: 'ironfist_warlord_stronghold',
    floor: 0,
    target: [649, 1],
    camOffset: [-12, 9.5, 11.5],
    lighting: 'daylight',
    monsters: [
      { id: 'ironfist_warlord', x: 649, z: 1, yaw: -0.4 },
      { id: 'ironfist_guard', x: 645, z: -3, yaw: -0.5 },
    ],
  },

  // World Surface Landmarks for Encyclopedia / Home / World differentiation
  {
    id: 'egypt_oasis_palace_3d',
    floor: 0,
    target: [137, -482],
    camOffset: [-14, 11, 15],
    lighting: 'daylight',
    monsters: [
      { id: 'anubis_guard', x: 135, z: -480, yaw: 0.3 },
    ],
  },
  {
    id: 'darkwood_oathbreaker_3d',
    floor: 0,
    target: [504, 0],
    camOffset: [-12, 9.5, 12],
    lighting: 'daylight',
    monsters: [
      { id: 'undead_knight', x: 502, z: 1, yaw: 0.5 },
    ],
  },
  {
    id: 'port_solis_harbor_3d',
    floor: 0,
    target: [145, 1],
    camOffset: [-13, 10, 14],
    lighting: 'daylight',
  },
];

export function captureLocationScreenshots(
  specs: SceneShotSpec[] = LOCATION_SCENE_SPECS,
  width = 1280,
  height = 720
): Record<string, string> {
  const results: Record<string, string> = {};
  if (typeof document === 'undefined') return results;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'default',
  });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.32;

  const libs = createMaterialLibrary(renderer, false);
  libs.applyQuality('high');
  const world = buildFantasyWorld(renderer, libs, 'high');

  const scene = new THREE.Scene();
  scene.add(world.group);

  // Force region arch groups & building LODs visible when capturing world viewpoints
  for (const g of Object.values(world.regionArchGroups)) {
    if (g) g.visible = true;
  }

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.05);
  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.75);
  const accentPoint = new THREE.PointLight(0xffb454, 8.5, 58, 1.0);
  const fillPoint = new THREE.PointLight(0x93c5fd, 5.2, 58, 1.0);
  scene.add(hemiLight, sunLight, sunLight.target, rimLight, accentPoint, fillPoint);

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.25, 220);

  try {
    for (const spec of specs) {
      world.ensureFloorBuilt(spec.floor);
      for (const fid of FLOOR_IDS) {
        const fg = world.floorGroups[fid];
        if (fg) fg.visible = fid === spec.floor;
      }

      const tx = spec.target[0];
      const tz = spec.target[1];
      const ty = groundHeightAt(tx, tz, spec.floor);

      // Ensure nearby chunks are visible
      const chunks = world.chunksByFloor[spec.floor] || [];
      for (const ch of chunks) {
        const d = Math.hypot(ch.cx - tx, ch.cz - tz);
        ch.group.visible = d <= 135;
      }

      if (spec.lighting === 'daylight') {
        camera.fov = 44;
        scene.background = new THREE.Color(0x6e9bc8);
        scene.fog = new THREE.FogExp2(0x7ca2c9, 0.0048);
        hemiLight.color.setHex(0xe0f2fe);
        hemiLight.groundColor.setHex(0x4a4031);
        hemiLight.intensity = 1.15;
        sunLight.color.setHex(0xfff4de);
        sunLight.intensity = 2.35;
        sunLight.position.set(tx + 30, ty + 48, tz + 26);
        sunLight.target.position.set(tx, ty, tz);
        sunLight.target.updateMatrixWorld();
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.65;
        rimLight.position.set(tx - 24, ty + 20, tz - 24);
        accentPoint.intensity = 0;
        fillPoint.intensity = 0;
      } else {
        camera.fov = 52;
        scene.background = new THREE.Color(0x110e1d);
        scene.fog = new THREE.FogExp2(0x110e1d, 0.009);
        hemiLight.color.setHex(spec.floor <= -4 ? 0xd8b4fe : 0xbae6fd);
        hemiLight.groundColor.setHex(0x2a2135);
        hemiLight.intensity = 1.75;
        sunLight.color.setHex(0xfde68a);
        sunLight.intensity = 1.15;
        sunLight.position.set(tx + 10, ty + 14, tz + 10);
        sunLight.target.position.set(tx, ty, tz);
        sunLight.target.updateMatrixWorld();
        rimLight.color.setHex(spec.floor <= -4 ? 0xf43f5e : 0x60a5fa);
        rimLight.intensity = 1.05;
        rimLight.position.set(tx - 14, ty + 10, tz - 14);
        accentPoint.color.setHex(0xffc06b);
        accentPoint.intensity = 16;
        accentPoint.position.set(tx + spec.camOffset[0] * 0.4, ty + 3.2, tz + spec.camOffset[2] * 0.4);
        fillPoint.color.setHex(spec.floor <= -4 ? 0xd8b4fe : 0x93c5fd);
        fillPoint.intensity = 10;
        fillPoint.position.set(tx - spec.camOffset[0] * 0.35, ty + 3.1, tz - spec.camOffset[2] * 0.35);
      }

      const placedRigs: ReturnType<typeof createMonsterModel>[] = [];
      for (const mp of spec.monsters || []) {
        try {
          const rig = createMonsterModel(mp.id, libs, `scene_cap_${spec.id}_${mp.id}`, true, 'high');
          const my = groundHeightAt(mp.x, mp.z, spec.floor);
          rig.group.position.set(mp.x, my, mp.z);
          if (typeof mp.yaw === 'number') rig.body.rotation.y = mp.yaw;
          scene.add(rig.group);
          placedRigs.push(rig);
        } catch {
          // skip individual monster if unavailable
        }
      }

      camera.position.set(
        tx + spec.camOffset[0],
        ty + spec.camOffset[1],
        tz + spec.camOffset[2]
      );
      camera.lookAt(tx, ty + 1.4, tz);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      renderer.render(scene, camera);
      results[spec.id] = renderer.domElement.toDataURL('image/png');

      for (const rig of placedRigs) {
        scene.remove(rig.group);
        disposeActorRig(rig, libs);
      }
    }
  } finally {
    world.dispose();
    libs.dispose();
    renderer.dispose();
  }

  return results;
}
