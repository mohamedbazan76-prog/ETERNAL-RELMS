import React, { useState } from 'react';
import { Compass } from 'lucide-react';
import type { VocationId } from '../shared/gameData';
import type { MediaKind } from './mediaLibrary';

interface ArtworkFrameProps {
  src: string;
  alt: string;
  mediaType?: MediaKind;
  showMediaTag?: boolean;
  aspectClass?: string;
  priority?: boolean;
  scrim?: boolean;
  className?: string;
  imgClassName?: string;
  fallbackTitle?: string;
  children?: React.ReactNode;
}

export const ArtworkFrame: React.FC<ArtworkFrameProps> = ({
  src,
  alt,
  mediaType,
  showMediaTag = false,
  aspectClass = 'aspect-[16/9]',
  priority = false,
  scrim = false,
  className = '',
  imgClassName = '',
  fallbackTitle = 'Eternal Realms',
  children,
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`relative w-full overflow-hidden bg-[#0c111a] ${aspectClass} ${className}`}>
      {!failed ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#192234] via-[#101622] to-[#090c12] p-6 text-center">
          <Compass className="h-8 w-8 text-[#c5a059]" />
          <span className="mt-2 font-display text-sm font-semibold text-[#d5cab6]">
            {fallbackTitle}
          </span>
        </div>
      )}

      {scrim && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090c12]/90 via-[#090c12]/30 to-transparent"
        />
      )}

      {showMediaTag && mediaType && (
        <div
          className="pointer-events-none absolute bottom-2.5 left-3 z-10 text-[11px] font-medium tracking-wide text-[#e8dfcf]/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
        >
          {mediaType === 'screenshot'
            ? 'In-Game Screenshot'
            : mediaType === 'photo'
              ? 'Realm Photography'
              : 'Concept Artwork'}
        </div>
      )}

      {children}
    </div>
  );
};

