import React, { useEffect, useRef, useState } from 'react';
import { MONSTER_TEMPLATES } from '../shared/gameData';
import {
  getCachedMonsterPortrait,
  requestMonsterPortraitBake,
} from '../game/monsterPortraitBaker';
import { isRedesignedMonsterId } from '../game/monsterTextures';

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export interface MonsterPortraitProps {
  monsterId: string;
  size?: number;
  className?: string;
  disableAutoBake?: boolean;
}

export const MonsterPortrait: React.FC<MonsterPortraitProps> = ({
  monsterId,
  size = 56,
  className = '',
  disableAutoBake = false,
}) => {
  const m = MONSTER_TEMPLATES[monsterId];
  const primary = m ? hex(m.primaryColor) : '#94a3b8';
  const secondary = m ? hex(m.secondaryColor) : '#334155';
  const accent = m ? hex(m.accentColor) : '#fbbf24';
  const isBoss = Boolean(m?.isBoss);
  const id = monsterId.toLowerCase();
  const isRedesigned = isRedesignedMonsterId(id);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [inView, setInView] = useState<boolean>(() =>
    typeof IntersectionObserver === 'undefined' ? true : false
  );
  const [bakedUrl, setBakedUrl] = useState<string | null>(() =>
    !disableAutoBake && isRedesigned ? getCachedMonsterPortrait(id) : null
  );

  useEffect(() => {
    if (disableAutoBake || !isRedesigned || bakedUrl) {
      setInView(true);
      return;
    }
    const el = svgRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '260px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [id, isRedesigned, bakedUrl]);

  useEffect(() => {
    if (disableAutoBake || !isRedesigned) {
      setBakedUrl(null);
      return;
    }
    const cached = getCachedMonsterPortrait(id);
    if (cached) {
      setBakedUrl(cached);
      return;
    }
    if (!inView) return;
    return requestMonsterPortraitBake(id, (url) => {
      if (url) setBakedUrl(url);
    });
  }, [id, isRedesigned, inView, disableAutoBake]);

  const isRat = id === 'rat';
  const isOrcOrTroll =
    id === 'orc_warrior' ||
    id.includes('orc_') ||
    id.includes('troll_') ||
    id.includes('ironjaw');
  const isGoblin = id.includes('goblin');
  const isCaveTroll = id === 'cave_troll';
  const isIronfistGiant =
    id === 'ironfist_giant' ||
    id === 'ironfist_forgehand' ||
    id === 'ironfist_guard' ||
    id === 'ironfist_brute' ||
    id === 'ironfist_warlord' ||
    id === 'cyclops_titan';
  const isWasp = id.includes('wasp');
  const isSkeletonWarrior =
    id === 'skeleton_warrior' ||
    id === 'cathedral_bone_guard' ||
    id === 'cathedral_bone_colossus' ||
    id === 'cathedral_abyss_knight' ||
    id === 'undead_knight' ||
    id === 'cursed_sarcophagus_knight' ||
    id === 'obsidian_dread_knight' ||
    id === 'dread_executioner' ||
    id === 'dread_lord_valthor';
  const isShadowDemon =
    id === 'shadow_demon' ||
    id === 'fire_imp' ||
    id === 'abyssal_fiend' ||
    id === 'pyre_lord_ignaroth' ||
    id === 'rune_etched_gargoyle';
  const isScarab =
    id.includes('scarab') || id.includes('beetle') || id.includes('crystal_driller');
  const isScorpion = id.includes('scorpion');
  const isSphinx = id.includes('sphinx');
  const isPharaoh = id === 'pharaoh_akhenor' || id.includes('vizier_amenhotep');
  const isAnubis =
    id === 'anubis_guard' ||
    id === 'khem_tomb_guardian' ||
    id === 'sun_king_honor_guard' ||
    id === 'scales_bearer_judge';
  const isJackalOrWolf = id.includes('jackal') || id.includes('wolf') || id.includes('hyena');
  const isMummy = id.includes('mummy');
  const isWisp = id === 'pale_wisp' || id === 'cathedral_weeping_spirit';
  const isWraith =
    id.includes('wraith') ||
    id.includes('lich') ||
    id.includes('ghost') ||
    id.includes('spectral') ||
    id.includes('jar_spirit') ||
    id.includes('djinn');
  const isVespera = id === 'cathedral_arch_confessor';
  const isCathedralCleric =
    id === 'cathedral_acolyte' ||
    id === 'cathedral_corrupted_monk' ||
    id === 'cathedral_dark_priest' ||
    id === 'cathedral_void_mage' ||
    id === 'ossuary_acolyte' ||
    id === 'hieroglyph_spellguard' ||
    id === 'wetland_lotus_mage' ||
    id === 'mirror_pool_arcanist' ||
    id === 'brimstone_pyromancer';
  const isVampire = id.includes('vampire');
  const isMinotaur = id.includes('minotaur') || id.includes('horn_lancer');
  const isGolem =
    id.includes('golem') ||
    id === 'frostpeak_king' ||
    id === 'arcane_sentinel' ||
    id === 'vault_crossbow_construct';
  const isCorsairOrBrigand =
    id.includes('corsair') ||
    id.includes('brigand') ||
    id.includes('nomad') ||
    id.includes('marauder') ||
    id.includes('looter') ||
    id.includes('ambusher') ||
    id.includes('sling_raider');
  const isCrocOrReptile =
    id.includes('croc') ||
    id.includes('viper') ||
    id.includes('sobek') ||
    id.includes('stalker') ||
    id.includes('lurker') ||
    id.includes('mermidon');
  const isVulture = id.includes('vulture');
  const isGhoul = id.includes('ghoul') || id.includes('khepri');
  const isPriestess = id.includes('priestess') || id.includes('siren');
  const isSpider =
    id.includes('spider') ||
    id.includes('broodmother') ||
    id.includes('broodguard') ||
    id.includes('silk_spitter') ||
    id.includes('crab');
  const isDragon =
    id.includes('dragon') ||
    id.includes('wyrm') ||
    id.includes('drake') ||
    id.includes('hydra');
  const isSlime = id.includes('slime') || id.includes('rotworm') || id.includes('mireworm');
  const isKraken = id.includes('kraken');

  return (
    <svg
      ref={svgRef}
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

      {isRedesigned && bakedUrl ? (
        <image
          href={bakedUrl}
          x="3"
          y="3"
          width="58"
          height="58"
          preserveAspectRatio="xMidYMid meet"
        />
      ) : isVespera ? (
        <g>
          <circle cx="32" cy="24" r="18" fill="none" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="4 2" />
          <path d="M13 55 L20 26 L44 26 L51 55 Z" fill="#581c87" stroke="#f0abfc" strokeWidth="1.4" />
          <polygon points="32,7 22,22 42,22" fill="#3b0764" stroke="#facc15" strokeWidth="1.4" />
          <circle cx="32" cy="31" r="9.5" fill="#e2e8f0" stroke="#991b1b" strokeWidth="1.4" />
          <circle cx="28.5" cy="30.5" r="2.2" fill="#f43f5e" />
          <circle cx="35.5" cy="30.5" r="2.2" fill="#f43f5e" />
          <polygon points="48,14 52,20 48,26 44,20" fill="#f43f5e" stroke="#fef08a" strokeWidth="1" />
        </g>
      ) : isIronfistGiant ? (
        <g>
          <path d="M13 56 L17 37 L47 37 L51 56 Z" fill={secondary} stroke={accent} strokeWidth="1.5" />
          <circle cx="32" cy="27" r="13.5" fill={primary} stroke="#1c1917" strokeWidth="1.6" />
          {id === 'ironfist_warlord' && (
            <path d="M19 20 L14 9 L24 16 M45 20 L50 9 L40 16" fill={accent} stroke="#1c1917" strokeWidth="1.2" />
          )}
          <path d="M22 20 Q32 16 42 20" stroke="#1c1917" strokeWidth="3" strokeLinecap="round" fill="none" />
          <circle cx="32" cy="25.5" r="4.5" fill="#fef3c7" stroke="#1c1917" strokeWidth="1.3" />
          <circle cx="32" cy="25.5" r="2.3" fill={accent} />
          <polygon points="24,36 27,31 30,36" fill="#f5f5f4" />
          <polygon points="34,36 37,31 40,36" fill="#f5f5f4" />
        </g>
      ) : isWasp ? (
        <g>
          <ellipse cx="19" cy="23" rx="9" ry="5" transform="rotate(-24 19 23)" fill="#fef3c7" opacity="0.6" stroke="#fde68a" />
          <ellipse cx="45" cy="23" rx="9" ry="5" transform="rotate(24 45 23)" fill="#fef3c7" opacity="0.6" stroke="#fde68a" />
          <ellipse cx="32" cy="39" rx="9" ry="12" fill={primary} stroke={secondary} strokeWidth="1.6" />
          <path d="M24 36 H40 M24 42 H40" stroke={secondary} strokeWidth="2.5" />
          <circle cx="32" cy="24" r="7.5" fill={secondary} stroke={accent} strokeWidth="1.4" />
          <circle cx="29" cy="23" r="2.2" fill={accent} />
          <circle cx="35" cy="23" r="2.2" fill={accent} />
          <polygon points="32,51 29.5,58 34.5,58" fill="#fb923c" />
        </g>
      ) : isWisp ? (
        <g>
          <circle cx="32" cy="31" r="17" fill={accent} opacity="0.18" />
          <path d="M18 47 Q19 16 32 12 Q45 16 46 47 Q38 42 32 49 Q26 42 18 47 Z" fill={primary} stroke={accent} strokeWidth="1.6" />
          <circle cx="28" cy="28" r="2.5" fill={accent} />
          <circle cx="36" cy="28" r="2.5" fill={accent} />
          <circle cx="32" cy="37" r="3.5" fill="#ffffff" opacity="0.7" />
        </g>
      ) : isCathedralCleric ? (
        <g>
          <path d="M15 55 L19 36 L45 36 L49 55 Z" fill={secondary} stroke={accent} strokeWidth="1.2" />
          <path d="M19 37 Q19 13 32 10 Q45 13 45 37 Z" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <ellipse cx="32" cy="29" rx="7.5" ry="9" fill="#090c12" />
          <circle cx="29" cy="28" r="2.2" fill={accent} />
          <circle cx="35" cy="28" r="2.2" fill={accent} />
          <path d="M32 39 V49 M28 43 H36" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ) : isVampire ? (
        <g>
          <polygon points="12,24 22,36 16,52" fill={secondary} stroke="#ef4444" strokeWidth="1.2" />
          <polygon points="52,24 42,36 48,52" fill={secondary} stroke="#ef4444" strokeWidth="1.2" />
          <path d="M18 55 L22 36 L42 36 L46 55 Z" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <circle cx="32" cy="26" r="10.5" fill="#e2e8f0" stroke="#18181b" strokeWidth="1.5" />
          <circle cx="28" cy="25" r="2.2" fill={accent} />
          <circle cx="36" cy="25" r="2.2" fill={accent} />
          <polygon points="28,32 29.5,37 31,32" fill="#f8fafc" />
          <polygon points="33,32 34.5,37 36,32" fill="#f8fafc" />
        </g>
      ) : isMinotaur ? (
        <g>
          <path d="M22 21 Q10 17 12 7" fill="none" stroke="#fef3c7" strokeWidth="4" strokeLinecap="round" />
          <path d="M42 21 Q54 17 52 7" fill="none" stroke="#fef3c7" strokeWidth="4" strokeLinecap="round" />
          <path d="M16 55 L20 37 L44 37 L48 55 Z" fill={secondary} stroke={accent} strokeWidth="1.3" />
          <path d="M21 20 L43 20 L41 41 L32 46 L23 41 Z" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="27" cy="28" r="2.3" fill={accent} />
          <circle cx="37" cy="28" r="2.3" fill={accent} />
          <circle cx="32" cy="39" r="3" fill="none" stroke="#facc15" strokeWidth="2" />
        </g>
      ) : isGolem ? (
        <g>
          <polygon points="16,54 12,35 20,24 44,24 52,35 48,54" fill={secondary} stroke={primary} strokeWidth="1.6" />
          <polygon points="23,13 41,13 44,28 32,33 20,28" fill={primary} stroke={accent} strokeWidth="1.5" />
          <rect x="25" y="20" width="5" height="3.2" rx="1" fill={accent} />
          <rect x="34" y="20" width="5" height="3.2" rx="1" fill={accent} />
          <path d="M24 38 L32 44 L40 38" fill="none" stroke={accent} strokeWidth="2.2" />
        </g>
      ) : isGoblin ? (
        <g>
          <polygon points="20,26 7,20 18,33" fill={primary} stroke={secondary} strokeWidth="1.3" />
          <polygon points="44,26 57,20 46,33" fill={primary} stroke={secondary} strokeWidth="1.3" />
          <path d="M18 55 L22 39 L42 39 L46 55 Z" fill={secondary} />
          <circle cx="32" cy="29" r="11" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <circle cx="27" cy="28" r="2.5" fill={accent} />
          <circle cx="37" cy="28" r="2.5" fill={accent} />
          <polygon points="29,34 35,34 32,39" fill={secondary} />
        </g>
      ) : isCorsairOrBrigand ? (
        <g>
          <path d="M16 55 L20 38 L44 38 L48 55 Z" fill={secondary} stroke={accent} strokeWidth="1.2" />
          <circle cx="32" cy="29" r="11" fill={primary} stroke="#1c1917" strokeWidth="1.4" />
          <path d="M16 23 Q32 13 48 23 L43 13 L21 13 Z" fill={secondary} stroke={accent} strokeWidth="1.3" />
          <circle cx="27.5" cy="28.5" r="2.2" fill={accent} />
          <circle cx="36.5" cy="28.5" r="2.2" fill={accent} />
          <path d="M24 35 Q32 39 40 35" fill="none" stroke={secondary} strokeWidth="2" />
        </g>
      ) : isCrocOrReptile ? (
        <g>
          <path d="M16 55 L21 38 L43 38 L48 55 Z" fill={secondary} />
          <path d="M20 18 L44 18 L46 37 L32 47 L18 37 Z" fill={primary} stroke={secondary} strokeWidth="1.6" />
          <circle cx="26" cy="26" r="2.6" fill={accent} />
          <circle cx="38" cy="26" r="2.6" fill={accent} />
          <path d="M23 37 L26 42 L29 37 L32 42 L35 37 L38 42 L41 37" fill="none" stroke="#f8fafc" strokeWidth="1.6" />
        </g>
      ) : isVulture ? (
        <g>
          <path d="M8 28 Q18 14 26 28 M56 28 Q46 14 38 28" fill="none" stroke={secondary} strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="32" cy="28" r="10.5" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <polygon points="32,29 27,37 32,46 37,37" fill={accent} />
          <circle cx="28" cy="26" r="2.2" fill={accent} />
          <circle cx="36" cy="26" r="2.2" fill={accent} />
        </g>
      ) : isGhoul ? (
        <g>
          <path d="M16 55 L20 38 L44 38 L48 55 Z" fill={secondary} />
          <circle cx="32" cy="28" r="12" fill={primary} stroke={secondary} strokeWidth="1.6" />
          <circle cx="27" cy="27" r="2.7" fill="#090c12" />
          <circle cx="37" cy="27" r="2.7" fill="#090c12" />
          <circle cx="27" cy="27" r="1.4" fill={accent} />
          <circle cx="37" cy="27" r="1.4" fill={accent} />
          <rect x="26" y="34" width="12" height="5" rx="1.5" fill="#18181b" />
        </g>
      ) : isRat ? (
        <g>
          <path d="M44 45 Q54 42 53 26" fill="none" stroke="#9b726b" strokeWidth="3" strokeLinecap="round" />
          <circle cx="19" cy="19" r="7" fill="#6b5642" stroke="#362a20" strokeWidth="1.5" />
          <polygon points="15,14 19,17 14,20" fill="#0f0c08" />
          <circle cx="43" cy="19" r="7" fill="#6b5642" stroke="#362a20" strokeWidth="1.5" />
          <path d="M20 20 L42 20 L44 37 L32 49 L20 37 Z" fill="#594735" stroke="#241c15" strokeWidth="1.6" />
          <polygon points="27,44 29,51 31,44" fill="#e8dfc4" />
          <polygon points="33,44 35,51 37,44" fill="#e8dfc4" />
          <circle cx="32" cy="43" r="3" fill="#b45349" />
          <circle cx="26" cy="30" r="2.6" fill="#ff3b3b" />
          <circle cx="38" cy="30" r="2.6" fill="#ff3b3b" />
        </g>
      ) : isOrcOrTroll ? (
        <g>
          <rect x="46" y="10" width="3" height="36" fill="#3b2f26" />
          <polygon points="48,12 58,15 58,31 53,27 48,31" fill={secondary} stroke="#1c1917" strokeWidth="1" />
          <path d="M16 54 L20 38 L44 38 L48 54 Z" fill={secondary} stroke="#161a20" strokeWidth="1.4" />
          <circle cx="32" cy="29" r="13" fill={primary} stroke="#132310" strokeWidth="1.6" />
          <line x1="23" y1="21" x2="29" y2="27" stroke="#854d45" strokeWidth="2.2" />
          <circle cx="27" cy="28" r="2.3" fill={accent} />
          <circle cx="37" cy="28" r="2.3" fill={accent} />
          <polygon points="23,37 25,29 28,37" fill="#e8dfc4" />
          <polygon points="36,37 39,29 41,37" fill="#e8dfc4" />
        </g>
      ) : isCaveTroll ? (
        <g>
          <ellipse cx="32" cy="26" rx="18" ry="13" fill="#3e5c29" stroke="#211c14" strokeWidth="1.6" />
          <path d="M16 54 L20 36 L44 36 L48 54 Z" fill="#594e38" stroke="#211c14" strokeWidth="1.6" />
          <circle cx="32" cy="30" r="12" fill="#73654a" stroke="#211c14" strokeWidth="1.5" />
          <ellipse cx="18" cy="31" rx="4" ry="7" fill="#594e38" />
          <ellipse cx="46" cy="31" rx="4" ry="7" fill="#594e38" />
          <rect x="23" y="24" width="18" height="4" rx="1.5" fill="#3b3324" />
          <circle cx="27" cy="30" r="2.2" fill="#facc15" />
          <circle cx="37" cy="30" r="2.2" fill="#facc15" />
          <rect x="47" y="16" width="10" height="12" rx="2" fill="#4f5763" stroke="#1c2026" strokeWidth="1.4" />
        </g>
      ) : isSkeletonWarrior ? (
        <g>
          <path d="M15 54 L21 38 L43 38 L49 54 Z" fill={secondary} />
          <circle cx="32" cy="28" r="12" fill={primary} stroke="#2d271f" strokeWidth="1.6" />
          <path d="M19 25 L45 25 L41 13 L23 13 Z" fill="#515a66" stroke="#1d2128" strokeWidth="1.4" />
          <polygon points="32,7 29,14 35,14" fill={accent} />
          <rect x="24" y="26" width="6" height="5" rx="1" fill="#18120c" />
          <rect x="34" y="26" width="6" height="5" rx="1" fill="#18120c" />
          <circle cx="27" cy="28.5" r="2.2" fill={accent} />
          <circle cx="37" cy="28.5" r="2.2" fill={accent} />
          <path d="M26 37 L38 37" stroke="#2d271f" strokeWidth="2" />
        </g>
      ) : isShadowDemon ? (
        <g>
          <polygon points="8,36 19,20 21,42" fill={secondary} stroke="#0e070b" strokeWidth="1.2" />
          <polygon points="56,36 45,20 43,42" fill={secondary} stroke="#0e070b" strokeWidth="1.2" />
          <path d="M22 22 Q10 10 18 6" fill="none" stroke="#201d29" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M42 22 Q54 10 46 6" fill="none" stroke="#201d29" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M19 28 L32 16 L45 28 L42 46 L22 46 Z" fill={primary} stroke="#120508" strokeWidth="1.6" />
          <circle cx="27" cy="29" r="2.6" fill={accent} />
          <circle cx="37" cy="29" r="2.6" fill={accent} />
          <polygon points="32,42 28,48 32,54 36,48" fill={accent} stroke="#facc15" strokeWidth="1" />
        </g>
      ) : isScarab ? (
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
          <path d="M13 48 Q32 34 51 48 Z" fill="#909aa3" opacity="0.85" />
          <polygon points="21,28 17,9 29,22" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <polygon points="43,28 47,9 35,22" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <path d="M20 26 L44 26 L41 44 L32 52 L23 44 Z" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <polygon points="32,34 25,44 39,44" fill={secondary} />
          <line x1="36" y1="30" x2="43" y2="38" stroke="#9f6b64" strokeWidth="2" />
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
          <path d="M17 44 L21 15 L43 15 L47 44 Z" fill="#1d4ed8" stroke="#ca8a28" strokeWidth="1.4" />
          <circle cx="32" cy="31" r="14" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <path d="M19 25 L45 29 M18 33 L45 37 M21 40 L43 42" stroke={secondary} strokeWidth="2" />
          <polygon points="32,8 29,16 35,16" fill="#ca8a28" />
          <rect x="24" y="27" width="16" height="6" rx="2" fill="#18120c" />
          <circle cx="28" cy="30" r="2.2" fill={accent} />
          <circle cx="36" cy="30" r="2.2" fill={accent} />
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
          <ellipse cx="32" cy="37" rx="13" ry="12" fill={primary} stroke={secondary} strokeWidth="1.5" />
          <polygon points="27,34 37,34 32,39 37,44 27,44 32,39" fill="#ef4444" />
          <circle cx="27" cy="27" r="2.1" fill={accent} />
          <circle cx="37" cy="27" r="2.1" fill={accent} />
          <circle cx="30" cy="25" r="1.4" fill={accent} />
          <circle cx="34" cy="25" r="1.4" fill={accent} />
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

