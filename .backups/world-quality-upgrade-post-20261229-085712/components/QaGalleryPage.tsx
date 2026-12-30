import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MONSTER_TEMPLATES } from '../shared/gameData';
import {
  createMaterialLibrary,
  type ProceduralMaterialLibrary,
} from '../game/materials';
import {
  createMonsterModel,
  setGlobalMonsterStyle,
  type AnimatedActorRig,
} from '../game/models';
import type { MonsterStyle } from '../game/graphicsSettings';
import { computeDayNightState, type DayNightPhase } from '../game/dayNightCycle';
import {
  countObjectTriangles,
  getMonsterManifestEntry,
} from '../game/monsterManifest';

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry && !mesh.geometry.userData?.shared) {
        mesh.geometry.dispose();
      }
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !m.userData?.shared) m.dispose();
        }
      } else if (mat && !mat.userData?.shared) {
        mat.dispose();
      }
    }
  });
}

type QaTab = 'monsters' | 'terrain' | 'lighting';
type PoseMode = 'idle' | 'walk' | 'attack' | 'hit' | 'death';
type LodView = 'lod0' | 'lod1' | 'lod2';
type RegionalMoodKey =
  | 'eldoria'
  | 'desert'
  | 'frostpeak'
  | 'necropolis'
  | 'mireworm'
  | 'caldera'
  | 'coastal';

const PRIORITY_10_IDS = [
  'shadow_demon',
  'rotworm',
  'skeleton_warrior',
  'ice_golem',
  'frost_wolf',
  'sand_crab',
  'rat',
  'cave_rat',
  'swamp_slime',
  'cyclops_titan',
];

const REGIONAL_MOODS: Record<
  RegionalMoodKey,
  {
    label: string;
    sky: number;
    fog: number;
    fogDensity: number;
    keyColor: number;
    keyIntensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    groundColor: number;
    accentEmissive: number;
  }
> = {
  eldoria: {
    label: 'Eldoria Plains',
    sky: 0x7cb0e6,
    fog: 0x9ec4e8,
    fogDensity: 0.018,
    keyColor: 0xfff1d4,
    keyIntensity: 2.3,
    hemiSky: 0x93c5fd,
    hemiGround: 0x4b5d34,
    hemiIntensity: 1.05,
    groundColor: 0x4d7c3f,
    accentEmissive: 0xffb347,
  },
  desert: {
    label: 'Egypt & Desert',
    sky: 0xe6b97a,
    fog: 0xdcb278,
    fogDensity: 0.02,
    keyColor: 0xffe4ad,
    keyIntensity: 2.65,
    hemiSky: 0xfde68a,
    hemiGround: 0x8b5e2f,
    hemiIntensity: 1.0,
    groundColor: 0xc99c58,
    accentEmissive: 0xf59e0b,
  },
  frostpeak: {
    label: 'Frostpeak Glacier',
    sky: 0x9fc4e3,
    fog: 0xb4d5ef,
    fogDensity: 0.025,
    keyColor: 0xdbeafe,
    keyIntensity: 2.15,
    hemiSky: 0xbae6fd,
    hemiGround: 0x3b5878,
    hemiIntensity: 1.15,
    groundColor: 0xdbeafe,
    accentEmissive: 0x38bdf8,
  },
  necropolis: {
    label: 'Ashen Necropolis',
    sky: 0x182524,
    fog: 0x1c2e2c,
    fogDensity: 0.032,
    keyColor: 0x7ee7c6,
    keyIntensity: 1.45,
    hemiSky: 0x3b6e61,
    hemiGround: 0x181c22,
    hemiIntensity: 0.9,
    groundColor: 0x2f3b3a,
    accentEmissive: 0x34d399,
  },
  mireworm: {
    label: 'Mireworm Hollow',
    sky: 0x1f281c,
    fog: 0x2b3624,
    fogDensity: 0.034,
    keyColor: 0xb5c97a,
    keyIntensity: 1.35,
    hemiSky: 0x556b43,
    hemiGround: 0x1f1912,
    hemiIntensity: 0.85,
    groundColor: 0x424a30,
    accentEmissive: 0x84cc16,
  },
  caldera: {
    label: 'Embercrag Caldera',
    sky: 0x291512,
    fog: 0x3a1c16,
    fogDensity: 0.028,
    keyColor: 0xff8b4a,
    keyIntensity: 2.1,
    hemiSky: 0x7c2d12,
    hemiGround: 0x1c1917,
    hemiIntensity: 0.85,
    groundColor: 0x2a2422,
    accentEmissive: 0xff5a1f,
  },
  coastal: {
    label: 'Coral Coast',
    sky: 0x5ca8dc,
    fog: 0x7ec2eb,
    fogDensity: 0.019,
    keyColor: 0xfff5db,
    keyIntensity: 2.35,
    hemiSky: 0x7dd3fc,
    hemiGround: 0x2b5f73,
    hemiIntensity: 1.08,
    groundColor: 0xc2b280,
    accentEmissive: 0x22d3ee,
  },
};

