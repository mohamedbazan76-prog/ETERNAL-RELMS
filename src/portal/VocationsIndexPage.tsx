import React from 'react';
import { Shield, Flame, Leaf, Crosshair, ChevronRight, Swords, Sparkles, Zap } from 'lucide-react';
import { VOCATIONS, type VocationId } from '../shared/gameData';
import { PageBannerHeader } from './portalHelpers';

interface VocationsIndexPageProps {
  onNavigate: (path: string) => void;
}

const VOC_LIST: { id: VocationId; icon: React.ReactNode; badgeColor: string; bgGradient: string }[] = [
  {
    id: 'knight',
    icon: <Shield className="h-7 w-7 text-amber-300" />,
    badgeColor: 'border-amber-500/50 bg-amber-950/40 text-amber-300',
    bgGradient: 'from-amber-950/30 via-[#0e131d] to-[#0b0e14]',
  },
  {
    id: 'sorcerer',
    icon: <Flame className="h-7 w-7 text-orange-400" />,
    badgeColor: 'border-orange-500/50 bg-orange-950/40 text-orange-300',
    bgGradient: 'from-orange-950/30 via-[#0e131d] to-[#0b0e14]',
  },
  {
    id: 'druid',
    icon: <Leaf className="h-7 w-7 text-emerald-400" />,
    badgeColor: 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300',
    bgGradient: 'from-emerald-950/30 via-[#0e131d] to-[#0b0e14]',
  },
  {
    id: 'paladin',
    icon: <Crosshair className="h-7 w-7 text-yellow-300" />,
    badgeColor: 'border-yellow-500/50 bg-yellow-950/40 text-yellow-300',
    bgGradient: 'from-yellow-950/30 via-[#0e131d] to-[#0b0e14]',
  },
];

export const VocationsIndexPage: React.FC<VocationsIndexPageProps> = ({ onNavigate }) => {
  return (
    <div>
      <PageBannerHeader
        kicker="Character Vocations"
        title="Choose Your Path in Eldoria"
        subtitle="Explore the four disciplined classes of Eternal Realms, their progression stats, combat spell grimoires, exclusive weapons, and specialized gear."
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="grid gap-6 md:grid-cols-2">
          {VOC_LIST.map(({ id, icon, badgeColor, bgGradient }) => {
            const voc = VOCATIONS[id];
            return (
              <div
                key={id}
                className={`group relative rounded-2xl border border-slate-800 bg-gradient-to-br ${bgGradient} p-6 sm:p-8 shadow-xl transition-all duration-300 hover:border-[#c5a059]/50 hover:shadow-2xl`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border ${badgeColor} shadow-inner`}>
                      {icon}
                    </div>
                    <div>
                      <h2 className="font-display text-2xl font-bold tracking-wide text-[#fff7e6] group-hover:text-[#f6d365] transition-colors">
                        {voc.name}
                      </h2>
                      <p className="text-xs uppercase tracking-widest text-[#cbbda4]">
                        {voc.title}
                      </p>
                    </div>
                  </div>
                  <span className={`rounded-full border px-3 py-1 font-mono-num text-xs font-semibold ${badgeColor}`}>
                    Primary: {voc.primarySkill.toUpperCase()}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#d5cab6]">
                  {voc.description}
                </p>

                <div className="mt-6 grid grid-cols-4 gap-2 font-mono-num text-center text-xs">
                  <div className="rounded-xl border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Base HP</div>
                    <div className="mt-0.5 font-bold text-red-400">{voc.baseHp}</div>
                    <div className="text-[9px] text-slate-500">+{voc.hpPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Base MP</div>
                    <div className="mt-0.5 font-bold text-sky-400">{voc.baseMp}</div>
                    <div className="text-[9px] text-slate-500">+{voc.mpPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Capacity</div>
                    <div className="mt-0.5 font-bold text-amber-300">{voc.baseCap}</div>
                    <div className="text-[9px] text-slate-500">+{voc.capPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-xl border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Spells</div>
                    <div className="mt-0.5 font-bold text-[#f6d365]">{voc.spells.length}</div>
                    <div className="text-[9px] text-slate-500">Grimoire</div>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/vocations/${id}`)}
                    className="flex items-center gap-1.5 font-display text-sm font-bold text-[#f6d365] hover:text-[#ffe189]"
                  >
                    <span>View Complete Guide &amp; Database</span>
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/play`)}
                    className="rounded-lg bg-[#c5a059] px-3.5 py-1.5 font-display text-xs font-bold text-[#090c12] hover:bg-[#d4af37]"
                  >
                    Play as {voc.name}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