export const VocationIllustration: React.FC<{
  vocationId: VocationId;
  className?: string;
}> = ({ vocationId, className = 'h-24 w-24' }) => {
  if (vocationId === 'knight') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-label="Knight class crest">
        <defs>
          <radialGradient id="voc-knight-bg" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0a0f18" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect x="4" y="4" width="112" height="112" rx="16" fill="url(#voc-knight-bg)" stroke="#b4893d" strokeOpacity="0.55" strokeWidth="1.5" />
        {/* Steel kite shield */}
        <path d="M36 28 L84 28 L84 62 C84 82 60 96 60 96 C60 96 36 82 36 62 Z" fill="#1e293b" stroke="#e4be6d" strokeWidth="2.5" />
        <path d="M60 32 L60 90 M40 52 L80 52" stroke="#c5a059" strokeWidth="2" />
        {/* Crossed longsword */}
        <path d="M32 88 L88 26" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <path d="M38 74 L48 84" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
        <circle cx="60" cy="52" r="6" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
      </svg>
    );
  }
  if (vocationId === 'sorcerer') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-label="Mage class crest">
        <defs>
          <radialGradient id="voc-mage-bg" cx="50%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#ea580c" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0a0f18" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect x="4" y="4" width="112" height="112" rx="16" fill="url(#voc-mage-bg)" stroke="#fb923c" strokeOpacity="0.55" strokeWidth="1.5" />
        {/* Arcane orb & spire staff */}
        <circle cx="60" cy="48" r="24" fill="none" stroke="#f97316" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M60 22 C74 34 78 52 60 72 C42 52 46 34 60 22 Z" fill="#ea580c" stroke="#fed7aa" strokeWidth="2" />
        <path d="M60 32 C67 41 68 52 60 64 C52 52 53 41 60 32 Z" fill="#fde047" />
        <line x1="60" y1="68" x2="60" y2="100" stroke="#92400e" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="60" cy="70" r="5" fill="#fb923c" stroke="#fff7ed" strokeWidth="1.5" />
      </svg>
    );
  }
  if (vocationId === 'druid') {
    return (
      <svg viewBox="0 0 120 120" className={className} aria-label="Druid class crest">
        <defs>
          <radialGradient id="voc-druid-bg" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0a0f18" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect x="4" y="4" width="112" height="112" rx="16" fill="url(#voc-druid-bg)" stroke="#34d399" strokeOpacity="0.5" strokeWidth="1.5" />
        {/* Verdant grove crystal & ice crescent */}
        <circle cx="60" cy="54" r="26" fill="none" stroke="#34d399" strokeOpacity="0.45" strokeWidth="1.5" />
        <path d="M60 26 C42 36 38 64 60 88 C82 64 78 36 60 26 Z" fill="#065f46" stroke="#6ee7b7" strokeWidth="2" />
        <path d="M60 32 L60 84 M48 52 L60 60 L72 52" stroke="#a7f3d0" strokeWidth="2" strokeLinecap="round" />
        <polygon points="60,40 67,52 60,64 53,52" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
        <path d="M40 94 C50 88 70 88 80 94" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 120" className={className} aria-label="Paladin class crest">
      <defs>
        <radialGradient id="voc-paladin-bg" cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#eab308" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0a0f18" stopOpacity="1" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="112" height="112" rx="16" fill="url(#voc-paladin-bg)" stroke="#facc15" strokeOpacity="0.55" strokeWidth="1.5" />
      {/* Solar longbow & gleaming arrow */}
      <path d="M44 22 C74 34 74 86 44 98" fill="none" stroke="#eab308" strokeWidth="4" strokeLinecap="round" />
      <line x1="44" y1="22" x2="44" y2="98" stroke="#fef08a" strokeWidth="1.5" />
      <line x1="28" y1="60" x2="88" y2="60" stroke="#f8fafc" strokeWidth="3" strokeLinecap="round" />
      <polygon points="94,60 82,53 84,60 82,67" fill="#fde047" />
      <circle cx="62" cy="60" r="8" fill="none" stroke="#fde047" strokeOpacity="0.55" strokeWidth="1.5" />
    </svg>
  );
};

export const DungeonCrossSectionSvg: React.FC = () => (
  <svg
    viewBox="0 0 680 340"
    className="w-full h-auto rounded-xl border border-slate-800 bg-[#080c13]"
    aria-label="Vertical cross-section of The Forgotten Cathedral from Floor 0 down to Floor -5"
  >
    <defs>
      <linearGradient id="cat-shaft" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#1e293b" />
        <stop offset="50%" stopColor="#18122b" />
        <stop offset="100%" stopColor="#270e1c" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="680" height="340" fill="#080c13" />
    <rect x="26" y="18" width="628" height="304" rx="10" fill="url(#cat-shaft)" fillOpacity="0.45" stroke="#334155" strokeOpacity="0.6" />

    {/* Vertical stairwell spine */}
    <line x1="88" y1="42" x2="88" y2="296" stroke="#c5a059" strokeWidth="2.5" strokeDasharray="5 4" />

    {[
      { y: 42, floor: 'Floor 0', name: 'Ruined Courtyard · Brother Lucian (X:451, Z:-21)', meta: 'Safe Surface Gate', seal: '', color: '#94a3b8' },
      { y: 92, floor: 'Floor -1', name: 'Upper Ruins · Nave, Baptistry & Chapel of Ash', meta: 'Lv. 20–40', seal: 'Seal I: Bell of Ash', color: '#38bdf8' },
      { y: 142, floor: 'Floor -2', name: 'Forgotten Halls · Cistern Lake & Scriptorium', meta: 'Lv. 40–60', seal: 'Seal II: Ledger of Sighs', color: '#60a5fa' },
      { y: 192, floor: 'Floor -3', name: 'Corrupted Sanctuary · High Altar & Forbidden Vestry', meta: 'Lv. 60–80', seal: 'Seal III: Chalice of Veils', color: '#a78bfa' },
      { y: 242, floor: 'Floor -4', name: 'Ancient Catacombs · Vampire Vaults & Lake', meta: 'Lv. 80–100', seal: 'Seal IV: Key of Witness', color: '#f472b6' },
      { y: 292, floor: 'Floor -5', name: 'The Sealed Abyss · Abyss Sea & Boss Sanctum', meta: 'Lv. 100+ · Boss Lv.108', seal: 'Arch-Confessor Vespera', color: '#f43f5e' },
    ].map((row) => (
      <g key={row.floor}>
        <circle cx="88" cy={row.y} r="7" fill="#090c12" stroke={row.color} strokeWidth="2.5" />
        <text x="114" y={row.y - 4} fill="#f6d365" fontSize="11.5" fontWeight="700" fontFamily="monospace">
          {row.floor}
        </text>
        <text x="184" y={row.y - 4} fill="#fff7e6" fontSize="12.5" fontWeight="600">
          {row.name}
        </text>
        <text x="184" y={row.y + 12} fill="#94a3b8" fontSize="10.5" fontFamily="monospace">
          {row.meta}
        </text>
        {row.seal && (
          <text x="634" y={row.y + 3} textAnchor="end" fill={row.color} fontSize="11" fontWeight="600">
            {row.seal}
          </text>
        )}
      </g>
    ))}
  </svg>
);

export const SurfaceCampMapPlateSvg: React.FC = () => (
  <svg
    viewBox="0 0 680 340"
    className="w-full h-auto rounded-xl border border-slate-800 bg-[#0d1410]"
    aria-label="Outdoor surface tactical schematic of The Ironfist Giant Camp on Floor 0"
  >
    <rect x="0" y="0" width="680" height="340" fill="#0e1612" />
    {/* Highland ridge outline */}
    <path d="M56 36 L628 24 L652 170 L626 314 L56 300 Z" fill="#17241a" stroke="#36533c" strokeWidth="2" />
    {/* Approach Road */}
    <path d="M14 172 L560 172" stroke="#8c7352" strokeWidth="14" strokeLinecap="round" strokeOpacity="0.65" />
    <path d="M14 172 L560 172" stroke="#d4b483" strokeWidth="2" strokeDasharray="8 6" />
    {/* Camp Zones */}
    <circle cx="90" cy="148" r="10" fill="#38bdf8" stroke="#090c12" strokeWidth="2" />
    <text x="90" y="130" textAnchor="middle" fill="#bae6fd" fontSize="10.5" fontWeight="700">Bram (X:535)</text>

    <rect x="138" y="140" width="54" height="64" rx="8" fill="#233327" stroke="#c5a059" strokeWidth="1.5" />
    <text x="165" y="175" textAnchor="middle" fill="#f6d365" fontSize="10.5" fontWeight="700">Gate</text>

    <rect x="172" y="42" width="142" height="70" rx="8" fill="#1d2b22" stroke="#475569" strokeWidth="1.2" />
    <text x="243" y="75" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">Livestock Pen</text>
    <text x="243" y="92" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">Lv.21–26 · NW</text>

    <rect x="172" y="226" width="150" height="70" rx="8" fill="#232024" stroke="#64748b" strokeWidth="1.2" />
    <text x="247" y="259" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">Ruined Battlefield</text>
    <text x="247" y="276" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">Lv.22–28 · SW</text>

    <rect x="368" y="40" width="142" height="74" rx="8" fill="#2c1d18" stroke="#ea580c" strokeOpacity="0.7" strokeWidth="1.5" />
    <text x="439" y="74" textAnchor="middle" fill="#fed7aa" fontSize="11" fontWeight="700">Giant Forge Yard</text>
    <text x="439" y="91" textAnchor="middle" fill="#fdba74" fontSize="9.5" fontFamily="monospace">Lv.23–30 · NE</text>

    <rect x="526" y="34" width="104" height="44" rx="6" fill="#22201b" stroke="#facc15" strokeOpacity="0.65" strokeDasharray="3 3" />
    <text x="578" y="59" textAnchor="middle" fill="#fef08a" fontSize="10" fontWeight="600">Secret Boulder</text>

    <rect x="368" y="226" width="142" height="70" rx="8" fill="#1e2923" stroke="#64748b" strokeWidth="1.2" />
    <text x="439" y="259" textAnchor="middle" fill="#e2e8f0" fontSize="11" fontWeight="600">Sparring Ground</text>
    <text x="439" y="276" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">Lv.26–33 · SE</text>

    <rect x="328" y="132" width="150" height="80" rx="10" fill="#243127" stroke="#c5a059" strokeWidth="1.6" />
    <text x="403" y="168" textAnchor="middle" fill="#fff7e6" fontSize="12" fontWeight="700">Central Encampment</text>
    <text x="403" y="186" textAnchor="middle" fill="#d5cab6" fontSize="10" fontFamily="monospace">Lv.28–35 · Floor 0</text>

    <rect x="516" y="114" width="118" height="116" rx="12" fill="#32181d" stroke="#f43f5e" strokeWidth="2" />
    <text x="575" y="162" textAnchor="middle" fill="#fecdd3" fontSize="11.5" fontWeight="700">Warlord</text>
    <text x="575" y="177" textAnchor="middle" fill="#fecdd3" fontSize="11.5" fontWeight="700">Stronghold</text>
    <text x="575" y="196" textAnchor="middle" fill="#fda4af" fontSize="10" fontFamily="monospace">Boss Lv.39 · East</text>

    <text x="36" y="28" fill="#86efac" fontSize="11" fontWeight="600" fontFamily="monospace">
      100% OUTDOOR SURFACE (FLOOR 0 · X:532–672, Z:-104–96)
    </text>
  </svg>
);

export const QuestEmblemIllustration: React.FC<{
  filterKey: string;
  className?: string;
}> = ({ filterKey, className = 'h-12 w-12 shrink-0' }) => {
  const palette =
    filterKey === 'forgotten_cathedral'
      ? { bg: '#22142b', stroke: '#c084fc', glyph: 'arch' }
      : filterKey === 'ironfist_camp'
        ? { bg: '#261a14', stroke: '#fb923c', glyph: 'anvil' }
        : filterKey === 'egypt_region'
          ? { bg: '#251e10', stroke: '#facc15', glyph: 'ankh' }
          : { bg: '#131d2c', stroke: '#c5a059', glyph: 'crest' };

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="3" y="3" width="58" height="58" rx="12" fill={palette.bg} stroke={palette.stroke} strokeOpacity="0.65" strokeWidth="1.5" />
      {palette.glyph === 'arch' && (
        <g stroke={palette.stroke} strokeWidth="2.2" fill="none">
          <path d="M18 50 V28 C18 18 46 18 46 28 V50" />
          <line x1="32" y1="22" x2="32" y2="48" />
          <circle cx="32" cy="31" r="4.5" fill={palette.stroke} />
        </g>
      )}
      {palette.glyph === 'anvil' && (
        <g stroke={palette.stroke} strokeWidth="2" fill="none">
          <path d="M14 28 H50 L44 38 H22 Z" fill={palette.stroke} fillOpacity="0.25" />
          <path d="M25 38 L22 48 H42 L39 38" />
          <line x1="20" y1="20" x2="38" y2="16" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {palette.glyph === 'ankh' && (
        <g stroke={palette.stroke} strokeWidth="2.4" fill="none">
          <circle cx="32" cy="23" r="7" />
          <line x1="32" y1="30" x2="32" y2="50" />
          <line x1="21" y1="36" x2="43" y2="36" />
        </g>
      )}
      {palette.glyph === 'crest' && (
        <g stroke={palette.stroke} strokeWidth="2.2" fill="none">
          <path d="M20 18 H44 V34 C44 43 32 50 32 50 C32 50 20 43 20 34 Z" fill={palette.stroke} fillOpacity="0.2" />
          <polygon points="32,24 35,31 41,31 36,35 38,42 32,38 26,42 28,35 23,31 29,31" fill={palette.stroke} />
        </g>
      )}
    </svg>
  );
};
