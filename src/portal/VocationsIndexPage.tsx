import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ITEMS, VOCATIONS, type VocationId } from '../shared/gameData';
import { PLAYABLE_VOCATION_ORDER, getVocationDisplayName } from '../shared/portalCatalog';
import { getBreadcrumbTrail } from '../shared/portalShowcase';
import { ItemIcon } from '../components/ItemIcon';
import { PORTAL_MEDIA } from './mediaLibrary';
import { ArtworkFrame, VocationIllustration } from './PortalArtwork';
import { PageBannerHeader } from './portalHelpers';

interface VocationsIndexPageProps {
  onNavigate: (path: string) => void;
}

const VOC_ACCENTS: Record<VocationId, string> = {
  knight: 'from-amber-950/25 via-[#0e131d] to-[#0b0e14]',
  sorcerer: 'from-orange-950/25 via-[#0e131d] to-[#0b0e14]',
  druid: 'from-emerald-950/25 via-[#0e131d] to-[#0b0e14]',
  paladin: 'from-yellow-950/25 via-[#0e131d] to-[#0b0e14]',
};

export const VocationsIndexPage: React.FC<VocationsIndexPageProps> = ({ onNavigate }) => {
  return (
    <div>
      <PageBannerHeader
        kicker="Playable Classes"
        title="Knight, Mage, Druid & Paladin"
        subtitle="Master the four disciplined classes of Eternal Realms, comparing progression rates, spell grimoires, starting arsenals, and endgame gear."
        breadcrumbs={getBreadcrumbTrail('/vocations')}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0e131d] grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6">
            <ArtworkFrame
              src={PORTAL_MEDIA.guildBattleCamp.src}
              alt={PORTAL_MEDIA.guildBattleCamp.alt}
              mediaType="photo"
              showMediaTag
              scrim
              aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full"
            />
          </div>
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-center space-y-3">
            <div className="text-xs font-medium text-[#c5a059]">Four Calling Paths · Balanced Progression</div>
            <h2 className="font-display text-2xl font-bold text-[#fff7e6]">
              Distinct Combat Roles Across Land &amp; Abyss
            </h2>
            <p className="text-sm leading-relaxed text-[#cbbda4]">
              Every character forged in Eldoria chooses among four classic fantasy disciplines: armored Knights holding subterranean chokepoints, explosive Mages weaving flame and energy bursts, restorative Druids commanding frost and grove magic, and eagle-eyed Paladins kiting at maximum range.
            </p>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {PLAYABLE_VOCATION_ORDER.map((id) => {
            const voc = VOCATIONS[id];
            const displayName = getVocationDisplayName(id);
            const starterWeapon = ITEMS[voc.startingWeapon];
            const starterArmor = ITEMS[voc.startingArmor];

            return (
              <div
                key={id}
                className={`group relative rounded-xl border border-slate-800 bg-gradient-to-br ${VOC_ACCENTS[id]} p-6 sm:p-7 transition-colors hover:border-[#c5a059]/60`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <VocationIllustration vocationId={id} className="h-16 w-16 shrink-0" />
                    <div>
                      <div className="text-xs font-medium text-[#c5a059]">
                        {voc.title} · {voc.primaryWeaponLabel || voc.primarySkill.toUpperCase()}
                      </div>
                      <h2 className="mt-0.5 font-display text-2xl font-bold tracking-wide text-[#fff7e6] group-hover:text-[#f6d365] transition-colors">
                        {displayName}
                      </h2>
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#d5cab6]">
                  {voc.description}
                </p>

                <div className="mt-5 grid grid-cols-4 gap-2 font-mono-num text-center text-xs">
                  <div className="rounded-lg border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Base HP</div>
                    <div className="mt-0.5 font-bold text-red-400">{voc.baseHp}</div>
                    <div className="text-[9px] text-slate-500">+{voc.hpPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Base MP</div>
                    <div className="mt-0.5 font-bold text-sky-400">{voc.baseMp}</div>
                    <div className="text-[9px] text-slate-500">+{voc.mpPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Capacity</div>
                    <div className="mt-0.5 font-bold text-amber-300">{voc.baseCap}</div>
                    <div className="text-[9px] text-slate-500">+{voc.capPerLevel}/lvl</div>
                  </div>
                  <div className="rounded-lg border border-slate-800/80 bg-[#080c13] p-2.5">
                    <div className="text-[10px] text-slate-400">Spells</div>
                    <div className="mt-0.5 font-bold text-[#f6d365]">{voc.spells.length}</div>
                    <div className="text-[9px] text-slate-500">Grimoire</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  {starterWeapon && (
                    <span className="inline-flex items-center gap-1.5">
                      <ItemIcon itemId={starterWeapon.id} size={20} />
                      <span>{starterWeapon.name}</span>
                    </span>
                  )}
                  {starterArmor && (
                    <span className="inline-flex items-center gap-1.5">
                      <ItemIcon itemId={starterArmor.id} size={20} />
                      <span>{starterArmor.name}</span>
                    </span>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/vocations/${id}`)}
                    className="flex items-center gap-1.5 text-sm font-semibold text-[#f0cd7e] hover:text-[#ffe189]"
                  >
                    <span>View Complete Guide &amp; Gear</span>
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/play')}
                    className="rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-3.5 py-1.5 text-xs font-semibold text-[#080b10] hover:from-[#f7da95] hover:to-[#d2a552]"
                  >
                    Play as {displayName}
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
