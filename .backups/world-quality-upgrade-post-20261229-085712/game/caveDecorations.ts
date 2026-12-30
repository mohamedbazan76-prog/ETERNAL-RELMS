import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';
import type { FloorId } from '../shared/worldGrid';
import {
  getCaveAccentHex,
  planCaveDecorations,
  type CaveDecorationPlacement,
  type CaveDecorationPlan,
  type CaveLightNode,
} from '../shared/caveDecorationPlan';
import type { ProceduralMaterialLibrary } from './materials';

const WORLD_CHUNK_SIZE = 36;

export interface CaveDecorationsOptions {
  floorId: FloorId;
  quality: GraphicsQuality;
  libs: ProceduralMaterialLibrary;
  getChunkGroup: (chunkX: number, chunkZ: number) => THREE.Group;
  lampTargetGroup: THREE.Group;
  torchPositions: THREE.Vector3[];
  lightNodes?: CaveLightNode[];
  deferPointLightsToPool?: boolean;
  maxAniso: number;
  allowKeyLights?: boolean;
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

export interface CaveDecorationsResult {
  plan: CaveDecorationPlan;
  totalInstances: number;
  meshCount: number;
  pointLightCount: number;
}

const _dummy = new THREE.Object3D();
const _partMat4 = new THREE.Matrix4();
const _baseMat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _qPart = new THREE.Quaternion();
const _vPos = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _euler = new THREE.Euler();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

interface ProceduralCaveTexPack {
  hieroglyphMap: THREE.CanvasTexture;
  hieroglyphBump: THREE.CanvasTexture;
  reliefMap: THREE.CanvasTexture;
  reliefBump: THREE.CanvasTexture;
  runeEmissiveMap: THREE.CanvasTexture;
  cobwebMap: THREE.CanvasTexture;
}

function buildCaveTexturePack(maxAniso: number): ProceduralCaveTexPack {
  // 1. Carved Egyptian Hieroglyph Panel (albedo + bump)
  const [hc, hCtx] = makeCanvas(256, 256);
  const [hb, hBtx] = makeCanvas(256, 256);
  if (hCtx && hBtx) {
    hCtx.fillStyle = '#c8a261';
    hCtx.fillRect(0, 0, 256, 256);
    hBtx.fillStyle = '#a0a0a0';
    hBtx.fillRect(0, 0, 256, 256);

    // Outer recessed cartouche frame
    hCtx.strokeStyle = '#6f4e27';
    hCtx.lineWidth = 10;
    hCtx.strokeRect(10, 10, 236, 236);
    hBtx.strokeStyle = '#404040';
    hBtx.lineWidth = 12;
    hBtx.strokeRect(10, 10, 236, 236);

    // Lapis & turquoise painted top/bottom frieze stripes
    hCtx.fillStyle = '#1e3a8a';
    hCtx.fillRect(20, 22, 216, 18);
    hCtx.fillRect(20, 216, 216, 18);
    hCtx.fillStyle = '#0d9488';
    for (let x = 28; x < 228; x += 24) {
      hCtx.fillRect(x, 26, 10, 10);
      hCtx.fillRect(x, 220, 10, 10);
    }

    // Center golden Eye / Ankh / Sun disk / Djed pillar motifs
    const drawMotif = (ctx: CanvasRenderingContext2D, isBump: boolean) => {
      // Top sun disk & wings
      ctx.fillStyle = isBump ? '#505050' : '#d97706';
      ctx.beginPath();
      ctx.arc(128, 78, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isBump ? '#3c3c3c' : '#fde68a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(46, 78);
      ctx.lineTo(100, 72);
      ctx.moveTo(210, 78);
      ctx.lineTo(156, 72);
      ctx.moveTo(56, 90);
      ctx.lineTo(102, 84);
      ctx.moveTo(200, 90);
      ctx.lineTo(154, 84);
      ctx.stroke();

      // Ankh glyphs left & right
      ctx.strokeStyle = isBump ? '#3a3a3a' : '#f59e0b';
      ctx.lineWidth = 5;
      for (const gx of [68, 188]) {
        ctx.beginPath();
        ctx.arc(gx, 134, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx, 148);
        ctx.lineTo(gx, 196);
        ctx.moveTo(gx - 16, 162);
        ctx.lineTo(gx + 16, 162);
        ctx.stroke();
      }

      // Central Djed pillar
      ctx.fillStyle = isBump ? '#444444' : '#1d4ed8';
      ctx.fillRect(116, 122, 24, 74);
      ctx.fillStyle = isBump ? '#d4d4d4' : '#fde68a';
      for (const ry of [128, 140, 152, 164]) {
        ctx.fillRect(110, ry, 36, 5);
      }
    };
    drawMotif(hCtx, false);
    drawMotif(hBtx, true);

    // Subtle stone grain specks
    for (let i = 0; i < 420; i++) {
      const gx = (i * 73) % 256;
      const gy = (i * 137) % 256;
      hCtx.fillStyle = i % 2 === 0 ? 'rgba(255,244,210,0.12)' : 'rgba(72,46,20,0.16)';
      hCtx.fillRect(gx, gy, 2, 2);
    }
  }

  // 2. Carved Wall Relief (sandstone lotus & solar rays)
  const [rc, rCtx] = makeCanvas(256, 256);
  const [rb, rBtx] = makeCanvas(256, 256);
  if (rCtx && rBtx) {
    rCtx.fillStyle = '#b4925c';
    rCtx.fillRect(0, 0, 256, 256);
    rBtx.fillStyle = '#909090';
    rBtx.fillRect(0, 0, 256, 256);

    rCtx.strokeStyle = '#624725';
    rCtx.lineWidth = 8;
    rCtx.strokeRect(12, 12, 232, 232);
    rBtx.strokeStyle = '#404040';
    rBtx.lineWidth = 8;
    rBtx.strokeRect(12, 12, 232, 232);

    // Radial solar fan rays
    for (let i = 0; i < 11; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const tx = 128 + Math.cos(a) * 102;
      const ty = 198 + Math.sin(a) * 124;
      rCtx.strokeStyle = i % 2 === 0 ? '#e5c686' : '#8d6b38';
      rCtx.lineWidth = 6;
      rCtx.beginPath();
      rCtx.moveTo(128, 198);
      rCtx.lineTo(tx, ty);
      rCtx.stroke();
      rBtx.strokeStyle = i % 2 === 0 ? '#d8d8d8' : '#606060';
      rBtx.lineWidth = 6;
      rBtx.beginPath();
      rBtx.moveTo(128, 198);
      rBtx.lineTo(tx, ty);
      rBtx.stroke();
    }

    // Diagonal crack for ancient weathered character
    rCtx.strokeStyle = '#3b2814';
    rCtx.lineWidth = 3;
    rCtx.beginPath();
    rCtx.moveTo(28, 44);
    rCtx.lineTo(74, 88);
    rCtx.lineTo(118, 92);
    rCtx.lineTo(156, 152);
    rCtx.lineTo(222, 184);
    rCtx.stroke();
    rBtx.strokeStyle = '#202020';
    rBtx.lineWidth = 4;
    rBtx.beginPath();
    rBtx.moveTo(28, 44);
    rBtx.lineTo(74, 88);
    rBtx.lineTo(118, 92);
    rBtx.lineTo(156, 152);
    rBtx.lineTo(222, 184);
    rBtx.stroke();
  }

  // 3. Rune Stone Emissive Mask (white strokes tinted per instance!)
  const [rnc, rnCtx] = makeCanvas(128, 256);
  if (rnCtx) {
    rnCtx.fillStyle = '#000000';
    rnCtx.fillRect(0, 0, 128, 256);
    rnCtx.strokeStyle = '#ffffff';
    rnCtx.lineWidth = 6;
    rnCtx.lineCap = 'round';
    rnCtx.lineJoin = 'round';
    // Vertical rune diamond chain
    rnCtx.beginPath();
    rnCtx.moveTo(64, 28);
    rnCtx.lineTo(86, 60);
    rnCtx.lineTo(64, 92);
    rnCtx.lineTo(42, 60);
    rnCtx.closePath();
    rnCtx.moveTo(64, 92);
    rnCtx.lineTo(64, 224);
    rnCtx.moveTo(38, 126);
    rnCtx.lineTo(64, 150);
    rnCtx.lineTo(90, 126);
    rnCtx.moveTo(42, 188);
    rnCtx.lineTo(64, 168);
    rnCtx.lineTo(86, 188);
    rnCtx.moveTo(44, 224);
    rnCtx.lineTo(84, 224);
    rnCtx.stroke();
    // Glowing outer border notches
    rnCtx.lineWidth = 3;
    rnCtx.strokeRect(18, 16, 92, 224);
  }

  // 4. Radial Cobweb Alpha Canvas
  const [wc, wCtx] = makeCanvas(128, 128);
  if (wCtx) {
    wCtx.clearRect(0, 0, 128, 128);
    wCtx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    wCtx.lineWidth = 1.6;
    const cx = 64;
    const cy = 64;
    const spokes = 10;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      wCtx.beginPath();
      wCtx.moveTo(cx, cy);
      wCtx.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
      wCtx.stroke();
    }
    for (const rad of [14, 27, 40, 53]) {
      wCtx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI * 2;
        const nextA = ((i + 0.5) / spokes) * Math.PI * 2;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) wCtx.moveTo(px, py);
        else {
          const sx = cx + Math.cos(nextA - (Math.PI * 2) / spokes * 0.5) * (rad * 0.88);
          const sy = cy + Math.sin(nextA - (Math.PI * 2) / spokes * 0.5) * (rad * 0.88);
          wCtx.quadraticCurveTo(sx, sy, px, py);
        }
      }
      wCtx.stroke();
    }
  }

  return {
    hieroglyphMap: finalizeTex(hc, true, maxAniso),
    hieroglyphBump: finalizeTex(hb, false, maxAniso),
    reliefMap: finalizeTex(rc, true, maxAniso),
    reliefBump: finalizeTex(rb, false, maxAniso),
    runeEmissiveMap: finalizeTex(rnc, true, maxAniso),
    cobwebMap: finalizeTex(wc, true, maxAniso),
  };
}

