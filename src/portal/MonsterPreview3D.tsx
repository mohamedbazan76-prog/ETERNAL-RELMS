import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Skull,
  X,
  ZoomIn,
} from 'lucide-react';
import { ITEMS, type ItemDef, type MonsterTemplate } from '../shared/gameData';
import { getMonsterCombatProfile, getMonsterRegionInfo } from '../shared/portalCatalog';
import { createMaterialLibrary } from '../game/materials';
import { createMonsterModel, disposeActorRig, getGlobalMonsterStyle } from '../game/models';
import {
  createInGameMonsterLightingRig,
  createMonsterStudioEnvironment,
  getCachedMonsterPortrait,
  getMonsterPortraitCacheKey,
  poseMonsterForShowcase,
  requestMonsterPortraitBake,
  resolveMonsterBiomeLighting,
} from '../game/monsterPortraitBaker';
import { disposeMonsterPixelTextureSet } from '../game/monsterTextures';
import { disposeRealisticMonsterMaterialPack } from '../game/realisticMonsterTextures';
import { MonsterPortrait } from '../components/MonsterPortrait';
import { ItemPreviewImage } from './ItemPreview3D';

export interface MonsterTierTheme {
  label: string;
  textClass: string;
  borderClass: string;
  hoverBorderClass: string;
  cardShadow: string;
  animateIdle: boolean;
}

export function getMonsterTierTheme(monster: MonsterTemplate): MonsterTierTheme {
  if (monster.isBoss) {
    return {
      label: 'Realm Boss',
      textClass: 'text-rose-300',
      borderClass: 'border-rose-400/60',
      hoverBorderClass: 'hover:border-[#f6d365]',
      cardShadow:
        'inset 0 1px 0 rgba(251,113,133,0.22), 0 16px 38px -12px rgba(244,63,94,0.34)',
      animateIdle: true,
    };
  }
  if (monster.level >= 40) {
    return {
      label: 'Elite Guardian',
      textClass: 'text-violet-300',
      borderClass: 'border-violet-400/50',
      hoverBorderClass: 'hover:border-[#f6d365]/80',
      cardShadow:
        'inset 0 1px 0 rgba(216,180,254,0.16), 0 12px 30px -12px rgba(168,85,247,0.28)',
      animateIdle: true,
    };
  }
  if (monster.level >= 15) {
    return {
      label: 'Veteran',
      textClass: 'text-amber-300',
      borderClass: 'border-[#c5a059]/45',
      hoverBorderClass: 'hover:border-[#f6d365]/85',
      cardShadow:
        'inset 0 1px 0 rgba(246,211,101,0.14), 0 10px 26px -12px rgba(245,158,11,0.22)',
      animateIdle: false,
    };
  }
  return {
    label: 'Frontier',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700/85',
    hoverBorderClass: 'hover:border-[#c5a059]/75',
    cardShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
    animateIdle: false,
  };
}

interface MonsterPreviewImageProps {
  monster: MonsterTemplate;
  size: number;
  className?: string;
  eager?: boolean;
  showIdleEffect?: boolean;
}

/**
 * Lazily renders the monster's EXACT in-game 3D model via offscreen WebGL baker
 * (createMonsterModel + biome lighting rig) only when scrolled near the viewport.
 * Falls back smoothly to the 2D MonsterPortrait sprite with zero blank flicker.
 */
