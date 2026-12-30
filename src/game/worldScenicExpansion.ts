import * as THREE from 'three';
import type { GraphicsQuality } from '../shared/gameData';

/**
 * Part 6 additive scenic world dressing:
 * - Distant snow-capped mountain horizon ring with soft atmospheric mist tint
 * - Soft additive sunbeam haze curtains during dawn / day / dusk
 * - Subtle underground crystal shimmer spores
 * - Lightweight instanced town banners on non-blocking plaza flanks
 * Zero PointLights, zero collision changes, zero per-frame GC allocations.
 */

export interface TownBannerAnchor {
  x: number;
  z: number;
  color: number;
  trim: number;
}

export const SCENIC_TOWN_BANNERS: TownBannerAnchor[] = [
  // Eldoria plaza corners
  { x: -19, z: -17, color: 0x1d4ed8, trim: 0xf6d365 },
  { x: -11, z: -17, color: 0x1d4ed8, trim: 0xf6d365 },
  { x: -19, z: -9, color: 0xb91c1c, trim: 0xf6d365 },
  { x: 11, z: -19, color: 0x15803d, trim: 0xf6d365 },
  // Port Solis harbor flanks
  { x: 159, z: -25, color: 0x0284c7, trim: 0xfde047 },
  { x: 167, z: -25, color: 0x0284c7, trim: 0xfde047 },
  // Aetherport citadel terrace
  { x: 379, z: -35, color: 0x6d28d9, trim: 0x67e8f9 },
  { x: 387, z: -35, color: 0x6d28d9, trim: 0x67e8f9 },
  // City of Egypt Temple of the Sun & Bazaar flanks
  { x: 77, z: -485, color: 0x1e3a8a, trim: 0xf5b324 },
  { x: 85, z: -485, color: 0x1e3a8a, trim: 0xf5b324 },
  { x: 177, z: -491, color: 0x0d9488, trim: 0xf5b324 },
  { x: 185, z: -491, color: 0x0d9488, trim: 0xf5b324 },
  // Aurelion Royal Plaza flanks
  { x: 777, z: -447, color: 0x1e40af, trim: 0xfacc15 },
  { x: 797, z: -447, color: 0x1e40af, trim: 0xfacc15 },
  { x: 777, z: -431, color: 0xd97706, trim: 0xfef08a },
  { x: 797, z: -431, color: 0xd97706, trim: 0xfef08a },
  // Sylvaris Worldtree Circle
  { x: 1077, z: -405, color: 0x047857, trim: 0xfde047 },
  { x: 1097, z: -405, color: 0x047857, trim: 0xfde047 },
  // Azrakar Sun Plaza
  { x: 1327, z: -405, color: 0xb45309, trim: 0xfef08a },
  { x: 1351, z: -405, color: 0x0f766e, trim: 0xfde047 },
  // Frosthaven Citadel Square
  { x: 771, z: -231, color: 0x0369a1, trim: 0xe0f2fe },
  { x: 791, z: -231, color: 0x0369a1, trim: 0xe0f2fe },
  // Dreadmoor Gothic Square
  { x: 1077, z: -59, color: 0x6b21a8, trim: 0xd8b4fe },
  { x: 1097, z: -59, color: 0x881337, trim: 0xc4b5fd },
];

const _tmpDummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

function makeSunRayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(255, 240, 195, 0.0)');
    g.addColorStop(0.25, 'rgba(255, 232, 175, 0.55)');
    g.addColorStop(0.65, 'rgba(255, 224, 155, 0.25)');
    g.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    // Horizontal feather
    const h = ctx.createLinearGradient(0, 0, 64, 0);
    h.addColorStop(0.0, 'rgba(0,0,0,1)');
    h.addColorStop(0.2, 'rgba(0,0,0,0)');
    h.addColorStop(0.8, 'rgba(0,0,0,0)');
    h.addColorStop(1.0, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = h;
    ctx.fillRect(0, 0, 64, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class WorldScenicExpansion {
  public readonly surfaceGroup = new THREE.Group();
  public readonly caveGroup = new THREE.Group();
  private readonly horizonRing = new THREE.Group();
  private readonly horizonRockMat: THREE.MeshBasicMaterial;
  private readonly horizonSnowMat: THREE.MeshBasicMaterial;
  private readonly sunRayGroup = new THREE.Group();
  private readonly sunRayMat: THREE.MeshBasicMaterial;
  private readonly bannerGroup = new THREE.Group();
  private readonly bannerClothMesh: THREE.InstancedMesh;
  private readonly caveShimmer: THREE.InstancedMesh;
  private readonly caveShimmerMat: THREE.MeshBasicMaterial;
  private readonly shimmerSeeds: { ox: number; oy: number; oz: number; phase: number; scale: number }[] = [];
  private readonly disposables: {
    geo: THREE.BufferGeometry[];
    mat: THREE.Material[];
    tex: THREE.Texture[];
  } = { geo: [], mat: [], tex: [] };

  constructor(quality: GraphicsQuality) {
    this.surfaceGroup.name = 'worldScenicExpansionSurface';
    this.caveGroup.name = 'worldScenicExpansionCave';

    // 1. Distant Snow-Capped Mountain Horizon Ring (soft mist silhouette far beyond playable map)
    this.horizonRing.name = 'distantMountainHorizon';
    this.horizonRockMat = new THREE.MeshBasicMaterial({
      color: 0x6b82a4,
      transparent: true,
      opacity: 0.42,
      fog: true,
      depthWrite: false,
    });
    this.horizonSnowMat = new THREE.MeshBasicMaterial({
      color: 0xe6f0fa,
      transparent: true,
      opacity: 0.48,
      fog: true,
      depthWrite: false,
    });
    const rockGeo = new THREE.ConeGeometry(28, 52, 6);
    const snowGeo = new THREE.ConeGeometry(12.5, 22, 6);
    this.disposables.geo.push(rockGeo, snowGeo);
    this.disposables.mat.push(this.horizonRockMat, this.horizonSnowMat);

    const peakCount = quality === 'low' ? 14 : 22;
    const rockInst = new THREE.InstancedMesh(rockGeo, this.horizonRockMat, peakCount);
    const snowInst = new THREE.InstancedMesh(snowGeo, this.horizonSnowMat, peakCount);
    rockInst.frustumCulled = false;
    snowInst.frustumCulled = false;
    for (let i = 0; i < peakCount; i++) {
      const ang = (i / peakCount) * Math.PI * 2 + (i % 2) * 0.08;
      const dist = 205 + ((i * 37) % 42);
      const sx = 0.85 + ((i * 19) % 10) * 0.12;
      const sy = 0.72 + ((i * 23) % 12) * 0.11;
      const px = Math.cos(ang) * dist;
      const pz = Math.sin(ang) * dist;

      _tmpDummy.position.set(px, sy * 20 - 6, pz);
      _tmpDummy.rotation.set(0, ang * 1.7, 0);
      _tmpDummy.scale.set(sx, sy, sx * 0.92);
      _tmpDummy.updateMatrix();
      rockInst.setMatrixAt(i, _tmpDummy.matrix);

      _tmpDummy.position.set(px, sy * 20 + sy * 17.5 - 6, pz);
      _tmpDummy.rotation.set(0, ang * 1.7, 0);
      _tmpDummy.scale.set(sx * 0.95, sy * 0.95, sx * 0.88);
      _tmpDummy.updateMatrix();
      snowInst.setMatrixAt(i, _tmpDummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    snowInst.instanceMatrix.needsUpdate = true;
    this.horizonRing.add(rockInst, snowInst);
    this.surfaceGroup.add(this.horizonRing);

    // 2. Soft Additive Sunbeam Haze Shafts (surface daytime / golden hour)
    const rayTex = makeSunRayTexture();
    const rayGeo = new THREE.PlaneGeometry(18, 46);
    this.sunRayMat = new THREE.MeshBasicMaterial({
      map: rayTex,
      color: 0xffefc2,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.disposables.tex.push(rayTex);
    this.disposables.geo.push(rayGeo);
    this.disposables.mat.push(this.sunRayMat);

    const rayCount = quality === 'low' ? 3 : 5;
    for (let i = 0; i < rayCount; i++) {
      const mesh = new THREE.Mesh(rayGeo, this.sunRayMat);
      const ang = (i / rayCount) * Math.PI * 2;
      mesh.position.set(Math.cos(ang) * 44, 18, Math.sin(ang) * 44);
      mesh.rotation.set(0.18, ang + Math.PI * 0.35, -0.34);
      mesh.renderOrder = 3;
      this.sunRayGroup.add(mesh);
    }
    this.surfaceGroup.add(this.sunRayGroup);

    // 3. Instanced Decorative Town Banners (zero collisions, gentle wind sway)
    const poleGeo = new THREE.CylinderGeometry(0.055, 0.075, 3.8, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.85, metalness: 0.1 });
    const finialGeo = new THREE.OctahedronGeometry(0.14, 0);
    const finialMat = new THREE.MeshStandardMaterial({ color: 0xf6d365, roughness: 0.35, metalness: 0.8 });
    const clothGeo = new THREE.PlaneGeometry(0.76, 1.48, 1, 2);
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.disposables.geo.push(poleGeo, finialGeo, clothGeo);
    this.disposables.mat.push(poleMat, finialMat, clothMat);

    const count = SCENIC_TOWN_BANNERS.length;
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, count);
    const finialInst = new THREE.InstancedMesh(finialGeo, finialMat, count);
    this.bannerClothMesh = new THREE.InstancedMesh(clothGeo, clothMat, count);

    for (let i = 0; i < count; i++) {
      const b = SCENIC_TOWN_BANNERS[i];
      _tmpDummy.position.set(b.x, 1.9, b.z);
      _tmpDummy.rotation.set(0, 0, 0);
      _tmpDummy.scale.set(1, 1, 1);
      _tmpDummy.updateMatrix();
      poleInst.setMatrixAt(i, _tmpDummy.matrix);

      _tmpDummy.position.set(b.x, 3.9, b.z);
      _tmpDummy.updateMatrix();
      finialInst.setMatrixAt(i, _tmpDummy.matrix);

      _tmpDummy.position.set(b.x + 0.42, 2.9, b.z);
      _tmpDummy.rotation.set(0, 0.25, 0);
      _tmpDummy.updateMatrix();
      this.bannerClothMesh.setMatrixAt(i, _tmpDummy.matrix);
      _tmpCol.setHex(b.color);
      this.bannerClothMesh.setColorAt(i, _tmpCol);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    finialInst.instanceMatrix.needsUpdate = true;
    this.bannerClothMesh.instanceMatrix.needsUpdate = true;
    if (this.bannerClothMesh.instanceColor) this.bannerClothMesh.instanceColor.needsUpdate = true;
    this.bannerGroup.add(poleInst, finialInst, this.bannerClothMesh);
    this.surfaceGroup.add(this.bannerGroup);

    // 4. Underground Bioluminescent Crystal Shimmer (soft turquoise/gold sparks in caves)
    const shCount = quality === 'low' ? 16 : 32;
    const shGeo = new THREE.OctahedronGeometry(0.11, 0);
    this.caveShimmerMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.geo.push(shGeo);
    this.disposables.mat.push(this.caveShimmerMat);
    this.caveShimmer = new THREE.InstancedMesh(shGeo, this.caveShimmerMat, shCount);
    this.caveShimmer.frustumCulled = false;
    for (let i = 0; i < shCount; i++) {
      this.shimmerSeeds.push({
        ox: Math.sin(i * 2.3999) * (6 + (i % 5) * 3.8),
        oy: 0.4 + ((i * 1.7) % 3.2),
        oz: Math.cos(i * 2.3999) * (6 + (i % 5) * 3.8),
        phase: i * 0.9,
        scale: 0.55 + (i % 4) * 0.25,
      });
    }
    this.caveGroup.add(this.caveShimmer);
  }

  public update(
    focusX: number,
    focusZ: number,
    elapsed: number,
    isSurface: boolean,
    inDesert: boolean,
    nightMix: number,
    skyTint: THREE.Color,
    showLife: boolean,
    showWeather: boolean,
    mood = 'eldoria'
  ): void {
    this.surfaceGroup.visible = isSurface;
    this.caveGroup.visible = !isSurface;

    if (isSurface) {
      // Mountain horizon smoothly tracks player XZ and adopts biome-authentic atmospheric sky haze
      this.horizonRing.visible = showWeather;
      if (showWeather) {
        this.horizonRing.position.set(focusX, 0, focusZ);
        if (inDesert) {
          this.horizonRockMat.color.setHex(0xc8a16b).lerp(skyTint, 0.45);
          this.horizonSnowMat.color.setHex(0xf3dfba).lerp(skyTint, 0.35);
        } else if (mood === 'sylvaris' || mood === 'darkwood' || mood === 'marsh') {
          this.horizonRockMat.color.setHex(0x2d5e50).lerp(skyTint, 0.42);
          this.horizonSnowMat.color.setHex(0x9ee0c4).lerp(skyTint, 0.32);
        } else if (mood === 'dreadmoor') {
          this.horizonRockMat.color.setHex(0x3a2e52).lerp(skyTint, 0.36);
          this.horizonSnowMat.color.setHex(0x8875a8).lerp(skyTint, 0.34);
        } else if (mood === 'frostpeak') {
          this.horizonRockMat.color.setHex(0x6c8eb0).lerp(skyTint, 0.4);
          this.horizonSnowMat.color.setHex(0xf2f8ff).lerp(skyTint, 0.2);
        } else if (mood === 'aurelion') {
          this.horizonRockMat.color.setHex(0x8b8e7a).lerp(skyTint, 0.42);
          this.horizonSnowMat.color.setHex(0xfff6dd).lerp(skyTint, 0.26);
        } else if (mood === 'caldera') {
          this.horizonRockMat.color.setHex(0x4f2e26).lerp(skyTint, 0.35);
          this.horizonSnowMat.color.setHex(0xb8765c).lerp(skyTint, 0.35);
        } else {
          this.horizonRockMat.color.setHex(0x6b82a4).lerp(skyTint, 0.42);
          this.horizonSnowMat.color.setHex(0xeaf4ff).lerp(skyTint, 0.28);
        }
        const dayVis = 1 - nightMix * 0.42;
        this.horizonRockMat.opacity = (mood === 'dreadmoor' ? 0.44 : 0.36) * dayVis;
        this.horizonSnowMat.opacity = (mood === 'frostpeak' ? 0.52 : 0.42) * dayVis;
      }

      // Soft sun rays fade gently at night and warm up in Aurelion, Sylvaris & Desert
      const rayStrength =
        inDesert || mood === 'aurelion'
          ? 0.088
          : mood === 'sylvaris'
          ? 0.072
          : mood === 'dreadmoor'
          ? 0.025
          : 0.06;
      const rayOp = showWeather ? Math.max(0, (1 - nightMix * 1.15) * rayStrength) : 0;
      this.sunRayGroup.visible = rayOp > 0.006;
      if (this.sunRayGroup.visible) {
        this.sunRayGroup.position.set(focusX, 0, focusZ);
        this.sunRayGroup.rotation.y = elapsed * 0.015;
        this.sunRayMat.color.setHex(
          mood === 'sylvaris' ? 0xd8ffe4 : mood === 'dreadmoor' ? 0xc4b5fd : 0xffefc2
        );
        this.sunRayMat.opacity = rayOp;
      }

      // Gentle breeze sway on town banners when ambientLife enabled
      this.bannerGroup.visible = true;
      if (showLife) {
        let anyBannerUpdated = false;
        for (let i = 0; i < SCENIC_TOWN_BANNERS.length; i++) {
          const b = SCENIC_TOWN_BANNERS[i];
          const dx = b.x - focusX;
          const dz = b.z - focusZ;
          if (dx * dx + dz * dz > 140 * 140) continue;
          const sway = Math.sin(elapsed * 2.1 + i * 0.85) * 0.16;
          _tmpDummy.position.set(b.x + 0.42, 2.9, b.z);
          _tmpDummy.rotation.set(0, 0.22 + sway, sway * 0.35);
          _tmpDummy.scale.set(1, 1, 1);
          _tmpDummy.updateMatrix();
          this.bannerClothMesh.setMatrixAt(i, _tmpDummy.matrix);
          anyBannerUpdated = true;
        }
        if (anyBannerUpdated) {
          this.bannerClothMesh.instanceMatrix.needsUpdate = true;
        }
      }
    } else if (showLife) {
      // Underground bioluminescent crystal shimmer floats softly near camera
      const egyptZone = focusZ < -120;
      this.caveShimmerMat.color.setHex(egyptZone ? 0x2dd4bf : 0x7dd3fc);
      for (let i = 0; i < this.shimmerSeeds.length; i++) {
        const s = this.shimmerSeeds[i];
        _tmpDummy.position.set(
          focusX + s.ox + Math.sin(elapsed * 0.7 + s.phase) * 0.8,
          s.oy + Math.cos(elapsed * 1.1 + s.phase) * 0.38,
          focusZ + s.oz + Math.cos(elapsed * 0.65 + s.phase) * 0.8
        );
        _tmpDummy.rotation.set(elapsed * 0.8 + s.phase, elapsed * 1.2, 0);
        const pulse = 0.65 + Math.sin(elapsed * 2.4 + s.phase) * 0.35;
        _tmpDummy.scale.setScalar(s.scale * pulse);
        _tmpDummy.updateMatrix();
        this.caveShimmer.setMatrixAt(i, _tmpDummy.matrix);
      }
      this.caveShimmer.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.disposables.geo.forEach((g) => g.dispose());
    this.disposables.mat.forEach((m) => m.dispose());
    this.disposables.tex.forEach((t) => t.dispose());
  }
}
