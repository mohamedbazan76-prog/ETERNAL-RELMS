import React, { useId } from 'react';
import { ITEMS } from '../shared/gameData';

interface ItemIconProps {
  itemId?: string;
  size?: number;
  className?: string;
}

const RARITY_GLOW: Record<string, string> = {
  common: 'rgba(148, 163, 184, 0.16)',
  uncommon: 'rgba(52, 211, 153, 0.24)',
  rare: 'rgba(56, 189, 248, 0.34)',
  epic: 'rgba(192, 132, 252, 0.42)',
  legendary: 'rgba(245, 158, 11, 0.5)',
};

const TIER_BORDER: Record<string, { stroke: string; accent: string; inner: string }> = {
  common: { stroke: 'rgba(148,163,184,0.35)', accent: '#94a3b8', inner: 'rgba(30,41,59,0.55)' },
  uncommon: { stroke: 'rgba(52,211,153,0.52)', accent: '#6ee7b7', inner: 'rgba(6,78,59,0.34)' },
  rare: { stroke: 'rgba(56,189,248,0.68)', accent: '#7dd3fc', inner: 'rgba(12,74,110,0.38)' },
  epic: { stroke: 'rgba(234,179,8,0.78)', accent: '#c084fc', inner: 'rgba(59,7,100,0.42)' },
  legendary: { stroke: 'rgba(253,224,71,0.94)', accent: '#fb923c', inner: 'rgba(120,53,15,0.46)' },
};