interface PartSpec {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  ox?: number;
  oy?: number;
  oz?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  isLamp?: boolean;
  colorFn?: (p: CaveDecorationPlacement, i: number) => number | null;
}

/**
 * Populates rich, themed, chunk-culled instanced interior cave decorations on Floors -1, -2, -3.
 * Strictly additive & zero-collision — never alters walkability, spawns, monsters, or gameplay.
 */
export function populateRichCaveDecorations(opts: CaveDecorationsOptions): CaveDecorationsResult {
  const {
    floorId,
    quality,
    libs,
    getChunkGroup,
    lampTargetGroup,
    torchPositions,
    maxAniso,
    disposableGeos,
    disposableMats,
    disposableTexs,
  } = opts;

  const plan = planCaveDecorations(floorId, quality);
  if (plan.items.length === 0) {
    return { plan, totalInstances: 0, meshCount: 0, pointLightCount: 0 };
  }

  const isHighPlus = quality === 'high' || quality === 'ultra';
  const texPack = buildCaveTexturePack(maxAniso);
  disposableTexs.push(
    texPack.hieroglyphMap,
    texPack.hieroglyphBump,
    texPack.reliefMap,
    texPack.reliefBump,
    texPack.runeEmissiveMap,
    texPack.cobwebMap
  );

  // Shared PBR Materials (reused across every chunked InstancedMesh)
  const matSandstone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.05,
  });
  const matDarkStone = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.9,
    metalness: 0.06,
  });
  const matObsidian = new THREE.MeshStandardMaterial({
    color: 0x262933,
    roughness: 0.42,
    metalness: 0.45,
  });
  const matIron = new THREE.MeshStandardMaterial({
    color: 0x3b3f46,
    roughness: 0.62,
    metalness: 0.72,
  });
  const matRustIron = new THREE.MeshStandardMaterial({
    color: 0x6e4736,
    roughness: 0.78,
    metalness: 0.48,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x6b4b32,
    roughness: 0.88,
    metalness: 0.03,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.34,
    metalness: 0.82,
  });
  const matBone = new THREE.MeshStandardMaterial({
    color: 0xd8cdb4,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matPottery = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.76,
    metalness: 0.06,
  });
  const matHiero = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.hieroglyphMap,
    bumpMap: texPack.hieroglyphBump,
    bumpScale: 0.08,
    roughness: 0.78,
    metalness: 0.08,
  });
  const matRelief = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texPack.reliefMap,
    bumpMap: texPack.reliefBump,
    bumpScale: 0.09,
    roughness: 0.84,
    metalness: 0.05,
  });
  const matCrystal = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x164e63,
    emissiveIntensity: 0.72,
    roughness: 0.16,
    metalness: 0.25,
  });
  const matCrystalGlow = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
  });
  const matMushroomStem = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.85,
    metalness: 0.02,
  });
  const matMushroomCap = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x0f766e,
    emissiveIntensity: 0.58,
    roughness: 0.48,
    metalness: 0.05,
  });
  const matPuddle = new THREE.MeshStandardMaterial({
    color: 0x1e3a4a,
    roughness: 0.08,
    metalness: 0.42,
    transparent: true,
    opacity: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const matRoot = new THREE.MeshStandardMaterial({
    color: 0x455336,
    roughness: 0.94,
    metalness: 0.0,
  });
  const matCobweb = new THREE.MeshBasicMaterial({
    map: texPack.cobwebMap,
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matFlame = new THREE.MeshBasicMaterial({
    color: 0xffb347,
  });
  const matEmber = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    emissive: 0xea580c,
    emissiveIntensity: 1.25,
    roughness: 0.65,
  });
  const matLanternCore = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
  });
  const matRuneGlow = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0xffffff,
    emissiveMap: texPack.runeEmissiveMap,
    emissiveIntensity: 1.65,
    roughness: 0.48,
    metalness: 0.32,
  });
  const matMagmaGlow = new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const matMagmaRim = new THREE.MeshStandardMaterial({
    color: 0x261a1c,
    emissive: 0x9a3412,
    emissiveIntensity: 0.55,
    roughness: 0.85,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const matMoss = new THREE.MeshStandardMaterial({
    color: 0x3b6e4c,
    emissive: 0x0f2d1c,
    emissiveIntensity: 0.25,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const matCandleWax = new THREE.MeshStandardMaterial({
    color: 0xf4ead2,
    emissive: 0xd97706,
    emissiveIntensity: 0.18,
    roughness: 0.62,
    metalness: 0.02,
  });
  const matOreGlow = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.58,
    roughness: 0.28,
    metalness: 0.78,
  });

  const matCaveRock = libs.caveRockMat;
  disposableMats.push(
    matSandstone,
    matDarkStone,
    matObsidian,
    matIron,
    matRustIron,
    matWood,
    matGold,
    matBone,
    matPottery,
    matHiero,
    matRelief,
    matCrystal,
    matCrystalGlow,
    matMushroomStem,
    matMushroomCap,
    matPuddle,
    matRoot,
    matCobweb,
    matFlame,
    matEmber,
    matLanternCore,
    matRuneGlow,
    matMagmaGlow,
    matMagmaRim,
    matMoss,
    matCandleWax,
    matOreGlow
  );

  // Shared Reusable Geometries (all bottom-center pivoted where standing, top-center where hanging)
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };

  const geoColPlinth = trackGeo(new THREE.BoxGeometry(0.86, 0.28, 0.86)).translate(0, 0.14, 0);
  const geoColShaft = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 1.85, 8)).translate(0, 1.18, 0);
  const geoColCap = trackGeo(new THREE.CylinderGeometry(0.38, 0.26, 0.22, 7)).translate(0, 2.08, 0);

  const geoObeliskBase = trackGeo(new THREE.BoxGeometry(0.8, 0.28, 0.8)).translate(0, 0.14, 0);
  const geoObeliskShaft = trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 1.85, 4));
  const geoObeliskTip = trackGeo(new THREE.ConeGeometry(0.18, 0.36, 4));

  const geoPanelFrame = trackGeo(new THREE.BoxGeometry(1.42, 1.24, 0.14));
  const geoPanelFace = trackGeo(new THREE.PlaneGeometry(1.22, 1.04));

  const geoStatuePed = trackGeo(new THREE.BoxGeometry(0.92, 0.56, 0.78)).translate(0, 0.28, 0);
  const geoStatueBody = trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 1.25, 7)).translate(0, 1.18, 0);
  const geoStatueShoulders = trackGeo(new THREE.BoxGeometry(0.72, 0.28, 0.38)).translate(0, 1.66, 0);
  const geoStatueHead = trackGeo(new THREE.BoxGeometry(0.28, 0.34, 0.28)).translate(0, 1.98, 0);
  const geoStatueHeaddress = trackGeo(new THREE.ConeGeometry(0.34, 0.44, 4)).translate(0, 2.1, -0.04);

  const geoSarcBase = trackGeo(new THREE.BoxGeometry(0.82, 0.52, 1.56)).translate(0, 0.26, 0);
  const geoSarcLid = trackGeo(new THREE.BoxGeometry(0.9, 0.16, 1.64)).translate(0, 0.58, 0);
  const geoSarcBand = trackGeo(new THREE.BoxGeometry(0.92, 0.08, 0.22)).translate(0, 0.64, 0);

  const urnProfile = [
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.24, 0.38),
    new THREE.Vector2(0.11, 0.58),
    new THREE.Vector2(0.16, 0.68),
  ];
  const geoUrn = trackGeo(new THREE.LatheGeometry(urnProfile, 8));

  const geoChainLink = trackGeo(new THREE.TorusGeometry(0.09, 0.025, 5, 8));
  const geoCageTop = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8));
  const geoCageBar = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.12, 4));
  const geoCageBottom = trackGeo(new THREE.CylinderGeometry(0.42, 0.38, 0.09, 8));

  const geoSkull = trackGeo(new THREE.SphereGeometry(0.14, 7, 6)).translate(0, 0.13, 0);
  const geoJaw = trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.13)).translate(0, 0.05, 0.06);
  const geoFemur = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.44, 5));
  const geoKnob = trackGeo(new THREE.SphereGeometry(0.048, 5, 5));

  const geoRackPost = trackGeo(new THREE.BoxGeometry(0.09, 1.15, 0.09)).translate(0, 0.575, 0);
  const geoRackBar = trackGeo(new THREE.BoxGeometry(1.12, 0.08, 0.08));
  const geoBlade = trackGeo(new THREE.BoxGeometry(0.06, 1.18, 0.025));

  const geoChestBody = trackGeo(new THREE.BoxGeometry(0.88, 0.46, 0.56)).translate(0, 0.23, 0);
  const geoChestLid = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.88, 8, 1, false, 0, Math.PI));
  geoChestLid.rotateZ(Math.PI / 2);
  const geoChestStrap = trackGeo(new THREE.BoxGeometry(0.08, 0.5, 0.6)).translate(0, 0.25, 0);
  const geoCoinMound = trackGeo(new THREE.SphereGeometry(0.28, 7, 5)).scale(1.2, 0.48, 0.72).translate(0, 0.44, 0);

  const geoCrate = trackGeo(new THREE.BoxGeometry(0.56, 0.56, 0.56)).translate(0, 0.28, 0);
  const geoCrateTrim = trackGeo(new THREE.BoxGeometry(0.6, 0.08, 0.6));

  const barrelProfile = [
    new THREE.Vector2(0.21, 0),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.29, 0.44),
    new THREE.Vector2(0.22, 0.68),
  ];
  const geoBarrel = trackGeo(new THREE.LatheGeometry(barrelProfile, 9));
  const geoBarrelHoop = trackGeo(new THREE.TorusGeometry(0.27, 0.024, 5, 10)).rotateX(Math.PI / 2);

  const geoStalagmite = trackGeo(new THREE.ConeGeometry(0.28, 1.35, 6)).translate(0, 0.675, 0);
  const geoStalactite = trackGeo(new THREE.ConeGeometry(0.24, 1.25, 5)).rotateX(Math.PI).translate(0, -0.625, 0);
  const geoCrystalShard = trackGeo(new THREE.OctahedronGeometry(0.24, 0)).scale(0.6, 2.2, 0.6).translate(0, 0.42, 0);

  const geoMushStem = trackGeo(new THREE.CylinderGeometry(0.04, 0.055, 0.3, 5)).translate(0, 0.15, 0);
  const geoMushCap = trackGeo(new THREE.SphereGeometry(0.18, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58)).translate(0, 0.28, 0);

  const geoBoulder = trackGeo(new THREE.DodecahedronGeometry(0.32, 0)).scale(1.2, 0.72, 1.0).translate(0, 0.18, 0);
  const geoPuddle = trackGeo(new THREE.CircleGeometry(0.76, 12)).rotateX(-Math.PI / 2);
  const geoRoot = trackGeo(new THREE.CylinderGeometry(0.028, 0.075, 1.55, 5)).translate(0, -0.775, 0);
  const geoCobweb = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));

  const geoWallBracket = trackGeo(new THREE.BoxGeometry(0.09, 0.22, 0.14));
  const geoTorchShaft = trackGeo(new THREE.CylinderGeometry(0.042, 0.055, 0.58, 6));
  const geoFlameCone = trackGeo(new THREE.ConeGeometry(0.12, 0.32, 6));

  const geoBrazierBase = trackGeo(new THREE.CylinderGeometry(0.22, 0.34, 0.76, 6)).translate(0, 0.38, 0);
  const geoBrazierBowl = trackGeo(new THREE.CylinderGeometry(0.42, 0.2, 0.26, 8)).translate(0, 0.88, 0);
  const geoBrazierCoals = trackGeo(new THREE.CylinderGeometry(0.34, 0.3, 0.08, 7)).translate(0, 0.99, 0);

  const geoLanternCap = trackGeo(new THREE.ConeGeometry(0.22, 0.16, 6));
  const geoLanternCore = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 6));

  const geoRuneBase = trackGeo(new THREE.BoxGeometry(0.84, 0.32, 0.56)).translate(0, 0.16, 0);
  const geoRuneShaft = trackGeo(new THREE.BoxGeometry(0.62, 1.85, 0.32)).translate(0, 1.24, 0);
  const geoRuneCap = trackGeo(new THREE.OctahedronGeometry(0.24, 0)).scale(1.0, 1.4, 0.7).translate(0, 2.34, 0);
  const geoRuneFace = trackGeo(new THREE.PlaneGeometry(0.56, 1.65));

  // Extended Biome Prop Geometries
  const geoLavaCrust = trackGeo(new THREE.CircleGeometry(0.68, 9)).rotateX(-Math.PI / 2);
  const geoLavaCrack = trackGeo(new THREE.PlaneGeometry(1.15, 0.34)).rotateX(-Math.PI / 2);
  const geoMagmaRimRing = trackGeo(new THREE.TorusGeometry(0.66, 0.14, 6, 12)).rotateX(Math.PI / 2);
  const geoMagmaDisc = trackGeo(new THREE.CircleGeometry(0.62, 12)).rotateX(-Math.PI / 2);

  const geoMonolithBase = trackGeo(new THREE.CylinderGeometry(0.52, 0.72, 0.42, 6)).translate(0, 0.21, 0);
  const geoMonolithSpire = trackGeo(new THREE.CylinderGeometry(0.16, 0.42, 2.35, 5)).translate(0, 1.56, 0);
  const geoMonolithRing = trackGeo(new THREE.TorusGeometry(0.32, 0.045, 5, 10)).rotateX(Math.PI / 2);

  const geoCrystalSpireBase = trackGeo(new THREE.DodecahedronGeometry(0.54, 0)).scale(1.15, 0.45, 1.0).translate(0, 0.14, 0);
  const geoCrystalSpireTall = trackGeo(new THREE.OctahedronGeometry(0.28, 0)).scale(0.65, 3.1, 0.65).translate(0, 0.78, 0);

  const geoMossSheet = trackGeo(new THREE.PlaneGeometry(0.74, 1.15));

  const geoRailSleeper = trackGeo(new THREE.BoxGeometry(1.16, 0.07, 0.18)).translate(0, 0.035, 0);
  const geoRailBar = trackGeo(new THREE.BoxGeometry(0.065, 0.085, 1.65)).translate(0, 0.095, 0);

  const geoMinePost = trackGeo(new THREE.BoxGeometry(0.18, 2.45, 0.18)).translate(0, 1.225, 0);
  const geoMineBeam = trackGeo(new THREE.BoxGeometry(1.66, 0.2, 0.22));
  const geoMineBrace = trackGeo(new THREE.BoxGeometry(0.12, 0.68, 0.12));

  const geoOreHost = trackGeo(new THREE.DodecahedronGeometry(0.38, 0)).scale(1.25, 1.0, 0.55);
  const geoOreNode = trackGeo(new THREE.OctahedronGeometry(0.14, 0));

  const geoCandleBase = trackGeo(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 8)).translate(0, 0.02, 0);
  const geoCandleBody = trackGeo(new THREE.CylinderGeometry(0.048, 0.056, 0.38, 7)).translate(0, 0.2, 0);

  const geoOssuaryFrame = trackGeo(new THREE.BoxGeometry(1.06, 0.92, 0.22));
  const geoOssuaryBack = trackGeo(new THREE.BoxGeometry(0.84, 0.72, 0.14));

  const sandstonePalette = [0xc9ab76, 0xb89660, 0xd4ba88, 0x9e845a];
  const potteryPalette = [0xb46238, 0x9a5330, 0xc28a4f, 0x2d5e82];
  const rockPalette = [0x6b7280, 0x57534e, 0x4b5563, 0x71685e];

  const propDefs: Record<string, PartSpec[]> = {
    broken_column: [
      { geo: geoColPlinth, mat: matSandstone, castShadow: true, receiveShadow: true, colorFn: (_, i) => sandstonePalette[i % 4] },
      { geo: geoColShaft, mat: matSandstone, castShadow: true, receiveShadow: true, colorFn: (p, i) => sandstonePalette[(i + p.variant) % 4] },
      { geo: geoColCap, mat: matDarkStone, oy: -0.1, rx: 0.14, rz: 0.1, sx: 0.9, sz: 0.9 },
    ],
    fallen_obelisk: [
      { geo: geoObeliskBase, mat: matSandstone, colorFn: (_, i) => sandstonePalette[i % 4] },
      { geo: geoObeliskShaft, mat: matSandstone, ox: 0.05, oy: 0.24, oz: 0.65, rx: Math.PI / 2 - 0.08, ry: 0.15, castShadow: true, colorFn: (p) => sandstonePalette[p.variant % 4] },
      { geo: geoObeliskTip, mat: matGold, ox: 0.18, oy: 0.26, oz: 1.72, rx: Math.PI / 2 - 0.08, ry: 0.15 },
    ],
    wall_relief: [
      { geo: geoPanelFrame, mat: matDarkStone, oy: 0, oz: 0.04 },
      { geo: geoPanelFace, mat: matRelief, oy: 0, oz: 0.12 },
    ],
    hieroglyph_panel: [
      { geo: geoPanelFrame, mat: matSandstone, oy: 0, oz: 0.04, colorFn: () => 0xb59159 },
      { geo: geoPanelFace, mat: matHiero, oy: 0, oz: 0.12 },
    ],
    cracked_statue: [
      { geo: geoStatuePed, mat: matDarkStone, castShadow: true, receiveShadow: true },
      { geo: geoStatueBody, mat: matSandstone, castShadow: true, receiveShadow: true, colorFn: (p) => sandstonePalette[p.variant % 4] },
      { geo: geoStatueShoulders, mat: matSandstone, colorFn: (p) => sandstonePalette[p.variant % 4] },
      { geo: geoStatueHead, mat: matSandstone, rz: 0.08, colorFn: (p) => sandstonePalette[p.variant % 4] },
      { geo: geoStatueHeaddress, mat: matGold, rz: 0.08 },
    ],
    sarcophagus: [
      { geo: geoSarcBase, mat: matSandstone, castShadow: true, receiveShadow: true, colorFn: (p) => (p.variant % 2 === 0 ? 0x9b8662 : 0x7c766b) },
      { geo: geoSarcLid, mat: matGold, castShadow: true, ox: 0.0, oy: 0.0, ry: 0.0 },
      { geo: geoSarcBand, mat: matObsidian, oz: -0.35 },
      { geo: geoSarcBand, mat: matObsidian, oz: 0.35 },
    ],
    urn_cluster: [
      { geo: geoUrn, mat: matPottery, ox: -0.22, oz: 0.08, sx: 0.96, sy: 0.96, sz: 0.96, colorFn: (p) => potteryPalette[p.variant % 4] },
      { geo: geoUrn, mat: matPottery, ox: 0.22, oz: -0.06, sx: 0.78, sy: 0.85, sz: 0.78, colorFn: (p, i) => potteryPalette[(p.variant + i + 1) % 4] },
      { geo: geoUrn, mat: matPottery, ox: 0.05, oz: 0.24, sx: 0.65, sy: 0.62, sz: 0.65, rx: 0.35, colorFn: (p, i) => potteryPalette[(p.variant + i + 2) % 4] },
    ],
    iron_cage: [
      { geo: geoChainLink, mat: matIron, oy: 0.16, sy: 2.2 },
      { geo: geoCageTop, mat: matIron, oy: -0.1 },
      { geo: geoCageBottom, mat: matIron, oy: -1.24 },
      { geo: geoCageBar, mat: matIron, ox: 0.36, oy: -0.66, oz: 0.0 },
      { geo: geoCageBar, mat: matIron, ox: -0.36, oy: -0.66, oz: 0.0 },
      { geo: geoCageBar, mat: matIron, ox: 0.18, oy: -0.66, oz: 0.31 },
      { geo: geoCageBar, mat: matIron, ox: -0.18, oy: -0.66, oz: 0.31 },
      { geo: geoCageBar, mat: matIron, ox: 0.18, oy: -0.66, oz: -0.31 },
      { geo: geoCageBar, mat: matIron, ox: -0.18, oy: -0.66, oz: -0.31 },
    ],
    hanging_chain: [
      { geo: geoChainLink, mat: matIron, oy: -0.1, ry: 0 },
      { geo: geoChainLink, mat: matIron, oy: -0.26, ry: Math.PI / 2 },
      { geo: geoChainLink, mat: matIron, oy: -0.42, ry: 0 },
      { geo: geoChainLink, mat: matIron, oy: -0.58, ry: Math.PI / 2 },
      { geo: geoChainLink, mat: matIron, oy: -0.74, ry: 0 },
      { geo: geoChainLink, mat: matIron, oy: -0.9, ry: Math.PI / 2 },
    ],
    skull_pile: [
      { geo: geoSkull, mat: matBone, ox: -0.14, oz: 0.04, ry: 0.3 },
      { geo: geoJaw, mat: matBone, ox: -0.14, oz: 0.04, ry: 0.3 },
      { geo: geoSkull, mat: matBone, ox: 0.16, oz: -0.05, ry: -0.9, sx: 0.9, sy: 0.9, sz: 0.9 },
      { geo: geoSkull, mat: matBone, ox: 0.0, oy: 0.18, oz: 0.0, ry: 1.4, sx: 0.94, sy: 0.94, sz: 0.94 },
    ],
    bone_heap: [
      { geo: geoFemur, mat: matBone, oy: 0.05, rz: Math.PI / 2, ry: 0.45 },
      { geo: geoKnob, mat: matBone, ox: 0.2, oy: 0.05, oz: 0.09 },
      { geo: geoKnob, mat: matBone, ox: -0.2, oy: 0.05, oz: -0.09 },
      { geo: geoFemur, mat: matBone, ox: 0.06, oy: 0.08, oz: -0.05, rz: Math.PI / 2, ry: -0.75 },
      { geo: geoFemur, mat: matBone, ox: -0.08, oy: 0.12, oz: 0.08, rz: Math.PI / 2 - 0.16, ry: 1.65 },
    ],
    weapon_rack: [
      { geo: geoRackPost, mat: matWood, ox: -0.5, castShadow: true },
      { geo: geoRackPost, mat: matWood, ox: 0.5, castShadow: true },
      { geo: geoRackBar, mat: matWood, oy: 0.88 },
      { geo: geoRackBar, mat: matWood, oy: 0.34 },
      { geo: geoBlade, mat: matRustIron, ox: -0.28, oy: 0.62, oz: 0.08, rx: -0.18, ry: 0.08 },
      { geo: geoBlade, mat: matRustIron, ox: 0.0, oy: 0.68, oz: 0.08, rx: -0.18, sy: 1.1 },
      { geo: geoBlade, mat: matIron, ox: 0.28, oy: 0.6, oz: 0.08, rx: -0.18, ry: -0.06 },
    ],
    prop_chest_closed: [
      { geo: geoChestBody, mat: matWood, castShadow: true, receiveShadow: true },
      { geo: geoChestLid, mat: matWood, oy: 0.46, castShadow: true },
      { geo: geoChestStrap, mat: matGold, ox: -0.32 },
      { geo: geoChestStrap, mat: matGold, ox: 0.32 },
    ],
    prop_chest_open: [
      { geo: geoChestBody, mat: matWood, castShadow: true, receiveShadow: true },
      { geo: geoChestLid, mat: matWood, oy: 0.62, oz: -0.34, rx: -1.15, castShadow: true },
      { geo: geoChestStrap, mat: matGold, ox: -0.32 },
      { geo: geoChestStrap, mat: matGold, ox: 0.32 },
      { geo: geoCoinMound, mat: matGold, isLamp: true },
    ],
    wooden_crate: [
      { geo: geoCrate, mat: matWood, castShadow: true, receiveShadow: true },
      { geo: geoCrateTrim, mat: matIron, oy: 0.06 },
      { geo: geoCrateTrim, mat: matIron, oy: 0.5 },
    ],
    wooden_barrel: [
      { geo: geoBarrel, mat: matWood, castShadow: true, receiveShadow: true },
      { geo: geoBarrelHoop, mat: matIron, oy: 0.14 },
      { geo: geoBarrelHoop, mat: matIron, oy: 0.52 },
    ],
    stalagmite: [
      { geo: geoStalagmite, mat: matCaveRock, castShadow: true, receiveShadow: true },
      { geo: geoStalagmite, mat: matCaveRock, ox: 0.26, oz: 0.14, sx: 0.6, sy: 0.64, sz: 0.6 },
    ],
    stalactite: [
      { geo: geoStalactite, mat: matCaveRock },
      { geo: geoStalactite, mat: matCaveRock, ox: 0.2, oz: -0.12, sx: 0.58, sy: 0.62, sz: 0.58 },
    ],
    glow_crystal: [
      { geo: geoCrystalShard, mat: matCrystal, rx: 0.16, rz: -0.14, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoCrystalShard, mat: matCrystalGlow, ox: 0.22, oz: 0.14, rx: -0.26, rz: 0.34, sx: 0.68, sy: 0.72, sz: 0.68, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoCrystalShard, mat: matCrystal, ox: -0.18, oz: 0.12, rx: 0.22, rz: 0.42, sx: 0.56, sy: 0.58, sz: 0.56, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
    ],
    glow_mushroom: [
      { geo: geoMushStem, mat: matMushroomStem },
      { geo: geoMushCap, mat: matMushroomCap, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoMushStem, mat: matMushroomStem, ox: 0.18, oz: 0.12, sx: 0.68, sy: 0.72, sz: 0.68 },
      { geo: geoMushCap, mat: matMushroomCap, ox: 0.18, oz: 0.12, sx: 0.72, sy: 0.72, sz: 0.72, oy: -0.07, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
    ],
    rock_pile: [
      { geo: geoBoulder, mat: matSandstone, receiveShadow: true, colorFn: (_, i) => rockPalette[i % 4] },
      { geo: geoBoulder, mat: matSandstone, ox: 0.34, oz: 0.18, sx: 0.68, sy: 0.62, sz: 0.68, ry: 1.1, colorFn: (_, i) => rockPalette[(i + 1) % 4] },
      { geo: geoBoulder, mat: matSandstone, ox: -0.28, oz: 0.24, sx: 0.54, sy: 0.52, sz: 0.58, ry: 2.3, colorFn: (_, i) => rockPalette[(i + 2) % 4] },
    ],
    shallow_puddle: [
      { geo: geoPuddle, mat: matPuddle, sx: 1.0, sz: 0.78 },
    ],
    hanging_root: [
      { geo: geoRoot, mat: matRoot, rz: 0.08 },
      { geo: geoRoot, mat: matRoot, ox: 0.22, oz: -0.1, sx: 0.68, sy: 0.74, sz: 0.68, rx: 0.12, rz: -0.1 },
    ],
    cobweb: [
      { geo: geoCobweb, mat: matCobweb, ry: 0.0, oz: 0.04 },
      { geo: geoCobweb, mat: matCobweb, ry: Math.PI / 2, oz: 0.04, sx: 0.85, sy: 0.85 },
    ],
    wall_torch: [
      { geo: geoWallBracket, mat: matIron, oz: 0.06 },
      { geo: geoTorchShaft, mat: matWood, oy: 0.12, oz: 0.24, rx: 0.42 },
      { geo: geoFlameCone, mat: matFlame, oy: 0.44, oz: 0.38, isLamp: true },
    ],
    standing_brazier: [
      { geo: geoBrazierBase, mat: matIron, castShadow: true },
      { geo: geoBrazierBowl, mat: matGold, castShadow: true },
      { geo: geoBrazierCoals, mat: matEmber, isLamp: true },
      { geo: geoFlameCone, mat: matFlame, oy: 1.18, sx: 1.35, sy: 1.45, sz: 1.35, isLamp: true },
    ],
    hanging_lantern: [
      { geo: geoChainLink, mat: matIron, oy: 0.48, sy: 2.4 },
      { geo: geoLanternCap, mat: matIron, oy: 0.22 },
      { geo: geoLanternCore, mat: matLanternCore, oy: 0.0, isLamp: true },
      { geo: geoLanternCap, mat: matIron, oy: -0.22, rx: Math.PI },
    ],
    rune_stone: [
      { geo: geoRuneBase, mat: matDarkStone, castShadow: true, receiveShadow: true },
      { geo: geoRuneShaft, mat: matObsidian, castShadow: true, receiveShadow: true },
      { geo: geoRuneFace, mat: matRuneGlow, oy: 1.24, oz: 0.175, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoRuneFace, mat: matRuneGlow, oy: 1.24, oz: -0.175, ry: Math.PI, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoRuneCap, mat: matCrystalGlow, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
    ],
    // Extended Biome Props (Additive)
    lava_fissure: [
      { geo: geoLavaCrust, mat: matMagmaRim, sx: 1.35, sz: 0.52 },
      { geo: geoLavaCrack, mat: matMagmaGlow, oy: 0.014, sx: 1.15, sz: 0.24, isLamp: true, colorFn: (p) => (p.variant % 2 === 0 ? 0xff5a1f : 0xf97316) },
      { geo: geoLavaCrack, mat: matMagmaGlow, oy: 0.014, ox: 0.18, oz: 0.12, ry: 0.45, sx: 0.65, sz: 0.16, isLamp: true, colorFn: () => 0xfbbf24 },
    ],
    magma_pool: [
      { geo: geoMagmaRimRing, mat: matMagmaRim, oy: 0.02, receiveShadow: true },
      { geo: geoMagmaDisc, mat: matMagmaGlow, oy: 0.026, isLamp: true, colorFn: (p) => (p.variant % 2 === 0 ? 0xff4500 : 0xff7b29) },
      { geo: geoMagmaDisc, mat: matFlame, oy: 0.032, sx: 0.48, sz: 0.48, isLamp: true, colorFn: () => 0xfde047 },
    ],
    demonic_monolith: [
      { geo: geoMonolithBase, mat: matObsidian, castShadow: true, receiveShadow: true },
      { geo: geoMonolithSpire, mat: matObsidian, castShadow: true, receiveShadow: true },
      { geo: geoMonolithRing, mat: matCrystalGlow, oy: 1.15, isLamp: true, colorFn: (p) => (p.tone === 'violet' ? 0xc084fc : 0xf43f5e) },
      { geo: geoMonolithRing, mat: matCrystalGlow, oy: 1.95, sx: 0.72, sz: 0.72, isLamp: true, colorFn: (p) => (p.tone === 'violet' ? 0xa855f7 : 0xf97316) },
      { geo: geoRuneCap, mat: matCrystalGlow, oy: 0.48, isLamp: true, colorFn: () => 0xf43f5e },
    ],
    crystal_spire: [
      { geo: geoCrystalSpireBase, mat: matDarkStone, receiveShadow: true },
      { geo: geoCrystalSpireTall, mat: matCrystal, oy: 0.08, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoCrystalSpireTall, mat: matCrystal, ox: -0.34, oy: 0.05, oz: 0.14, rx: 0.16, rz: 0.28, sx: 0.68, sy: 0.76, sz: 0.68, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoCrystalSpireTall, mat: matCrystal, ox: 0.32, oy: 0.05, oz: -0.1, rx: -0.14, rz: -0.25, sx: 0.62, sy: 0.68, sz: 0.62, isLamp: true, colorFn: (p) => getCaveAccentHex(p.tone) },
      { geo: geoCrystalShard, mat: matCrystalGlow, ox: 0.06, oy: 0.02, oz: 0.28, rx: 0.22, sx: 0.65, sy: 0.65, sz: 0.65, isLamp: true, colorFn: () => 0xbae6fd },
    ],
    moss_drape: [
      { geo: geoMossSheet, mat: matMoss, oy: -0.42, rz: 0.05, sx: 0.95, sy: 1.0, sz: 1.0 },
      { geo: geoMossSheet, mat: matMoss, ox: 0.26, oy: -0.34, oz: -0.12, ry: 0.55, sx: 0.72, sy: 0.78, sz: 1.0, colorFn: () => 0x4d7c54 },
      { geo: geoMossSheet, mat: matMoss, ox: -0.22, oy: -0.28, oz: 0.1, ry: -0.45, sx: 0.62, sy: 0.66, sz: 1.0, colorFn: () => 0x365c40 },
    ],
    mine_track: [
      { geo: geoRailSleeper, mat: matWood, oz: -0.58, receiveShadow: true },
      { geo: geoRailSleeper, mat: matWood, oz: 0.0, receiveShadow: true },
      { geo: geoRailSleeper, mat: matWood, oz: 0.58, receiveShadow: true },
      { geo: geoRailBar, mat: matRustIron, ox: -0.38 },
      { geo: geoRailBar, mat: matRustIron, ox: 0.38 },
    ],
    mine_support: [
      { geo: geoMinePost, mat: matWood, ox: -0.68, castShadow: true },
      { geo: geoMinePost, mat: matWood, ox: 0.68, castShadow: true },
      { geo: geoMineBeam, mat: matWood, oy: 2.38, castShadow: true },
      { geo: geoMineBrace, mat: matWood, ox: -0.5, oy: 2.1, rz: -0.78 },
      { geo: geoMineBrace, mat: matWood, ox: 0.5, oy: 2.1, rz: 0.78 },
    ],
    ore_vein: [
      { geo: geoOreHost, mat: matDarkStone, receiveShadow: true },
      { geo: geoOreNode, mat: matOreGlow, ox: -0.16, oy: 0.14, oz: 0.18, ry: 0.4, colorFn: (p) => (p.variant % 3 === 0 ? 0xfbbf24 : p.variant % 3 === 1 ? 0xd97706 : 0x38bdf8) },
      { geo: geoOreNode, mat: matOreGlow, ox: 0.2, oy: -0.08, oz: 0.16, rz: -0.5, sx: 0.8, sy: 0.8, sz: 0.8, colorFn: (p) => (p.variant % 3 === 0 ? 0xfde047 : p.variant % 3 === 1 ? 0xf59e0b : 0x67e8f9) },
      { geo: geoOreNode, mat: matOreGlow, ox: 0.02, oy: 0.28, oz: 0.14, rx: 0.3, sx: 0.62, sy: 0.62, sz: 0.62, colorFn: () => 0xfef08a },
    ],
    candle_cluster: [
      { geo: geoCandleBase, mat: matIron, receiveShadow: true },
      { geo: geoCandleBody, mat: matCandleWax, ox: -0.1, oy: 0.0, oz: 0.05, sy: 1.05 },
      { geo: geoCandleBody, mat: matCandleWax, ox: 0.12, oy: 0.0, oz: -0.04, sy: 0.72 },
      { geo: geoCandleBody, mat: matCandleWax, ox: 0.02, oy: 0.0, oz: 0.11, sy: 0.86 },
      { geo: geoFlameCone, mat: matFlame, ox: -0.1, oy: 0.42, oz: 0.05, sx: 0.55, sy: 0.62, sz: 0.55, isLamp: true },
      { geo: geoFlameCone, mat: matFlame, ox: 0.12, oy: 0.3, oz: -0.04, sx: 0.48, sy: 0.54, sz: 0.48, isLamp: true },
      { geo: geoFlameCone, mat: matFlame, ox: 0.02, oy: 0.35, oz: 0.11, sx: 0.5, sy: 0.56, sz: 0.5, isLamp: true },
    ],
    ossuary_alcove: [
      { geo: geoOssuaryFrame, mat: matDarkStone, castShadow: true, receiveShadow: true },
      { geo: geoOssuaryBack, mat: matObsidian, oz: 0.04 },
      { geo: geoSkull, mat: matBone, ox: -0.26, oy: -0.14, oz: 0.12, sx: 0.9, sy: 0.9, sz: 0.9 },
      { geo: geoSkull, mat: matBone, ox: 0.0, oy: -0.14, oz: 0.12, sx: 0.9, sy: 0.9, sz: 0.9 },
      { geo: geoSkull, mat: matBone, ox: 0.26, oy: -0.14, oz: 0.12, sx: 0.9, sy: 0.9, sz: 0.9 },
      { geo: geoSkull, mat: matBone, ox: -0.13, oy: 0.14, oz: 0.12, sx: 0.86, sy: 0.86, sz: 0.86 },
      { geo: geoSkull, mat: matBone, ox: 0.13, oy: 0.14, oz: 0.12, sx: 0.86, sy: 0.86, sz: 0.86 },
    ],
  };

  let totalInstances = 0;
  let meshCount = 0;

  // Bucket every decoration type into 36m x 36m world chunks so distant props cull cleanly
  for (const [type, list] of Object.entries(plan.byType)) {
    if (list.length === 0) continue;
    const parts = propDefs[type];
    if (!parts) continue;

    // Group placements by chunk
    const chunks = new Map<string, { cx: number; cz: number; items: CaveDecorationPlacement[] }>();
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const cx = Math.floor(p.x / WORLD_CHUNK_SIZE);
      const cz = Math.floor(p.z / WORLD_CHUNK_SIZE);
      const key = `${cx},${cz}`;
      let b = chunks.get(key);
      if (!b) {
        b = { cx, cz, items: [] };
        chunks.set(key, b);
      }
      b.items.push(p);

      // Register wall torches, braziers & candle clusters with the engine's nearest-torch flicker light array
      if (type === 'wall_torch' || type === 'standing_brazier' || type === 'candle_cluster') {
        torchPositions.push(
          new THREE.Vector3(
            p.x + p.nx * 0.35,
            p.y + (type === 'wall_torch' ? 0.5 : type === 'standing_brazier' ? 1.35 : 0.45),
            p.z + p.nz * 0.35
          )
        );
      }
      if (opts.lightNodes) {
        if (type === 'wall_torch') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.55,
            y: p.y + 0.55,
            z: p.z + p.nz * 0.55,
            colorHex: 0xffa042,
            intensity: 3.4,
            distance: 18,
            kind: 'torch',
          });
        } else if (type === 'standing_brazier') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.45,
            y: p.y + 1.55,
            z: p.z + p.nz * 0.45,
            colorHex: floorId <= -5 ? 0xfb7185 : floorId === -4 ? 0xd8b4fe : 0xffaa4c,
            intensity: 4.2,
            distance: 21,
            kind: 'brazier',
          });
        } else if (type === 'hanging_lantern') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.35,
            y: p.y - 0.1,
            z: p.z + p.nz * 0.35,
            colorHex: 0xfcd34d,
            intensity: 3.1,
            distance: 17,
            kind: 'lantern',
          });
        } else if (type === 'candle_cluster') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.35,
            y: p.y + 0.65,
            z: p.z + p.nz * 0.35,
            colorHex: 0xfde047,
            intensity: 2.6,
            distance: 14,
            kind: 'candle',
          });
        } else if (type === 'rune_stone') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.5,
            y: p.y + 1.65,
            z: p.z + p.nz * 0.5,
            colorHex: getCaveAccentHex(p.tone),
            intensity: 3.6,
            distance: 19,
            kind: 'rune',
          });
        } else if (type === 'crystal_spire' || (type === 'glow_crystal' && i % 2 === 0)) {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.4,
            y: p.y + 1.15,
            z: p.z + p.nz * 0.4,
            colorHex: getCaveAccentHex(p.tone),
            intensity: type === 'crystal_spire' ? 3.8 : 2.9,
            distance: type === 'crystal_spire' ? 19 : 16,
            kind: 'crystal',
          });
        } else if (type === 'demonic_monolith') {
          opts.lightNodes.push({
            x: p.x + p.nx * 0.5,
            y: p.y + 1.8,
            z: p.z + p.nz * 0.5,
            colorHex: p.tone === 'violet' ? 0xc084fc : 0xf43f5e,
            intensity: 3.9,
            distance: 20,
            kind: 'obelisk',
          });
        } else if (type === 'magma_pool') {
          opts.lightNodes.push({
            x: p.x,
            y: p.y + 0.9,
            z: p.z,
            colorHex: 0xff6b2b,
            intensity: 3.4,
            distance: 17,
            kind: 'magma',
          });
        }
      }
    }

    for (const bucket of chunks.values()) {
      const items = bucket.items;
      const chunkGrp = getChunkGroup(bucket.cx, bucket.cz);

      for (let pi = 0; pi < parts.length; pi++) {
        const part = parts[pi];
        const inst = new THREE.InstancedMesh(part.geo, part.mat, items.length);
        inst.castShadow = Boolean(part.castShadow && isHighPlus);
        inst.receiveShadow = Boolean(part.receiveShadow);

        // Precompute local offset transform for this sub-part
        _vPos.set(part.ox ?? 0, part.oy ?? 0, part.oz ?? 0);
        _euler.set(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0);
        _qPart.setFromEuler(_euler);
        _vScale.set(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
        _partMat4.compose(_vPos, _qPart, _vScale);

        let hasInstanceColor = false;
        for (let i = 0; i < items.length; i++) {
          const p = items[i];
          _dummy.position.set(p.x, p.y, p.z);
          _dummy.rotation.set(p.tiltX, p.rotY, p.tiltZ);
          _dummy.scale.setScalar(p.scale);
          _dummy.updateMatrix();
          _baseMat4.multiplyMatrices(_dummy.matrix, _partMat4);
          inst.setMatrixAt(i, _baseMat4);

          if (part.colorFn) {
            const hex = part.colorFn(p, i);
            if (hex !== null) {
              _color.setHex(hex);
              inst.setColorAt(i, _color);
              hasInstanceColor = true;
            }
          }
        }

        inst.instanceMatrix.needsUpdate = true;
        if (hasInstanceColor && inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingBox();
        inst.computeBoundingSphere();
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();

        // Keep emissive flame/rune/glow accents tied to the existing chunk culling while tagging userData
        // (putting them inside chunkGrp ensures distance + frustum culling works automatically!)
        if (part.isLamp) {
          inst.userData.isCaveLampAccent = true;
        }
        chunkGrp.add(inst);
        meshCount++;
        totalInstances += items.length;
      }
    }
  }

  // Register hero keyLights in the pooled light catalog; only mount raw PointLight children if caller
  // did not opt into the engine's pooled nearest-4..6 PointLight rig.
  let pointLightCount = 0;
  for (const kl of plan.keyLights) {
    if (opts.lightNodes) {
      opts.lightNodes.push({
        x: kl.x,
        y: kl.y,
        z: kl.z,
        colorHex: kl.colorHex,
        intensity: Math.max(kl.intensity, 4.2),
        distance: Math.max(kl.distance, 21),
        kind: 'brazier',
      });
    }
    if (opts.allowKeyLights !== false && !opts.deferPointLightsToPool) {
      const pt = new THREE.PointLight(kl.colorHex, kl.intensity, kl.distance, 1.6);
      pt.position.set(kl.x, kl.y, kl.z);
      pt.castShadow = false;
      pt.userData.isCaveKeyLight = true;
      pt.matrixAutoUpdate = false;
      pt.updateMatrix();
      lampTargetGroup.add(pt);
      pointLightCount++;
    }
  }

  return { plan, totalInstances, meshCount, pointLightCount };
}