const PHASE_TO_ELAPSED: Record<DayNightPhase, number> = {
  dawn: 0,
  day: 60,
  dusk: 120,
  night: 180,
};

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function QaGalleryPage() {
  const allIds = useMemo(() => Object.keys(MONSTER_TEMPLATES), []);
  const initialMonster = useMemo(() => {
    const sp = new URLSearchParams(window.location.search);
    const m = sp.get('monster');
    return m && MONSTER_TEMPLATES[m] ? m : 'shadow_demon';
  }, []);
  const initialTab = useMemo<QaTab>(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get('tab');
    if (t === 'terrain' || t === 'lighting') return t;
    return 'monsters';
  }, []);

  const spInit = useMemo(() => new URLSearchParams(window.location.search), []);
  const [tab, setTab] = useState<QaTab>(initialTab);
  const [selectedId, setSelectedId] = useState<string>(initialMonster);
  const [filterMode, setFilterMode] = useState<'all' | 'priority10' | 'early' | 'egypt' | 'boss'>('priority10');
  const [search, setSearch] = useState('');
  const [style, setStyle] = useState<MonsterStyle>(
    spInit.get('style') === 'classic' ? 'classic' : 'realistic'
  );
  const [pose, setPose] = useState<PoseMode>(() => {
    const p = spInit.get('pose');
    return p === 'walk' || p === 'attack' || p === 'hit' || p === 'death' ? p : 'idle';
  });
  const [lodView, setLodView] = useState<LodView>('lod0');
  const [topDownMode, setTopDownMode] = useState(spInit.get('topdown') === '1');
  const [autoSpin, setAutoSpin] = useState(spInit.get('spin') !== '0');
  const [wireframe, setWireframe] = useState(false);
  const [mood, setMood] = useState<RegionalMoodKey>(() => {
    const m = spInit.get('mood') as RegionalMoodKey | null;
    if (
      m &&
      ['eldoria', 'frostpeak', 'necropolis', 'mireworm', 'embercrag', 'desert', 'solis'].includes(m)
    ) {
      return m;
    }
    return 'eldoria';
  });
  const [phase, setPhase] = useState<DayNightPhase>(() => {
    const ph = spInit.get('phase') as DayNightPhase | null;
    return ph === 'dawn' || ph === 'day' || ph === 'dusk' || ph === 'night' ? ph : 'day';
  });
  const [toneMapOn, setToneMapOn] = useState(true);
  const [vignetteOn, setVignetteOn] = useState(true);
  const [modelStats, setModelStats] = useState<{ tris: number; meshes: number; scale: number; glb: string }>({
    tris: 0,
    meshes: 0,
    scale: 1,
    glb: 'procedural',
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    tab,
    selectedId,
    style,
    pose,
    lodView,
    topDownMode,
    autoSpin,
    wireframe,
    mood,
    phase,
    toneMapOn,
  });
  stateRef.current = {
    tab,
    selectedId,
    style,
    pose,
    lodView,
    topDownMode,
    autoSpin,
    wireframe,
    mood,
    phase,
    toneMapOn,
  };

  const sceneApiRef = useRef<{
    rebuildMonster?: () => void;
    rebuildTerrain?: () => void;
    rebuildLighting?: () => void;
    applyMoodAndPhase?: () => void;
    resetCamera?: () => void;
  }>({});

  const filteredIds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allIds.filter((id) => {
      const tpl = MONSTER_TEMPLATES[id];
      if (!tpl) return false;
      if (q && !id.toLowerCase().includes(q) && !tpl.name.toLowerCase().includes(q)) return false;
      if (filterMode === 'priority10') return PRIORITY_10_IDS.includes(id);
      if (filterMode === 'early') return tpl.level <= 15;
      if (filterMode === 'egypt') return tpl.level >= 40;
      if (filterMode === 'boss') return tpl.isBoss || tpl.maxHp >= 600;
      return true;
    });
  }, [allIds, search, filterMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1000, container.clientHeight || 700);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const scene = new THREE.Scene();
    scene.environment = envTex;
    scene.background = new THREE.Color(0x131922);
    scene.fog = new THREE.FogExp2(0x131922, 0.018);

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 1000) / Math.max(1, container.clientHeight || 700),
      0.1,
      220
    );
    camera.position.set(0, 2.4, 6.2);
    camera.lookAt(0, 1.0, 0);

    // 3-point PBR studio rig
    const hemi = new THREE.HemisphereLight(0xaad4ff, 0x3b352d, 1.05);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.35);
    key.position.set(6, 10, 7);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rim.position.set(-7, 4.5, -6);
    scene.add(hemi, key, rim);

    const libs: ProceduralMaterialLibrary = createMaterialLibrary(renderer, isSoftwareGl);

    const rootMonster = new THREE.Group();
    const rootTerrain = new THREE.Group();
    const rootLighting = new THREE.Group();
    scene.add(rootMonster, rootTerrain, rootLighting);

    // Turntable pedestal & subtle contact floor for Monster tab
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.92, 0.18, 36),
      new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.72, metalness: 0.18 })
    );
    pedestal.position.y = -0.09;
    pedestal.receiveShadow = true;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.62, 1.72, 48),
      new THREE.MeshBasicMaterial({ color: 0xc5a059, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    const floorGrid = new THREE.GridHelper(24, 24, 0x3b4960, 0x222a36);
    floorGrid.position.y = -0.18;
    rootMonster.add(pedestal, ring, floorGrid);

    let activeRig: AnimatedActorRig | null = null;
    let monsterHolder = new THREE.Group();
    rootMonster.add(monsterHolder);

    let orbitYaw = 0.35;
    let orbitPitch = 0.25;
    let orbitDist = 5.4;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    const rebuildMonster = () => {
      if (activeRig) {
        monsterHolder.remove(activeRig.group);
        disposeObject3D(activeRig.group);
        activeRig = null;
      }
      const { selectedId: id, style: st, lodView: lv, wireframe: wf } = stateRef.current;
      setGlobalMonsterStyle(st);
      const rig = createMonsterModel(id, libs, `qa_${id}`, false, 'high', st);
      rig.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = (obj as THREE.Mesh).material;
          const mats = Array.isArray(m) ? m : [m];
          for (const mat of mats) {
            if ('wireframe' in mat) (mat as THREE.MeshStandardMaterial).wireframe = wf;
          }
        }
      });

      // Respect LOD preview selector explicitly
      if (rig.lod) {
        rig.lod.autoUpdate = false;
        rig.body.visible = lv === 'lod0';
        if (rig.lod1Object) rig.lod1Object.visible = lv === 'lod1';
        if (rig.lod2Object) rig.lod2Object.visible = lv === 'lod2';
      }

      monsterHolder.add(rig.group);
      activeRig = rig;

      // Auto-frame camera distance nicely based on bounding box
      const box = new THREE.Box3().setFromObject(rig.body);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(1.0, size.x, size.y, size.z);
      orbitDist = Math.max(3.1, Math.min(13.5, maxDim * 2.15));
      monsterHolder.userData.centerY = Math.max(0.45, center.y);

      let meshCount = 0;
      rig.body.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshCount++;
      });
      const entry = getMonsterManifestEntry(id);
      setModelStats({
        tris: countObjectTriangles(rig.body),
        meshes: meshCount,
        scale: rig.baseScale,
        glb: entry?.available ? 'glb-active' : `procedural (${entry ? entry.url : 'no entry'})`,
      });
    };

    const rebuildTerrain = () => {
      while (rootTerrain.children.length > 0) {
        const ch = rootTerrain.children[0];
        rootTerrain.remove(ch);
        disposeObject3D(ch);
      }

      const mats: { label: string; mat: THREE.Material; extra?: () => THREE.Object3D }[] = [
        { label: 'Grass', mat: libs.grassGround },
        { label: 'Dirt', mat: libs.dirtGround },
        { label: 'Sand', mat: libs.sandGround },
        { label: 'Cobble', mat: libs.cobblestone },
        { label: 'Frost Snow', mat: (libs as unknown as Record<string, THREE.Material>).frostSnowFloor ?? libs.frostRockMat },
        { label: 'Basalt', mat: libs.basaltGround },
        { label: 'Wood', mat: libs.woodFloor },
        { label: 'Water', mat: libs.water },
      ];

      mats.forEach((item, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const tile = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), item.mat);
        tile.position.set((col - 1.5) * 3.1, 0, (row - 0.5) * 3.4);
        tile.receiveShadow = true;
        rootTerrain.add(tile);
      });

      // Rocks & Frostpeak crystal samples along front row
      const rockSampleMat = libs.rockMat;
      for (let i = 0; i < 3; i++) {
        const geo = new THREE.DodecahedronGeometry(0.75 + i * 0.14, 1);
        const pos = geo.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const x = pos.getX(v);
          const y = pos.getY(v);
          const z = pos.getZ(v);
          const n = 1 + 0.16 * Math.sin(x * 3.1 + i) * Math.cos(z * 2.7 - y * 2.1);
          pos.setXYZ(v, x * n * 1.15, Math.max(-0.35, y * n * 0.72), z * n);
        }
        geo.computeVertexNormals();
        const rMesh = new THREE.Mesh(geo, rockSampleMat);
        rMesh.position.set(-4.0 + i * 2.2, 0.45, 4.1);
        rMesh.castShadow = true;
        rMesh.receiveShadow = true;
        rootTerrain.add(rMesh);
      }

      // Faceted translucent ice crystal cluster
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x0284c7,
        emissiveIntensity: 0.42,
        roughness: 0.12,
        metalness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
      });
      const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.92, metalness: 0.02 });
      const cg = new THREE.Group();
      cg.position.set(2.8, 0.0, 4.1);
      [
        { x: 0, h: 1.8, r: 0.34, rx: 0.08, rz: -0.06 },
        { x: -0.45, h: 1.25, r: 0.24, rx: 0.22, rz: 0.3 },
        { x: 0.46, h: 1.15, r: 0.23, rx: -0.18, rz: -0.28 },
      ].forEach((c) => {
        const sg = new THREE.Group();
        sg.position.set(c.x, 0, 0);
        sg.rotation.set(c.rx, 0.3, c.rz);
        const shard = new THREE.Mesh(new THREE.ConeGeometry(c.r, c.h, 6), crystalMat);
        shard.position.y = c.h * 0.5;
        sg.add(shard);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(c.r * 0.34, c.h * 0.24, 6), snowCapMat);
        cap.position.y = c.h * 0.88;
        sg.add(cap);
        cg.add(sg);
      });
      rootTerrain.add(cg);
    };

    const rebuildLighting = () => {
      while (rootLighting.children.length > 0) {
        const ch = rootLighting.children[0];
        rootLighting.remove(ch);
        disposeObject3D(ch);
      }
      const mCfg = REGIONAL_MOODS[stateRef.current.mood];
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(14, 48),
        new THREE.MeshStandardMaterial({ color: mCfg.groundColor, roughness: 0.92, metalness: 0.02 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      rootLighting.add(ground);

      // Architectural silhouette + glowing brazier lanterns for mood test
      const pillarMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.82 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: mCfg.accentEmissive,
        emissive: mCfg.accentEmissive,
        emissiveIntensity: 2.2,
        roughness: 0.25,
      });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const px = Math.cos(a) * 4.2;
        const pz = Math.sin(a) * 4.2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 3.2, 8), pillarMat);
        col.position.set(px, 1.6, pz);
        col.castShadow = true;
        const brazier = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), glowMat);
        brazier.position.set(px, 3.35, pz);
        rootLighting.add(col, brazier);
      }
      const hero = createMonsterModel('shadow_demon', libs, 'qa_lighting_hero', false, 'high', 'realistic');
      if (hero.lod) {
        hero.lod.autoUpdate = false;
        hero.lod.levels.forEach((lvl, idx) => {
          lvl.object.visible = idx === 0;
        });
      }
      hero.group.position.set(0, 0, 0);
      rootLighting.add(hero.group);
    };

    const applyMoodAndPhase = () => {
      const { tab: curTab, mood: mKey, phase: ph, toneMapOn: tm } = stateRef.current;
      renderer.toneMapping = tm ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      renderer.toneMappingExposure = tm ? 1.08 : 1.0;

      if (curTab === 'lighting') {
        const cfg = REGIONAL_MOODS[mKey];
        const dn = computeDayNightState(PHASE_TO_ELAPSED[ph], { isSurface: mKey !== 'mireworm' && mKey !== 'caldera' });
        const skyColor = new THREE.Color(cfg.sky).lerp(new THREE.Color(0x091326), dn.nightMix * 0.72);
        const fogColor = new THREE.Color(cfg.fog).lerp(new THREE.Color(0x0d192b), dn.nightMix * 0.72);
        if (dn.dawnMix > 0.1 || dn.duskMix > 0.1) {
          skyColor.lerp(new THREE.Color(0xf97316), dn.twilightMix * 0.48);
          fogColor.lerp(new THREE.Color(0xd97706), dn.twilightMix * 0.42);
        }
        scene.background = skyColor;
        scene.fog = new THREE.FogExp2(fogColor.getHex(), cfg.fogDensity);
        key.color.setHex(cfg.keyColor);
        if (dn.twilightMix > 0.2) key.color.lerp(new THREE.Color(0xff9b54), dn.twilightMix * 0.7);
        if (dn.nightMix > 0.5) key.color.lerp(new THREE.Color(0x93c5fd), 0.72);
        key.intensity = cfg.keyIntensity * (0.35 + dn.daylight * 0.75);
        key.position.set(dn.sunOffset.x * 0.35, dn.sunOffset.y * 0.32, dn.sunOffset.z * 0.35);
        hemi.color.setHex(cfg.hemiSky);
        hemi.groundColor.setHex(cfg.hemiGround);
        hemi.intensity = cfg.hemiIntensity * (0.45 + dn.daylight * 0.65);
      } else if (curTab === 'terrain') {
        scene.background = new THREE.Color(0x283649);
        scene.fog = new THREE.FogExp2(0x283649, 0.015);
        key.color.setHex(0xfff4dd);
        key.intensity = 2.4;
        key.position.set(8, 12, 8);
        hemi.color.setHex(0xbad6fa);
        hemi.groundColor.setHex(0x3f4337);
        hemi.intensity = 1.05;
      } else {
        scene.background = new THREE.Color(0x161f2b);
        scene.fog = new THREE.FogExp2(0x161f2b, 0.02);
        key.color.setHex(0xfff2dc);
        key.intensity = 2.4;
        key.position.set(6, 10, 7);
        hemi.color.setHex(0xaed3ff);
        hemi.groundColor.setHex(0x352e27);
        hemi.intensity = 1.1;
      }
    };

    const resetCamera = () => {
      orbitYaw = 0.35;
      orbitPitch = 0.25;
    };

    sceneApiRef.current = { rebuildMonster, rebuildTerrain, rebuildLighting, applyMoodAndPhase, resetCamera };

    rebuildMonster();
    rebuildTerrain();
    rebuildLighting();
    applyMoodAndPhase();

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      orbitYaw -= dx * 0.008;
      orbitPitch = Math.max(-0.2, Math.min(1.42, orbitPitch + dy * 0.006));
    };
    const onUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      orbitDist = Math.max(2.0, Math.min(20, orbitDist + e.deltaY * 0.006));
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || 1000;
      const h = Math.max(1, container.clientHeight || 700);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastMs = performance.now();
    let t = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastMs) * 0.001);
      lastMs = now;
      t += dt;

      const cur = stateRef.current;
      rootMonster.visible = cur.tab === 'monsters';
      rootTerrain.visible = cur.tab === 'terrain';
      rootLighting.visible = cur.tab === 'lighting';

      if (cur.tab === 'monsters') {
        if (cur.autoSpin && !isDragging) orbitYaw += dt * 0.55;
        const cy = (monsterHolder.userData.centerY as number) || 1.0;
        const effPitch = cur.topDownMode ? 1.18 : orbitPitch;
        const effDist = cur.topDownMode ? Math.max(8.5, orbitDist * 1.9) : orbitDist;
        camera.position.set(
          Math.sin(orbitYaw) * Math.cos(effPitch) * effDist,
          cy + Math.sin(effPitch) * effDist,
          Math.cos(orbitYaw) * Math.cos(effPitch) * effDist
        );
        camera.lookAt(0, cy, 0);

        // Animate pose cleanly on the rig
        if (activeRig) {
          const rig = activeRig;
          const torsoObj = rig.torso;
          const headObj = rig.head;
          if (torsoObj) {
            torsoObj.position.y =
              torsoObj.userData.baseY !== undefined
                ? torsoObj.userData.baseY
                : (torsoObj.userData.baseY = torsoObj.position.y);
            torsoObj.rotation.set(0, 0, 0);
          }
          if (headObj) headObj.rotation.set(0, 0, 0);
          const breathe = Math.sin(t * 2.4) * 0.025;
          rig.body.rotation.set(0, 0, 0);
          if (cur.pose === 'idle') {
            if (torsoObj) torsoObj.position.y = torsoObj.userData.baseY + breathe;
            if (headObj) headObj.rotation.y = Math.sin(t * 1.4) * 0.22;
            if (rig.wings) {
              rig.wings[0].rotation.y = Math.sin(t * 3.1) * 0.16;
              rig.wings[1].rotation.y = -Math.sin(t * 3.1) * 0.16;
            }
            if (rig.tail) rig.tail.rotation.y = Math.sin(t * 2.2) * 0.24;
          } else if (cur.pose === 'walk') {
            const s = Math.sin(t * 6.5);
            if (torsoObj) torsoObj.position.y = torsoObj.userData.baseY + Math.abs(s) * 0.08;
            if (rig.leftLeg) rig.leftLeg.rotation.x = s * 0.42;
            if (rig.rightLeg) rig.rightLeg.rotation.x = -s * 0.42;
            if (rig.leftArm) rig.leftArm.rotation.x = -s * 0.36;
            if (rig.rightArm) rig.rightArm.rotation.x = s * 0.36;
            if (rig.tail) rig.tail.rotation.y = s * 0.32;
          } else if (cur.pose === 'attack') {
            const ph = (t * 2.1) % 1;
            const swing = ph < 0.4 ? -ph * 2.0 : Math.sin(((ph - 0.4) / 0.6) * Math.PI) * 1.35;
            if (torsoObj) torsoObj.rotation.x = swing * 0.28;
            if (rig.rightArm) rig.rightArm.rotation.x = -swing * 1.1;
            if (rig.leftArm) rig.leftArm.rotation.x = -swing * 0.45;
          } else if (cur.pose === 'hit') {
            const j = Math.sin(t * 9.0) * 0.14;
            if (torsoObj) torsoObj.rotation.x = -0.26 + j;
            if (headObj) headObj.rotation.z = j * 1.2;
          } else if (cur.pose === 'death') {
            rig.body.rotation.x = -1.35;
          }
          if (rig.realisticExtras) {
            for (const ex of rig.realisticExtras) {
              const sp = (ex.userData?.spinSpeed as number) ?? 0;
              if (sp) ex.rotation.z += sp * dt;
            }
          }
        }
      } else if (cur.tab === 'terrain') {
        camera.position.set(Math.sin(orbitYaw) * 11, 7.5, Math.cos(orbitYaw) * 11.5);
        camera.lookAt(0, 0.2, 0.8);
      } else {
        if (cur.autoSpin && !isDragging) orbitYaw += dt * 0.25;
        camera.position.set(Math.sin(orbitYaw) * 9.5, 4.4, Math.cos(orbitYaw) * 9.5);
        camera.lookAt(0, 1.4, 0);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      libs.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    sceneApiRef.current.rebuildMonster?.();
  }, [selectedId, style, lodView, wireframe]);

  useEffect(() => {
    sceneApiRef.current.rebuildLighting?.();
    sceneApiRef.current.applyMoodAndPhase?.();
  }, [mood, phase, tab, toneMapOn]);

  const currentTpl = MONSTER_TEMPLATES[selectedId];
  const idx = Math.max(0, filteredIds.indexOf(selectedId));
  const stepMonster = (delta: number) => {
    if (filteredIds.length === 0) return;
    const nextIdx = (idx + delta + filteredIds.length) % filteredIds.length;
    setSelectedId(filteredIds[nextIdx]);
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#0e141d] text-slate-100 select-none"
      data-qa-page="true"
      data-qa-tab={tab}
      data-qa-monster={selectedId}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Subtle optional vignette preview */}
      {vignetteOn && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(5,8,14,0.48) 100%)',
          }}
        />
      )}

      {/* Top compact QA header */}
      <div className="absolute left-3 right-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-[#0c1118]/92 px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold tracking-wide text-amber-300">ETERNAL REALMS /qa</span>
          <div className="flex gap-1">
            {(['monsters', 'terrain', 'lighting'] as QaTab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded px-2.5 py-1 font-semibold capitalize transition-colors ${
                  tab === t
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
          {tab === 'monsters' && (
            <>
              <span className="text-amber-200 font-bold">
                {currentTpl?.name ?? selectedId} (Lv.{currentTpl?.level ?? 1})
              </span>
              <span>{modelStats.tris} tris</span>
              <span>{modelStats.meshes} meshes</span>
              <span>scale {modelStats.scale.toFixed(2)}</span>
              <span className="hidden md:inline text-slate-400">{modelStats.glb}</span>
            </>
          )}
          <a
            href="/"
            className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-700"
          >
            Back to Game
          </a>
        </div>
      </div>

      {/* Bottom collapsible-style control dock */}
      <div className="absolute bottom-3 left-3 right-3 z-10 mx-auto max-w-5xl rounded-lg border border-slate-700/80 bg-[#0b1017]/92 p-2.5 text-xs">
        {tab === 'monsters' && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepMonster(-1)}
                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                Prev
              </button>
              <select
                aria-label="Select monster"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-slate-100"
              >
                {filteredIds.map((id) => (
                  <option key={id} value={id}>
                    {MONSTER_TEMPLATES[id].name} ({id}) · Lv.{MONSTER_TEMPLATES[id].level}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => stepMonster(1)}
                className="rounded bg-slate-800 px-2 py-1 hover:bg-slate-700"
              >
                Next
              </button>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 104 monsters..."
                className="w-36 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
              />
              {(['priority10', 'early', 'egypt', 'boss', 'all'] as const).map((fm) => (
                <button
                  key={fm}
                  type="button"
                  onClick={() => setFilterMode(fm)}
                  className={`rounded px-2 py-1 text-[11px] ${
                    filterMode === fm ? 'bg-sky-700 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {fm === 'priority10' ? 'Weakest 10' : fm.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['realistic', 'classic'] as MonsterStyle[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStyle(st)}
                  className={`rounded px-2 py-1 font-semibold capitalize ${
                    style === st ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
              <span className="mx-1 text-slate-600">|</span>
              {(['idle', 'walk', 'attack', 'hit', 'death'] as PoseMode[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPose(p)}
                  className={`rounded px-2 py-1 capitalize ${
                    pose === p ? 'bg-amber-700 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
              <span className="mx-1 text-slate-600">|</span>
              {(['lod0', 'lod1', 'lod2'] as LodView[]).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLodView(lv)}
                  className={`rounded px-2 py-1 uppercase ${
                    lodView === lv ? 'bg-indigo-700 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {lv}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setTopDownMode((v) => !v)}
                className={`rounded px-2 py-1 ${
                  topDownMode ? 'bg-purple-700 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {topDownMode ? 'Top-Down: ON' : 'Top-Down: OFF'}
              </button>
              <button
                type="button"
                onClick={() => setAutoSpin((v) => !v)}
                className="rounded bg-slate-800 px-2 py-1 text-slate-300"
              >
                {autoSpin ? 'Spin: ON' : 'Spin: OFF'}
              </button>
              <button
                type="button"
                onClick={() => setWireframe((v) => !v)}
                className={`rounded px-2 py-1 ${
                  wireframe ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Wire
              </button>
            </div>
          </div>
        )}

        {tab === 'terrain' && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
            <span>
              Row 1: Grass · Dirt · Sand · Cobble &nbsp;|&nbsp; Row 2: Frost Snow · Basalt · Wood · Water &nbsp;|&nbsp; Front: Rounded Rocks & Faceted Ice Crystals with Snow Caps
            </span>
            <button
              type="button"
              onClick={() => sceneApiRef.current.resetCamera?.()}
              className="rounded bg-slate-800 px-2.5 py-1 hover:bg-slate-700"
            >
              Reset View
            </button>
          </div>
        )}

        {tab === 'lighting' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(['dawn', 'day', 'dusk', 'night'] as DayNightPhase[]).map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => setPhase(ph)}
                className={`rounded px-2.5 py-1 font-semibold capitalize ${
                  phase === ph ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {ph}
              </button>
            ))}
            <span className="mx-1 text-slate-600">|</span>
            {(Object.keys(REGIONAL_MOODS) as RegionalMoodKey[]).map((mk) => (
              <button
                key={mk}
                type="button"
                onClick={() => setMood(mk)}
                className={`rounded px-2 py-1 text-[11px] ${
                  mood === mk ? 'bg-sky-700 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {REGIONAL_MOODS[mk].label}
              </button>
            ))}
            <span className="mx-1 text-slate-600">|</span>
            <button
              type="button"
              onClick={() => setToneMapOn((v) => !v)}
              className={`rounded px-2 py-1 ${
                toneMapOn ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              ACES: {toneMapOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setVignetteOn((v) => !v)}
              className={`rounded px-2 py-1 ${
                vignetteOn ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              Vignette: {vignetteOn ? 'ON' : 'OFF'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