export const ItemIcon: React.FC<ItemIconProps> = ({ itemId, size = 32, className = '' }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const item = itemId ? ITEMS[itemId] : undefined;
  const rarity = item?.rarity || 'common';
  const glow = item ? RARITY_GLOW[rarity] || RARITY_GLOW.common : 'transparent';
  const tierStyle = TIER_BORDER[rarity] || TIER_BORDER.common;

  if (!itemId || !item) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <rect x="4" y="4" width="32" height="32" rx="6" fill="rgba(15,23,42,0.45)" stroke="rgba(148,163,184,0.18)" />
      </svg>
    );
  }

  const renderArtwork = () => {
    switch (itemId) {
      // ===================== SWORDS & DAGGERS =====================
      case 'dagger':
        return (
          <g>
            <polygon points="29,9 21,21.5 18,18.5" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="0.7" />
            <line x1="20" y1="19.5" x2="27.5" y2="11" stroke="#475569" strokeWidth="0.9" />
            <path d="M14.5 17.5 L22 25" stroke="#64748b" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="17" y1="22.5" x2="12" y2="27.5" stroke="#5c3a21" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="11.2" cy="28.3" r="1.8" fill="#94a3b8" />
          </g>
        );
      case 'short_sword':
        return (
          <g>
            <polygon points="31,7.5 30,11 19,23 16,20 27.5,8.5" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="0.75" />
            <line x1="19.5" y1="19.5" x2="28" y2="11" stroke="#475569" strokeWidth="1" />
            <path d="M13 18 L22 27 L20 28.5 L11.5 20 Z" fill="#78350f" stroke="#d97706" strokeWidth="0.6" />
            <line x1="15.5" y1="24.5" x2="10.5" y2="29.5" stroke="#5c3a21" strokeWidth="3.1" strokeLinecap="round" />
            <circle cx="9.5" cy="30.5" r="2.1" fill="#ca8a04" />
          </g>
        );
      case 'long_sword':
        return (
          <g>
            <polygon points="33.5,5.5 32.5,8.5 19,23.5 15.5,20 30,6.5" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="0.75" />
            <line x1="18" y1="21.5" x2="30.5" y2="9" stroke="#334155" strokeWidth="1.15" />
            <path d="M12 18 L22 28" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="15.5" y1="24.5" x2="9.5" y2="30.5" stroke="#5c3a21" strokeWidth="3" strokeLinecap="round" />
            <circle cx="8.5" cy="31.5" r="2.2" fill="#cbd5e1" />
          </g>
        );
      case 'spike_sword':
        return (
          <g>
            <path
              d="M32.5 5.5 L33.5 8 L28 14 L29.5 16.5 L24 19 L25.5 21.5 L18 24.5 L15 21.5 L20.5 14 L22.5 14.5 L26 9.5 Z"
              fill={`url(#steel_${uid})`}
              stroke="#e2e8f0"
              strokeWidth="0.75"
            />
            <line x1="18" y1="21" x2="29" y2="10" stroke="#334155" strokeWidth="1" />
            <path d="M11.5 17.5 Q16.5 22 22 28.5" stroke="#b45309" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <line x1="15.5" y1="24.5" x2="9" y2="31" stroke="#451a03" strokeWidth="3" strokeLinecap="round" />
            <circle cx="8.2" cy="31.8" r="2.2" fill="#94a3b8" />
          </g>
        );
      case 'steel_sword':
        return (
          <g>
            <polygon points="34,5 33,8.5 19.5,24 15.5,20 30.5,6" fill={`url(#silver_${uid})`} stroke="#f8fafc" strokeWidth="0.8" />
            <line x1="18.5" y1="21" x2="31.5" y2="8" stroke="#1e293b" strokeWidth="1.25" />
            <path d="M11.5 17.5 Q16.5 22.5 22.5 28.5" stroke="#b45309" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <line x1="15.5" y1="24.5" x2="9" y2="31" stroke="#334155" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="8.2" cy="31.8" r="2.2" fill="#94a3b8" stroke="#334155" strokeWidth="0.6" />
          </g>
        );
      case 'two_handed_sword':
        return (
          <g>
            <polygon points="35.5,4 34,8.5 19.5,24.5 14.5,19.5 31.5,5.5" fill={`url(#steel_${uid})`} stroke="#f1f5f9" strokeWidth="0.8" />
            <line x1="18.5" y1="21" x2="32.5" y2="7" stroke="#334155" strokeWidth="1.4" />
            <path d="M10 15.5 Q16.5 22 24 30" stroke="#64748b" strokeWidth="2.9" strokeLinecap="round" fill="none" />
            <path d="M19 17 L21 15 M23 21 L25 19" stroke="#94a3b8" strokeWidth="1.3" />
            <line x1="15.5" y1="24.5" x2="6.8" y2="33.2" stroke="#451a03" strokeWidth="3.3" strokeLinecap="round" />
            <polygon points="6,31.8 8.2,33.8 6,35.8 4.2,33.8" fill="#cbd5e1" />
          </g>
        );
      case 'knight_sword':
        return (
          <g>
            <polygon points="34.5,5 33,8.5 19,24 15.5,20.5 30.5,6" fill={`url(#silver_${uid})`} stroke="#ffffff" strokeWidth="0.85" />
            <line x1="18.5" y1="21" x2="31.5" y2="8" stroke="#f59e0b" strokeWidth="1.3" />
            <path d="M10.5 17.5 Q16.5 21 22.5 29" stroke="#facc15" strokeWidth="2.9" strokeLinecap="round" fill="none" />
            <polygon points="17.5,20 19.5,22 17.5,24 15.5,22" fill="#facc15" stroke="#78350f" strokeWidth="0.5" />
            <line x1="15.5" y1="24.5" x2="8.8" y2="31.2" stroke="#334155" strokeWidth="3.1" strokeLinecap="round" />
            <polygon points="8,29.8 10.2,32 8,34.2 5.8,32" fill="#facc15" />
          </g>
        );
      case 'bright_sword':
        return (
          <g>
            <polygon points="34.5,4.5 33,8.5 19,24.5 15,20.5 30.5,5.5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1" />
            <line x1="18.5" y1="21" x2="32.5" y2="7" stroke="#facc15" strokeWidth="1.3" />
            <path d="M10.5 16.5 Q16.5 22 23.5 29.5" stroke="#facc15" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <polygon points="17.5,20 19.5,22 17.5,24 15.5,22" fill="#38bdf8" />
            <line x1="15" y1="25" x2="8.5" y2="31.5" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
            <polygon points="7.8,30.2 9.8,32.2 7.8,34.2 5.8,32.2" fill="#fde047" />
          </g>
        );
      case 'dragon_slayer':
        return (
          <g>
            <polygon points="35.5,3.5 34,8.5 19.5,24.5 14.5,19.5 31.5,5" fill="#334155" stroke="#fb923c" strokeWidth="1" />
            <line x1="18.5" y1="21" x2="33" y2="6.5" stroke="#dc2626" strokeWidth="1.5" />
            <path d="M9 15 Q16.5 22 25 31" stroke="#b45309" strokeWidth="3.1" strokeLinecap="round" fill="none" />
            <polygon points="8,13 12,17 9,18" fill="#d97706" />
            <polygon points="27,32 23,28 22,31" fill="#d97706" />
            <polygon points="17.5,20 20,22.5 17.5,25 15,22.5" fill="#ef4444" stroke="#fef08a" strokeWidth="0.5" />
            <line x1="15.5" y1="24.5" x2="6.5" y2="33.5" stroke="#292524" strokeWidth="3.3" strokeLinecap="round" />
            <polygon points="5.8,32 8,34.2 5.8,36.4 3.6,34.2" fill="#b45309" />
          </g>
        );
      case 'legendary_sword':
        return (
          <g>
            <polygon points="36,3.5 34.5,8.5 19.5,25 14,19.5 31.5,5" fill={`url(#silver_${uid})`} stroke="#fef08a" strokeWidth="1" />
            <line x1="18" y1="22" x2="33.5" y2="6.5" stroke="#facc15" strokeWidth="1.5" />
            <path d="M8.5 14.5 Q16.5 22 25.5 31.5" stroke="#f59e0b" strokeWidth="3.1" strokeLinecap="round" fill="none" />
            <polygon points="17.5,19.5 20.5,22.5 17.5,25.5 14.5,22.5" fill="#38bdf8" stroke="#fef08a" strokeWidth="0.6" />
            <line x1="15" y1="25" x2="6" y2="34" stroke="#1e293b" strokeWidth="3.3" strokeLinecap="round" />
            <polygon points="5.5,32.2 7.8,34.5 5.5,36.8 3.2,34.5" fill="#fde047" />
          </g>
        );

      // ===================== AXES =====================
      case 'hand_axe':
        return (
          <g>
            <line x1="10" y1="32" x2="28" y2="10" stroke="#92400e" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M22 10 Q32 8 33 19 Q27 21 22 16 Z" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="0.8" />
            <rect x="21.5" y="11.5" width="4" height="5" rx="1" transform="rotate(-40 23.5 14)" fill="#475569" />
          </g>
        );
      case 'battle_axe':
        return (
          <g>
            <line x1="8.5" y1="32.5" x2="29" y2="9" stroke="#78350f" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M21 8 Q33 6 34 18 Q28 21 22 16 Z" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="0.8" />
            <path d="M20 12 Q11 10 11 20 Q16 21 21 17 Z" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="0.7" />
            <circle cx="22.5" cy="15.5" r="2.4" fill="#ca8a04" />
          </g>
        );
      case 'dwarven_axe':
        return (
          <g>
            <line x1="8" y1="33" x2="29" y2="9" stroke="#713f12" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M21 9 Q34 7 34 21 Q27 24 22 17 Z" fill={`url(#steel_${uid})`} stroke="#f8fafc" strokeWidth="0.8" />
            <rect x="20.5" y="12.5" width="4.5" height="5.5" rx="1" transform="rotate(-40 23 15)" fill="#eab308" />
          </g>
        );
      case 'steel_axe':
        return (
          <g>
            <line x1="8" y1="33" x2="30" y2="8.5" stroke="#5c3a21" strokeWidth="3.3" strokeLinecap="round" />
            <path d="M21.5 7.5 Q35 6 35 19.5 Q28 22 22 16 Z" fill={`url(#silver_${uid})`} stroke="#ffffff" strokeWidth="0.9" />
            <path d="M21 12 L15.5 14.5 L18 18 Z" fill="#94a3b8" />
            <circle cx="22.5" cy="15" r="2.2" fill="#facc15" />
          </g>
        );
      case 'two_handed_axe':
        return (
          <g>
            <line x1="6.5" y1="34.5" x2="31" y2="7.5" stroke="#451a03" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M22 6.5 Q36 5 35.5 21 Q28 24 22 16 Z" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="0.9" />
            <path d="M21 11 Q10 8 9.5 20 Q16 22 21.5 17 Z" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="0.8" />
            <circle cx="23" cy="14.5" r="2.5" fill="#64748b" stroke="#facc15" strokeWidth="0.7" />
          </g>
        );
      case 'fire_axe':
        return (
          <g>
            <line x1="7.5" y1="33.5" x2="30" y2="8.5" stroke="#1e293b" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M21 7 Q35 6 34.5 20 Q28 23 22 16 Z" fill={`url(#fire_${uid})`} stroke="#fed7aa" strokeWidth="0.9" />
            <path d="M20.5 11 Q10 9 10 20 Q16 22 21 17 Z" fill={`url(#fire_${uid})`} stroke="#fdba74" strokeWidth="0.8" />
            <circle cx="22.5" cy="15" r="2.4" fill="#fde047" />
          </g>
        );
      case 'war_axe':
        return (
          <g>
            <line x1="6.5" y1="34.5" x2="32" y2="6.5" stroke="#3f1d0b" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M22 5.5 Q37 4 36 22 Q28 25 22 16 Z" fill="#991b1b" stroke="#facc15" strokeWidth="1" />
            <path d="M21 10 Q8 8 9 21 Q16 23 21.5 16.5 Z" fill="#b91c1c" stroke="#facc15" strokeWidth="0.9" />
            <polygon points="31,4 34,8 29,9" fill="#fde047" />
            <circle cx="23" cy="14.5" r="2.6" fill="#facc15" />
          </g>
        );

      // ===================== CLUBS & HAMMERS =====================
      case 'wooden_club':
        return (
          <g>
            <path d="M9 32 L25 11 Q30 7 32 10 Q34 13 29 17 L11 34 Z" fill="#92400e" stroke="#451a03" strokeWidth="0.9" />
            <line x1="21" y1="15.5" x2="26" y2="20" stroke="#94a3b8" strokeWidth="2.2" />
            <line x1="25" y1="11.5" x2="29.5" y2="15.5" stroke="#94a3b8" strokeWidth="2.2" />
          </g>
        );
      case 'iron_hammer':
        return (
          <g>
            <line x1="8.5" y1="32.5" x2="28.5" y2="10.5" stroke="#78350f" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="19" y="7" width="13" height="8" rx="1.5" transform="rotate(42 25.5 11)" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="0.8" />
          </g>
        );
      case 'morning_star':
        return (
          <g>
            <line x1="8" y1="33" x2="26" y2="14" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
            <circle cx="26.5" cy="13.5" r="5.8" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="0.8" />
            <polygon points="26.5,5 28,8.5 25,8.5" fill="#e2e8f0" />
            <polygon points="35,13.5 31.5,15 31.5,12" fill="#e2e8f0" />
            <polygon points="32,7.5 30.5,11 28.5,9" fill="#e2e8f0" />
            <polygon points="20,7.5 23,10 21,11.5" fill="#e2e8f0" />
            <polygon points="32,19.5 29,17 30.5,15.5" fill="#e2e8f0" />
          </g>
        );
      case 'battle_hammer':
        return (
          <g>
            <line x1="7.5" y1="33.5" x2="30" y2="9" stroke="#5c2d16" strokeWidth="3.3" strokeLinecap="round" />
            <rect x="18.5" y="6.5" width="15" height="9" rx="1.5" transform="rotate(42 26 11)" fill={`url(#silver_${uid})`} stroke="#f8fafc" strokeWidth="0.9" />
            <line x1="23" y1="8.5" x2="29" y2="14" stroke="#facc15" strokeWidth="1.6" />
          </g>
        );
      case 'skull_staff':
        return (
          <g>
            <line x1="8" y1="33" x2="26" y2="13" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="27" cy="12.5" r="5.4" fill="#e2e8f0" stroke="#a855f7" strokeWidth="1" />
            <circle cx="25.2" cy="12" r="1.3" fill="#7c3aed" />
            <circle cx="29" cy="12" r="1.3" fill="#7c3aed" />
            <path d="M22.5 8 Q20 4.5 23.5 5" stroke="#cbd5e1" strokeWidth="1.6" fill="none" />
            <path d="M31.5 8 Q34 4.5 30.5 5" stroke="#cbd5e1" strokeWidth="1.6" fill="none" />
          </g>
        );
      case 'heavy_war_hammer':
        return (
          <g>
            <line x1="6" y1="34.5" x2="31" y2="8" stroke="#3f1d0b" strokeWidth="3.6" strokeLinecap="round" />
            <rect x="17" y="5.5" width="17" height="10.5" rx="2" transform="rotate(42 25.5 11)" fill="#334155" stroke="#facc15" strokeWidth="1.1" />
            <polygon points="29,4.5 32.5,5.5 30,8.5" fill="#facc15" />
            <line x1="22" y1="8" x2="29" y2="14.5" stroke="#f59e0b" strokeWidth="1.8" />
          </g>
        );

      // ===================== RANGED & AMMO =====================
      case 'bow':
        return (
          <g>
            <path d="M13 6 Q27 20 13 34" stroke="#92400e" strokeWidth="3" strokeLinecap="round" fill="none" />
            <rect x="20" y="17.5" width="3.4" height="5" rx="1" fill="#451a03" />
            <line x1="13" y1="6" x2="13" y2="34" stroke="#cbd5e1" strokeWidth="1" />
            <line x1="9" y1="20" x2="30" y2="20" stroke="#fde68a" strokeWidth="1.8" />
            <polygon points="33,20 28,17.5 28,22.5" fill="#94a3b8" />
          </g>
        );
      case 'elvish_bow':
        return (
          <g>
            <path d="M13 5 Q24 12 22 20 Q24 28 13 35" stroke="#a16207" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M15 8 Q23 14 21 20 Q23 26 15 32" stroke="#15803d" strokeWidth="1.4" strokeLinecap="round" fill="none" />
            <line x1="13" y1="5" x2="13" y2="35" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="9" y1="20" x2="31" y2="20" stroke="#d97706" strokeWidth="1.8" />
            <polygon points="34,20 29,17.5 29,22.5" fill="#cbd5e1" />
          </g>
        );
      case 'composite_hornbow':
        return (
          <g>
            <path d="M10.5 6.5 L13.5 5.5 Q25 11.5 20.5 20 Q25 28.5 13.5 34.5 L10.5 33.5" stroke="#e7d9b8" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <rect x="19" y="17" width="3.5" height="6" rx="1" fill="#facc15" />
            <line x1="11.5" y1="6" x2="11.5" y2="34" stroke="#f8fafc" strokeWidth="1" />
            <line x1="8" y1="20" x2="32" y2="20" stroke="#fde047" strokeWidth="1.9" />
            <polygon points="35,20 29,17 29,23" fill="#facc15" />
          </g>
        );
      case 'crossbow':
        return (
          <g>
            <line x1="8" y1="32" x2="31" y2="9" stroke="#78350f" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M16 9 Q26 12 31 24" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <line x1="16" y1="9" x2="17" y2="23" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="17" y1="23" x2="31" y2="24" stroke="#e2e8f0" strokeWidth="1" />
            <polygon points="33.5,6.5 28.5,8.5 31.5,11.5" fill="#cbd5e1" />
          </g>
        );
      case 'arrows':
        return (
          <g>
            {[-4, 0, 4].map((off, idx) => (
              <g key={idx} transform={`translate(${off * 0.7} ${-off * 0.7})`}>
                <line x1="10" y1="30" x2="29" y2="11" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
                <polygon points="31.5,8.5 26.5,10.5 29.5,13.5" fill="#cbd5e1" />
                <path d="M9 28 L12 28 L11 31 L8 31 Z" fill={idx === 1 ? '#facc15' : '#dc2626'} />
              </g>
            ))}
          </g>
        );
      case 'bolts':
        return (
          <g>
            {[-4, 0, 4].map((off, idx) => (
              <g key={idx} transform={`translate(${off * 0.75} ${-off * 0.75})`}>
                <line x1="12" y1="28" x2="28" y2="12" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
                <polygon points="31.5,8.5 25.5,11 29,14.5" fill="#f8fafc" />
                <path d="M10.5 27 L13.5 26.5 L12.5 29.5 L9.5 30 Z" fill="#ca8a04" />
              </g>
            ))}
          </g>
        );

      // ===================== WANDS & RODS =====================
      case 'wand_of_vortex':
        return (
          <g>
            <line x1="9" y1="32" x2="25" y2="16" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
            <circle cx="28.5" cy="11.5" r="5" fill="none" stroke="#eab308" strokeWidth="1.3" />
            <polygon points="28.5,6.5 32.5,11.5 28.5,16.5 24.5,11.5" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="0.8" />
          </g>
        );
      case 'wand_of_inferno':
        return (
          <g>
            <line x1="8.5" y1="32.5" x2="24.5" y2="16.5" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M24 14 L25 6 M30 14 L34 10" stroke="#eab308" strokeWidth="1.4" strokeLinecap="round" />
            <polygon points="28.5,7.5 32,12 28.5,16.5 25,12" fill={`url(#fire_${uid})`} stroke="#fef08a" strokeWidth="0.9" />
          </g>
        );
      case 'snakebite_rod':
        return (
          <g>
            <path d="M9 32 Q18 27 20 20 Q22 14 27 12 Q31 9 27 6" stroke="#5c3a21" strokeWidth="3" strokeLinecap="round" fill="none" />
            <polygon points="28.5,7.5 32,11.5 28.5,15.5 25,11.5" fill="#22c55e" stroke="#bbf7d0" strokeWidth="0.9" />
          </g>
        );
      case 'hailstorm_rod':
        return (
          <g>
            <path d="M8.5 32.5 Q18 25 22 19 Q26 14 28 8" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" fill="none" />
            <polygon points="29,6.5 33,12 29,17.5 25,12" fill="#67e8f9" stroke="#ffffff" strokeWidth="1" />
            <circle cx="29" cy="12" r="1.8" fill="#e0f2fe" />
          </g>
        );

      // ===================== SHIELDS =====================
      case 'wooden_shield':
        return (
          <g>
            <circle cx="20" cy="20" r="12.5" fill="#92400e" stroke="#475569" strokeWidth="2.4" />
            <line x1="12" y1="12" x2="28" y2="28" stroke="#78350f" strokeWidth="1.4" />
            <circle cx="20" cy="20" r="4" fill="#94a3b8" stroke="#334155" strokeWidth="0.9" />
          </g>
        );
      case 'iron_shield':
        return (
          <g>
            <path d="M9.5 8 H30.5 V20 Q30.5 29 20 34 Q9.5 29 9.5 20 Z" fill={`url(#steel_${uid})`} stroke="#475569" strokeWidth="2" />
            <line x1="20" y1="9" x2="20" y2="33" stroke="#334155" strokeWidth="1.6" />
            <circle cx="20" cy="19" r="3.6" fill="#cbd5e1" stroke="#334155" strokeWidth="0.8" />
          </g>
        );
      case 'steel_shield':
        return (
          <g>
            <path d="M9 8 H31 V19 L20 35 L9 19 Z" fill={`url(#silver_${uid})`} stroke="#cbd5e1" strokeWidth="2" />
            <line x1="20" y1="9" x2="20" y2="33.5" stroke="#475569" strokeWidth="1.8" />
            <line x1="10.5" y1="17" x2="29.5" y2="17" stroke="#475569" strokeWidth="1.8" />
            <circle cx="20" cy="17" r="3" fill="#eab308" />
          </g>
        );
      case 'dwarven_shield':
        return (
          <g>
            <polygon points="12,7 28,7 32,15 30,27 20,34 10,27 8,15" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.8" />
            <circle cx="20" cy="19.5" r="4.5" fill="#eab308" stroke="#78350f" strokeWidth="1" />
          </g>
        );
      case 'knight_shield':
        return (
          <g>
            <path d="M9 7.5 H31 V19.5 Q31 29 20 34.5 Q9 29 9 19.5 Z" fill="#991b1b" stroke="#facc15" strokeWidth="2.2" />
            <line x1="20" y1="9" x2="20" y2="33" stroke="#facc15" strokeWidth="2" />
            <line x1="10.5" y1="18" x2="29.5" y2="18" stroke="#facc15" strokeWidth="2" />
            <polygon points="20,14 23,18 20,22 17,18" fill="#fef08a" />
          </g>
        );
      case 'dragon_shield':
        return (
          <g>
            <path d="M9 7 H31 V19 L20 35 L9 19 Z" fill="#7f1d1d" stroke="#f59e0b" strokeWidth="2.2" />
            <polygon points="20,12 24.5,19 20,27 15.5,19" fill={`url(#fire_${uid})`} stroke="#fde047" strokeWidth="0.9" />
          </g>
        );
      case 'mastermind_shield':
        return (
          <g>
            <path d="M8.5 6.5 H31.5 V26 L20 35 L8.5 26 Z" fill="#1e293b" stroke="#facc15" strokeWidth="2.3" />
            <polygon points="20,11.5 25,19 20,26.5 15,19" fill="#38bdf8" stroke="#fef08a" strokeWidth="1" />
          </g>
        );

      // ===================== HELMETS =====================
      case 'leather_helmet':
        return (
          <g>
            <path d="M10 25 Q10 10 20 9 Q30 10 30 25 L27 29 H23 V22 H17 V29 H13 Z" fill="#854d0e" stroke="#451a03" strokeWidth="1.1" />
            <rect x="18.8" y="13" width="2.4" height="9" fill="#475569" />
          </g>
        );
      case 'iron_helmet':
        return (
          <g>
            <path d="M9.5 25 Q9.5 9.5 20 8.5 Q30.5 9.5 30.5 25 L28 30 H24 V21 H16 V30 H12 Z" fill={`url(#steel_${uid})`} stroke="#334155" strokeWidth="1.2" />
            <rect x="18.5" y="12" width="3" height="10" fill="#1e293b" />
          </g>
        );
      case 'steel_helmet':
        return (
          <g>
            <path d="M9.5 25 Q9.5 9 20 8 Q30.5 9 30.5 25 L28.5 31 H23.5 V20 H16.5 V31 H11.5 Z" fill={`url(#silver_${uid})`} stroke="#f8fafc" strokeWidth="1" />
            <path d="M10 17 H30" stroke="#475569" strokeWidth="1.8" />
          </g>
        );
      case 'crown_helmet':
        return (
          <g>
            <path d="M10 26 Q10 11 20 10 Q30 11 30 26 L27 31 H13 Z" fill={`url(#silver_${uid})`} stroke="#facc15" strokeWidth="1.2" />
            <polygon points="11,13 13,6 17,11 20,5 23,11 27,6 29,13" fill="#facc15" stroke="#ca8a04" strokeWidth="0.7" />
            <rect x="14" y="19" width="12" height="2.4" rx="1" fill="#0f172a" />
          </g>
        );
      case 'knight_helmet':
        return (
          <g>
            <path d="M14 9 Q10 4 6 8 Q9 12 14 13 Z" fill="#dc2626" />
            <path d="M10 25 Q10 10 20 9 Q30 10 30 25 L26 31 H14 Z" fill={`url(#silver_${uid})`} stroke="#eab308" strokeWidth="1.2" />
            <path d="M12 18 L20 21 L28 18" stroke="#1e293b" strokeWidth="2.2" fill="none" />
            <line x1="20" y1="10" x2="20" y2="28" stroke="#eab308" strokeWidth="1.3" />
          </g>
        );

      // ===================== ARMORS =====================
      case 'leather_armor':
        return (
          <g>
            <path d="M11 9 L16 8 L20 11 L24 8 L29 9 L32 16 L28 18 V32 H12 V18 L8 16 Z" fill="#854d0e" stroke="#451a03" strokeWidth="1.2" />
            <line x1="12.5" y1="24" x2="27.5" y2="24" stroke="#451a03" strokeWidth="2" />
            <rect x="18.5" y="22.5" width="3" height="3" fill="#eab308" />
          </g>
        );
      case 'studded_armor':
        return (
          <g>
            <path d="M10.5 9 L16 8 L20 11 L24 8 L29.5 9 L32.5 16 L28 18 V32 H12 V18 L7.5 16 Z" fill="#5c3a21" stroke="#292524" strokeWidth="1.2" />
            {[15, 20, 25].map((y) => (
              <React.Fragment key={y}>
                <circle cx="15.5" cy={y} r="1.2" fill="#cbd5e1" />
                <circle cx="24.5" cy={y} r="1.2" fill="#cbd5e1" />
              </React.Fragment>
            ))}
          </g>
        );
      case 'chain_armor':
        return (
          <g>
            <path d="M10.5 9 L16 8 L20 11 L24 8 L29.5 9 L32.5 16 L28 18 V32 H12 V18 L7.5 16 Z" fill="#64748b" stroke="#cbd5e1" strokeWidth="1.1" />
            <line x1="13" y1="15" x2="27" y2="15" stroke="#334155" strokeWidth="1" strokeDasharray="2 1.5" />
            <line x1="13" y1="20" x2="27" y2="20" stroke="#334155" strokeWidth="1" strokeDasharray="2 1.5" />
            <line x1="13" y1="25" x2="27" y2="25" stroke="#334155" strokeWidth="1" strokeDasharray="2 1.5" />
          </g>
        );
      case 'scale_armor':
        return (
          <g>
            <path d="M10.5 9 L16 8 L20 11 L24 8 L29.5 9 L33 16 L28 18 V32 H12 V18 L7 16 Z" fill="#b45309" stroke="#fbbf24" strokeWidth="1.1" />
            <path d="M13 16 Q16.5 19 20 16 Q23.5 19 27 16" stroke="#fde68a" strokeWidth="1.1" fill="none" />
            <path d="M13 22 Q16.5 25 20 22 Q23.5 25 27 22" stroke="#fde68a" strokeWidth="1.1" fill="none" />
          </g>
        );
      case 'plate_armor':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33 16 L28 18 V32 H12 V18 L7 16 Z" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="20" y1="11" x2="20" y2="29" stroke="#334155" strokeWidth="1.6" />
          </g>
        );
      case 'blue_robe':
        return (
          <g>
            <path d="M11 8 L16 7.5 L20 11 L24 7.5 L29 8 L33 17 L28 19 L29 33 H11 L12 19 L7 17 Z" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1.1" />
            <path d="M17.5 10 V32 M22.5 10 V32" stroke="#facc15" strokeWidth="1.3" />
          </g>
        );
      case 'knight_armor':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33.5 16 L28 18 V32 H12 V18 L6.5 16 Z" fill={`url(#silver_${uid})`} stroke="#facc15" strokeWidth="1.2" />
            <line x1="20" y1="11" x2="20" y2="30" stroke="#facc15" strokeWidth="1.8" />
            <line x1="12.5" y1="24" x2="27.5" y2="24" stroke="#facc15" strokeWidth="1.5" />
          </g>
        );
      case 'dragon_armor':
        return (
          <g>
            <polygon points="7,12 11,5 13,10" fill="#f59e0b" />
            <polygon points="33,12 29,5 27,10" fill="#f59e0b" />
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33.5 16 L28 18 V32 H12 V18 L6.5 16 Z" fill="#991b1b" stroke="#fbbf24" strokeWidth="1.2" />
            <line x1="20" y1="11" x2="20" y2="30" stroke="#f59e0b" strokeWidth="1.7" />
          </g>
        );
      case 'dragon_scale_mail':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33.5 16 L28 18 V32 H12 V18 L6.5 16 Z" fill="#065f46" stroke="#facc15" strokeWidth="1.2" />
            <path d="M13 16 Q16.5 20 20 16 Q23.5 20 27 16" stroke="#34d399" strokeWidth="1.3" fill="none" />
            <path d="M13 22 Q16.5 26 20 22 Q23.5 26 27 22" stroke="#34d399" strokeWidth="1.3" fill="none" />
            <line x1="20" y1="11" x2="20" y2="30" stroke="#facc15" strokeWidth="1.4" />
          </g>
        );

      // ===================== LEGS =====================
      case 'leather_legs':
        return (
          <g>
            <path d="M12 8 H28 L30 32 H22.5 L20 19 L17.5 32 H10 Z" fill="#854d0e" stroke="#451a03" strokeWidth="1.2" />
            <line x1="11" y1="20" x2="17.5" y2="20" stroke="#451a03" strokeWidth="1.5" />
            <line x1="22.5" y1="20" x2="29" y2="20" stroke="#451a03" strokeWidth="1.5" />
          </g>
        );
      case 'plate_legs':
        return (
          <g>
            <path d="M12 8 H28 L30.5 32 H22.5 L20 18 L17.5 32 H9.5 Z" fill={`url(#steel_${uid})`} stroke="#cbd5e1" strokeWidth="1.1" />
            <circle cx="14.5" cy="21" r="2.2" fill="#475569" />
            <circle cx="25.5" cy="21" r="2.2" fill="#475569" />
          </g>
        );
      case 'knight_legs':
        return (
          <g>
            <path d="M12 8 H28 L30.5 32 H22.5 L20 18 L17.5 32 H9.5 Z" fill={`url(#silver_${uid})`} stroke="#facc15" strokeWidth="1.2" />
            <circle cx="14.5" cy="21" r="2.2" fill="#facc15" />
            <circle cx="25.5" cy="21" r="2.2" fill="#facc15" />
          </g>
        );

      // ===================== BOOTS =====================
      case 'leather_boots':
        return (
          <g>
            <path d="M12 10 H20 V24 L29 26 V31 H12 Z" fill="#78350f" stroke="#451a03" strokeWidth="1.2" />
            <line x1="12" y1="14" x2="20" y2="14" stroke="#b45309" strokeWidth="2" />
          </g>
        );
      case 'steel_boots':
        return (
          <g>
            <path d="M12 10 H20 V24 L30 26 V31 H12 Z" fill={`url(#silver_${uid})`} stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="12" y1="16" x2="20" y2="16" stroke="#334155" strokeWidth="2" />
            <rect x="24" y="26.5" width="5.5" height="4" rx="1" fill="#475569" />
          </g>
        );
      case 'boots_of_haste':
        return (
          <g>
            <path d="M10 12 L4 8 L7 16 Z" fill="#facc15" />
            <path d="M12 10 H20 V24 L30 26 V31 H12 Z" fill="#b91c1c" stroke="#facc15" strokeWidth="1.2" />
            <line x1="12" y1="13" x2="20" y2="13" stroke="#facc15" strokeWidth="2" />
          </g>
        );

      // ===================== AMULETS & RINGS =====================
      case 'amulet_of_loss':
        return (
          <g>
            <path d="M10 10 Q20 26 30 10" stroke="#facc15" strokeWidth="2.4" fill="none" />
            <circle cx="20" cy="24" r="6.8" fill="#064e3b" stroke="#facc15" strokeWidth="1.6" />
            <polygon points="20,19 23.5,24 20,29 16.5,24" fill="#34d399" stroke="#fef08a" strokeWidth="0.9" />
          </g>
        );
      case 'amulet_of_safeguard':
        return (
          <g>
            <circle cx="20" cy="24" r="10.5" fill="rgba(56,189,248,0.18)" />
            <path d="M9 9 Q20 25 31 9" stroke="#f6d365" strokeWidth="2.5" fill="none" />
            <path d="M11 21 L6.5 18 L10 26 Z" fill="#f6d365" opacity="0.92" />
            <path d="M29 21 L33.5 18 L30 26 Z" fill="#f6d365" opacity="0.92" />
            <circle cx="20" cy="24" r="7.4" fill="#0c2d5e" stroke="#f6d365" strokeWidth="1.8" />
            <polygon points="20,17.5 25,24 20,30.5 15,24" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.0" />
            <circle cx="20" cy="24" r="2.2" fill="#fef08a" />
          </g>
        );
      case 'wolf_tooth_amulet':
        return (
          <g>
            <path d="M11 12 Q20 28 29 12" stroke="#92400e" strokeWidth="2.2" fill="none" />
            <polygon points="18,22 22,22 20,33" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.9" />
          </g>
        );
      case 'platinum_amulet':
        return (
          <g>
            <path d="M10 11 Q20 26 30 11" stroke="#cbd5e1" strokeWidth="2.2" fill="none" />
            <polygon points="20,19 25,25 20,32 15,25" fill="#38bdf8" stroke="#f8fafc" strokeWidth="1.1" />
          </g>
        );
      case 'dragon_amulet':
        return (
          <g>
            <path d="M10 11 Q20 26 30 11" stroke="#facc15" strokeWidth="2.3" fill="none" />
            <polygon points="20,18 26,25 20,33 14,25" fill="#ef4444" stroke="#fef08a" strokeWidth="1.2" />
          </g>
        );
      case 'silver_ring':
        return (
          <g>
            <ellipse cx="20" cy="21" rx="9" ry="7.5" fill="none" stroke={`url(#silver_${uid})`} strokeWidth="4.2" />
          </g>
        );
      case 'power_ring':
        return (
          <g>
            <ellipse cx="20" cy="22" rx="9" ry="7.5" fill="none" stroke="#eab308" strokeWidth="4" />
            <polygon points="20,10 24,14.5 20,18.5 16,14.5" fill="#ef4444" stroke="#fef08a" strokeWidth="0.8" />
          </g>
        );
      case 'ring_of_healing':
        return (
          <g>
            <ellipse cx="20" cy="22" rx="9" ry="7.5" fill="none" stroke="#facc15" strokeWidth="4" />
            <polygon points="20,10 24,14.5 20,18.5 16,14.5" fill="#10b981" stroke="#bbf7d0" strokeWidth="0.8" />
          </g>
        );

      // ===================== CONSUMABLES, RUNES, TOOLS & LOOT =====================
      case 'health_potion':
        return (
          <g>
            <rect x="17" y="7" width="6" height="4" rx="1" fill="#92400e" stroke="#d97706" strokeWidth="0.6" />
            <path d="M16 11 H24 V14 L29 22 V31 Q29 33 26 33 H14 Q11 33 11 31 V22 L16 14 Z" fill="#7f1d1d" stroke="#e2e8f0" strokeWidth="1.2" />
            <path d="M12.5 22.5 Q20 20.5 27.5 22.5 V30.5 Q27.5 31.5 25.5 31.5 H14.5 Q12.5 31.5 12.5 30.5 Z" fill="#ef4444" />
            <ellipse cx="20" cy="22.5" rx="7" ry="1.4" fill="#fca5a5" opacity="0.55" />
            <line x1="14.5" y1="22" x2="14.5" y2="29" stroke="#fecaca" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 'mana_potion':
        return (
          <g>
            <rect x="17" y="7" width="6" height="4" rx="1" fill="#92400e" stroke="#d97706" strokeWidth="0.6" />
            <path d="M16 11 H24 V14 L29 22 V31 Q29 33 26 33 H14 Q11 33 11 31 V22 L16 14 Z" fill="#1e3a8a" stroke="#e2e8f0" strokeWidth="1.2" />
            <path d="M12.5 22.5 Q20 20.5 27.5 22.5 V30.5 Q27.5 31.5 25.5 31.5 H14.5 Q12.5 31.5 12.5 30.5 Z" fill="#3b82f6" />
            <ellipse cx="20" cy="22.5" rx="7" ry="1.4" fill="#93c5fd" opacity="0.55" />
            <line x1="14.5" y1="22" x2="14.5" y2="29" stroke="#bfdbfe" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        );
      case 'fishing_rod':
        return (
          <g>
            <path d="M8 33 Q18 15 30 8" stroke="#92400e" strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <path d="M30 8 Q32 18 28 28" stroke="#cbd5e1" strokeWidth="1" fill="none" />
            <path d="M28 28 Q26 31 29 31" stroke="#94a3b8" strokeWidth="1.3" fill="none" />
          </g>
        );
      case 'fish':
        return (
          <g>
            <path d="M9 20 Q18 11 29 19 Q18 29 9 20 Z" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1" />
            <polygon points="28,20 34,14 34,26" fill="#64748b" />
            <circle cx="14" cy="19" r="1.2" fill="#0f172a" />
          </g>
        );
      case 'cooked_fish':
        return (
          <g>
            <path d="M8 20 Q18 10 30 19 Q18 29 8 20 Z" fill="#b45309" stroke="#f59e0b" strokeWidth="1.1" />
            <polygon points="29,19 35,13 35,26" fill="#92400e" stroke="#d97706" strokeWidth="0.8" />
            {/* Char / grill marks */}
            <line x1="14" y1="15" x2="17" y2="24" stroke="#451a03" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="19" y1="14" x2="22" y2="24" stroke="#451a03" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="24" y1="15" x2="27" y2="23" stroke="#451a03" strokeWidth="1.3" strokeLinecap="round" />
            <circle cx="12" cy="19" r="1.1" fill="#451a03" />
            <path d="M11 12 Q12 9 10 7" stroke="#fef08a" strokeWidth="0.9" fill="none" opacity="0.85" />
            <path d="M16 11 Q17 8 15 6" stroke="#fef08a" strokeWidth="0.9" fill="none" opacity="0.85" />
          </g>
        );
      case 'golden_fish':
        return (
          <g>
            <path d="M9 20 Q18 11 29 19 Q18 29 9 20 Z" fill="#facc15" stroke="#fef08a" strokeWidth="1.1" />
            <polygon points="28,20 34,14 34,26" fill="#d97706" />
            <circle cx="14" cy="19" r="1.2" fill="#451a03" />
          </g>
        );
      case 'leather_backpack':
        return (
          <g>
            <rect x="11" y="10" width="18" height="22" rx="4" fill="#7c4a24" stroke="#451a03" strokeWidth="1.2" />
            <path d="M11 16 H29 V20 Q20 23 11 20 Z" fill="#9a5d2e" stroke="#451a03" strokeWidth="1" />
            <rect x="18" y="19" width="4" height="5" rx="1" fill="#94a3b8" />
            <path d="M16 10 Q20 6 24 10" fill="none" stroke="#5c3317" strokeWidth="2" />
          </g>
        );
      case 'expedition_backpack':
        return (
          <g>
            <rect x="10" y="9" width="20" height="5" rx="2" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
            <rect x="10" y="13" width="20" height="20" rx="4" fill="#5c3a21" stroke="#d97706" strokeWidth="1.2" />
            <path d="M10 18 H30 V22 Q20 25 10 22 Z" fill="#7c4a24" />
            <rect x="18" y="21" width="4" height="5" rx="1" fill="#facc15" />
          </g>
        );
      case 'dragonhide_backpack':
        return (
          <g>
            <rect x="10" y="9" width="20" height="5" rx="2" fill="#7f1d1d" stroke="#facc15" strokeWidth="1" />
            <rect x="10" y="13" width="20" height="20" rx="4" fill="#14532d" stroke="#34d399" strokeWidth="1.2" />
            <path d="M10 18 H30 V22 Q20 25 10 22 Z" fill="#166534" />
            <polygon points="20,20 23,23 20,26 17,23" fill="#facc15" />
          </g>
        );
      case 'rat_meat':
        return (
          <g>
            <ellipse cx="21" cy="20" rx="9.5" ry="6.5" transform="rotate(-22 21 20)" fill="#991b1b" stroke="#fca5a5" strokeWidth="1" />
            <line x1="11" y1="27" x2="15" y2="24" stroke="#f1f5f9" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="10.5" cy="27.5" r="2" fill="#f1f5f9" />
          </g>
        );
      case 'troll_hide':
        return (
          <path d="M10 11 L16 9 L20 12 L24 9 L30 11 L31 24 L25 31 H15 L9 24 Z" fill="#6b5d47" stroke="#b69f78" strokeWidth="1.1" />
        );
      case 'rat_tail':
        return (
          <path d="M10 29 Q14 17 22 21 Q30 24 30 10" stroke="#d98a8a" strokeWidth="3" strokeLinecap="round" fill="none" />
        );
      case 'wolf_pelt':
        return (
          <path d="M10 12 L15 9 L20 12 L25 9 L30 12 L32 24 L26 31 H14 L8 24 Z" fill="#64748b" stroke="#cbd5e1" strokeWidth="1" />
        );
      case 'orc_tooth':
        return (
          <path d="M14 29 Q16 14 27 9 Q24 22 18 30 Z" fill="#fef3c7" stroke="#ca8a04" strokeWidth="1" />
        );
      case 'spider_silk':
        return (
          <g fill="none">
            <ellipse cx="20" cy="20" rx="11" ry="9" stroke="#94a3b8" strokeWidth="2.4" />
            <circle cx="20" cy="20" r="10.5" stroke="#f1f5f9" strokeWidth="1.2" />
            <circle cx="20" cy="20" r="5.5" stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="9" y1="20" x2="31" y2="20" stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="20" y1="9" x2="20" y2="31" stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="12" y1="12" x2="28" y2="28" stroke="#cbd5e1" strokeWidth="0.9" />
            <line x1="28" y1="12" x2="12" y2="28" stroke="#cbd5e1" strokeWidth="0.9" />
          </g>
        );
      case 'ancient_bone':
        return (
          <g>
            <rect x="12" y="9" width="16" height="22" rx="3" fill="#d6d3d1" stroke="#38bdf8" strokeWidth="1.1" />
            <path d="M16 15 H24 M20 15 V26" stroke="#0284c7" strokeWidth="1.8" />
          </g>
        );
      case 'demon_essence':
        return (
          <g>
            <polygon points="20,7 30,17 26,31 14,31 10,17" fill={`url(#fire_${uid})`} stroke="#facc15" strokeWidth="1.2" />
            <circle cx="20" cy="20" r="3.5" fill="#fef08a" />
          </g>
        );
      // Paladin Spears, Javelins, Throwing Weapons, Bows, Crossbows & Ammo
      case 'hunting_spear':
      case 'elven_javelin': {
        const isElven = item.id === 'elven_javelin';
        return (
          <g>
            <line x1="8" y1="32" x2="27" y2="13" stroke={isElven ? '#10b981' : '#92400e'} strokeWidth="2.4" strokeLinecap="round" />
            <polygon points="33,7 28,16 24,12" fill={isElven ? '#6ee7b7' : `url(#steel_${uid})`} stroke={isElven ? '#a7f3d0' : '#475569'} strokeWidth="0.9" />
            {isElven && <path d="M12 28 L10 24 M15 25 L11 23" stroke="#6ee7b7" strokeWidth="1.2" />}
          </g>
        );
      }
      case 'royal_throwing_knives':
        return (
          <g>
            <g transform="rotate(-35 16 20)">
              <polygon points="16,8 19,20 13,20" fill={`url(#silver_${uid})`} stroke="#475569" strokeWidth="0.9" />
              <rect x="14.5" y="20" width="3" height="7" rx="1" fill="#b45309" />
            </g>
            <g transform="rotate(20 25 20)">
              <polygon points="25,8 28,20 22,20" fill={`url(#silver_${uid})`} stroke="#475569" strokeWidth="0.9" />
              <rect x="23.5" y="20" width="3" height="7" rx="1" fill="#b45309" />
            </g>
          </g>
        );
      case 'enchanted_shuriken':
        return (
          <g>
            <polygon points="20,6 23,17 34,20 23,23 20,34 17,23 6,20 17,17" fill={`url(#gold_${uid})`} stroke="#fef08a" strokeWidth="1.1" />
            <circle cx="20" cy="20" r="3" fill="#0f172a" stroke="#fde047" strokeWidth="1.1" />
          </g>
        );
      case 'windforce_longbow':
      case 'sovereign_warbow': {
        const isSov = item.id === 'sovereign_warbow';
        return (
          <g>
            <path
              d="M12 6 Q27 12 22 20 Q27 28 12 34"
              fill="none"
              stroke={isSov ? `url(#gold_${uid})` : '#cbd5e1'}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <polygon points="21,11 27,13 22,15" fill={isSov ? '#facc15' : '#38bdf8'} />
            <polygon points="21,29 27,27 22,25" fill={isSov ? '#facc15' : '#38bdf8'} />
            <line x1="12" y1="6.5" x2="12" y2="33.5" stroke={isSov ? '#e2e8f0' : '#38bdf8'} strokeWidth="1.1" />
            <line x1="9" y1="20" x2="31" y2="20" stroke={isSov ? '#fef08a' : '#bae6fd'} strokeWidth="1.6" />
            <polygon points="33.5,20 28,17.5 28,22.5" fill={isSov ? '#facc15' : '#38bdf8'} />
          </g>
        );
      }
      case 'arbalest_of_dawn':
      case 'starlight_crossbow': {
        const isStar = item.id === 'starlight_crossbow';
        return (
          <g>
            <path d="M9 17 Q20 8 31 17" fill="none" stroke={isStar ? '#67e8f9' : '#facc15'} strokeWidth="2.8" strokeLinecap="round" />
            <line x1="10" y1="17" x2="30" y2="17" stroke="#e2e8f0" strokeWidth="1" />
            <rect x="18" y="10" width="4" height="22" rx="1.5" fill={isStar ? '#1e293b' : '#78350f'} stroke={isStar ? '#a5f3fc' : '#f59e0b'} strokeWidth="1" />
            <circle cx="20" cy="14" r="2.2" fill={isStar ? '#a5f3fc' : '#fef08a'} />
          </g>
        );
      }
      case 'piercing_arrows':
      case 'sunfire_arrows': {
        const isSun = item.id === 'sunfire_arrows';
        return (
          <g>
            {[0, 5].map((off) => (
              <g key={off} transform={`translate(${off - 2}, ${off - 2})`}>
                <line x1="11" y1="29" x2="27" y2="13" stroke={isSun ? '#f59e0b' : '#cbd5e1'} strokeWidth="1.8" />
                <polygon points="30,10 24,12 28,16" fill={isSun ? '#fef08a' : '#60a5fa'} />
                <path d="M10 30 L8 26 M10 30 L14 32" stroke={isSun ? '#ef4444' : '#3b82f6'} strokeWidth="1.4" />
              </g>
            ))}
          </g>
        );
      }
      case 'silver_bolts':
      case 'adamant_bolts': {
        const isAdam = item.id === 'adamant_bolts';
        return (
          <g>
            {[0, 6].map((off) => (
              <g key={off} transform={`translate(${off - 3}, ${off - 3})`}>
                <rect x="12" y="21" width="12" height="2.8" rx="1" transform="rotate(-45 18 22)" fill={isAdam ? '#38bdf8' : '#e2e8f0'} />
                <polygon points="29,11 23,13 27,17" fill={isAdam ? '#0284c7' : '#ffffff'} stroke="#475569" strokeWidth="0.7" />
              </g>
            ))}
          </g>
        );
      }
      // Mage & Druid Wands, Rods & Staves
      case 'ember_wand':
      case 'chronoweaver_wand':
      case 'glacial_wand': {
        const tipCol =
          item.id === 'ember_wand' ? '#fb923c' : item.id === 'glacial_wand' ? '#67e8f9' : '#a78bfa';
        const shaftCol = item.id === 'chronoweaver_wand' ? '#312e81' : item.id === 'glacial_wand' ? '#64748b' : '#451a03';
        return (
          <g>
            <line x1="10" y1="31" x2="26" y2="15" stroke={shaftCol} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="29" cy="11.5" r="4.8" fill="none" stroke="#eab308" strokeWidth="1.2" />
            <polygon points="29,6.5 32.5,11.5 29,16.5 25.5,11.5" fill={tipCol} stroke="#fef9c3" strokeWidth="0.9" />
          </g>
        );
      }
      case 'astral_staff':
      case 'voidfire_archstaff':
      case 'elderbranch_staff':
      case 'verdant_rod':
      case 'frostbloom_staff':
      case 'yggdrasil_staff':
      case 'hellfire_staff': {
        const isNature =
          item.id === 'elderbranch_staff' || item.id === 'verdant_rod' || item.id === 'yggdrasil_staff';
        const isFrost = item.id === 'frostbloom_staff';
        const isFire = item.id === 'voidfire_archstaff' || item.id === 'hellfire_staff';
        const orb = isNature ? '#22c55e' : isFrost ? '#67e8f9' : isFire ? '#f97316' : '#38bdf8';
        const staff = isNature ? '#5c4028' : isFrost ? '#94a3b8' : isFire ? '#1e293b' : '#334155';
        return (
          <g>
            {isNature || isFrost ? (
              <path d="M9 33 Q17 24 22 18 Q28 11 32 7 Q28 4 24 8" stroke={staff} strokeWidth="3.2" strokeLinecap="round" fill="none" />
            ) : (
              <line x1="9" y1="33" x2="26" y2="14" stroke={staff} strokeWidth="3.3" strokeLinecap="round" />
            )}
            <circle cx="29" cy="11" r="5.2" fill="none" stroke={isNature ? '#b45309' : isFrost ? '#e2e8f0' : '#facc15'} strokeWidth="1.4" />
            <polygon points="29,6.5 32.5,11 29,15.5 25.5,11" fill={orb} stroke="#ffffff" strokeWidth="0.7" />
            {isFire && <polygon points="31,4 34,9 29,9" fill="#94a3b8" />}
            {isNature && <path d="M25 8 Q29 4 33 8" fill="none" stroke="#4ade80" strokeWidth="1.4" />}
          </g>
        );
      }
      // Expansion & Coastal Melee Weapons & Shields
      case 'frostfire_blade':
      case 'venomfang_dagger':
      case 'vampire_fangblade':
      case 'corsair_cutlass':
      case 'kraken_greatsword': {
        const bladeFill =
          item.id === 'frostfire_blade'
            ? '#e0f2fe'
            : item.id === 'venomfang_dagger'
            ? '#4ade80'
            : item.id === 'vampire_fangblade'
            ? '#991b1b'
            : item.id === 'kraken_greatsword'
            ? '#334155'
            : `url(#steel_${uid})`;
        const isCurved = item.id === 'corsair_cutlass' || item.id === 'venomfang_dagger';
        return (
          <g>
            {isCurved ? (
              <path d="M13 27 Q22 18 32 7 Q27 19 16 29 Z" fill={bladeFill} stroke="#1e293b" strokeWidth="1" />
            ) : (
              <polygon points="34,5 32,12 17,27 13,23 28,8" fill={bladeFill} stroke="#e2e8f0" strokeWidth="0.8" />
            )}
            <line x1="17" y1="22" x2="29" y2="10" stroke={item.id === 'frostfire_blade' ? '#f97316' : '#0f172a'} strokeWidth="1.2" />
            <path d="M10.5 21 Q15 25 19.5 29.5" stroke={item.id === 'kraken_greatsword' ? '#e7d9b8' : '#facc15'} strokeWidth="2.5" strokeLinecap="round" fill="none" />
            <line x1="8.5" y1="31.5" x2="14" y2="26" stroke="#451a03" strokeWidth="2.7" strokeLinecap="round" />
          </g>
        );
      }
      case 'skullsplitter_axe':
      case 'deathcaller_scythe':
      case 'minotaur_executioner': {
        const edgeCol = item.id === 'deathcaller_scythe' ? '#a855f7' : item.id === 'minotaur_executioner' ? '#d97706' : '#cbd5e1';
        return (
          <g>
            <line x1="10" y1="32" x2="29" y2="11" stroke="#57341a" strokeWidth="3" strokeLinecap="round" />
            <path d="M20 9 Q33 8 33 21 Q25 18 20 15 Z" fill={edgeCol} stroke="#1e293b" strokeWidth="1" />
            {item.id === 'minotaur_executioner' && (
              <path d="M16 14 Q10 8 11 19 Z" fill={edgeCol} stroke="#1e293b" strokeWidth="0.9" />
            )}
          </g>
        );
      }
      case 'aegis_tower_shield':
      case 'shield_of_the_abyss': {
        const isAbyss = item.id === 'shield_of_the_abyss';
        return (
          <g>
            <path
              d="M11 8 H29 V23 Q29 31 20 34 Q11 31 11 23 Z"
              fill={isAbyss ? '#1e1b4b' : '#b45309'}
              stroke={isAbyss ? '#c084fc' : '#fde047'}
              strokeWidth="1.6"
            />
            <polygon points="20,13 24,20 20,27 16,20" fill={isAbyss ? '#a855f7' : '#fef08a'} />
          </g>
        );
      }
      // Helmets, Wizard Hats & Circlets
      case 'scholar_hat':
      case 'moonleaf_hood':
      case 'ranger_hood': {
        const fill = item.id === 'scholar_hat' ? '#1d4ed8' : item.id === 'moonleaf_hood' ? '#047857' : '#166534';
        const rim = item.id === 'scholar_hat' ? '#facc15' : item.id === 'moonleaf_hood' ? '#a7f3d0' : '#84cc16';
        return (
          <g>
            <polygon points="20,7 29,25 11,25" fill={fill} stroke={rim} strokeWidth="1.2" />
            <ellipse cx="20" cy="26" rx="12" ry="3.5" fill={fill} stroke={rim} strokeWidth="1.2" />
          </g>
        );
      }
      case 'arcane_diadem':
      case 'crown_of_embers':
      case 'antler_circlet':
      case 'sovereign_flora_crown':
      case 'glacial_crown': {
        const band =
          item.id === 'crown_of_embers'
            ? '#ef4444'
            : item.id === 'glacial_crown'
            ? '#38bdf8'
            : item.id === 'arcane_diadem'
            ? '#60a5fa'
            : '#22c55e';
        return (
          <g>
            <path d="M9 24 L13 13 L20 19 L27 13 L31 24 Z" fill={`url(#gold_${uid})`} stroke="#78350f" strokeWidth="1" />
            <circle cx="20" cy="18" r="2.6" fill={band} stroke="#ffffff" strokeWidth="0.8" />
          </g>
        );
      }
      case 'marksman_helmet':
      case 'sovereign_helm':
        return (
          <g>
            <path
              d="M11 22 C11 11 29 11 29 22 V30 H23 V24 H17 V30 H11 Z"
              fill={item.id === 'sovereign_helm' ? `url(#gold_${uid})` : `url(#steel_${uid})`}
              stroke="#1e293b"
              strokeWidth="1.1"
            />
            <path d="M16 9 Q20 5 24 9" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      // Robes, Vestments, Hauberks & Plate Armors
      case 'apprentice_robe':
      case 'pyromancer_robe':
      case 'astral_sovereign_mantle':
      case 'mossweave_robe':
      case 'grovekeeper_vestment':
      case 'elderfang_mantle':
      case 'silkspun_robe': {
        const robeCol =
          item.id === 'apprentice_robe' || item.id === 'pyromancer_robe'
            ? '#b91c1c'
            : item.id === 'astral_sovereign_mantle'
            ? '#4338ca'
            : item.id === 'silkspun_robe'
            ? '#334155'
            : '#15803d';
        const trimCol =
          item.id === 'astral_sovereign_mantle' || item.id === 'pyromancer_robe'
            ? '#facc15'
            : item.id === 'silkspun_robe'
            ? '#c084fc'
            : '#86efac';
        return (
          <g>
            <path d="M14 9 L26 9 L31 16 L27 19 L26 32 H14 L13 19 L9 16 Z" fill={robeCol} stroke={trimCol} strokeWidth="1.3" />
            <line x1="20" y1="10" x2="20" y2="31" stroke={trimCol} strokeWidth="1.3" />
          </g>
        );
      }
      case 'ranger_scale_hauberk':
      case 'celestial_hunter_mail':
      case 'sovereign_plate':
      case 'shadow_mail':
      case 'sunfire_cuirass': {
        const plateCol =
          item.id === 'sunfire_cuirass'
            ? `url(#fire_${uid})`
            : item.id === 'sovereign_plate'
            ? `url(#gold_${uid})`
            : item.id === 'shadow_mail'
            ? '#1e293b'
            : item.id === 'celestial_hunter_mail'
            ? '#0284c7'
            : '#15803d';
        const rim = item.id === 'shadow_mail' ? '#a855f7' : '#fde047';
        return (
          <g>
            <path d="M12 9 H28 L31 15 L27 18 V31 H13 V18 L9 15 Z" fill={plateCol} stroke={rim} strokeWidth="1.3" />
            <path d="M16 14 H24 M17 22 H23" stroke={rim} strokeWidth="1.4" />
          </g>
        );
      }
      // Legs & Greaves
      case 'manaweave_legs':
      case 'grove_legs':
      case 'hunter_greaves':
      case 'sovereign_greaves': {
        const legCol =
          item.id === 'manaweave_legs'
            ? '#4338ca'
            : item.id === 'grove_legs'
            ? '#15803d'
            : item.id === 'hunter_greaves'
            ? '#0369a1'
            : `url(#gold_${uid})`;
        return (
          <g>
            <path d="M12 9 H28 L29 31 H22 L20 19 L18 31 H11 Z" fill={legCol} stroke="#cbd5e1" strokeWidth="1.1" />
          </g>
        );
      }
      // Boots
      case 'astral_boots':
      case 'grove_boots':
      case 'swiftwind_boots':
      case 'sovereign_sabatons': {
        const bootCol =
          item.id === 'astral_boots'
            ? '#4f46e5'
            : item.id === 'grove_boots'
            ? '#16a34a'
            : item.id === 'swiftwind_boots'
            ? '#0284c7'
            : `url(#gold_${uid})`;
        return (
          <g>
            <path d="M12 10 H20 V23 L29 25 V30 H12 Z" fill={bootCol} stroke="#e2e8f0" strokeWidth="1.1" />
            {item.id === 'swiftwind_boots' && <path d="M9 14 L13 11 M9 18 L13 15" stroke="#bae6fd" strokeWidth="1.5" />}
          </g>
        );
      }
      // Rings & Amulets
      case 'spellfire_ring':
      case 'lifebloom_ring':
      case 'eagle_eye_ring':
      case 'ring_of_the_inferno':
      case 'brood_venom_ring': {
        const gemCol =
          item.id === 'spellfire_ring' || item.id === 'ring_of_the_inferno'
            ? '#ef4444'
            : item.id === 'eagle_eye_ring'
            ? '#38bdf8'
            : '#22c55e';
        return (
          <g>
            <circle cx="20" cy="22" r="8.5" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="3.2" />
            <polygon points="20,9 24,14 20,18 16,14" fill={gemCol} stroke="#fef9c3" strokeWidth="0.9" />
          </g>
        );
      }
      case 'manaheart_amulet':
      case 'spiritjade_amulet':
      case 'quiverfang_amulet':
      case 'frost_gem_amulet': {
        const stone =
          item.id === 'manaheart_amulet'
            ? '#3b82f6'
            : item.id === 'spiritjade_amulet'
            ? '#10b981'
            : item.id === 'frost_gem_amulet'
            ? '#67e8f9'
            : '#f59e0b';
        return (
          <g>
            <path d="M12 10 Q20 19 28 10" fill="none" stroke="#eab308" strokeWidth="1.6" />
            <polygon points="20,15 26,22 20,31 14,22" fill={stone} stroke="#fef08a" strokeWidth="1.2" />
          </g>
        );
      }
      // Greater Potions
      case 'greater_health_potion':
      case 'greater_mana_potion': {
        const isHp = item.id === 'greater_health_potion';
        return (
          <g>
            <rect x="17" y="6.5" width="6" height="4" rx="1" fill={`url(#gold_${uid})`} />
            <path d="M16 10.5 H24 L29.5 22 C29.5 29.5 25.5 32.5 20 32.5 C14.5 32.5 10.5 29.5 10.5 22 Z" fill={isHp ? '#991b1b' : '#1e3a8a'} stroke="#fef08a" strokeWidth="1.4" />
            <path d="M12.2 21.5 C15 19.8 25 19.8 27.8 21.5 C28 28 24.5 31 20 31 C15.5 31 12 28 12.2 21.5 Z" fill={isHp ? '#ef4444' : '#3b82f6'} />
            <rect x="15" y="11" width="10" height="2.4" rx="1" fill={`url(#gold_${uid})`} />
            <path d="M14.5 21 Q20 18.8 25.5 21" fill="none" stroke="#ffffff" strokeWidth="1.3" opacity="0.8" />
            <line x1="14.2" y1="22" x2="15.2" y2="28.5" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          </g>
        );
      }
      // Coastal, Cave & Biome Monster Loot
      case 'pearl_shard':
        return (
          <g>
            <circle cx="20" cy="20" r="8.5" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.3" />
            <circle cx="17" cy="17" r="2.5" fill="#ffffff" />
          </g>
        );
      case 'corsair_insignia':
        return (
          <g>
            <circle cx="20" cy="20" r="9.5" fill={`url(#gold_${uid})`} stroke="#78350f" strokeWidth="1.2" />
            <circle cx="20" cy="18" r="3.5" fill="#1e293b" />
            <path d="M15 25 L25 25 M20 21 V27" stroke="#1e293b" strokeWidth="1.6" />
          </g>
        );
      case 'minotaur_horn':
        return (
          <g>
            <path d="M11 29 Q14 14 29 9 Q26 22 17 29 Z" fill="#b45309" stroke="#fde68a" strokeWidth="1.2" />
            <line x1="16" y1="22" x2="21" y2="25" stroke="#fef08a" strokeWidth="1.4" />
          </g>
        );
      case 'vampire_dust':
        return (
          <g>
            <path d="M10 29 Q20 15 30 29 Z" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.1" />
            <circle cx="18" cy="17" r="1.5" fill="#f87171" />
            <circle cx="23" cy="14" r="1.3" fill="#fca5a5" />
          </g>
        );
      case 'kraken_tentacle':
        return (
          <g>
            <path d="M12 31 Q13 18 24 10 Q29 14 21 22 Q18 27 25 30" fill="none" stroke="#14b8a6" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="18" cy="22" r="1.5" fill="#a7f3d0" />
            <circle cx="22" cy="16" r="1.3" fill="#a7f3d0" />
          </g>
        );
      case 'slime_essence':
      case 'venom_sac':
        return (
          <g>
            <path d="M20 9 C27 17 29 28 20 30 C11 28 13 17 20 9 Z" fill="#22c55e" stroke="#bbf7d0" strokeWidth="1.2" />
            <circle cx="17" cy="22" r="2" fill="#dcfce7" opacity="0.8" />
          </g>
        );
      case 'marsh_reed':
        return (
          <g>
            <path d="M20 31 V12 M20 24 L13 16 M20 20 L27 13" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="20" cy="11" r="3" fill="#c084fc" />
          </g>
        );
      case 'hydra_scale':
        return (
          <g>
            <path d="M10 15 L17 9 L24 14 L22 27 L16 31 L10 27 Z" fill="#0f766e" stroke="#2dd4bf" strokeWidth="1.1" />
            <path d="M15 13 L23 8 L30 13 L28 28 L22 32 L16 28 Z" fill="#0d9488" stroke="#5eead4" strokeWidth="1.2" />
            <line x1="23" y1="10" x2="22" y2="30" stroke="#99f6e4" strokeWidth="1.2" opacity="0.75" />
          </g>
        );
      case 'frost_wolf_pelt':
        return (
          <path d="M11 12 L20 15 L29 12 L27 29 L20 26 L13 29 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.2" />
        );
      case 'glacial_ice_shard':
        return (
          <polygon points="20,6 28,18 22,33 13,20" fill="#67e8f9" stroke="#ecfeff" strokeWidth="1.2" />
        );
      case 'ghoul_claw':
        return (
          <path d="M13 29 Q17 15 28 9 Q24 22 18 30 Z" fill="#a8a29e" stroke="#44403c" strokeWidth="1.2" />
        );
      case 'spectral_shroud':
        return (
          <g>
            <path d="M11 10 Q20 14 29 10 L27 31 L20 26 L13 31 Z" fill="#5b21b6" stroke="#ddd6fe" strokeWidth="1.2" />
            <path d="M15 13 Q20 16 25 13 L23 26 L20 23 L17 26 Z" fill="#8b5cf6" opacity="0.75" />
          </g>
        );
      case 'magma_core':
        return (
          <g>
            <circle cx="20" cy="20" r="9.5" fill={`url(#fire_${uid})`} stroke="#fef08a" strokeWidth="1.3" />
            <path d="M15 17 L21 20 L18 25" fill="none" stroke="#fef9c3" strokeWidth="1.5" />
          </g>
        );
      // Aetherport & Darkwood Forest Lv 50+ Items
      case 'aethersteel_greatsword':
        return (
          <g>
            <path d="M34 5 L32 10 L33 13 L27 16 L28 19 L22 22 L17 28 L13 24 L19 18 L22 15 L25 10 Z" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1" />
            <line x1="17" y1="23" x2="29" y2="11" stroke="#0284c7" strokeWidth="1.4" />
            <path d="M8.5 20 Q14 25 20 31.5" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="2.9" strokeLinecap="round" />
            <circle cx="14.5" cy="25.5" r="2.2" fill="#38bdf8" stroke="#fef08a" strokeWidth="0.9" />
            <line x1="7" y1="33" x2="13" y2="27" stroke="#1e293b" strokeWidth="2.9" strokeLinecap="round" />
          </g>
        );
      case 'aethersteel_greataxe':
        return (
          <g>
            <path d="M12 5 L20 8 L33 21 L31 25 L21 21 L18 29 L14 27 L17 19 L10 13 Z" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1" />
            <path d="M25 6 Q33 14 25 22 Z" fill="#0284c7" opacity="0.8" />
            <path d="M7 36 Q13 30 20 23" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="3" strokeLinecap="round" />
            <line x1="5" y1="38" x2="11" y2="32" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'aethersteel_warmaul':
        return (
          <g>
            <rect x="23" y="6" width="11" height="15" rx="3" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.1" />
            <rect x="25" y="8" width="7" height="11" rx="1.5" fill="#0284c7" />
            <path d="M9 35 Q15 29 23 21" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="28.5" cy="13.5" r="2" fill="#fef08a" />
            <line x1="6" y1="38" x2="12" y2="32" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'shadowfang_bow':
        return (
          <g>
            <path d="M11.5 5.5 Q27 12 21 20 Q27 28 11.5 34.5" fill="none" stroke="#312e81" strokeWidth="3.3" strokeLinecap="round" />
            <polygon points="21,10.5 28,12.5 22,14.5" fill="#94a3b8" />
            <polygon points="21,29.5 28,27.5 22,25.5" fill="#94a3b8" />
            <line x1="12" y1="6.5" x2="12" y2="33.5" stroke="#c084fc" strokeWidth="1.15" />
            <line x1="8.5" y1="20" x2="31" y2="20" stroke="#e9d5ff" strokeWidth="1.5" />
            <polygon points="34,20 27,17 27,23" fill="#a855f7" stroke="#f5d0fe" strokeWidth="0.8" />
          </g>
        );
      case 'voidcrest_staff':
        return (
          <g>
            <line x1="9" y1="33" x2="25.5" y2="14.5" stroke="#1e1b4b" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M22.5 13 Q24 5 30 6 M27 16 Q35 14 34 8" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="2" strokeLinecap="round" />
            <circle cx="29" cy="11" r="4.8" fill="none" stroke="#c084fc" strokeWidth="1.2" />
            <polygon points="29,7 32,11 29,15 26,11" fill="#a855f7" stroke="#f5d0fe" strokeWidth="0.8" />
          </g>
        );
      case 'aetherforged_plate':
        return (
          <g>
            <path d="M12 9 H28 L32 15 L27 19 V31 H13 V19 L8 15 Z" fill="#1e3a5f" stroke={`url(#gold_${uid})`} strokeWidth="1.5" />
            <path d="M15 14 L20 19 L25 14" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
            <circle cx="20" cy="23" r="2.6" fill="#38bdf8" stroke="#fef08a" strokeWidth="0.9" />
          </g>
        );
      case 'darkwood_warden_mantle':
        return (
          <g>
            <path d="M13 9 L27 9 L31 16 L27 20 L26 32 H14 L13 20 L9 16 Z" fill="#14532d" stroke="#a855f7" strokeWidth="1.3" />
            <path d="M14 14 L20 19 L26 14" fill="none" stroke="#86efac" strokeWidth="1.4" />
            <line x1="20" y1="19" x2="20" y2="31" stroke="#4ade80" strokeWidth="1.3" />
          </g>
        );
      case 'aether_crown':
        return (
          <g>
            <path d="M11 23 C11 11 29 11 29 23 V30 H23 V24 H17 V30 H11 Z" fill="#1e293b" stroke={`url(#gold_${uid})`} strokeWidth="1.3" />
            <path d="M9 18 L5 10 L13 14 M31 18 L35 10 L27 14" fill="none" stroke="#facc15" strokeWidth="1.8" strokeLinecap="round" />
            <polygon points="20,14 23,18 20,22 17,18" fill="#38bdf8" stroke="#fef08a" strokeWidth="0.8" />
          </g>
        );
      case 'bulwark_of_aetherport':
        return (
          <g>
            <path d="M11 8 H29 V23 Q29 31 20 34 Q11 31 11 23 Z" fill="#0369a1" stroke={`url(#gold_${uid})`} strokeWidth="1.7" />
            <path d="M20 13 V27 M15 16 H25 M15 16 V13 M25 16 V13" fill="none" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="20" cy="21" r="2.4" fill="#38bdf8" stroke="#fef9c3" strokeWidth="0.8" />
          </g>
        );
      case 'shadow_wolf_pelt':
        return (
          <g>
            <path d="M10 12 L15 9 L20 12 L25 9 L30 12 L32 24 L26 31 H14 L8 24 Z" fill="#1e1b2e" stroke="#a855f7" strokeWidth="1.2" />
            <path d="M16 17 L20 22 L24 17" fill="none" stroke="#c084fc" strokeWidth="1.3" />
          </g>
        );
      case 'ironcrown_seal':
        return (
          <g>
            <circle cx="20" cy="20" r="9.5" fill="#1e293b" stroke="#facc15" strokeWidth="1.4" />
            <polygon points="20,12 23,16 27,20 23,24 20,28 17,24 13,20 17,16" fill="#dc2626" stroke="#fef08a" strokeWidth="1" />
          </g>
        );
      case 'meat':
      case 'ham':
      case 'dragon_ham': {
        const isDragon = item.id === 'dragon_ham';
        const isHam = item.id === 'ham' || isDragon;
        const meatFill = isDragon ? '#b91c1c' : isHam ? '#c2410c' : '#9a3412';
        const crustStroke = isDragon ? '#f59e0b' : '#fdba74';
        return (
          <g>
            <ellipse cx="21" cy="21" rx={isHam ? 11 : 9.5} ry={isHam ? 7.5 : 6.5} fill={meatFill} stroke={crustStroke} strokeWidth="1.2" transform="rotate(-18 21 21)" />
            <path d="M12 24 L8 28" stroke="#fef3c7" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="7.5" cy="28.5" r="2.1" fill="#fef3c7" />
            <ellipse cx="24" cy="19" rx="3.2" ry="2.1" fill="#fca5a5" opacity="0.7" transform="rotate(-18 24 19)" />
            {isDragon && <path d="M17 16 L20 13 M23 15 L26 12" stroke="#fde047" strokeWidth="1.3" strokeLinecap="round" />}
          </g>
        );
      }
      case 'bread':
      case 'brown_bread': {
        const isBrown = item.id === 'brown_bread';
        return (
          <g>
            <path
              d="M9 24 C9 15 15 12 20 12 C25 12 31 15 31 24 C31 27 28 28 20 28 C12 28 9 27 9 24 Z"
              fill={isBrown ? '#78350f' : '#d97706'}
              stroke={isBrown ? '#b45309' : '#fde68a'}
              strokeWidth="1.2"
            />
            <path d="M14 16 L17 20 M20 15 L22 20 M25 16 L27 20" stroke={isBrown ? '#d97706' : '#fef3c7'} strokeWidth="1.4" strokeLinecap="round" />
          </g>
        );
      }
      case 'apple':
        return (
          <g>
            <path d="M20 14 C14 11 10 16 11 23 C12 29 17 31 20 29 C23 31 28 29 29 23 C30 16 26 11 20 14 Z" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.1" />
            <path d="M20 14 Q21 9 24 8" fill="none" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M21 11 Q26 9 27 13 Q23 14 21 11 Z" fill="#22c55e" />
          </g>
        );
      case 'blueberry':
        return (
          <g>
            <circle cx="15" cy="23" r="5.2" fill="#2563eb" stroke="#93c5fd" strokeWidth="1" />
            <circle cx="24" cy="24" r="5.2" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1" />
            <circle cx="20" cy="16" r="5.4" fill="#3b82f6" stroke="#bfdbfe" strokeWidth="1" />
            <path d="M19 10 L21 10" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'plum':
        return (
          <g>
            <ellipse cx="20" cy="22" rx="8.5" ry="9.5" fill="#7e22ce" stroke="#d8b4fe" strokeWidth="1.1" />
            <path d="M20 12.5 Q22 8 25 8" fill="none" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M17 16 Q16 22 18 27" fill="none" stroke="#c084fc" strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
          </g>
        );
      case 'brown_mushroom':
      case 'red_mushroom': {
        const isRed = item.id === 'red_mushroom';
        return (
          <g>
            <path d="M17 21 H23 V31 C23 32 17 32 17 31 Z" fill="#f5f5f4" stroke="#d6d3d1" strokeWidth="1" />
            <path
              d="M9 22 C9 13 15 10 20 10 C25 10 31 13 31 22 Z"
              fill={isRed ? '#dc2626' : '#92400e'}
              stroke={isRed ? '#fca5a5' : '#fbbf24'}
              strokeWidth="1.1"
            />
            {isRed && (
              <>
                <circle cx="15" cy="16" r="1.6" fill="#fef2f2" />
                <circle cx="21" cy="14" r="1.8" fill="#fef2f2" />
                <circle cx="25" cy="18" r="1.4" fill="#fef2f2" />
              </>
            )}
          </g>
        );
      }
      // ===================== PART 5: EGYPT UNDERGROUND CAVE LOOT =====================
      case 'lapis_dust':
        return (
          <g>
            <path d="M9 28 Q20 14 31 28 Z" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="1" />
            <circle cx="16" cy="24" r="1.4" fill="#67e8f9" />
            <circle cx="22" cy="21" r="1.2" fill="#facc15" />
            <circle cx="25" cy="25" r="1.3" fill="#60a5fa" />
          </g>
        );
      case 'turquoise_shard':
        return (
          <g>
            <polygon points="20,6 29,18 24,33 14,31 11,17" fill="#0d9488" stroke="#99f6e4" strokeWidth="1.2" />
            <polygon points="20,9 25,18 20,28 15,18" fill="#2dd4bf" opacity="0.85" />
          </g>
        );
      case 'cursed_canopic_core':
        return (
          <g>
            <circle cx="20" cy="21" r="9.5" fill="rgba(45,212,191,0.22)" />
            <path d="M13 15 H27 L25 32 H15 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.5" />
            <ellipse cx="20" cy="15" rx="7" ry="3" fill="#f5b324" />
            <circle cx="20" cy="23" r="3.4" fill="#2dd4bf" stroke="#fef08a" strokeWidth="0.9" />
          </g>
        );
      case 'khem_turquoise_khopesh':
        return (
          <g>
            <path d="M12 32 L17 25" stroke="#78350f" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M16 25 Q24 20 23 11 Q26 7 30 9 Q28 19 22 25 Z" fill="#2dd4bf" stroke="#f6d365" strokeWidth="1.6" />
            <line x1="13" y1="24" x2="21" y2="29" stroke="#f6d365" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        );
      case 'lapis_sun_staff':
        return (
          <g>
            <line x1="12" y1="33" x2="24" y2="12" stroke="#b45309" strokeWidth="3.0" strokeLinecap="round" />
            <circle cx="26" cy="10" r="6.2" fill="#1d4ed8" stroke="#f6d365" strokeWidth="1.8" />
            <circle cx="26" cy="10" r="2.7" fill="#67e8f9" />
            <path d="M19 10 L14 8 M26 3 L26 6 M33 10 L36 8" stroke="#fde047" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        );
      case 'dune_falcon_bow':
        return (
          <g>
            <path d="M13 8 Q28 20 13 32" stroke="#f6d365" strokeWidth="2.8" fill="none" />
            <path d="M15 11 Q23 20 15 29" stroke="#2dd4bf" strokeWidth="1.6" fill="none" />
            <line x1="13" y1="8" x2="13" y2="32" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="8" y1="20" x2="29" y2="20" stroke="#facc15" strokeWidth="1.4" />
            <polygon points="31,20 26,17 26,23" fill="#67e8f9" />
          </g>
        );
      case 'osiris_reaper_blade':
        return (
          <g>
            <circle cx="22" cy="17" r="11" fill="rgba(45,212,191,0.18)" />
            <line x1="9" y1="33" x2="18" y2="23" stroke="#1e293b" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M16 24 Q24 17 25 7 Q30 7 32 13 Q28 22 20 28 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.7" />
            <path d="M22 20 Q27 14 27 9" stroke="#5eead4" strokeWidth="1.5" fill="none" />
          </g>
        );
      case 'turquoise_scarab_shield':
        return (
          <g>
            <path d="M20 5 L32 10 V22 Q29 31 20 35 Q11 31 8 22 V10 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="2.2" />
            <ellipse cx="20" cy="20" rx="5.5" ry="7" fill="#2dd4bf" stroke="#fef08a" strokeWidth="1.2" />
            <circle cx="20" cy="14" r="2.2" fill="#f6d365" />
          </g>
        );
      case 'lapis_sanctum_helm':
        return (
          <g>
            <path d="M10 26 L12 13 Q20 7 28 13 L30 26 L25 30 H15 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.8" />
            <path d="M11 19 H29" stroke="#f6d365" strokeWidth="2" />
            <polygon points="20,9 23,15 17,15" fill="#2dd4bf" />
          </g>
        );
      case 'lapis_sanctum_cuirass':
        return (
          <g>
            <path d="M11 10 H29 L33 17 L28 20 V31 H12 V20 L7 17 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.8" />
            <path d="M14 14 H26 M14 20 H26 M14 26 H26" stroke="#f6d365" strokeWidth="1.4" />
            <polygon points="20,14 23.5,19 20,24 16.5,19" fill="#2dd4bf" />
          </g>
        );
      case 'lapis_sanctum_greaves':
        return (
          <g>
            <path d="M11 9 H29 V32 H22 V20 H18 V32 H11 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.8" />
            <line x1="11" y1="14" x2="29" y2="14" stroke="#f6d365" strokeWidth="1.8" />
            <circle cx="14.5" cy="24" r="1.8" fill="#2dd4bf" />
            <circle cx="25.5" cy="24" r="1.8" fill="#2dd4bf" />
          </g>
        );
      case 'lapis_sanctum_sandals':
        return (
          <g>
            <path d="M10 13 H19 V24 L30 26 V31 H10 Z" fill="#1e3a8a" stroke="#f6d365" strokeWidth="1.6" />
            <path d="M10 17 H19" stroke="#2dd4bf" strokeWidth="2" />
            <path d="M9 13 L5 9 L8 18 Z" fill="#f6d365" />
          </g>
        );
      case 'turquoise_ankh_amulet':
        return (
          <g>
            <circle cx="20" cy="23" r="9.5" fill="rgba(45,212,191,0.22)" />
            <path d="M10 9 Q20 22 30 9" stroke="#f6d365" strokeWidth="2.2" fill="none" />
            <ellipse cx="20" cy="18" rx="4" ry="4.5" fill="none" stroke="#2dd4bf" strokeWidth="2.2" />
            <line x1="20" y1="22.5" x2="20" y2="33" stroke="#2dd4bf" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="14.5" y1="25" x2="25.5" y2="25" stroke="#f6d365" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        );
      case 'lapis_scarab_ring':
        return (
          <g>
            <circle cx="20" cy="22" r="8.2" fill="none" stroke="#f6d365" strokeWidth="3.2" />
            <ellipse cx="20" cy="13.5" rx="4.5" ry="3.2" fill="#1d4ed8" stroke="#67e8f9" strokeWidth="1.1" />
          </g>
        );
      // ===================== TOOLS & SUPREME POTIONS =====================
      case 'shovel':
        return (
          <g>
            <path d="M10 30 L24 16" stroke="#92400e" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M8 29 L11 32 L14 29 L11 26 Z" fill="none" stroke="#d97706" strokeWidth="2.1" />
            <path d="M22 14 L29 7 Q34 11 31 18 L24 20 Z" fill={`url(#steel_${uid})`} stroke="#e2e8f0" strokeWidth="1" />
            <line x1="25" y1="15" x2="30" y2="10" stroke="#475569" strokeWidth="1" />
          </g>
        );
      case 'rope':
        return (
          <g>
            <ellipse cx="20" cy="21" rx="10" ry="7.5" fill="none" stroke="#b45309" strokeWidth="3.4" />
            <ellipse cx="20" cy="20" rx="7.5" ry="5.5" fill="none" stroke="#eab308" strokeWidth="2.4" strokeDasharray="4 2" />
            <ellipse cx="20" cy="19" rx="5" ry="3.5" fill="none" stroke="#d97706" strokeWidth="2" />
            <path d="M27 25 Q31 30 28 34" fill="none" stroke="#eab308" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="28" cy="34" r="1.8" fill="#92400e" />
          </g>
        );
      case 'supreme_health_potion':
        return (
          <g>
            <polygon points="16,6 24,6 22.5,10.5 17.5,10.5" fill={`url(#gold_${uid})`} />
            <path d="M16 11 H24 L31 20 L27 33 H13 L9 20 Z" fill="#7f1d1d" stroke="#fde047" strokeWidth="1.4" />
            <path d="M10.8 20.5 H29.2 L26 31.5 H14 Z" fill="#ef4444" />
            <polygon points="20,16 24,22 20,28 16,22" fill="#fecaca" opacity="0.45" />
            <line x1="14" y1="12" x2="26" y2="12" stroke="#facc15" strokeWidth="1.6" />
          </g>
        );
      case 'supreme_mana_potion':
        return (
          <g>
            <polygon points="16,6 24,6 22.5,10.5 17.5,10.5" fill={`url(#silver_${uid})`} stroke="#facc15" strokeWidth="0.6" />
            <path d="M16 11 H24 L31 20 L27 33 H13 L9 20 Z" fill="#1e3a8a" stroke="#7dd3fc" strokeWidth="1.4" />
            <path d="M10.8 20.5 H29.2 L26 31.5 H14 Z" fill="#3b82f6" />
            <polygon points="20,16 24,22 20,28 16,22" fill="#bae6fd" opacity="0.5" />
            <line x1="14" y1="12" x2="26" y2="12" stroke="#facc15" strokeWidth="1.6" />
          </g>
        );
      // ===================== EGYPT DESERT & PHARAOH AKHENOR =====================
      case 'khopesh_of_the_sun':
        return (
          <g>
            <line x1="8" y1="33" x2="15" y2="26" stroke="#78350f" strokeWidth="3.3" strokeLinecap="round" />
            <circle cx="15.5" cy="25.5" r="2.6" fill="#facc15" stroke="#92400e" strokeWidth="0.8" />
            <path d="M15 24 Q24 21 24 12 Q25 6 31 6 Q32 16 24 24 Q20 27 17 26 Z" fill={`url(#gold_${uid})`} stroke="#fef08a" strokeWidth="1.2" />
            <circle cx="27" cy="11" r="2.1" fill="#f97316" />
          </g>
        );
      case 'anubis_waraxe':
        return (
          <g>
            <line x1="7" y1="34" x2="31" y2="8" stroke="#1e293b" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M21 7 Q36 5 35 20 Q27 23 22 15 Z" fill="#1e1b4b" stroke="#facc15" strokeWidth="1.3" />
            <path d="M20 11 Q9 8 10 21 Q16 22 21 16 Z" fill="#1e1b4b" stroke="#facc15" strokeWidth="1.1" />
            <polygon points="23,11 26,15 22,18 19,14" fill="#fbbf24" />
          </g>
        );
      case 'ra_judgment_maul':
        return (
          <g>
            <line x1="7" y1="34" x2="29" y2="11" stroke="#b45309" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="26.5" cy="12.5" r="8" fill={`url(#gold_${uid})`} stroke="#fef08a" strokeWidth="1.3" />
            <circle cx="26.5" cy="12.5" r="3.6" fill="#f97316" stroke="#fef9c3" strokeWidth="0.9" />
            <path d="M26.5 3.5 V6 M35.5 12.5 H33 M17.5 12.5 H20" stroke="#fde047" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      case 'horus_recurve_bow':
        return (
          <g>
            <path d="M11 6 Q24 9 20 20 Q24 31 11 34" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M15 9 L26 11 L20 15 M15 31 L26 29 L20 25" fill="#0284c7" opacity="0.85" />
            <line x1="11.5" y1="6.5" x2="11.5" y2="33.5" stroke="#fef08a" strokeWidth="1.1" />
            <line x1="8" y1="20" x2="32" y2="20" stroke="#fde047" strokeWidth="1.8" />
            <polygon points="35,20 29,17 29,23" fill="#38bdf8" stroke="#fef9c3" strokeWidth="0.7" />
          </g>
        );
      case 'nile_archstaff':
        return (
          <g>
            <line x1="9" y1="34" x2="25" y2="15" stroke="#92400e" strokeWidth="3.3" strokeLinecap="round" />
            <path d="M22 15 Q26 6 33 10 Q32 16 26 17" fill="none" stroke="#facc15" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="28.5" cy="11.5" r="3.4" fill="#38bdf8" stroke="#fef08a" strokeWidth="1.1" />
          </g>
        );
      case 'pharaoh_crown':
        return (
          <g>
            <path d="M10 29 L13 12 Q20 7 27 12 L30 29 H10 Z" fill="#1d4ed8" stroke="#facc15" strokeWidth="1.5" />
            <path d="M13 17 H27 M12 22 H28 M11 27 H29" stroke="#facc15" strokeWidth="1.5" />
            <path d="M20 6 Q23 10 20 15" fill="none" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="20" cy="8" r="2.2" fill="#ef4444" stroke="#fef08a" strokeWidth="0.8" />
          </g>
        );
      case 'scarab_carapace_plate':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33 16 L28 19 V32 H12 V19 L7 16 Z" fill="#064e3b" stroke="#facc15" strokeWidth="1.5" />
            <ellipse cx="20" cy="21" rx="4.5" ry="6" fill="#10b981" stroke="#fde047" strokeWidth="1.1" />
            <line x1="20" y1="15" x2="20" y2="27" stroke="#064e3b" strokeWidth="1.2" />
          </g>
        );
      case 'sunshield_aegis':
        return (
          <g>
            <circle cx="20" cy="20" r="12.5" fill={`url(#gold_${uid})`} stroke="#fef08a" strokeWidth="1.5" />
            <circle cx="20" cy="20" r="7.5" fill="#b45309" stroke="#fde047" strokeWidth="1.2" />
            <circle cx="20" cy="20" r="3.5" fill="#38bdf8" stroke="#fef9c3" strokeWidth="0.9" />
            <path d="M20 9 V12 M20 28 V31 M9 20 H12 M28 20 H31" stroke="#fef08a" strokeWidth="1.4" />
          </g>
        );
      case 'ankh_amulet':
        return (
          <g>
            <path d="M11 9 Q20 20 29 9" fill="none" stroke="#facc15" strokeWidth="2" />
            <ellipse cx="20" cy="17.5" rx="3.8" ry="4.4" fill="none" stroke="#facc15" strokeWidth="2.3" />
            <line x1="20" y1="22" x2="20" y2="33" stroke="#facc15" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="14" y1="24.5" x2="26" y2="24.5" stroke="#facc15" strokeWidth="2.3" strokeLinecap="round" />
            <circle cx="20" cy="17.5" r="1.4" fill="#ef4444" />
          </g>
        );
      case 'ring_of_the_nile':
        return (
          <g>
            <ellipse cx="20" cy="22" rx="9" ry="7.5" fill="none" stroke={`url(#gold_${uid})`} strokeWidth="4" />
            <polygon points="20,9.5 24.5,14 20,18.5 15.5,14" fill="#0ea5e9" stroke="#fef08a" strokeWidth="1" />
          </g>
        );
      case 'pharaoh_signet':
        return (
          <g>
            <ellipse cx="20" cy="22" rx="9" ry="7.5" fill="none" stroke="#f59e0b" strokeWidth="4.4" />
            <rect x="15.5" y="10" width="9" height="8" rx="2" fill="#dc2626" stroke="#fef08a" strokeWidth="1.1" />
            <circle cx="20" cy="14" r="1.8" fill="#fef08a" />
          </g>
        );
      case 'scarab_gem':
        return (
          <g>
            <ellipse cx="20" cy="20" rx="8.5" ry="11" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.4" />
            <line x1="20" y1="10" x2="20" y2="30" stroke="#78350f" strokeWidth="1.3" />
            <path d="M13 17 H27" stroke="#78350f" strokeWidth="1.2" />
            <circle cx="17.5" cy="14" r="1.4" fill="#fef9c3" />
          </g>
        );
      case 'mummy_linen':
        return (
          <g>
            <rect x="11" y="11" width="18" height="17" rx="3" fill="#e7dec8" stroke="#b45309" strokeWidth="1.2" />
            <path d="M11 16 L29 18 M11 22 L29 24" stroke="#a89878" strokeWidth="1.5" />
            <path d="M24 27 Q29 31 32 28" fill="none" stroke="#e7dec8" strokeWidth="3" strokeLinecap="round" />
          </g>
        );
      case 'canopic_urn':
        return (
          <g>
            <path d="M13 16 H27 L25 32 H15 Z" fill="#e7dec8" stroke="#ca8a04" strokeWidth="1.4" />
            <path d="M15 16 L17 9 L20 12 L23 9 L25 16 Z" fill="#facc15" stroke="#92400e" strokeWidth="0.9" />
            <line x1="15" y1="22" x2="25" y2="22" stroke="#1d4ed8" strokeWidth="1.8" />
          </g>
        );
      case 'pharaoh_ankh_relic':
        return (
          <g>
            <path d="M7 18 L15 15 L14 23 Z M33 18 L25 15 L26 23 Z" fill="#f59e0b" />
            <ellipse cx="20" cy="14" rx="4.2" ry="4.8" fill="none" stroke="#fde047" strokeWidth="2.5" />
            <line x1="20" y1="19" x2="20" y2="34" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="13" y1="22" x2="27" y2="22" stroke="#fde047" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="20" cy="14" r="1.8" fill="#38bdf8" />
          </g>
        );
      // ===================== THE FORGOTTEN CATHEDRAL =====================
      case 'cathedral_seal_sigil':
        return (
          <g>
            <polygon points="20,7 29,12 32,21 27,30 13,30 8,21 11,12" fill="#3b0764" stroke="#c084fc" strokeWidth="1.4" />
            <circle cx="20" cy="20" r="6" fill="#7f1d1d" stroke="#f0abfc" strokeWidth="1.1" />
            <path d="M20 16 V24 M17 19 H23" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      case 'cathedral_ash_rosary':
        return (
          <g>
            <ellipse cx="20" cy="16" rx="8.5" ry="7.5" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="2.2 2.2" />
            <line x1="20" y1="23.5" x2="20" y2="33" stroke="#cbd5e1" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="16.5" y1="27" x2="23.5" y2="27" stroke="#c084fc" strokeWidth="2" strokeLinecap="round" />
            <circle cx="20" cy="23.5" r="1.6" fill="#e879f9" />
          </g>
        );
      case 'cathedral_stained_blade':
        return (
          <g>
            <polygon points="34.5,4.5 33,8.5 19,24.5 15,20.5 30.5,5.5" fill="#1e293b" stroke="#e2e8f0" strokeWidth="0.9" />
            <line x1="18.5" y1="21" x2="31.5" y2="8" stroke="#f43f5e" strokeWidth="1.8" />
            <line x1="22" y1="17.5" x2="28" y2="11.5" stroke="#c084fc" strokeWidth="1.2" />
            <path d="M10.5 16.5 Q16.5 22 23.5 29.5" stroke="#cbd5e1" strokeWidth="2.7" strokeLinecap="round" fill="none" />
            <polygon points="17.5,20 19.5,22 17.5,24 15.5,22" fill="#e11d48" />
            <line x1="15" y1="25" x2="8.5" y2="31.5" stroke="#3b0764" strokeWidth="3.1" strokeLinecap="round" />
          </g>
        );
      case 'cathedral_abyssal_crossbow':
        return (
          <g>
            <line x1="8" y1="32" x2="31" y2="9" stroke="#3b0764" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M14 9 Q26 11 31 25" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <line x1="14" y1="9" x2="17" y2="23" stroke="#e879f9" strokeWidth="1.2" />
            <line x1="17" y1="23" x2="31" y2="25" stroke="#e879f9" strokeWidth="1.2" />
            <polygon points="34,6 28,8.5 31.5,12" fill="#c084fc" stroke="#f8fafc" strokeWidth="0.7" />
          </g>
        );
      case 'cathedral_vesper_staff':
        return (
          <g>
            <path d="M9 34 Q18 24 23 16 Q29 7 33 11 Q34 16 27 17" fill="none" stroke="#1e1b4b" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="28" cy="14" r="4.5" fill="#7e22ce" stroke="#f0abfc" strokeWidth="1.1" />
            <polygon points="28,10.5 30.5,14 28,17.5 25.5,14" fill="#f43f5e" />
          </g>
        );
      case 'cathedral_sanctum_reliquary':
        return (
          <g>
            <path d="M9 7 H31 V20 Q31 30 20 35 Q9 30 9 20 Z" fill="#18181b" stroke="#facc15" strokeWidth="2" />
            <circle cx="20" cy="18" r="5.5" fill="#581c87" stroke="#f43f5e" strokeWidth="1.2" />
            <path d="M20 12.5 V28 M14.5 18 H25.5" stroke="#fde047" strokeWidth="1.4" />
          </g>
        );
      // ===================== THE IRONFIST GIANT CAMP =====================
      case 'ironfist_knuckle_trophy':
        return (
          <g>
            <path d="M10 23 Q10 13 20 13 Q30 13 30 23 V28 H10 Z" fill="#475569" stroke="#cbd5e1" strokeWidth="1.3" />
            <polygon points="13,13 15,8 17,13" fill="#e2e8f0" />
            <polygon points="18,12 20,7 22,12" fill="#e2e8f0" />
            <polygon points="23,13 25,8 27,13" fill="#e2e8f0" />
            <rect x="13" y="21" width="14" height="4" rx="1.5" fill="#1e293b" />
          </g>
        );
      case 'giant_forge_slag':
        return (
          <g>
            <polygon points="8,24 14,14 31,14 26,24" fill="#475569" stroke="#cbd5e1" strokeWidth="1.1" />
            <polygon points="8,24 26,24 26,30 8,30" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
            <polygon points="26,24 31,14 31,20 26,30" fill="#1e293b" />
            <line x1="15" y1="18" x2="25" y2="18" stroke="#fb923c" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        );
      case 'ember_wasp_stinger':
        return (
          <g>
            <path d="M11 29 Q15 16 30 9 Q24 23 14 30 Z" fill="#d97706" stroke="#fde68a" strokeWidth="1.1" />
            <polygon points="26,13 31,8 27,16" fill="#fef08a" />
            <path d="M15 24 L21 19" stroke="#78350f" strokeWidth="1.4" />
          </g>
        );
      case 'pale_wisp_essence':
        return (
          <g>
            <rect x="17" y="7" width="6" height="4" rx="1" fill="#64748b" />
            <circle cx="20" cy="22" r="9.5" fill="#0f172a" stroke="#7dd3fc" strokeWidth="1.3" />
            <circle cx="20" cy="22" r="6.2" fill="#bae6fd" opacity="0.7" />
            <circle cx="18.5" cy="20.5" r="2.4" fill="#ffffff" />
          </g>
        );
      case 'ironfist_forge_hammer':
        return (
          <g>
            <line x1="7" y1="33" x2="28" y2="11" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="18" y="6.5" width="14" height="9.5" rx="1.5" transform="rotate(42 25 11.2)" fill="#334155" stroke="#fb923c" strokeWidth="1.1" />
            <line x1="22" y1="8.5" x2="28" y2="14" stroke="#f97316" strokeWidth="1.6" />
          </g>
        );
      case 'ironfist_war_cleaver':
        return (
          <g>
            <line x1="6.5" y1="34" x2="27" y2="13" stroke="#451a03" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M16 14 L29 5 L34 15 L29 17 L31 22 L21 22 Z" fill="#475569" stroke="#facc15" strokeWidth="1.1" />
            <line x1="25" y1="9" x2="31" y2="17" stroke="#dc2626" strokeWidth="1.6" />
            <circle cx="21" cy="18" r="1.4" fill="#facc15" />
          </g>
        );
      case 'ironfist_rivet_bow':
        return (
          <g>
            <path d="M11 6 Q26 12 21 20 Q26 28 11 34" fill="none" stroke="#475569" strokeWidth="3.4" strokeLinecap="round" />
            <circle cx="17" cy="11" r="1.4" fill="#f59e0b" />
            <circle cx="17" cy="29" r="1.4" fill="#f59e0b" />
            <line x1="11.5" y1="6.5" x2="11.5" y2="33.5" stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="8" y1="20" x2="32" y2="20" stroke="#fb923c" strokeWidth="1.8" />
            <polygon points="35,20 29,17 29,23" fill="#fdba74" />
          </g>
        );
      case 'ironfist_cinder_rod':
        return (
          <g>
            <line x1="8.5" y1="33" x2="26" y2="14" stroke="#292524" strokeWidth="3.4" strokeLinecap="round" />
            <circle cx="29" cy="11" r="5" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
            <circle cx="29" cy="11" r="3.4" fill={`url(#fire_${uid})`} stroke="#fef08a" strokeWidth="0.9" />
          </g>
        );
      case 'ironfist_girdle_plate':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33.5 16 L28 19 V32 H12 V19 L6.5 16 Z" fill="#334155" stroke="#d97706" strokeWidth="1.4" />
            <line x1="12.5" y1="22" x2="27.5" y2="22" stroke="#92400e" strokeWidth="2.4" />
            <circle cx="15" cy="15" r="1.3" fill="#facc15" />
            <circle cx="25" cy="15" r="1.3" fill="#facc15" />
          </g>
        );
      case 'ironfist_wisp_mantle':
        return (
          <g>
            <path d="M10 10 Q20 22 30 10" fill="none" stroke="#cbd5e1" strokeWidth="2" />
            <polygon points="20,16 26,23 20,31 14,23" fill="#0c4a6e" stroke="#7dd3fc" strokeWidth="1.3" />
            <circle cx="20" cy="23.5" r="2.6" fill="#e0f2fe" />
          </g>
        );
      // ===================== PREMIUM ICE CONTINENT =====================
      case 'glacial_frost_wolf_pelt':
        return (
          <g>
            <path d="M11 12 Q20 7 29 12 L31 28 L25 32 L20 29 L15 32 L9 28 Z" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1.2" />
            <path d="M15 16 Q20 19 25 16" fill="none" stroke="#64748b" strokeWidth="1.3" />
            <circle cx="17" cy="14" r="1.2" fill="#0ea5e9" />
            <circle cx="23" cy="14" r="1.2" fill="#0ea5e9" />
          </g>
        );
      case 'glacial_crystal_shard':
        return (
          <g>
            <polygon points="20,6 28,16 25,33 15,33 12,16" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
            <polygon points="20,6 25,17 20,33 16,18" fill="#bae6fd" opacity="0.7" />
          </g>
        );
      case 'yeti_frost_horn':
        return (
          <g>
            <path d="M10 30 Q14 14 31 9 Q26 24 14 32 Z" fill="#f1f5f9" stroke="#38bdf8" strokeWidth="1.2" />
            <path d="M14 25 L19 22 M17 20 L23 17" stroke="#94a3b8" strokeWidth="1.3" />
          </g>
        );
      case 'sovereign_ice_sigil':
        return (
          <g>
            <polygon points="20,6 32,20 20,34 8,20" fill="#1e3a8a" stroke="#7dd3fc" strokeWidth="1.5" />
            <polygon points="20,11 27,20 20,29 13,20" fill="#38bdf8" />
            <circle cx="20" cy="20" r="2.8" fill="#f8fafc" />
          </g>
        );
      case 'ice_furn_crystal_throne':
        return (
          <g>
            <polygon points="14,7 26,7 28,22 12,22" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.2" />
            <rect x="11" y="21" width="18" height="5" rx="1" fill="#38bdf8" />
            <rect x="12" y="26" width="4" height="7" fill="#1e3a8a" />
            <rect x="24" y="26" width="4" height="7" fill="#1e3a8a" />
          </g>
        );
      case 'ice_furn_frost_hearth':
        return (
          <g>
            <path d="M9 32 V15 Q20 8 31 15 V32 Z" fill="#475569" stroke="#bae6fd" strokeWidth="1.2" />
            <path d="M14 32 V21 Q20 15 26 21 V32 Z" fill="#0c4a6e" />
            <path d="M17 30 Q20 20 23 30 Z" fill="#38bdf8" />
          </g>
        );
      case 'ice_furn_aurora_tapestry':
        return (
          <g>
            <line x1="9" y1="9" x2="31" y2="9" stroke="#cbd5e1" strokeWidth="2.2" />
            <path d="M12 9 H28 V28 L20 33 L12 28 Z" fill="#1e3a8a" stroke="#67e8f9" strokeWidth="1.2" />
            <path d="M14 14 Q20 22 26 14" fill="none" stroke="#34d399" strokeWidth="1.8" />
            <path d="M14 19 Q20 27 26 19" fill="none" stroke="#7dd3fc" strokeWidth="1.4" />
          </g>
        );
      case 'ice_furn_glacial_table':
        return (
          <g>
            <rect x="8" y="15" width="24" height="5" rx="1" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.2" />
            <rect x="11" y="20" width="3.5" height="11" fill="#475569" />
            <rect x="25.5" y="20" width="3.5" height="11" fill="#475569" />
            <line x1="14" y1="24" x2="26" y2="24" stroke="#64748b" strokeWidth="1.5" />
          </g>
        );
      case 'frostbite_knight_blade':
        return (
          <g>
            <polygon points="31,7 26,18 17,27 14,24 23,15" fill="#bae6fd" stroke="#0284c7" strokeWidth="1.2" />
            <line x1="12" y1="22" x2="19" y2="29" stroke="#e2e8f0" strokeWidth="2.6" />
            <line x1="10" y1="31" x2="15" y2="26" stroke="#1e3a8a" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      case 'glacier_carver_axe':
        return (
          <g>
            <line x1="8" y1="33" x2="28" y2="12" stroke="#334155" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M17 14 L29 6 Q34 15 27 23 L19 18 Z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
          </g>
        );
      case 'sovereign_permafrost_greatsword':
        return (
          <g>
            <polygon points="33,6 28,17 17,28 13,24 24,13" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M10 21 L20 31" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
            <line x1="8" y1="33" x2="15" y2="26" stroke="#1e3a8a" strokeWidth="3.6" />
          </g>
        );
      case 'aegis_of_rimepeak':
        return (
          <g>
            <path d="M10 9 H30 V20 Q30 30 20 34 Q10 30 10 20 Z" fill="#1e3a8a" stroke="#7dd3fc" strokeWidth="1.5" />
            <polygon points="20,13 24,20 20,27 16,20" fill="#bae6fd" />
          </g>
        );
      case 'boreal_longbow':
        return (
          <g>
            <path d="M12 7 Q28 12 22 20 Q28 28 12 33" fill="none" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
            <line x1="12" y1="7" x2="12" y2="33" stroke="#e0f2fe" strokeWidth="1.1" />
            <line x1="9" y1="20" x2="31" y2="20" stroke="#7dd3fc" strokeWidth="1.7" />
          </g>
        );
      case 'cryo_repeat_arbalest':
        return (
          <g>
            <path d="M10 13 Q20 7 30 13" fill="none" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" />
            <line x1="20" y1="10" x2="20" y2="32" stroke="#1e3a8a" strokeWidth="3.4" strokeLinecap="round" />
            <line x1="10" y1="13" x2="30" y2="13" stroke="#e0f2fe" strokeWidth="1.2" />
            <polygon points="20,7 22.5,12 17.5,12" fill="#7dd3fc" />
          </g>
        );
      case 'sovereign_starfrost_bow':
        return (
          <g>
            <path d="M11 6 Q30 11 23 20 Q30 29 11 34" fill="none" stroke="#e0f2fe" strokeWidth="3.4" strokeLinecap="round" />
            <line x1="11.5" y1="6.5" x2="11.5" y2="33.5" stroke="#67e8f9" strokeWidth="1.2" />
            <line x1="8" y1="20" x2="33" y2="20" stroke="#38bdf8" strokeWidth="2" />
            <circle cx="23" cy="20" r="2.2" fill="#f8fafc" />
          </g>
        );
      case 'frost_shards_ammo':
        return (
          <g>
            <line x1="9" y1="31" x2="27" y2="13" stroke="#38bdf8" strokeWidth="2.2" />
            <line x1="14" y1="33" x2="32" y2="15" stroke="#7dd3fc" strokeWidth="2.2" />
            <polygon points="29,11 33,11 31,15" fill="#e0f2fe" />
          </g>
        );
      case 'aurora_druid_rod':
        return (
          <g>
            <line x1="8" y1="33" x2="26" y2="15" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
            <circle cx="28" cy="12" r="5" fill="#065f46" stroke="#34d399" strokeWidth="1.3" />
            <circle cx="28" cy="12" r="2.4" fill="#67e8f9" />
          </g>
        );
      case 'elder_rime_staff':
        return (
          <g>
            <line x1="8" y1="34" x2="27" y2="14" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
            <polygon points="29,6 34,12 29,18 24,12" fill="#67e8f9" stroke="#f8fafc" strokeWidth="1.2" />
          </g>
        );
      case 'cryomancer_spellwand':
        return (
          <g>
            <line x1="9" y1="32" x2="27" y2="14" stroke="#1e3a8a" strokeWidth="3" strokeLinecap="round" />
            <circle cx="29" cy="12" r="4.6" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
          </g>
        );
      case 'sovereign_aurora_scepter':
        return (
          <g>
            <line x1="8" y1="34" x2="26" y2="15" stroke="#0c4a6e" strokeWidth="3.4" strokeLinecap="round" />
            <polygon points="29,6 34,11 29,17 24,11" fill="#bae6fd" stroke="#38bdf8" strokeWidth="1.4" />
            <circle cx="29" cy="11.5" r="2" fill="#ffffff" />
          </g>
        );
      case 'glacial_crown_helm':
        return (
          <g>
            <path d="M9 27 V17 L14 10 L20 15 L26 10 L31 17 V27 Z" fill="#1e40af" stroke="#7dd3fc" strokeWidth="1.3" />
            <circle cx="20" cy="21" r="2.2" fill="#bae6fd" />
          </g>
        );
      case 'frostguard_plate_armor':
        return (
          <g>
            <path d="M10 9 L16 8 L20 11 L24 8 L30 9 L33 16 L28 19 V32 H12 V19 L7 16 Z" fill="#1e3a8a" stroke="#7dd3fc" strokeWidth="1.4" />
            <polygon points="20,14 23,20 20,26 17,20" fill="#bae6fd" />
          </g>
        );
      case 'boreal_sorcerer_vestments':
        return (
          <g>
            <path d="M12 8 L20 12 L28 8 L33 20 L27 22 L28 33 H12 L13 22 L7 20 Z" fill="#312e81" stroke="#67e8f9" strokeWidth="1.3" />
            <line x1="20" y1="13" x2="20" y2="32" stroke="#38bdf8" strokeWidth="1.6" />
          </g>
        );
      case 'permafrost_greaves':
        return (
          <g>
            <path d="M11 9 H29 V18 L27 32 H21 L20 20 L19 32 H13 L11 18 Z" fill="#1e40af" stroke="#bae6fd" strokeWidth="1.3" />
          </g>
        );
      case 'aurora_stride_boots':
        return (
          <g>
            <path d="M11 12 H18 V24 L29 26 V31 H11 Z" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.3" />
            <line x1="11" y1="15" x2="18" y2="15" stroke="#67e8f9" strokeWidth="2" />
          </g>
        );
      case 'frostheart_amulet':
        return (
          <g>
            <path d="M11 10 Q20 21 29 10" fill="none" stroke="#cbd5e1" strokeWidth="1.8" />
            <polygon points="20,16 26,23 20,31 14,23" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1.3" />
          </g>
        );
      case 'ring_of_permafrost':
        return (
          <g>
            <circle cx="20" cy="22" r="8.5" fill="none" stroke="#7dd3fc" strokeWidth="3.2" />
            <polygon points="20,10 24,14 20,18 16,14" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.1" />
          </g>
        );
      // ===================== FIVE PREMIUM CITIES (33 BESPOKE ITEMS) =====================
      case 'aurelion_signet_scrap':
      case 'aurelion_royal_seal':
      case 'dreadmoor_demonic_sigil':
        return (
          <g>
            <polygon points="20,6 31,13 31,27 20,34 9,27 9,13" fill={item.id === 'dreadmoor_demonic_sigil' ? '#450a0a' : '#78350f'} stroke={item.id === 'dreadmoor_demonic_sigil' ? '#f87171' : '#fde047'} strokeWidth="1.8" />
            <circle cx="20" cy="20" r="6" fill={item.id === 'dreadmoor_demonic_sigil' ? '#dc2626' : '#f59e0b'} stroke="#fffbeb" strokeWidth="1" />
          </g>
        );
      case 'aurelion_suncrest_feather':
        return (
          <g>
            <path d="M10 31 Q20 20 30 8 Q28 21 15 30 Z" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.3" />
            <line x1="9" y1="32" x2="29" y2="9" stroke="#fffbeb" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );
      case 'aurelion_sovereign_claymore':
      case 'sylvaris_thorn_blade':
      case 'azrakar_pharaoh_khopesh':
      case 'dreadmoor_abyss_greatsword': {
        const bladeColor = item.id === 'sylvaris_thorn_blade' ? '#34d399' : item.id === 'azrakar_pharaoh_khopesh' ? '#fbbf24' : item.id === 'dreadmoor_abyss_greatsword' ? '#c084fc' : '#fde047';
        const edgeColor = item.id === 'dreadmoor_abyss_greatsword' ? '#dc2626' : item.id === 'sylvaris_thorn_blade' ? '#064e3b' : '#78350f';
        return (
          <g>
            <polygon points="33,6 30,11 18,24 14,20 28,8" fill={bladeColor} stroke={edgeColor} strokeWidth="1.2" />
            <line x1="11" y1="18" x2="22" y2="29" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="15" y1="25" x2="8" y2="32" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
          </g>
        );
      }
      case 'frosthaven_glacier_halberd':
        return (
          <g>
            <line x1="8" y1="33" x2="29" y2="10" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M19 8 Q34 8 33 22 Q25 22 20 15 Z" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.4" />
          </g>
        );
      case 'aurelion_gilded_bow':
      case 'sylvaris_canopy_bow':
      case 'frosthaven_storm_bow':
      case 'azrakar_mirage_crossbow':
      case 'dreadmoor_soul_crossbow': {
        const bowCol = item.id.startsWith('sylvaris') ? '#10b981' : item.id.startsWith('frosthaven') ? '#38bdf8' : item.id.startsWith('dreadmoor') ? '#a855f7' : '#f59e0b';
        return (
          <g>
            <path d="M12 7 Q28 20 12 33" fill="none" stroke={bowCol} strokeWidth="3" strokeLinecap="round" />
            <line x1="12" y1="7" x2="12" y2="33" stroke="#e2e8f0" strokeWidth="1.1" />
            <line x1="8" y1="20" x2="31" y2="20" stroke="#fef08a" strokeWidth="1.6" />
            <polygon points="33,20 27,17 27,23" fill={bowCol} />
          </g>
        );
      }
      case 'aurelion_solar_scepter':
      case 'sylvaris_emerald_staff':
      case 'azrakar_anubis_rod':
      case 'frosthaven_skadiir_staff':
      case 'dreadmoor_doom_scepter': {
        const gemCol = item.id.startsWith('sylvaris') ? '#10b981' : item.id.startsWith('frosthaven') ? '#38bdf8' : item.id.startsWith('dreadmoor') ? '#dc2626' : item.id.startsWith('azrakar') ? '#f97316' : '#fbbf24';
        return (
          <g>
            <line x1="9" y1="33" x2="26" y2="14" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
            <circle cx="27" cy="12" r="5.5" fill={gemCol} stroke="#fef08a" strokeWidth="1.5" />
            <circle cx="27" cy="12" r="2.2" fill="#fffbeb" opacity="0.85" />
          </g>
        );
      }
      case 'aurelion_imperial_cuirass':
      case 'sylvaris_nature_cloak':
      case 'frosthaven_royal_plate':
      case 'dreadmoor_phantom_mantle': {
        const armCol = item.id.startsWith('sylvaris') ? '#059669' : item.id.startsWith('frosthaven') ? '#0284c7' : item.id.startsWith('dreadmoor') ? '#581c87' : '#d97706';
        return (
          <g>
            <path d="M11 9 H29 L33 16 L28 19 V32 H12 V19 L7 16 Z" fill={armCol} stroke="#fef08a" strokeWidth="1.5" />
            <polygon points="20,14 24,20 20,26 16,20" fill="#fffbeb" opacity="0.7" />
          </g>
        );
      }
      case 'aurelion_royal_signet_ring':
        return (
          <g>
            <circle cx="20" cy="22" r="8.5" fill="none" stroke="#eab308" strokeWidth="3.4" />
            <polygon points="20,9 24.5,14 20,19 15.5,14" fill="#fef08a" stroke="#92400e" strokeWidth="1" />
          </g>
        );
      case 'azrakar_sunward_helm':
        return (
          <g>
            <path d="M10 27 L12 13 Q20 7 28 13 L30 27 Z" fill="#b45309" stroke="#fde047" strokeWidth="1.7" />
            <polygon points="20,9 23,16 17,16" fill="#38bdf8" />
          </g>
        );
      case 'sylvaris_amber_sap':
      case 'sylvaris_elven_relic':
      case 'sylvaris_worldtree_seed':
      case 'azrakar_scarab_shell':
      case 'azrakar_sun_tablet':
      case 'frosthaven_ice_horn':
      case 'frosthaven_jarl_crest':
      case 'dreadmoor_cursed_bone': {
        const relicCol = item.id.startsWith('sylvaris') ? '#10b981' : item.id.startsWith('frosthaven') ? '#38bdf8' : item.id.startsWith('dreadmoor') ? '#a855f7' : '#f59e0b';
        return (
          <g>
            <polygon points="20,7 30,17 26,32 14,32 10,17" fill={relicCol} stroke="#fef9c3" strokeWidth="1.3" />
            <circle cx="20" cy="20" r="3.6" fill="#fffbeb" opacity="0.65" />
          </g>
        );
      }
      default:
        return <circle cx="20" cy="20" r="9" fill="#94a3b8" stroke="#e2e8f0" strokeWidth="1.2" />;
    }
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className={`shrink-0 ${className}`}
      aria-label={item.name}
    >
      <defs>
        <linearGradient id={`steel_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="28%" stopColor="#94a3b8" />
          <stop offset="52%" stopColor="#e2e8f0" />
          <stop offset="78%" stopColor="#475569" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
        <linearGradient id={`silver_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="26%" stopColor="#cbd5e1" />
          <stop offset="48%" stopColor="#f8fafc" />
          <stop offset="76%" stopColor="#64748b" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={`gold_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fefce8" />
          <stop offset="28%" stopColor="#fde047" />
          <stop offset="52%" stopColor="#d97706" />
          <stop offset="74%" stopColor="#facc15" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
        <linearGradient id={`fire_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="32%" stopColor="#fb923c" />
          <stop offset="68%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </linearGradient>
        <linearGradient id={`sheen_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="32%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.26" />
        </linearGradient>
        <radialGradient id={`halo_${uid}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={tierStyle.accent} stopOpacity={rarity === 'legendary' ? '0.46' : rarity === 'epic' ? '0.32' : rarity === 'rare' ? '0.24' : '0.12'} />
          <stop offset="100%" stopColor={tierStyle.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Forged progression tier plate */}
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="6"
        fill={tierStyle.inner}
        stroke={tierStyle.stroke}
        strokeWidth={rarity === 'legendary' ? '1.6' : rarity === 'epic' ? '1.3' : '0.9'}
      />
      <rect
        x="2.5"
        y="2.5"
        width="35"
        height="35"
        rx="5"
        fill={`url(#sheen_${uid})`}
      />
      <circle cx="20" cy="20" r="16" fill={`url(#halo_${uid})`} />
      <circle cx="20" cy="20" r="13.5" fill={glow} />
      {/* Rare+ corner rivets & filigree */}
      {(rarity === 'uncommon' || rarity === 'rare' || rarity === 'epic' || rarity === 'legendary') && (
        <g opacity={rarity === 'uncommon' ? 0.55 : 0.9}>
          <circle cx="4.8" cy="4.8" r="0.95" fill={tierStyle.accent} />
          <circle cx="35.2" cy="4.8" r="0.95" fill={tierStyle.accent} />
          <circle cx="4.8" cy="35.2" r="0.95" fill={tierStyle.accent} />
          <circle cx="35.2" cy="35.2" r="0.95" fill={tierStyle.accent} />
        </g>
      )}
      {(rarity === 'epic' || rarity === 'legendary') && (
        <rect
          x="3.6"
          y="3.6"
          width="32.8"
          height="32.8"
          rx="4"
          fill="none"
          stroke={rarity === 'legendary' ? 'rgba(254,240,138,0.52)' : 'rgba(192,132,252,0.45)'}
          strokeWidth="0.6"
          strokeDasharray={rarity === 'legendary' ? '6 2' : '3 2'}
        />
      )}
      {renderArtwork()}
      {/* Specular star glint on epic & legendary gear */}
      {rarity === 'legendary' && (
        <g fill="#fef9c3" opacity="0.95">
          <path d="M31.5 6 L32.2 8.2 L34.5 8.9 L32.2 9.6 L31.5 11.8 L30.8 9.6 L28.5 8.9 L30.8 8.2 Z" />
          <path d="M9 29.5 L9.5 31 L11 31.5 L9.5 32 L9 33.5 L8.5 32 L7 31.5 L8.5 31 Z" opacity="0.75" />
        </g>
      )}
      {rarity === 'epic' && (
        <circle cx="31.5" cy="8.5" r="1.25" fill="#f3e8ff" opacity="0.85" />
      )}
    </svg>
  );
};