export const MonsterPreviewImage: React.FC<MonsterPreviewImageProps> = ({
  monster,
  size,
  className = '',
  eager = false,
  showIdleEffect = false,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const style = getGlobalMonsterStyle();
  const cacheKey = getMonsterPortraitCacheKey(monster.id, style);
  const biome = useMemo(
    () => resolveMonsterBiomeLighting(monster.id, monster.zone),
    [monster.id, monster.zone]
  );

  const [visible, setVisible] = useState(eager);
  const [imgUrl, setImgUrl] = useState<string | null>(() => getCachedMonsterPortrait(monster.id));
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    const cached = getCachedMonsterPortrait(monster.id);
    setImgUrl(cached);
    setImgLoaded(false);
    setImgBroken(false);
  }, [monster.id, style]);

  useEffect(() => {
    if (eager || visible) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '240px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [eager, visible]);

  useEffect(() => {
    if (!visible) return;
    const cached = getCachedMonsterPortrait(monster.id);
    if (cached) {
      setImgUrl(cached);
      return;
    }
    return requestMonsterPortraitBake(monster.id, (url) => {
      if (url) setImgUrl(url);
    });
  }, [visible, monster.id, style]);

  const use3D = Boolean(imgUrl && !imgBroken);

  return (
    <div
      ref={hostRef}
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {showIdleEffect && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-0 rounded-full ${
            monster.isBoss ? 'er-item-aura' : 'opacity-65'
          }`}
          style={{
            background: `radial-gradient(circle, ${biome.glowCss} 0%, transparent 72%)`,
          }}
        />
      )}
      {!use3D && (
        <div className="relative z-10 flex items-center justify-center">
          <MonsterPortrait monsterId={monster.id} size={Math.round(size * 0.84)} disableAutoBake />
        </div>
      )}
      {use3D && (
        <img
          src={imgUrl!}
          alt={`${monster.name} 3D model`}
          width={size}
          height={size}
          draggable={false}
          decoding="sync"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgBroken(true)}
          data-monster-builder="shared:createMonsterModel"
          data-monster-cache-key={cacheKey}
          className={`relative z-10 h-full w-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.75)] opacity-100 ${
            imgLoaded && showIdleEffect && monster.isBoss ? 'er-item-float' : ''
          }`}
        />
      )}
    </div>
  );
};

interface MonsterShowcaseCardProps {
  monster: MonsterTemplate;
  onInspect: (monster: MonsterTemplate) => void;
  compact?: boolean;
}

/**
 * Large obsidian-and-brass monster/boss showcase card with biome-tinted glow,
 * shared 3D model render, HP/XP/Level stats, and Inspect modal trigger.
 */
export const MonsterShowcaseCard: React.FC<MonsterShowcaseCardProps> = ({
  monster,
  onInspect,
  compact = false,
}) => {
  const theme = getMonsterTierTheme(monster);
  const region = getMonsterRegionInfo(monster.id, monster.zone);
  const profile = getMonsterCombatProfile(monster);
  const biome = resolveMonsterBiomeLighting(monster.id, monster.zone);
  const previewSize = compact ? 148 : 172;

  return (
    <button
      type="button"
      data-testid={`monster-showcase-card-${monster.id}`}
      onClick={() => onInspect(monster)}
      style={{ boxShadow: theme.cardShadow }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border ${theme.borderClass} ${theme.hoverBorderClass} bg-gradient-to-b from-[#111724] via-[#0c111b] to-[#080b11] text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6d365]`}
    >
      {/* Large Obsidian 3D Stage */}
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden border-b border-slate-800/80 ${
          compact ? 'h-44 sm:h-48' : 'h-48 sm:h-52'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(36,49,71,0.58), rgba(8,11,17,0.94) 76%)',
          }}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-44 w-44 rounded-full opacity-60 ${
            theme.animateIdle ? 'er-item-aura' : ''
          }`}
          style={{
            background: `radial-gradient(circle, ${biome.glowCss} 0%, transparent 72%)`,
          }}
        />

        <div className="relative z-10 transition-transform duration-200 group-hover:scale-105">
          <MonsterPreviewImage monster={monster} size={previewSize} showIdleEffect />
        </div>

        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border border-[#c5a059]/35 bg-[#080b11]/85 text-[#f6d365] opacity-80 sm:opacity-0 transition-opacity group-hover:opacity-100"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </span>
      </div>

      {/* Metadata & Combat Stats */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className={`font-semibold tracking-wide inline-flex items-center gap-1 ${theme.textClass}`}>
              {monster.isBoss && <Skull className="h-3 w-3 shrink-0" />}
              {theme.label}
            </span>
            <span className="font-mono-num text-slate-300">Lv.{monster.level}</span>
          </div>
          <h3 className="font-display text-base font-bold leading-snug text-[#fff7e6] group-hover:text-[#f6d365] transition-colors">
            {monster.name}
          </h3>
          <div className="text-xs text-[#cbbda4] truncate">
            {region.label} · {profile.style} ({profile.rangeMeters}m)
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-xs font-semibold">
            <span className="text-red-300">{monster.maxHp.toLocaleString()} HP</span>
            <span className="text-[#f6d365]">{monster.xpReward.toLocaleString()} XP</span>
            <span className="text-slate-300">
              {monster.attackMin}–{monster.attackMax} dmg
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 min-w-0 text-[#d5cab6]">
              <MapPin className="h-3 w-3 shrink-0 text-[#c5a059]" />
              <span className="truncate">{biome.label} Realm</span>
            </span>
            <span className="font-medium text-[#c5a059] shrink-0">Inspect</span>
          </div>
        </div>
      </div>
    </button>
  );
};

interface InteractiveMonsterViewportProps {
  monster: MonsterTemplate;
  autoRotate: boolean;
  zoomFactor: number;
  resetSignal: number;
}

const InteractiveMonsterViewport: React.FC<InteractiveMonsterViewportProps> = ({
  monster,
  autoRotate,
  zoomFactor,
  resetSignal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const draggingRef = useRef(false);
  const lastPtrRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef(zoomFactor);
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    zoomRef.current = zoomFactor;
  }, [zoomFactor]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    yawRef.current = 0;
    pitchRef.current = 0;
  }, [resetSignal, monster.id]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setWebglFailed(false);

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let libs: ReturnType<typeof createMaterialLibrary> | null = null;
    let rig: ReturnType<typeof createMonsterModel> | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let ro: ResizeObserver | null = null;

    try {
      const width = Math.max(240, container.clientWidth || 380);
      const height = Math.max(240, container.clientHeight || 360);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.24;
      renderer.setClearColor(0x000000, 0);

      const dom = renderer.domElement;
      dom.style.width = '100%';
      dom.style.height = '100%';
      dom.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(dom);

      const scene = new THREE.Scene();
      createInGameMonsterLightingRig(scene, monster.id, monster.zone);
      envRT = createMonsterStudioEnvironment(renderer);
      if (envRT) scene.environment = envRT.texture;

      libs = createMaterialLibrary(renderer, false);
      const style = getGlobalMonsterStyle();
      rig = createMonsterModel(monster.id, libs, `inspect_${monster.id}`, true, 'high', style);
      const { elevFactor } = poseMonsterForShowcase(rig, monster.id);

      const turntable = new THREE.Group();
      turntable.add(rig.group);
      scene.add(turntable);
      turntable.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(rig.body);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      rig.group.position.sub(center);

      const maxDim = Math.max(0.35, size.x, size.y * 1.08, size.z);
      const fov = 34;
      const halfFovRad = THREE.MathUtils.degToRad(fov * 0.5);
      const baseDist = (maxDim * 0.68) / Math.tan(halfFovRad);
      const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 80);

      const updateSize = () => {
        if (!renderer || !container) return;
        const w = Math.max(200, container.clientWidth);
        const h = Math.max(200, container.clientHeight);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(updateSize);
        ro.observe(container);
      }

      let prev = performance.now();
      const loop = (now: number) => {
        if (disposed || !renderer) return;
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;

        if (autoRotateRef.current && !draggingRef.current) {
          yawRef.current += dt * 0.55;
        }
        turntable.rotation.y = yawRef.current;
        turntable.rotation.x = pitchRef.current;

        const dist = baseDist / Math.max(0.65, Math.min(2.1, zoomRef.current));
        camera.position.set(dist * 0.12, dist * elevFactor, dist * 0.94);
        camera.lookAt(0, size.y * 0.02, 0);

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (rig && libs) disposeActorRig(rig, libs);
      envRT?.dispose();
      if (libs) {
        disposeRealisticMonsterMaterialPack(libs);
        disposeMonsterPixelTextureSet(libs);
        libs.dispose();
      }
      renderer?.dispose();
      if (container) container.innerHTML = '';
    };
  }, [monster.id, monster.zone]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    lastPtrRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPtrRef.current.x;
    const dy = e.clientY - lastPtrRef.current.y;
    lastPtrRef.current = { x: e.clientX, y: e.clientY };
    yawRef.current += dx * 0.012;
    pitchRef.current = Math.max(-0.55, Math.min(0.65, pitchRef.current + dy * 0.008));
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6">
        <MonsterPortrait monsterId={monster.id} size={180} disableAutoBake />
        <p className="text-xs text-slate-400">2D preview shown (3D WebGL unavailable)</p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className="h-full w-full cursor-grab active:cursor-grabbing"
      aria-label={`Interactive 3D view of ${monster.name}. Drag to rotate.`}
    />
  );
};

interface MonsterInspectModalProps {
  monster: MonsterTemplate | null;
  onClose: () => void;
  onNavigate?: (path: string) => void;
  onInspectItem?: (item: ItemDef) => void;
}

export const MonsterInspectModal: React.FC<MonsterInspectModalProps> = ({
  monster,
  onClose,
  onNavigate,
  onInspectItem,
}) => {
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [resetTick, setResetTick] = useState(0);

  useEffect(() => {
    if (!monster) return;
    setZoom(1.0);
    setAutoRotate(true);
    setResetTick((t) => t + 1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [monster, onClose]);

  const details = useMemo(() => {
    if (!monster) return null;
    return {
      theme: getMonsterTierTheme(monster),
      region: getMonsterRegionInfo(monster.id, monster.zone),
      profile: getMonsterCombatProfile(monster),
      biome: resolveMonsterBiomeLighting(monster.id, monster.zone),
    };
  }, [monster]);

  if (!monster || !details) return null;
  const { theme, region, profile, biome } = details;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((z) => {
      const next = z + (e.deltaY < 0 ? 0.14 : -0.14);
      return Number(Math.max(0.65, Math.min(2.0, next)).toFixed(2));
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${monster.name}`}
      data-testid="monster-inspect-modal"
      onClick={onClose}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/82 p-3 sm:p-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: theme.cardShadow }}
        className={`relative grid w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border ${theme.borderClass} bg-[#0b1019] lg:grid-cols-12`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close monster inspection"
          data-testid="monster-inspect-close"
          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#080b11]/90 text-slate-200 hover:border-[#c5a059] hover:text-[#f6d365]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Live 3D Monster Viewport */}
        <div
          onWheel={handleWheel}
          className="relative flex flex-col justify-between lg:col-span-7 min-h-[300px] sm:min-h-[400px] lg:min-h-[460px] border-b lg:border-b-0 lg:border-r border-slate-800/90 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 48%, ${biome.glowCss}, rgba(8,11,17,0.96) 74%)`,
            }}
          />
          <div className="relative z-10 flex-1 min-h-[250px] sm:min-h-[340px]">
            <InteractiveMonsterViewport
              monster={monster}
              autoRotate={autoRotate}
              zoomFactor={zoom}
              resetSignal={resetTick}
            />
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#080b11]/85 px-4 py-2.5 text-xs">
            <span className="text-slate-400">Drag to rotate · Scroll or tap to zoom</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Number(Math.max(0.65, z - 0.2).toFixed(2)))}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#101622] text-slate-200 hover:border-[#c5a059]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono-num text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                data-testid="monster-inspect-zoom-in"
                onClick={() => setZoom((z) => Number(Math.min(2.0, z + 0.2).toFixed(2)))}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#101622] text-slate-200 hover:border-[#c5a059]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle auto-rotate"
                onClick={() => setAutoRotate((v) => !v)}
                className={`flex h-8 items-center gap-1 rounded-md border px-2.5 font-medium transition-colors ${
                  autoRotate
                    ? 'border-[#c5a059]/70 bg-[#1c2333] text-[#f6d365]'
                    : 'border-slate-700 bg-[#101622] text-slate-300'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Spin</span>
              </button>
              <button
                type="button"
                aria-label="Reset camera view"
                onClick={() => {
                  setZoom(1.0);
                  setResetTick((t) => t + 1);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#101622] text-slate-300 hover:border-[#c5a059]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Stats & Loot Table */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 p-5 sm:p-6">
          <div className="space-y-4">
            <div className="space-y-1 pr-8">
              <div className="text-xs font-medium">
                <span className={theme.textClass}>{theme.label}</span>
                <span className="text-slate-500"> · </span>
                <span className="text-slate-300">{biome.label} Realm</span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-tight text-[#fff7e6]">
                {monster.name}
              </h2>
              <p className="text-xs text-[#cbbda4]">
                Level {monster.level} · {region.label} · {profile.style} ({profile.rangeMeters}m)
                {monster.inflictsCondition ? ` · Inflicts ${monster.inflictsCondition}` : ''}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#080b11] p-3.5 font-mono-num text-xs">
              <div>
                <div className="text-[10px] text-slate-400">Health</div>
                <div className="font-bold text-red-300">{monster.maxHp.toLocaleString()} HP</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Experience</div>
                <div className="font-bold text-[#f6d365]">{monster.xpReward.toLocaleString()} XP</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Damage</div>
                <div className="font-bold text-slate-200">
                  {monster.attackMin}–{monster.attackMax}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Gold / Respawn</div>
                <div className="font-bold text-emerald-300">
                  {monster.goldMin}–{monster.goldMax} gp · {Math.round(monster.respawnMs / 1000)}s
                </div>
              </div>
            </div>

            {monster.lootTable.length > 0 && (
              <div className="space-y-2 border-t border-slate-800/80 pt-3">
                <div className="text-xs font-semibold text-[#e5dcc9]">Notable Drops</div>
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {monster.lootTable.slice(0, 8).map((drop) => {
                    const def = ITEMS[drop.itemId];
                    if (!def) return null;
                    return (
                      <button
                        key={drop.itemId}
                        type="button"
                        onClick={() => {
                          if (onInspectItem) {
                            onClose();
                            onInspectItem(def);
                          }
                        }}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#080b11] px-2.5 py-1.5 text-left text-xs hover:border-[#c5a059]/60 transition-colors"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <ItemPreviewImage itemId={def.id} size={28} />
                          <span className="truncate font-medium text-[#e6dfd1]">{def.name}</span>
                        </span>
                        <span className="font-mono-num text-[11px] text-[#c5a059] shrink-0">
                          {drop.chance * 100 < 10 && (drop.chance * 100) % 1 !== 0
                            ? `${(drop.chance * 100).toFixed(1)}%`
                            : `${Math.round(drop.chance * 100)}%`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
            <span className="text-slate-400">{profile.dangerTier}</span>
            <div className="flex items-center gap-3">
              {onNavigate && region.locationPath && region.locationPath !== '/world' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(region.locationPath!);
                  }}
                  className="font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
                >
                  Region Guide
                </button>
              )}
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('/creatures');
                  }}
                  className="font-medium text-slate-300 hover:text-[#f6d365] whitespace-nowrap"
                >
                  Bestiary
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
