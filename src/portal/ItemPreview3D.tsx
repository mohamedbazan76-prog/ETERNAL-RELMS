import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Lock,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  X,
  ZoomIn,
} from 'lucide-react';
import { ITEMS, type ItemDef } from '../shared/gameData';
import {
  formatItemStatTokens,
  formatVocationsLabel,
  getItemChestSources,
  getItemDropSources,
  getItemObtainability,
  getItemQuestSources,
} from '../shared/portalCatalog';
import {
  buildIsolatedItemPreviewGroup,
  createInGameGroundRingMesh,
  createInGameItemLightingRig,
  createItemContactShadowMesh,
  createItemStudioEnvironment,
  disposeIsolatedGroup,
  getCachedItemPreview,
  requestItemPreview,
} from '../game/itemPreviewBaker';
import {
  animateItemRarityAura,
} from '../game/itemPbrMaterials';
import { applyUnifiedGameRendererToneMapping } from '../game/unifiedItemLighting';
import { createMaterialLibrary } from '../game/materials';
import { ItemIcon } from '../components/ItemIcon';

export interface ItemRarityTheme {
  label: string;
  textClass: string;
  borderClass: string;
  hoverBorderClass: string;
  stageGlow: string;
  ringHex: string;
  cardShadow: string;
  animateIdle: boolean;
}

const RARITY_THEMES: Record<ItemDef['rarity'], ItemRarityTheme> = {
  common: {
    label: 'Common',
    textClass: 'text-slate-300',
    borderClass: 'border-slate-700/80',
    hoverBorderClass: 'hover:border-slate-400/70',
    stageGlow: 'radial-gradient(circle at 50% 50%, rgba(148,163,184,0.06), transparent 66%)',
    ringHex: 'rgba(148,163,184,0.16)',
    cardShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
    animateIdle: false,
  },
  uncommon: {
    label: 'Uncommon',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/40',
    hoverBorderClass: 'hover:border-emerald-400/80',
    stageGlow: 'radial-gradient(circle at 50% 50%, rgba(34,197,94,0.08), transparent 66%)',
    ringHex: 'rgba(34,197,94,0.18)',
    cardShadow: 'inset 0 1px 0 rgba(110,231,183,0.08)',
    animateIdle: false,
  },
  rare: {
    label: 'Rare',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/45',
    hoverBorderClass: 'hover:border-sky-300/85',
    stageGlow: 'radial-gradient(circle at 50% 50%, rgba(56,189,248,0.1), transparent 66%)',
    ringHex: 'rgba(56,189,248,0.22)',
    cardShadow: 'inset 0 1px 0 rgba(125,211,252,0.1)',
    animateIdle: false,
  },
  epic: {
    label: 'Epic',
    textClass: 'text-violet-300',
    borderClass: 'border-violet-400/55',
    hoverBorderClass: 'hover:border-[#f6d365]/80',
    stageGlow: 'radial-gradient(circle at 50% 50%, rgba(192,132,252,0.12), transparent 66%)',
    ringHex: 'rgba(192,132,252,0.24)',
    cardShadow: 'inset 0 1px 0 rgba(216,180,254,0.12)',
    animateIdle: false,
  },
  legendary: {
    label: 'Legendary',
    textClass: 'text-amber-300',
    borderClass: 'border-[#f6d365]/65',
    hoverBorderClass: 'hover:border-[#fde047]',
    stageGlow: 'radial-gradient(circle at 50% 50%, rgba(251,191,36,0.14), transparent 66%)',
    ringHex: 'rgba(251,191,36,0.26)',
    cardShadow: 'inset 0 1px 0 rgba(253,224,71,0.16)',
    animateIdle: false,
  },
};

export function getItemRarityTheme(rarity?: ItemDef['rarity']): ItemRarityTheme {
  return (rarity && RARITY_THEMES[rarity]) || RARITY_THEMES.common;
}

interface ItemPreviewImageProps {
  itemId: string;
  size: number;
  className?: string;
  eager?: boolean;
  showIdleEffect?: boolean;
  alt?: string;
}

/**
 * Lazily renders the item's actual 3D equipment/ground model via offscreen WebGL baker
 * only when scrolled near the viewport, falling back seamlessly to the crisp 2D ItemIcon.
 */
