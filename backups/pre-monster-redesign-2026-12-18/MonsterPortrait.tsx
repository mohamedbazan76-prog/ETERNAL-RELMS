import React from 'react';
import { MONSTER_TEMPLATES } from '../shared/gameData';

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export interface MonsterPortraitProps {
  monsterId: string;
  size?: number;
  className?: string;
}

export const MonsterPortrait: React.FC<MonsterPortraitProps> = ({
  monsterId,
  size = 56,
  className = '',
}) => {
  const m = MONSTER_TEMPLATES[monsterId];
  const primary = m ? hex(m.primaryColor) : '#94a3b8';
  const secondary = m ? hex(m.secondaryColor) : '#334155';
  const accent = m ? hex(m.accentColor) : '#fbbf24';
  const isBoss = Boolean(m?.isBoss);
  const id = monsterId.toLowerCase();

  const isScarab = id.includes('scarab');
  const isScorpion = id.includes('scorpion');
  const isSphinx = id.includes('sphinx');
  const isPharaoh = id === 'pharaoh_akhenor';
  const isAnubis = id === 'anubis_guard';
  const isJackalOrWolf = id.includes('jackal') || id.includes('wolf');
  const isMummy = id.includes('mummy');
  const isWraith = id.includes('wraith') || id.includes('lich') || id.includes('ghost') || id.includes('spectral');
  const isPriestess = id.includes('priestess');
  const isSpider = id.includes('spider') || id.includes('broodmother') || id.includes('crab');
  const isDragon = id.includes('dragon') || id.includes('wyrm') || id.includes('drake') || id.includes('hydra');
  const isSlime = id.includes('slime') || id.includes('rotworm') || id.includes('mireworm');
  const isKraken = id.includes('kraken');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={m ? m.name : monsterId}
    >
      <defs>
        <radialGradient id={`bg_${monsterId}`} cx="50%" cy="38%" r="65%">
          <stop offset="0%" stopColor={isBoss ? '#4a2b07' : '#262119'} />
          <stop offset="100%" stopColor="#0f0c08" />
        </radialGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="8"
        fill={`url(#bg_${monsterId})`}
        stroke={isBoss ? '#f59e0b' : 'rgba(245,158,11,0.35)'}
        strokeWidth={isBoss ? '2' : '1.2'}
      />
      {isBoss && (
        <circle cx="32" cy="30" r="21" fill="none" stroke={accent} strokeWidth="1.2" opacity="0.55" strokeDasharray="3 2" />
      )}

      {isScarab ? (
        <g>
          <path d="M18 32 L10 24 M18 38 L9 40 M18 44 L12 50 M46 32 L54 24 M46 38 L55 40 M46 44 L52 50" stroke={secondary} strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="32" cy="36" rx="14" ry="17" fill={primary} stroke={accent} strokeWidth="1.8" />
          <line x1="32" y1="20" x2="32" y2="52" stroke={secondary} strokeWidth="2" />
          <path d="M26 21 L22 12 M38 21 L42 12" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="32,8 28,18 36,18" fill={accent} />
          <circle cx="27" cy="22" r="2" fill={accent} />
          <circle cx="37" cy="22" r="2" fill={accent} />
        </g>
      ) : isScorpion ? (
        <g>
          <path d="M32 48 Q52 44 50 24 Q48 12 36 14" fill="none" stroke={primary} strokeWidth="5" strokeLinecap="round" />
          <polygon points="34,14 27,10 30,19" fill={accent} />
          <ellipse cx="26" cy="38" rx="11" ry="8" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <path d="M18 32 L11 22 L17 19 M22 30 L17 20" fill="none" stroke={secondary} strokeWidth="3" strokeLinecap="round" />
          <path d="M20 44 L11 49 M24 45 L17 53 M30 45 L30 54" stroke={secondary} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="21" cy="35" r="1.8" fill={accent} />
          <circle cx="27" cy="35" r="1.8" fill={accent} />
        </g>
      ) : isPharaoh ? (
        <g>
          <circle cx="32" cy="28" r="18" fill="none" stroke={accent} strokeWidth="2.5" opacity="0.85" />
          <path d="M16 48 L19 20 L45 20 L48 48 Z" fill={secondary} stroke={accent} strokeWidth="1.4" />
          <rect x="22" y="21" width="20" height="22" rx="4" fill={primary} stroke="#78350f" strokeWidth="1" />
          <polygon points="32,10 29,21 35,21" fill={accent} />
          <rect x="25" y="29" width="5" height="2.6" rx="1" fill={accent} />
          <rect x="34" y="29" width="5" height="2.6" rx="1" fill={accent} />
          <path d="M24 44 L32 54 L40 44 Z" fill={accent} />
          <rect x="29" y="40" width="6" height="8" rx="1" fill={secondary} />
        </g>
      ) : isSphinx ? (
        <g>
          <path d="M6 34 L19 20 L19 38 Z M58 34 L45 20 L45 38 Z" fill={accent} opacity="0.85" />
          <path d="M18 48 L21 19 L43 19 L46 48 Z" fill={secondary} />
          <rect x="23" y="22" width="18" height="20" rx="3" fill={primary} />
          <polygon points="32,11 29,20 35,20" fill={accent} />
          <circle cx="28" cy="30" r="2.2" fill={secondary} />
          <circle cx="36" cy="30" r="2.2" fill={secondary} />
          <path d="M20 45 L44 45 L40 53 L24 53 Z" fill={accent} />
        </g>
      ) : isAnubis || isJackalOrWolf ? (
        <g>
          <polygon points="21,28 17,9 29,22" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <polygon points="43,28 47,9 35,22" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <path d="M20 26 L44 26 L41 44 L32 52 L23 44 Z" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <polygon points="32,34 25,44 39,44" fill={secondary} />
          <circle cx="26" cy="31" r="2.6" fill={accent} />
          <circle cx="38" cy="31" r="2.6" fill={accent} />
          {isAnubis && <path d="M18 47 Q32 56 46 47" fill="none" stroke={secondary} strokeWidth="4" />}
        </g>
      ) : isPriestess ? (
        <g>
          <circle cx="32" cy="17" r="7" fill={accent} />
          <path d="M20 14 Q32 28 44 14" fill="none" stroke="#f59e0b" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="32" cy="33" r="11" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="28" cy="32" r="2" fill={accent} />
          <circle cx="36" cy="32" r="2" fill={accent} />
          <path d="M17 55 L23 42 L41 42 L47 55 Z" fill={secondary} />
        </g>
      ) : isMummy ? (
        <g>
          <circle cx="32" cy="31" r="15" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <path d="M18 25 L46 29 M17 33 L46 37 M20 40 L44 42" stroke={secondary} strokeWidth="2" />
          <rect x="24" y="27" width="16" height="6" rx="2" fill="#18120c" />
          <circle cx="28" cy="30" r="2.2" fill={accent} />
          <circle cx="36" cy="30" r="2.2" fill={accent} />
          {id.includes('royal') && <path d="M18 21 L46 21 L42 13 L22 13 Z" fill={secondary} stroke={accent} strokeWidth="1.2" />}
          <path d="M18 55 L21 45 L43 45 L46 55 Z" fill={primary} stroke={secondary} strokeWidth="1.4" />
        </g>
      ) : isWraith ? (
        <g>
          <path d="M14 52 Q18 14 32 10 Q46 14 50 52 L42 46 L36 53 L32 45 L28 53 L22 46 Z" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="32" cy="28" r="8" fill={secondary} />
          <circle cx="29" cy="27" r="2.3" fill={accent} />
          <circle cx="35" cy="27" r="2.3" fill={accent} />
        </g>
      ) : isSpider ? (
        <g>
          <path d="M22 28 L9 18 M20 34 L7 32 M21 40 L9 44 M24 44 L14 54 M42 28 L55 18 M44 34 L57 32 M43 40 L55 44 M40 44 L50 54" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="32" cy="36" rx="13" ry="12" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="28" cy="32" r="2.2" fill={accent} />
          <circle cx="36" cy="32" r="2.2" fill={accent} />
        </g>
      ) : isDragon ? (
        <g>
          <polygon points="18,22 12,8 26,18" fill={secondary} />
          <polygon points="46,22 52,8 38,18" fill={secondary} />
          <path d="M17 30 L32 16 L47 30 L40 50 L32 54 L24 50 Z" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="26" cy="31" r="2.6" fill={accent} />
          <circle cx="38" cy="31" r="2.6" fill={accent} />
          <path d="M26 42 L32 45 L38 42" fill="none" stroke={accent} strokeWidth="2" />
        </g>
      ) : isSlime ? (
        <g>
          <path d="M14 48 Q12 24 32 18 Q52 24 50 48 Q42 54 32 52 Q22 54 14 48 Z" fill={primary} stroke={accent} strokeWidth="1.6" />
          <circle cx="26" cy="36" r="2.8" fill={accent} />
          <circle cx="38" cy="36" r="2.8" fill={accent} />
        </g>
      ) : isKraken ? (
        <g>
          <path d="M16 48 Q10 38 18 32 M24 52 Q20 42 26 36 M40 52 Q44 42 38 36 M48 48 Q54 38 46 32" fill="none" stroke={secondary} strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="32" cy="27" rx="14" ry="15" fill={primary} stroke={accent} strokeWidth="1.5" />
          <circle cx="27" cy="29" r="2.6" fill={accent} />
          <circle cx="37" cy="29" r="2.6" fill={accent} />
        </g>
      ) : (
        <g>
          <circle cx="32" cy="28" r="13" fill={primary} stroke={secondary} strokeWidth="1.6" />
          <path d="M18 22 L46 22 L42 13 L22 13 Z" fill={secondary} />
          <circle cx="27" cy="28" r="2.3" fill={accent} />
          <circle cx="37" cy="28" r="2.3" fill={accent} />
          <path d="M16 55 L20 42 L44 42 L48 55 Z" fill={secondary} stroke={primary} strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
};
