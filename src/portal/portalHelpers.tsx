import React from 'react';
import { ChevronRight, Crosshair, Flame, Leaf, Shield } from 'lucide-react';
import type { MonsterTemplate, VocationId } from '../shared/gameData';
import type { BreadcrumbItem } from '../shared/portalShowcase';

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatShortDate(ts: number | null | undefined): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function hexFromNum(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export const VocationGlyph: React.FC<{ vocation: VocationId; className?: string }> = ({
  vocation,
  className = 'h-4 w-4',
}) => {
  if (vocation === 'knight') return <Shield className={`${className} text-amber-300`} />;
  if (vocation === 'sorcerer') return <Flame className={`${className} text-orange-400`} />;
  if (vocation === 'druid') return <Leaf className={`${className} text-emerald-400`} />;
  return <Crosshair className={`${className} text-yellow-300`} />;
};

export const PageBannerHeader: React.FC<{
  kicker: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  onNavigate?: (path: string) => void;
}> = ({ kicker, title, subtitle, rightSlot, breadcrumbs, onNavigate }) => (
  <div className="relative overflow-hidden border-b border-slate-800/80 bg-[#0a0e15]">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-full bg-[radial-gradient(ellipse_at_top_left,rgba(212,175,106,0.08),transparent_58%)]"
    />
    <div className="relative mx-auto flex max-w-7xl flex-col sm:flex-row sm:items-end justify-between gap-5 px-4 py-9 sm:py-12 sm:px-6 lg:px-8">
      <div className="space-y-2">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 pb-1">
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-600" aria-hidden="true" />}
                {crumb.path && onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(crumb.path!)}
                    className="hover:text-[#f0cd7e] transition-colors"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className="text-[#d4af6a] font-medium">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <p className="text-xs font-medium tracking-wide text-[#d4af6a]">{kicker}</p>
        <h1
          className="font-display text-3xl sm:text-5xl font-bold leading-[1.06] tracking-tight text-[#fff7e6]"
          style={{ textWrap: 'balance' }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="max-w-2xl text-sm sm:text-[15px] leading-relaxed text-[#b7afa0]">
            {subtitle}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  </div>
);

/**
 * Crisp bespoke creature emblem / portrait generated from each MonsterTemplate's actual 3D palette & silhouette.
 */
export const CreaturePortrait: React.FC<{ monster: MonsterTemplate; size?: number }> = ({
  monster,
  size = 64,
}) => {
  const c1 = hexFromNum(monster.primaryColor);
  const c2 = hexFromNum(monster.secondaryColor);
  const c3 = hexFromNum(monster.accentColor);
  const id = monster.id;

  const isSerpentOrWorm = id === 'rotworm';
  const isSpider = id === 'giant_spider';
  const isDragon = id === 'dragon_hatchling' || id === 'elder_wyrm';
  const isUndead = id === 'skeleton_warrior' || id === 'mummy_guardian' || id === 'necropolis_lich';
  const isBeast = id === 'rat' || id === 'forest_wolf';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0 rounded-lg border border-slate-700/80 bg-[#090d14]"
      aria-label={monster.name}
    >
      <defs>
        <radialGradient id={`bg-${id}`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={c3} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#090d14" stopOpacity="1" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="64" height="64" rx="8" fill={`url(#bg-${id})`} />
      {monster.isBoss && (
        <polygon points="22,12 27,6 32,11 37,6 42,12" fill="#f6d365" stroke="#92400e" strokeWidth="1" />
      )}
      {isDragon ? (
        <g>
          <path d="M12,38 L22,22 L16,14 L26,20 L38,20 L48,14 L42,22 L52,38 L42,34 L38,48 L26,48 L22,34 Z" fill={c1} stroke={c2} strokeWidth="2" />
          <polygon points="26,22 32,14 38,22 36,36 28,36" fill={c2} />
          <circle cx="29" cy="24" r="2.2" fill={c3} />
          <circle cx="35" cy="24" r="2.2" fill={c3} />
          <polygon points="29,34 32,41 35,34" fill={c3} />
        </g>
      ) : isSpider ? (
        <g>
          <path d="M26,30 L12,18 M25,33 L10,32 M26,36 L12,46 M38,30 L52,18 M39,33 L54,32 M38,36 L52,46" stroke={c2} strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="32" cy="36" rx="10" ry="12" fill={c1} stroke={c2} strokeWidth="1.5" />
          <circle cx="32" cy="25" r="7" fill={c1} stroke={c2} strokeWidth="1.5" />
          <circle cx="29" cy="23" r="1.8" fill={c3} />
          <circle cx="35" cy="23" r="1.8" fill={c3} />
          <circle cx="27" cy="26" r="1.2" fill={c3} />
          <circle cx="37" cy="26" r="1.2" fill={c3} />
        </g>
      ) : isSerpentOrWorm ? (
        <g>
          <path d="M16,46 C18,32 24,20 32,20 C40,20 46,32 48,46" fill="none" stroke={c1} strokeWidth="13" strokeLinecap="round" />
          <path d="M21,44 C23,32 27,23 32,23 C37,23 41,32 43,44" fill="none" stroke={c2} strokeWidth="5" strokeDasharray="3 4" />
          <circle cx="32" cy="22" r="6" fill={c3} opacity="0.85" />
          <circle cx="29" cy="21" r="1.6" fill="#090c12" />
          <circle cx="35" cy="21" r="1.6" fill="#090c12" />
        </g>
      ) : isUndead ? (
        <g>
          <rect x="23" y="34" width="18" height="16" rx="4" fill={c2} opacity="0.85" />
          <circle cx="32" cy="24" r="10.5" fill={c1} stroke={c2} strokeWidth="1.6" />
          <rect x="27" y="31" width="10" height="5" rx="1.5" fill={c1} />
          <circle cx="28" cy="23" r="2.4" fill="#090c12" />
          <circle cx="36" cy="23" r="2.4" fill="#090c12" />
          <circle cx="28" cy="23" r="1.2" fill={c3} />
          <circle cx="36" cy="23" r="1.2" fill={c3} />
          <line x1="29" y1="33" x2="29" y2="36" stroke="#090c12" strokeWidth="1.2" />
          <line x1="32" y1="33" x2="32" y2="36" stroke="#090c12" strokeWidth="1.2" />
          <line x1="35" y1="33" x2="35" y2="36" stroke="#090c12" strokeWidth="1.2" />
        </g>
      ) : isBeast ? (
        <g>
          <polygon points="20,26 18,13 28,20" fill={c2} stroke={c1} strokeWidth="1.2" />
          <polygon points="44,26 46,13 36,20" fill={c2} stroke={c1} strokeWidth="1.2" />
          <ellipse cx="32" cy="34" rx="13" ry="11" fill={c1} stroke={c2} strokeWidth="1.5" />
          <polygon points="27,36 37,36 32,43" fill={c2} />
          <circle cx="27" cy="30" r="2" fill={c3} />
          <circle cx="37" cy="30" r="2" fill={c3} />
          <circle cx="32" cy="39" r="1.8" fill="#0b0e14" />
        </g>
      ) : (
        <g>
          <path d="M18,50 C18,35 24,30 32,30 C40,30 46,35 46,50 Z" fill={c2} />
          <circle cx="32" cy="24" r="10" fill={c1} stroke={c2} strokeWidth="1.5" />
          <polygon points="23,20 18,14 25,17" fill={c3} />
          <polygon points="41,20 46,14 39,17" fill={c3} />
          <circle cx="28" cy="23" r="2" fill={c3} />
          <circle cx="36" cy="23" r="2" fill={c3} />
          <path d="M27,29 L30,27 L34,27 L37,29" stroke="#e5e7eb" strokeWidth="1.5" fill="none" />
        </g>
      )}
    </svg>
  );
};