export const ItemPreviewImage: React.FC<ItemPreviewImageProps> = ({
  itemId,
  size,
  className = '',
  eager = false,
  showIdleEffect = false,
  alt,
}) => {
  const item = ITEMS[itemId];
  const theme = getItemRarityTheme(item?.rarity);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(eager);
  const [imgUrl, setImgUrl] = useState<string | null>(() => {
    const cached = getCachedItemPreview(itemId, item?.rarity);
    return typeof cached === 'string' ? cached : null;
  });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  useEffect(() => {
    const cached = getCachedItemPreview(itemId, item?.rarity);
    setImgUrl(typeof cached === 'string' ? cached : null);
    setImgLoaded(false);
    setImgBroken(false);
  }, [itemId, item?.rarity]);

  useEffect(() => {
    if (eager || visible) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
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
      { rootMargin: '220px' }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [eager, visible]);

  useEffect(() => {
    if (!visible) return;
    const cached = getCachedItemPreview(itemId, item?.rarity);
    if (cached !== undefined) {
      setImgUrl(cached);
      return;
    }
    return requestItemPreview(
      itemId,
      (url) => {
        setImgUrl(url);
      },
      item?.rarity
    );
  }, [visible, itemId, item?.rarity]);

  const use3D = Boolean(imgUrl && !imgBroken);
  const animateFloat = showIdleEffect && theme.animateIdle;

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
            theme.animateIdle ? 'er-item-aura' : 'opacity-55'
          }`}
          style={{ background: theme.stageGlow }}
        />
      )}
      {!use3D && (
        <div className={`relative z-10 flex items-center justify-center ${animateFloat ? 'er-item-float' : ''}`}>
          <ItemIcon itemId={itemId} size={Math.round(size * 0.88)} />
        </div>
      )}
      {use3D && (
        <img
          src={imgUrl!}
          alt={alt || item?.name || itemId}
          width={size}
          height={size}
          draggable={false}
          decoding="sync"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgBroken(true)}
          className={`relative z-10 h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] opacity-100 ${
            imgLoaded && animateFloat ? 'er-item-float' : ''
          }`}
          data-item-builder="shared:buildItemModel"
          data-item-cache-key={`${itemId}::${item?.rarity ?? 'common'}`}
        />
      )}
    </div>
  );
};

interface ItemShowcaseCardProps {
  item: ItemDef;
  onInspect: (item: ItemDef) => void;
  compact?: boolean;
  subtitle?: string;
}

/**
 * Larger obsidian-and-brass equipment showcase card with rarity border/glow,
 * crisp 3D preview stage, rarity label, level requirement, and obtainability source.
 */
export const ItemShowcaseCard: React.FC<ItemShowcaseCardProps> = ({
  item,
  onInspect,
  compact = false,
  subtitle,
}) => {
  const theme = getItemRarityTheme(item.rarity);
  const obt = getItemObtainability(item.id);
  const statTokens = formatItemStatTokens(item);
  const classLabel = formatVocationsLabel(item.allowedVocations);
  const previewSize = compact ? 118 : 156;

  return (
    <button
      type="button"
      data-testid={`item-showcase-card-${item.id}`}
      onClick={() => onInspect(item)}
      style={{ boxShadow: theme.cardShadow }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border ${theme.borderClass} ${theme.hoverBorderClass} bg-gradient-to-b from-[#111724] via-[#0c111b] to-[#080b11] text-left transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f6d365]`}
    >
      {/* Large Obsidian Showcase Stage */}
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden border-b border-slate-800/80 ${
          compact ? 'h-36 sm:h-40' : 'h-44 sm:h-48'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(36,49,71,0.58), rgba(8,11,17,0.92) 76%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-36 w-36 rounded-full opacity-40"
          style={{
            background: `radial-gradient(circle, ${theme.ringHex} 0%, transparent 72%)`,
          }}
        />

        <div className="relative z-10 transition-transform duration-200 group-hover:scale-105">
          <ItemPreviewImage
            itemId={item.id}
            size={previewSize}
            showIdleEffect
            alt={`${item.name} 3D model`}
          />
        </div>

        {/* Subtle Inspect Affordance on Hover/Focus */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md border border-[#c5a059]/35 bg-[#080b11]/85 text-[#f6d365] opacity-80 sm:opacity-0 transition-opacity group-hover:opacity-100"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </span>
      </div>

      {/* Metadata & Stats */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className={`font-semibold tracking-wide ${theme.textClass}`}>
              {theme.label}
            </span>
            <span className="font-mono-num text-slate-400">
              {item.minLevel ? `Lv.${item.minLevel}+` : 'All Lv.'}
            </span>
          </div>
          <h3 className="font-display text-base font-bold leading-snug text-[#fff7e6] group-hover:text-[#f6d365] transition-colors">
            {item.name}
          </h3>
          <div className="text-xs text-[#cbbda4]">
            {subtitle ||
              `${item.slot ? `${item.slot[0].toUpperCase()}${item.slot.slice(1)} Slot` : item.category} · ${classLabel}`}
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
          {statTokens.length > 0 && (
            <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono-num text-xs font-semibold text-[#f6d365]">
              {statTokens.slice(0, 4).map((tk) => (
                <span key={tk}>{tk}</span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1 min-w-0 text-[#d5cab6]">
              {obt.canBuyInShop ? (
                <ShoppingBag className="h-3 w-3 shrink-0 text-emerald-300" />
              ) : (
                <Lock className="h-3 w-3 shrink-0 text-[#c5a059]" />
              )}
              <span className="truncate">{obt.mode}</span>
            </span>
            <span className="font-medium text-[#c5a059] shrink-0">Inspect</span>
          </div>
        </div>
      </div>
    </button>
  );
};

interface InteractiveItemViewportProps {
  item: ItemDef;
  autoRotate: boolean;
  zoomFactor: number;
  resetSignal: number;
}

const InteractiveItemViewport: React.FC<InteractiveItemViewportProps> = ({
  item,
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
  }, [resetSignal, item.id]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setWebglFailed(false);

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let libs: ReturnType<typeof createMaterialLibrary> | null = null;
    let pivot: THREE.Group | null = null;
    let shadowMesh: THREE.Mesh | null = null;
    let groundRingMesh: THREE.Mesh | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let ro: ResizeObserver | null = null;

    try {
      const width = Math.max(240, container.clientWidth || 360);
      const height = Math.max(240, container.clientHeight || 340);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      applyUnifiedGameRendererToneMapping(renderer);
      renderer.setClearColor(0x000000, 0);

      const dom = renderer.domElement;
      dom.style.width = '100%';
      dom.style.height = '100%';
      dom.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(dom);

      const scene = new THREE.Scene();
      createInGameItemLightingRig(scene, item.rarity);
      envRT = createItemStudioEnvironment(renderer);
      if (envRT) {
        scene.environment = envRT.texture;
      }
      libs = createMaterialLibrary(renderer, false);
      const built = buildIsolatedItemPreviewGroup(item.id, libs, item.rarity);
      pivot = built.pivot;
      const itemModel = built.model;

      const turntable = new THREE.Group();
      turntable.add(pivot);
      scene.add(turntable);

      shadowMesh = createItemContactShadowMesh(item.rarity);
      const shadowPlane = shadowMesh;
      if (shadowPlane) {
        scene.add(shadowPlane);
      }

      groundRingMesh = createInGameGroundRingMesh(item.rarity);
      scene.add(groundRingMesh);

      // Compute balanced camera distance based on core item span so weapons/armor stay bold & framed
      const coreRadius = built.maxDim * 0.52;
      const fovRad = (built.framing.fov * Math.PI) / 180;
      const baseDist = Math.max(2.45, (coreRadius / Math.sin(fovRad / 2)) * built.framing.padFactor * 1.15);

      const camera = new THREE.PerspectiveCamera(built.framing.fov, width / height, 0.1, 50);
      const baseDir = new THREE.Vector3(
        built.framing.cameraDir[0],
        built.framing.cameraDir[1],
        built.framing.cameraDir[2]
      ).normalize();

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

      let prevTime = performance.now();
      const renderLoop = (now: number) => {
        if (disposed || !renderer) return;
        const dt = Math.min(0.05, (now - prevTime) / 1000);
        prevTime = now;
        const elapsed = now * 0.001;

        if (autoRotateRef.current && !draggingRef.current) {
          yawRef.current += dt * 0.72;
        }
        turntable.rotation.y = yawRef.current;
        turntable.rotation.x = pitchRef.current;
        const bob = Math.sin(elapsed * 1.8) * 0.04;
        turntable.position.y = bob;

        if (shadowPlane) {
          const sScale = 1 - bob * 1.8;
          shadowPlane.scale.set(sScale, sScale, 1);
        }

        animateItemRarityAura(itemModel, elapsed);

        const dist = baseDist / Math.max(0.55, Math.min(2.2, zoomRef.current));
        camera.position.copy(baseDir).multiplyScalar(dist);
        camera.lookAt(0, 0, 0);

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(renderLoop);
      };
      rafId = requestAnimationFrame(renderLoop);
    } catch {
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (pivot) disposeIsolatedGroup(pivot);
      if (shadowMesh) {
        shadowMesh.geometry.dispose();
        (shadowMesh.material as THREE.Material).dispose();
      }
      if (groundRingMesh) {
        groundRingMesh.geometry.dispose();
        (groundRingMesh.material as THREE.Material).dispose();
      }
      envRT?.dispose();
      libs?.dispose();
      renderer?.dispose();
      if (container) container.innerHTML = '';
    };
  }, [item.id, item.rarity]);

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
    pitchRef.current = Math.max(-0.95, Math.min(0.95, pitchRef.current + dy * 0.01));
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  if (webglFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6">
        <ItemIcon itemId={item.id} size={160} />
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
      aria-label={`Interactive 3D view of ${item.name}. Drag to rotate.`}
    />
  );
};

interface ItemInspectModalProps {
  item: ItemDef | null;
  onClose: () => void;
  onNavigate?: (path: string) => void;
}

export const ItemInspectModal: React.FC<ItemInspectModalProps> = ({
  item,
  onClose,
  onNavigate,
}) => {
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [resetTick, setResetTick] = useState(0);

  useEffect(() => {
    if (!item) return;
    setZoom(1.0);
    setAutoRotate(true);
    setResetTick((t) => t + 1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  const details = useMemo(() => {
    if (!item) return null;
    return {
      theme: getItemRarityTheme(item.rarity),
      statTokens: formatItemStatTokens(item),
      obt: getItemObtainability(item.id),
      drops: getItemDropSources(item.id),
      chests: getItemChestSources(item.id),
      quests: getItemQuestSources(item.id),
      classLabel: formatVocationsLabel(item.allowedVocations),
      sellVal: Math.max(0, item.sellValue || Math.round((item.price || 0) * 0.45)),
    };
  }, [item]);

  if (!item || !details) return null;
  const { theme, statTokens, obt, drops, chests, quests, classLabel, sellVal } = details;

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
      aria-label={`Inspect ${item.name}`}
      data-testid="item-inspect-modal"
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
          aria-label="Close item inspection"
          data-testid="item-inspect-close"
          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#080b11]/90 text-slate-200 hover:border-[#c5a059] hover:text-[#f6d365]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Large Interactive 3D Viewport */}
        <div
          onWheel={handleWheel}
          className="relative flex flex-col justify-between lg:col-span-7 min-h-[290px] sm:min-h-[380px] lg:min-h-[440px] border-b lg:border-b-0 lg:border-r border-slate-800/90 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: theme.stageGlow }}
          />
          <div className="relative z-10 flex-1 min-h-[240px] sm:min-h-[320px]">
            <InteractiveItemViewport
              item={item}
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
                data-testid="item-inspect-zoom-in"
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

        {/* Right: Stats, Description & Sources */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5 p-5 sm:p-6">
          <div className="space-y-4">
            <div className="space-y-1 pr-8">
              <div className="text-xs font-medium">
                <span className={theme.textClass}>{theme.label}</span>
                <span className="text-slate-500"> · </span>
                <span className="capitalize text-slate-300">
                  {item.slot ? `${item.slot} slot` : item.category}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold leading-tight text-[#fff7e6]">
                {item.name}
              </h2>
              <p className="text-xs text-[#cbbda4]">
                {classLabel} · {item.minLevel ? `Level ${item.minLevel}+` : 'All Levels'} ·{' '}
                {item.weight} oz
              </p>
            </div>

            <p className="text-sm leading-relaxed text-[#d5cab6]">{item.description}</p>

            {statTokens.length > 0 && (
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#080b11] p-3.5">
                {statTokens.map((tk) => (
                  <div key={tk} className="font-mono-num text-xs font-semibold text-[#f6d365]">
                    {tk}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-slate-800/80 pt-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#e5dcc9]">
                {obt.canBuyInShop ? (
                  <ShoppingBag className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-[#c5a059]" />
                )}
                <span>Source: {obt.mode}</span>
              </div>

              {drops.length > 0 && (
                <div className="text-slate-300 leading-relaxed">
                  <span className="text-slate-400">Monster Drops: </span>
                  {drops
                    .slice(0, 6)
                    .map((d) => `${d.monsterName} (${Math.round(d.chance * 1000) / 10}%)`)
                    .join(', ')}
                </div>
              )}
              {chests.length > 0 && (
                <div className="text-slate-300 leading-relaxed">
                  <span className="text-slate-400">Chests: </span>
                  {chests.map((c) => c.chestName).join(', ')}
                </div>
              )}
              {quests.length > 0 && (
                <div className="text-slate-300 leading-relaxed">
                  <span className="text-slate-400">Quest Rewards: </span>
                  {quests.map((q) => q.questTitle).join(', ')}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
            <div className="font-mono-num text-slate-400">
              {obt.canBuyInShop && item.price
                ? `Shop: ${item.price.toLocaleString()} gp`
                : 'Loot / Relic'}
              {sellVal > 0 ? ` · Sell: ${sellVal.toLocaleString()} gp` : ''}
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate(`/items?q=${encodeURIComponent(item.name)}`);
                }}
                className="font-semibold text-[#f6d365] hover:underline whitespace-nowrap"
              >
                Open in Items DB
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
