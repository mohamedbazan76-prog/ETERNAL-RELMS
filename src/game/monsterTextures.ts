import * as THREE from 'three';
import type { ProceduralMaterialLibrary } from './materials';

export const REDESIGNED_8_MONSTER_IDS = [
  'rat',
  'giant_spider',
  'forest_wolf',
  'orc_warrior',
  'cave_troll',
  'skeleton_warrior',
  'mummy_guardian',
  'shadow_demon',
] as const;

export type Redesigned8MonsterId = (typeof REDESIGNED_8_MONSTER_IDS)[number];

export function isRedesigned8MonsterId(id: string): id is Redesigned8MonsterId {
  return (REDESIGNED_8_MONSTER_IDS as readonly string[]).includes(id);
}

/**
 * Every creature species in Eternal Realms uses dedicated hand-painted nearest-neighbor
 * pixel textures, distinct silhouettes, and species animations.
 */
export function isRedesignedMonsterId(id: string): boolean {
  return Boolean(id && id.length > 0);
}

export interface MonsterPixelTextureSet {
  textures: THREE.CanvasTexture[];
  materials: THREE.MeshStandardMaterial[];
  ratFur: THREE.MeshStandardMaterial;
  ratBelly: THREE.MeshStandardMaterial;
  ratTail: THREE.MeshStandardMaterial;
  spiderCarapace: THREE.MeshStandardMaterial;
  spiderAbdomen: THREE.MeshStandardMaterial;
  spiderLeg: THREE.MeshStandardMaterial;
  wolfFur: THREE.MeshStandardMaterial;
  wolfRuff: THREE.MeshStandardMaterial;
  orcSkin: THREE.MeshStandardMaterial;
  orcPlate: THREE.MeshStandardMaterial;
  orcBanner: THREE.MeshStandardMaterial;
  trollHide: THREE.MeshStandardMaterial;
  trollMoss: THREE.MeshStandardMaterial;
  trollStone: THREE.MeshStandardMaterial;
  skelBone: THREE.MeshStandardMaterial;
  skelRust: THREE.MeshStandardMaterial;
  skelShroud: THREE.MeshStandardMaterial;
  mummyBandage: THREE.MeshStandardMaterial;
  mummyGold: THREE.MeshStandardMaterial;
  demonHide: THREE.MeshStandardMaterial;
  demonWing: THREE.MeshStandardMaterial;
  demonHorn: THREE.MeshStandardMaterial;
  toothBone: THREE.MeshStandardMaterial;
  obsidianClaw: THREE.MeshStandardMaterial;
  // Extended full-bestiary shared pixel palettes (32x32 / 16x16 NearestFilter)
  wormHide: THREE.MeshStandardMaterial;
  slimeGel: THREE.MeshStandardMaterial;
  lizardScale: THREE.MeshStandardMaterial;
  frostFur: THREE.MeshStandardMaterial;
  shadowFur: THREE.MeshStandardMaterial;
  jackalFur: THREE.MeshStandardMaterial;
  broodChitin: THREE.MeshStandardMaterial;
  crabShell: THREE.MeshStandardMaterial;
  scarabLapis: THREE.MeshStandardMaterial;
  scarabObsidian: THREE.MeshStandardMaterial;
  scorpionChitin: THREE.MeshStandardMaterial;
  goblinSkin: THREE.MeshStandardMaterial;
  goblinLeather: THREE.MeshStandardMaterial;
  aetherPlate: THREE.MeshStandardMaterial;
  minoHide: THREE.MeshStandardMaterial;
  minoBronze: THREE.MeshStandardMaterial;
  cyclopsGranite: THREE.MeshStandardMaterial;
  iceCrystal: THREE.MeshStandardMaterial;
  magmaBasalt: THREE.MeshStandardMaterial;
  brineStone: THREE.MeshStandardMaterial;
  arcaneMonolith: THREE.MeshStandardMaterial;
  ghoulFlesh: THREE.MeshStandardMaterial;
  spectralCloth: THREE.MeshStandardMaterial;
  dreadPlate: THREE.MeshStandardMaterial;
  lichVelvet: THREE.MeshStandardMaterial;
  vampireCrimson: THREE.MeshStandardMaterial;
  dragonScarlet: THREE.MeshStandardMaterial;
  dragonElder: THREE.MeshStandardMaterial;
  dragonFrost: THREE.MeshStandardMaterial;
  hydraVenom: THREE.MeshStandardMaterial;
  hydraTidal: THREE.MeshStandardMaterial;
  corsairCloth: THREE.MeshStandardMaterial;
  sirenScale: THREE.MeshStandardMaterial;
  krakenMantle: THREE.MeshStandardMaterial;
  desertCloth: THREE.MeshStandardMaterial;
  anubisEbony: THREE.MeshStandardMaterial;
  sandWraith: THREE.MeshStandardMaterial;
  sunSilk: THREE.MeshStandardMaterial;
  sphinxSand: THREE.MeshStandardMaterial;
  pharaohGold: THREE.MeshStandardMaterial;
}

const pixelSetCache = new WeakMap<ProceduralMaterialLibrary, MonsterPixelTextureSet>();

function detHash(x: number, y: number, seed: number): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

function createPixelCanvas(
  size: number,
  draw: (setPx: (x: number, y: number, color: string) => void, size: number) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const setPx = (x: number, y: number, color: string) => {
    const wx = ((Math.floor(x) % size) + size) % size;
    const wy = ((Math.floor(y) % size) + size) % size;
    ctx.fillStyle = color;
    ctx.fillRect(wx, wy, 1, 1);
  };
  draw(setPx, size);
  return canvas;
}

function makeNearestPixelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

function makePixelMat(
  tex: THREE.CanvasTexture,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    emissiveMap?: THREE.CanvasTexture;
    side?: THREE.Side;
    sharedCached?: boolean;
  } = {}
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: opts.roughness ?? 0.84,
    metalness: opts.metalness ?? 0.06,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    emissiveMap: opts.emissiveMap ?? null,
    side: opts.side ?? THREE.FrontSide,
  });
  mat.userData = {
    ...mat.userData,
    sharedCached: opts.sharedCached ?? true,
    nearestPixelTex: true,
  };
  return mat;
}

export function getMonsterPixelTextureSet(libs: ProceduralMaterialLibrary): MonsterPixelTextureSet {
  const existing = pixelSetCache.get(libs);
  if (existing) return existing;

  const textures: THREE.CanvasTexture[] = [];
  const materials: THREE.MeshStandardMaterial[] = [];

  const regTex = (c: HTMLCanvasElement, rx = 1, ry = 1, _smooth = false) => {
    const t = makeNearestPixelTexture(c, rx, ry);
    textures.push(t);
    return t;
  };
  const regMat = (tex: THREE.CanvasTexture, opts?: Parameters<typeof makePixelMat>[1]) => {
    const m = makePixelMat(tex, opts);
    materials.push(m);
    return m;
  };

  // --------------------------------------------------------------------------
  // 1. RAT: Matted umber fur, dusty ash belly, ringed pink-brown tail scales
  // --------------------------------------------------------------------------
  const ratFurTex = regTex(
    createPixelCanvas(32, (px, s) => {
      // Smooth painted umber fur gradient with broad darker back & warm flank highlight (no pixel static)
      const pal = ['#2a1e16', '#463326', '#674d3b', '#876953', '#a3846b'];
      for (let y = 0; y < s; y++) {
        const vGrad = Math.sin((y / (s - 1)) * Math.PI);
        for (let x = 0; x < s; x++) {
          const furSweep = Math.sin((x / s) * Math.PI * 4 + y * 0.12) * 0.45;
          const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * 3.1 + 0.5 + furSweep)));
          px(x, y, pal[idx]);
        }
      }
      // Clean dark spine stripe for strong top-down silhouette read
      for (let y = 0; y < s; y++) {
        px(15, y, pal[0]);
        px(16, y, pal[1]);
      }
    }),
    1,
    1
  );
  const ratBellyTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#7a6c5a', '#9c8c76', '#bcae97', '#d1c5b1'];
      for (let y = 0; y < s; y++) {
        const vGrad = Math.sin((y / (s - 1)) * Math.PI);
        const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * 2.8)));
        for (let x = 0; x < s; x++) {
          px(x, y, pal[idx]);
        }
      }
    }),
    1,
    1
  );
  const ratTailTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#4d302c', '#7d534d', '#a6766e', '#c08e86'];
      for (let y = 0; y < s; y++) {
        const ring = y % 4 === 0;
        for (let x = 0; x < s; x++) {
          const r = detHash(x, y, 23);
          px(x, y, ring ? pal[0] : pal[r > 0.65 ? 3 : r > 0.25 ? 2 : 1]);
        }
      }
    }),
    1,
    4
  );

  // --------------------------------------------------------------------------
  // 2. GIANT SPIDER: Obsidian-slate chitin, crimson-banded legs, hourglass venom abdomen
  // --------------------------------------------------------------------------
  const spiderCarapaceTex = regTex(
    createPixelCanvas(32, (px, s) => {
      const pal = ['#0c0912', '#171220', '#251e33', '#362d47'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const seam = y % 8 === 0 || (x === 16 && y % 2 === 0);
          const r = detHash(x, y, 31);
          px(x, y, seam ? pal[0] : pal[r > 0.8 ? 3 : r > 0.35 ? 2 : 1]);
        }
      }
    }),
    1,
    1
  );
  const spiderAbdomenTex = regTex(
    createPixelCanvas(32, (px, s) => {
      const dark = ['#0c0911', '#181321', '#272034'];
      const red = ['#6d101f', '#a61b30', '#e11d48'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const dx = Math.abs(x - 15.5);
          const dy = Math.abs(y - 15.5);
          const r = detHash(x, y, 37);
          // Venom hourglass / dorsal chevron stripes
          const inHourglass = dy < 9 && dx <= Math.max(1.5, dy * 0.72);
          const inBand = Math.abs(x - 15.5) > 9 && y % 6 < 2;
          if (inHourglass) {
            px(x, y, dx < 1.8 && dy < 4 ? red[2] : red[r > 0.45 ? 1 : 0]);
          } else if (inBand) {
            px(x, y, red[0]);
          } else {
            px(x, y, dark[r > 0.72 ? 2 : r > 0.25 ? 1 : 0]);
          }
        }
      }
    }),
    1,
    1
  );
  const spiderLegTex = regTex(
    createPixelCanvas(16, (px, s) => {
      for (let y = 0; y < s; y++) {
        const isCrimsonBand = y === 4 || y === 5 || y === 11 || y === 12;
        const isSeam = y === 0 || y === 8;
        for (let x = 0; x < s; x++) {
          const r = detHash(x, y, 41);
          if (isSeam) px(x, y, '#09070c');
          else if (isCrimsonBand) px(x, y, r > 0.5 ? '#9f1239' : '#681026');
          else px(x, y, r > 0.6 ? '#262030' : '#15111c');
        }
      }
    }),
    1,
    2
  );

  // --------------------------------------------------------------------------
  // 3. TIMBER WOLF: Gritty slate-ash directional pelt + frost-silver shoulder ruff
  // --------------------------------------------------------------------------
  const wolfFurTex = regTex(
    createPixelCanvas(32, (px, s) => {
      // Smooth painted slate-ash pelt with dark dorsal stripe & lighter flank (no pixel noise)
      const pal = ['#1f2630', '#343e4c', '#525f70', '#778596', '#a2aebc'];
      for (let y = 0; y < s; y++) {
        const vGrad = Math.sin((y / (s - 1)) * Math.PI);
        for (let x = 0; x < s; x++) {
          const dorsal = Math.abs(x - 15.5) < 4 ? -1.1 : 0;
          const sweep = Math.sin((x / s) * Math.PI * 2 + y * 0.14) * 0.35;
          const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * 3.0 + 0.8 + dorsal + sweep)));
          px(x, y, pal[idx]);
        }
      }
    }),
    1,
    1
  );
  const wolfRuffTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#545f6e', '#7e8a99', '#aab4bf', '#d5dce3'];
      for (let y = 0; y < s; y++) {
        const vGrad = y / (s - 1);
        const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * (pal.length - 1))));
        for (let x = 0; x < s; x++) {
          px(x, y, pal[idx]);
        }
      }
    }),
    1,
    1
  );

  // --------------------------------------------------------------------------
  // 4. ORC WARRIOR: Scarred moss-olive hide, riveted soot iron, crimson war-banner
  // --------------------------------------------------------------------------
  const orcSkinTex = regTex(
    createPixelCanvas(32, (px, s) => {
      // Bold painted olive hide with darker underside, bright shoulder ridge & single clean scar
      const pal = ['#182d15', '#2a4d22', '#3f6e33', '#5c9148', '#7bb061'];
      for (let y = 0; y < s; y++) {
        const vGrad = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const scar = Math.abs(x - y - 4) <= 0.75 && x > 8 && x < 22;
          if (scar) {
            px(x, y, '#8f4740');
          } else {
            const broad = Math.sin((x / s) * Math.PI * 2) * 0.25;
            const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * 3.4 + 0.3 + broad)));
            px(x, y, pal[idx]);
          }
        }
      }
    }),
    1,
    1
  );
  const orcPlateTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#161a20', '#2a303a', '#434c59', '#6b7685'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const edge = x === 0 || y === 0 || x === 15 || y === 15;
          const rivet = (x === 2 || x === 13) && (y === 2 || y === 13);
          const r = detHash(x, y, 73);
          if (edge) px(x, y, pal[0]);
          else if (rivet) px(x, y, pal[3]);
          else px(x, y, pal[r > 0.72 ? 2 : 1]);
        }
      }
    }),
    1,
    1
  );
  const orcBannerTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const red = ['#3a090c', '#691217', '#991b1b', '#c82828'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = detHash(x, y, 79);
          const border = x <= 1 || x >= 14;
          // Simple pixel fang-chevron emblem in center
          const emblem =
            (y >= 4 && y <= 10 && (Math.abs(x - 7.5) < 3.5 && !(y === 7 && (x === 6 || x === 9)))) ||
            (y === 11 && (x === 6 || x === 9));
          if (border) px(x, y, '#1c1917');
          else if (emblem) px(x, y, y === 7 && (x === 6 || x === 9) ? '#180506' : '#d6cbb0');
          else px(x, y, red[Math.min(red.length - 1, Math.floor(r * 3.4))]);
        }
      }
    }),
    1,
    1
  );

  // --------------------------------------------------------------------------
  // 5. CAVE TROLL: Craggy stone-hide fissures, wet cavern moss, chipped rock maul
  // --------------------------------------------------------------------------
  const trollHideTex = regTex(
    createPixelCanvas(32, (px, s) => {
      // Broad carved stone-tan planes with crisp vertical gradient (no noisy checkerboard)
      const pal = ['#292319', '#453c2c', '#665942', '#87785b', '#a69676'];
      for (let y = 0; y < s; y++) {
        const vGrad = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const plate = Math.sin((x / s) * Math.PI * 2 + Math.cos(y * 0.2) * 0.8) * 0.35;
          const seam = Math.abs(y - 16) < 1 && x > 4 && x < 28;
          if (seam) {
            px(x, y, pal[0]);
          } else {
            const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * 3.2 + 0.5 + plate)));
            px(x, y, pal[idx]);
          }
        }
      }
    }),
    1,
    1
  );
  const trollMossTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#1d3014', '#315221', '#487330', '#679942'];
      for (let y = 0; y < s; y++) {
        const vGrad = y / (s - 1);
        const idx = Math.max(0, Math.min(pal.length - 1, Math.round(vGrad * (pal.length - 1))));
        for (let x = 0; x < s; x++) {
          px(x, y, pal[idx]);
        }
      }
    }),
    1,
    1
  );
  const trollStoneTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#242930', '#3d4552', '#5b6575', '#828da0'];
      for (let y = 0; y < s; y++) {
        const band = y === 4 || y === 11;
        const vGrad = y / (s - 1);
        for (let x = 0; x < s; x++) {
          px(x, y, band ? pal[0] : pal[Math.max(1, Math.min(3, Math.round(1 + vGrad * 2)))]);
        }
      }
    }),
    1,
    1
  );

  // --------------------------------------------------------------------------
  // 6. SKELETON WARRIOR: Clean aged ivory bone with darker base & crisp highlight
  // --------------------------------------------------------------------------
  const skelBoneTex = regTex(
    createPixelCanvas(32, (px, s) => {
      const pal = ['#3d352a', '#7c715e', '#bab098', '#ded6c0', '#f5efe0'];
      for (let y = 0; y < s; y++) {
        const vGrad = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const crack = x === 9 && y > 6 && y < 18;
          const grime = y < 4;
          if (crack) px(x, y, pal[0]);
          else if (grime) px(x, y, pal[1]);
          else {
            const idx = Math.max(2, Math.min(4, Math.round(2 + vGrad * 2)));
            px(x, y, pal[idx]);
          }
        }
      }
    }),
    1,
    1
  );
  const skelRustTex = regTex(
    createPixelCanvas(64, (px, s) => {
      for (let y = 0; y < s; y++) {
        const ny = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const nx = x / (s - 1);
          const sheen = Math.sin(nx * Math.PI) * 0.4 + Math.cos(ny * Math.PI * 2) * 0.14;
          const patina = Math.sin(nx * 13 + ny * 7) * Math.cos(ny * 9 - nx * 4);
          const rim = y <= 2 || y >= s - 3;
          let r = 64 + sheen * 42;
          let g = 70 + sheen * 44;
          let b = 79 + sheen * 46;
          if (patina > 0.56) {
            const rustMix = Math.min(1, (patina - 0.56) * 1.9);
            r = r * (1 - rustMix) + 126 * rustMix;
            g = g * (1 - rustMix) + 74 * rustMix;
            b = b * (1 - rustMix) + 46 * rustMix;
          }
          if (rim) {
            r *= 0.62;
            g *= 0.62;
            b *= 0.64;
          }
          px(
            x,
            y,
            `rgb(${Math.max(12, Math.min(220, Math.round(r)))},${Math.max(
              14,
              Math.min(220, Math.round(g))
            )},${Math.max(18, Math.min(225, Math.round(b)))})`
          );
        }
      }
    }),
    1,
    1,
    true
  );
  const skelShroudTex = regTex(
    createPixelCanvas(64, (px, s) => {
      for (let y = 0; y < s; y++) {
        const ny = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const nx = x / (s - 1);
          const fold = Math.sin(nx * Math.PI * 6 + ny * 1.6) * 14;
          const shade = 48 - ny * 22 + fold;
          const r = Math.max(18, Math.min(100, Math.round(shade + 4)));
          const g = Math.max(16, Math.min(96, Math.round(shade)));
          const b = Math.max(22, Math.min(112, Math.round(shade + 10)));
          px(x, y, `rgb(${r},${g},${b})`);
        }
      }
    }),
    1,
    1,
    true
  );

  // --------------------------------------------------------------------------
  // 7. MUMMY GUARDIAN: Wrapped ancient linen strips + tarnished gold/lapis trim
  // --------------------------------------------------------------------------
  const mummyBandageTex = regTex(
    createPixelCanvas(32, (px, s) => {
      const linen = ['#362b19', '#6e5c3b', '#9e895c', '#c7b380', '#dfd0a1'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          // Overlapping angled bandage wrap every 4px + cross-wrap seams
          const diagA = (y + Math.floor(x / 6)) % 5 === 0;
          const diagB = (y - Math.floor(x / 8) + 32) % 9 === 0;
          const r = detHash(x, y, 131);
          if (diagA || diagB) {
            px(x, y, linen[0]);
          } else if ((y + Math.floor(x / 6)) % 5 === 1) {
            px(x, y, linen[4]);
          } else {
            px(x, y, linen[r > 0.72 ? 3 : r > 0.3 ? 2 : 1]);
          }
        }
      }
    }),
    2,
    2
  );
  const mummyGoldTex = regTex(
    createPixelCanvas(16, (px, s) => {
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = detHash(x, y, 137);
          const isLapis = y >= 5 && y <= 10 && (x % 4 === 1 || x % 4 === 2);
          if (y === 0 || y === 15 || y === 4 || y === 11) {
            px(x, y, '#4a300b');
          } else if (isLapis) {
            px(x, y, r > 0.5 ? '#1d4ed8' : '#1e3a8a');
          } else {
            px(x, y, r > 0.65 ? '#f5c451' : r > 0.25 ? '#ca8a28' : '#8f5d14');
          }
        }
      }
    }),
    2,
    1
  );

  // --------------------------------------------------------------------------
  // 8. SHADOW DEMON: Cracked magma-crimson hide, charred leathery wings, ringed obsidian basalt horns
  //    (Chest crystal, rib fissures, eyes, tail barb & blade use dedicated emberGlow mesh material
  //     so hit-flash emissive reset never dims the molten glow.)
  // --------------------------------------------------------------------------
  const demonHideCanvas = createPixelCanvas(64, (px, s) => {
    for (let y = 0; y < s; y++) {
      const ny = y / (s - 1);
      for (let x = 0; x < s; x++) {
        const nx = x / (s - 1);
        const muscle =
          Math.sin(nx * Math.PI * 2) * 0.16 +
          Math.sin(ny * Math.PI) * 0.28 +
          Math.sin(nx * 9 + ny * 6) * 0.08;
        const veinD = Math.abs(Math.sin((nx * 3.1 + ny * 2.2) + Math.sin(ny * 5) * 0.35));
        let r = 74 + muscle * 64;
        let g = 18 + muscle * 18;
        let b = 24 + muscle * 22;
        if (veinD < 0.045) {
          const glow = 1 - veinD / 0.045;
          r = Math.min(255, r + glow * 175);
          g = Math.min(180, g + glow * 86);
          b = Math.min(80, b + glow * 16);
        }
        px(
          x,
          y,
          `rgb(${Math.max(18, Math.min(255, Math.round(r)))},${Math.max(
            6,
            Math.min(180, Math.round(g))
          )},${Math.max(8, Math.min(100, Math.round(b)))})`
        );
      }
    }
  });
  const demonHideTex = regTex(demonHideCanvas, 1, 1, true);

  const demonWingTex = regTex(
    createPixelCanvas(64, (px, s) => {
      for (let y = 0; y < s; y++) {
        const ny = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const nx = x / (s - 1);
          const vein =
            Math.abs(Math.sin(nx * Math.PI * 3.2 - ny * 1.4)) < 0.06 ||
            Math.abs(ny - 0.18) < 0.04;
          const r = 62 - ny * 22 + Math.sin(nx * Math.PI) * 24;
          const g = 16 - ny * 6 + Math.sin(nx * Math.PI) * 8;
          const b = 24 - ny * 8 + Math.sin(nx * Math.PI) * 10;
          if (vein) {
            px(x, y, 'rgb(24,10,15)');
          } else {
            px(
              x,
              y,
              `rgb(${Math.max(18, Math.round(r))},${Math.max(8, Math.round(g))},${Math.max(
                10,
                Math.round(b)
              )})`
            );
          }
        }
      }
    }),
    1,
    1,
    true
  );
  const demonHornTex = regTex(
    createPixelCanvas(64, (px, s) => {
      for (let y = 0; y < s; y++) {
        const ny = y / (s - 1);
        const ridge = Math.sin(ny * Math.PI * 12) * 14;
        for (let x = 0; x < s; x++) {
          const nx = x / (s - 1);
          const sheen = Math.sin(nx * Math.PI) * 20;
          const r = Math.max(16, Math.min(120, Math.round(38 + sheen + ridge + ny * 16)));
          const g = Math.max(14, Math.min(115, Math.round(33 + sheen + ridge + ny * 14)));
          const b = Math.max(20, Math.min(130, Math.round(46 + sheen + ridge + ny * 18)));
          px(x, y, `rgb(${r},${g},${b})`);
        }
      }
    }),
    1,
    2,
    true
  );

  // Shared crispy pixel bone/claw utilities
  const toothBoneTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#7a6f5a', '#c9be9e', '#e8dfc4', '#f7f1de'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const baseGrime = y < 3;
          const r = detHash(x, y, 173);
          px(x, y, baseGrime ? pal[0] : pal[r > 0.7 ? 3 : r > 0.25 ? 2 : 1]);
        }
      }
    }),
    1,
    1
  );
  const obsidianClawTex = regTex(
    createPixelCanvas(16, (px, s) => {
      const pal = ['#08080c', '#181822', '#2b2b3b', '#43455c'];
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          const r = detHash(x, y, 181);
          px(x, y, pal[Math.min(pal.length - 1, Math.floor(r * pal.length))]);
        }
      }
    }),
    1,
    1
  );

  // Clean, large painted shading generators (no fine pixel noise; darker underside -> bright crown)
  const makeDappleTex = (pal: string[], _seed: number, rx = 1, ry = 1, stripeStep = 0) =>
    regTex(
      createPixelCanvas(16, (px, s) => {
        for (let y = 0; y < s; y++) {
          const vGrad = y / (s - 1); // darker at bottom (0), richer highlight toward top (1)
          const arch = Math.sin(vGrad * Math.PI);
          for (let x = 0; x < s; x++) {
            const broadWave = Math.sin((x / s) * Math.PI * 2 + vGrad * 1.4) * 0.42;
            const band = stripeStep > 0 && y % Math.max(4, stripeStep) === 0;
            if (band) {
              px(x, y, pal[0]);
            } else {
              const t = Math.max(0, Math.min(1, vGrad * 0.45 + arch * 0.48 + broadWave * 0.16));
              const idx = Math.max(0, Math.min(pal.length - 1, Math.round(t * (pal.length - 1))));
              px(x, y, pal[idx]);
            }
          }
        }
      }),
      rx,
      ry
    );

  const makeScaleTex = (pal: string[], accentColor: string | null, _seed: number) =>
    regTex(
      createPixelCanvas(16, (px, s) => {
        for (let y = 0; y < s; y++) {
          const vGrad = y / (s - 1);
          const row = Math.floor(y / 8); // LARGE clean plates (2 rows per tile, zero strobing noise)
          const cellY = y % 8;
          for (let x = 0; x < s; x++) {
            const cellX = (x + row * 4) % 8;
            const isBorder = cellY === 0 || (cellX === 0 && cellY < 6);
            const isCrown = cellY >= 5 && cellX >= 2 && cellX <= 5;
            if (isBorder) {
              px(x, y, pal[0]);
            } else if (accentColor && y === 7 && x >= 3 && x <= 12) {
              px(x, y, accentColor);
            } else if (isCrown) {
              px(x, y, pal[pal.length - 1]);
            } else {
              const idx = Math.max(
                1,
                Math.min(pal.length - 1, 1 + Math.floor(vGrad * (pal.length - 1.5)))
              );
              px(x, y, pal[idx]);
            }
          }
        }
      }),
      1,
      1
    );

  // Clean hand-painted coral-and-ivory crab shell (fixes Coral Pinchcrab "noisy red blob" look!)
  const crabShellTex = regTex(
    createPixelCanvas(32, (px, s) => {
      const darkLip = '#4a1414';
      const deepCoral = '#8f241f';
      const midCoral = '#d94832';
      const brightCoral = '#f0744e';
      const creamHighlight = '#fbe3c4';
      for (let y = 0; y < s; y++) {
        const v = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const dx = Math.abs(x - 15.5) / 15.5;
          // Darker underside rim, clean smooth coral gradient across dome, crisp cream crest highlight
          if (v < 0.16) {
            px(x, y, darkLip);
          } else if (v < 0.24) {
            px(x, y, creamHighlight);
          } else if (v < 0.42) {
            px(x, y, deepCoral);
          } else if (v < 0.72) {
            px(x, y, dx > 0.65 ? deepCoral : midCoral);
          } else if (v < 0.88) {
            px(x, y, dx > 0.55 ? midCoral : brightCoral);
          } else {
            px(x, y, dx < 0.35 ? creamHighlight : brightCoral);
          }
          // Bold symmetrical shell plate seams (read clearly from top-down!)
          if (Math.abs(y - 17) < 1 && dx < 0.78) px(x, y, darkLip);
          if (Math.abs(x - 15.5) < 1 && v > 0.35 && v < 0.82) px(x, y, deepCoral);
          // Secondary chevron plate ribs + wet pearl sheen + subtle aqua reef-pores near flank margins
          if (Math.abs(y - 10) < 1 && dx > 0.28 && dx < 0.72) px(x, y, darkLip);
          if (Math.abs(y - 24) < 1 && dx < 0.52) px(x, y, creamHighlight);
          if ((x === 6 && y === 12) || (x === 25 && y === 12) || (x === 8 && y === 21) || (x === 23 && y === 21)) {
            px(x, y, '#67e8f9');
          }
        }
      }
    }),
    1,
    1
  );

  const wormHideTex = makeDappleTex(['#3b2012', '#6b3e24', '#9c623d', '#c78c5d', '#e0b084'], 191, 1, 2, 5);
  const slimeGelTex = makeDappleTex(['#0d3b26', '#15803d', '#22c55e', '#4ade80', '#dcfce7'], 193, 1, 1);
  const lizardScaleTex = makeScaleTex(['#142b1d', '#26543a', '#3d8259', '#67b07e'], null, 197);
  const frostFurTex = makeDappleTex(['#1e3a5f', '#4b7aa8', '#8ec5ed', '#cde8fb', '#eef8ff'], 199, 1, 1);
  const shadowFurTex = makeDappleTex(['#0f0a1d', '#23163b', '#3b2463', '#5f3b99'], 211, 1, 1, 6);
  const jackalFurTex = makeDappleTex(['#3b2612', '#754d23', '#b37e3c', '#deb068', '#f5dca4'], 223, 1, 1);
  const broodChitinTex = makeScaleTex(['#190a24', '#36144f', '#5d2387', '#9333ea'], '#4ade80', 227);
  const scarabLapisTex = makeScaleTex(['#0b2239', '#0f4c81', '#0ea5e9', '#38bdf8'], '#f5c451', 233);
  const scarabObsidianTex = makeScaleTex(['#09090b', '#1c1c24', '#2e2e3d', '#4c4c63'], '#f59e0b', 239);
  const scorpionChitinTex = makeDappleTex(['#42180e', '#7a2e18', '#b54922', '#e07234', '#f7b267'], 241, 1, 1, 5);
  const goblinSkinTex = makeDappleTex(['#1f3317', '#355426', '#4d7835', '#6b9c49', '#82b55c'], 251, 1, 1);
  const goblinLeatherTex = makeDappleTex(['#21160d', '#3d2817', '#593c23', '#735032'], 257, 2, 2, 4);
  const aetherPlateTex = regTex(
    createPixelCanvas(64, (px, s) => {
      for (let y = 0; y < s; y++) {
        const ny = y / (s - 1);
        for (let x = 0; x < s; x++) {
          const nx = x / (s - 1);
          const facet = Math.sin(nx * 7 + ny * 5) * 16 + Math.cos(ny * 8 - nx * 4) * 14;
          const sheen = Math.sin(nx * Math.PI) * 32;
          const r = Math.max(48, Math.min(230, Math.round(112 + sheen + facet)));
          const g = Math.max(88, Math.min(245, Math.round(166 + sheen * 1.1 + facet)));
          const b = Math.max(130, Math.min(255, Math.round(210 + sheen + facet * 0.7)));
          px(x, y, `rgb(${r},${g},${b})`);
        }
      }
    }),
    1,
    1,
    true
  );
  const minoHideTex = makeDappleTex(['#26130b', '#472315', '#6b3621', '#8a4a30'], 269, 2, 2);
  const minoBronzeTex = makeDappleTex(['#36210c', '#6e471a', '#9c6827', '#cc903b', '#f0ba59'], 271, 1, 1, 5);
  const cyclopsGraniteTex = makeDappleTex(['#2a2d34', '#464a54', '#636875', '#828896'], 277, 2, 2);
  const iceCrystalTex = makeScaleTex(['#164e63', '#0891b2', '#22d3ee', '#cffafe'], '#ffffff', 281);
  const magmaBasaltTex = makeScaleTex(['#0d0a0b', '#1c1517', '#2e2224', '#453335'], '#ff5e14', 283);
  const brineStoneTex = makeDappleTex(['#0f2d2e', '#1a4f52', '#2a7578', '#4fa3a5', '#f472b6'], 293, 2, 2);
  const arcaneMonolithTex = makeScaleTex(['#17132b', '#2b244d', '#433875', '#5e509e'], '#38bdf8', 307);
  const ghoulFleshTex = makeDappleTex(['#1e2920', '#384738', '#52664e', '#6f8569', '#8a3232'], 311, 2, 2);
  const spectralClothTex = makeDappleTex(['#0b2c3b', '#115e75', '#1d8ba8', '#5eead4'], 313, 1, 2);
  const dreadPlateTex = makeScaleTex(['#0a0a0f', '#1a1824', '#2c273b', '#413954'], '#ef4444', 317);
  const lichVelvetTex = makeDappleTex(['#160b29', '#2e1652', '#4c2485', '#ca8a28'], 331, 1, 2, 5);
  const vampireCrimsonTex = makeDappleTex(['#140409', '#380914', '#691224', '#991b33', '#d4af37'], 337, 1, 2);
  const dragonScarletTex = makeScaleTex(['#2b0707', '#5c1111', '#8f1d1d', '#c23025'], '#fbbf24', 347);
  const dragonElderTex = makeScaleTex(['#0f080a', '#291216', '#4a1b20', '#752525'], '#ff6b1a', 349);
  const dragonFrostTex = makeScaleTex(['#0f2438', '#1d4d73', '#3b82b8', '#bae6fd'], '#e0f2fe', 353);
  const hydraVenomTex = makeScaleTex(['#0b2416', '#164d2b', '#227541', '#4ade80'], '#a3e635', 359);
  const hydraTidalTex = makeScaleTex(['#08242b', '#0e4c59', '#177e8c', '#2dd4bf'], '#67e8f9', 367);
  const corsairClothTex = makeDappleTex(['#0f172a', '#7f1d1d', '#1e293b', '#b91c1c', '#eab308'], 373, 2, 2, 3);
  const sirenScaleTex = makeScaleTex(['#092e36', '#115e6b', '#1c8f9e', '#5eead4'], '#f9a8d4', 379);
  const krakenMantleTex = makeScaleTex(['#1e0a2b', '#3b1554', '#58217a', '#9333ea'], '#f59e0b', 383);
  const desertClothTex = makeDappleTex(['#3b2814', '#78552b', '#b58445', '#dec087', '#991b1b'], 389, 2, 2, 4);
  const anubisEbonyTex = makeDappleTex(['#07070b', '#11121a', '#1d1e2b', '#2c2f42', '#eab308'], 397, 1, 2);
  const sandWraithTex = makeDappleTex(['#422a11', '#7d5424', '#bd863e', '#ebc075', '#2dd4bf'], 401, 1, 3, 3);
  const sunSilkTex = makeDappleTex(['#78350f', '#b45309', '#f59e0b', '#fde68a', '#ffffff'], 409, 1, 2, 4);
  const sphinxSandTex = makeDappleTex(['#4f391b', '#876535', '#ba9052', '#dec087'], 419, 2, 2);
  const pharaohGoldTex = makeScaleTex(['#422605', '#85530b', '#ca8a28', '#facc15'], '#1d4ed8', 421);

  const set: MonsterPixelTextureSet = {
    textures,
    materials,
    ratFur: regMat(ratFurTex, { roughness: 0.92, metalness: 0.02 }),
    ratBelly: regMat(ratBellyTex, { roughness: 0.9, metalness: 0.02 }),
    ratTail: regMat(ratTailTex, { roughness: 0.76, metalness: 0.04 }),
    spiderCarapace: regMat(spiderCarapaceTex, { roughness: 0.42, metalness: 0.22 }),
    spiderAbdomen: regMat(spiderAbdomenTex, { roughness: 0.46, metalness: 0.16 }),
    spiderLeg: regMat(spiderLegTex, { roughness: 0.44, metalness: 0.2 }),
    wolfFur: regMat(wolfFurTex, { roughness: 0.9, metalness: 0.02 }),
    wolfRuff: regMat(wolfRuffTex, { roughness: 0.88, metalness: 0.02 }),
    orcSkin: regMat(orcSkinTex, { roughness: 0.82, metalness: 0.04 }),
    orcPlate: regMat(orcPlateTex, { roughness: 0.48, metalness: 0.72 }),
    orcBanner: regMat(orcBannerTex, { roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide }),
    trollHide: regMat(trollHideTex, { roughness: 0.9, metalness: 0.05 }),
    trollMoss: regMat(trollMossTex, { roughness: 0.96, metalness: 0.0 }),
    trollStone: regMat(trollStoneTex, { roughness: 0.86, metalness: 0.14 }),
    skelBone: regMat(skelBoneTex, { roughness: 0.76, metalness: 0.04 }),
    skelRust: regMat(skelRustTex, { roughness: 0.56, metalness: 0.62 }),
    skelShroud: regMat(skelShroudTex, { roughness: 0.94, metalness: 0.02, side: THREE.DoubleSide }),
    mummyBandage: regMat(mummyBandageTex, { roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide }),
    mummyGold: regMat(mummyGoldTex, { roughness: 0.36, metalness: 0.78 }),
    demonHide: regMat(demonHideTex, {
      roughness: 0.62,
      metalness: 0.14,
    }),
    demonWing: regMat(demonWingTex, { roughness: 0.82, metalness: 0.04, side: THREE.DoubleSide }),
    demonHorn: regMat(demonHornTex, { roughness: 0.34, metalness: 0.38 }),
    toothBone: regMat(toothBoneTex, { roughness: 0.48, metalness: 0.04 }),
    obsidianClaw: regMat(obsidianClawTex, { roughness: 0.32, metalness: 0.48 }),
    wormHide: regMat(wormHideTex, { roughness: 0.84, metalness: 0.04 }),
    slimeGel: regMat(slimeGelTex, { roughness: 0.24, metalness: 0.08 }),
    lizardScale: regMat(lizardScaleTex, { roughness: 0.58, metalness: 0.16 }),
    frostFur: regMat(frostFurTex, { roughness: 0.86, metalness: 0.06 }),
    shadowFur: regMat(shadowFurTex, { roughness: 0.82, metalness: 0.08 }),
    jackalFur: regMat(jackalFurTex, { roughness: 0.86, metalness: 0.04 }),
    broodChitin: regMat(broodChitinTex, { roughness: 0.38, metalness: 0.24 }),
    crabShell: regMat(crabShellTex, { roughness: 0.4, metalness: 0.22 }),
    scarabLapis: regMat(scarabLapisTex, { roughness: 0.28, metalness: 0.62 }),
    scarabObsidian: regMat(scarabObsidianTex, { roughness: 0.3, metalness: 0.56 }),
    scorpionChitin: regMat(scorpionChitinTex, { roughness: 0.42, metalness: 0.28 }),
    goblinSkin: regMat(goblinSkinTex, { roughness: 0.82, metalness: 0.04 }),
    goblinLeather: regMat(goblinLeatherTex, { roughness: 0.88, metalness: 0.06 }),
    aetherPlate: regMat(aetherPlateTex, { roughness: 0.36, metalness: 0.78 }),
    minoHide: regMat(minoHideTex, { roughness: 0.86, metalness: 0.04 }),
    minoBronze: regMat(minoBronzeTex, { roughness: 0.4, metalness: 0.74 }),
    cyclopsGranite: regMat(cyclopsGraniteTex, { roughness: 0.92, metalness: 0.08 }),
    iceCrystal: regMat(iceCrystalTex, { roughness: 0.22, metalness: 0.28 }),
    magmaBasalt: regMat(magmaBasaltTex, { roughness: 0.76, metalness: 0.18 }),
    brineStone: regMat(brineStoneTex, { roughness: 0.78, metalness: 0.14 }),
    arcaneMonolith: regMat(arcaneMonolithTex, { roughness: 0.42, metalness: 0.44 }),
    ghoulFlesh: regMat(ghoulFleshTex, { roughness: 0.88, metalness: 0.04 }),
    spectralCloth: regMat(spectralClothTex, { roughness: 0.48, metalness: 0.18, side: THREE.DoubleSide }),
    dreadPlate: regMat(dreadPlateTex, { roughness: 0.44, metalness: 0.76 }),
    lichVelvet: regMat(lichVelvetTex, { roughness: 0.82, metalness: 0.12, side: THREE.DoubleSide }),
    vampireCrimson: regMat(vampireCrimsonTex, { roughness: 0.74, metalness: 0.14, side: THREE.DoubleSide }),
    dragonScarlet: regMat(dragonScarletTex, { roughness: 0.44, metalness: 0.24 }),
    dragonElder: regMat(dragonElderTex, { roughness: 0.4, metalness: 0.3 }),
    dragonFrost: regMat(dragonFrostTex, { roughness: 0.36, metalness: 0.28 }),
    hydraVenom: regMat(hydraVenomTex, { roughness: 0.46, metalness: 0.2 }),
    hydraTidal: regMat(hydraTidalTex, { roughness: 0.42, metalness: 0.22 }),
    corsairCloth: regMat(corsairClothTex, { roughness: 0.84, metalness: 0.08, side: THREE.DoubleSide }),
    sirenScale: regMat(sirenScaleTex, { roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }),
    krakenMantle: regMat(krakenMantleTex, { roughness: 0.48, metalness: 0.14 }),
    desertCloth: regMat(desertClothTex, { roughness: 0.9, metalness: 0.04, side: THREE.DoubleSide }),
    anubisEbony: regMat(anubisEbonyTex, { roughness: 0.56, metalness: 0.28 }),
    sandWraith: regMat(sandWraithTex, { roughness: 0.84, metalness: 0.08, side: THREE.DoubleSide }),
    sunSilk: regMat(sunSilkTex, { roughness: 0.68, metalness: 0.24, side: THREE.DoubleSide }),
    sphinxSand: regMat(sphinxSandTex, { roughness: 0.84, metalness: 0.12 }),
    pharaohGold: regMat(pharaohGoldTex, { roughness: 0.3, metalness: 0.82 }),
  };

  pixelSetCache.set(libs, set);
  return set;
}

export function disposeMonsterPixelTextureSet(libs: ProceduralMaterialLibrary) {
  const existing = pixelSetCache.get(libs);
  if (!existing) return;
  for (const t of existing.textures) t.dispose();
  for (const m of existing.materials) m.dispose();
  pixelSetCache.delete(libs);
}
