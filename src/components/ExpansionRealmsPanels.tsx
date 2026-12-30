import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Flame, Home, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import { ITEMS } from '../shared/gameData';
import type {
  ActiveWorldEvent,
  ExpansionQuestDef,
  RepeatableTaskDef,
} from '../shared/expansionQuestsEvents';
import {
  computeHouseSellRefund,
  type FurnitureCatalogDef,
  type HouseDefinition,
  type HouseOwnershipRecord,
  type HouseVisitorAccessMode,
  type PlacedFurnitureItem,
  type PremiumStatusSnapshot,
} from '../shared/housingPremium';
import { portalApi } from '../services/portalApi';
import { getCurrentFirebaseIdToken } from '../services/firebasePremium';

interface ExpansionQuestsPanelProps {
  characterId: string;
  characterLevel: number;
  hasPortalAccount: boolean;
  onClaimSuccess?: () => void;
}

export const ExpansionQuestsAndEventsPanel: React.FC<ExpansionQuestsPanelProps> = ({
  characterId,
  characterLevel,
  hasPortalAccount,
  onClaimSuccess,
}) => {
  const [subTab, setSubTab] = useState<'campaigns' | 'daily' | 'events'>('campaigns');
  const [quests, setQuests] = useState<ExpansionQuestDef[]>([]);
  const [dailyTasks, setDailyTasks] = useState<RepeatableTaskDef[]>([]);
  const [weeklyTasks, setWeeklyTasks] = useState<RepeatableTaskDef[]>([]);
  const [worldEvents, setWorldEvents] = useState<ActiveWorldEvent[]>([]);
  const [progress, setProgress] = useState<{
    dayKey: string;
    weekKey: string;
    quests: Record<string, { kills: number; claimed: boolean }>;
    daily: Record<string, { kills: number; claimed: boolean }>;
    weekly: Record<string, { kills: number; claimed: boolean }>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await portalApi.getExpansionOverview();
      setQuests(ov.quests || []);
      setDailyTasks(ov.dailyTasks || []);
      setWeeklyTasks(ov.weeklyTasks || []);
      setWorldEvents(ov.worldEvents || []);
      if (hasPortalAccount) {
        const pr = await portalApi.getExpansionProgress().catch(() => null);
        if (pr) {
          setProgress(pr.progress);
          setWorldEvents(pr.worldEvents || ov.worldEvents || []);
        }
      }
    } catch {
      // ignore transient offline state
    } finally {
      setLoading(false);
    }
  }, [hasPortalAccount]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleClaim = async (kind: 'quest' | 'daily' | 'weekly', taskId: string) => {
    setClaimingId(taskId);
    setStatusMsg(null);
    try {
      const res = await portalApi.claimExpansionTask({ kind, taskId, characterId });
      setProgress(res.progress);
      setStatusMsg(`Claimed +${res.rewardXp} XP and +${res.rewardGold} gp!`);
      onClaimSuccess?.();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to claim reward');
    } finally {
      setClaimingId(null);
    }
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  };

  return (
    <div className="space-y-3" data-testid="expansion-quests-panel">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'campaigns', label: `Campaigns (${quests.length || 20})` },
            { id: 'daily', label: 'Daily & Weekly' },
            { id: 'events', label: `World Events (${worldEvents.filter((e) => e.active).length} Live)` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-[#b8914c] text-[#0d1117]'
                : 'border border-slate-700 bg-[#121926] text-slate-300 hover:border-slate-500'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-lg border border-amber-500/40 bg-[#1c180f] px-3 py-1.5 text-xs text-amber-200">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-400 py-4 text-center">Loading Realm Chronicles...</div>
      ) : subTab === 'campaigns' ? (
        <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
          {quests.map((q) => {
            const p = progress?.quests?.[q.id] || { kills: 0, claimed: false };
            const pct = Math.min(100, Math.round((p.kills / q.targetCount) * 100));
            const canClaim = hasPortalAccount && !p.claimed && p.kills >= q.targetCount;
            return (
              <div
                key={q.id}
                data-testid={`exp-quest-${q.id}`}
                className="rounded-xl border border-slate-700/80 bg-[#141c29] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#f6d365] truncate">{q.title}</span>
                  <span className="shrink-0 font-mono-num text-[10px] text-slate-400">
                    Lv.{q.minLevel}–{q.maxLevel} · {q.zone}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300">{q.objective}</p>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#b8914c] to-emerald-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-300">
                    {Math.min(p.kills, q.targetCount)}/{q.targetCount}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px]">
                  <span className="font-mono-num text-amber-200/90">
                    +{q.rewardXp} XP · +{q.rewardGold} gp
                    {q.rewardItemId ? ` · ${q.rewardItemQty || 1}x ${ITEMS[q.rewardItemId]?.name || q.rewardItemId}` : ''}
                  </span>
                  {p.claimed ? (
                    <span className="rounded bg-emerald-950/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Claimed
                    </span>
                  ) : canClaim ? (
                    <button
                      type="button"
                      disabled={claimingId === q.id}
                      onClick={() => void handleClaim('quest', q.id)}
                      className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-bold text-[#051a0f]"
                    >
                      Claim
                    </button>
                  ) : characterLevel < q.minLevel ? (
                    <span className="text-[10px] text-slate-500">Rec. Lv.{q.minLevel}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : subTab === 'daily' ? (
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {[...dailyTasks, ...weeklyTasks].map((task) => {
            const bucket = task.cadence === 'daily' ? progress?.daily : progress?.weekly;
            const p = bucket?.[task.id] || { kills: 0, claimed: false };
            const pct = Math.min(100, Math.round((p.kills / task.targetCount) * 100));
            const canClaim = hasPortalAccount && !p.claimed && p.kills >= task.targetCount;
            return (
              <div
                key={task.id}
                className="rounded-xl border border-slate-700/80 bg-[#141c29] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                        task.cadence === 'daily'
                          ? 'bg-sky-950/80 text-sky-300 border border-sky-500/40'
                          : 'bg-purple-950/80 text-purple-300 border border-purple-500/40'
                      }`}
                    >
                      {task.cadence}
                    </span>
                    <span className="text-xs font-bold text-white truncate">{task.title}</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-400">Lv.{task.minLevel}+</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-400 to-amber-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-300">
                    {Math.min(p.kills, task.targetCount)}/{task.targetCount}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-mono-num text-amber-200">
                    +{task.rewardXp} XP · +{task.rewardGold} gp
                  </span>
                  {p.claimed ? (
                    <span className="text-emerald-300 text-[10px] font-semibold">Claimed</span>
                  ) : canClaim ? (
                    <button
                      type="button"
                      disabled={claimingId === task.id}
                      onClick={() => void handleClaim(task.cadence, task.id)}
                      className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[10.5px] font-bold text-[#051a0f]"
                    >
                      Claim
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {worldEvents.map((ev) => (
            <div
              key={ev.def.id}
              data-testid={`world-event-${ev.def.id}`}
              className={`rounded-xl border p-3 space-y-1.5 ${
                ev.active
                  ? 'border-amber-400/65 bg-[#20190d]'
                  : 'border-slate-700/80 bg-[#141c29]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#f6d365]">
                  <Flame className={`h-3.5 w-3.5 ${ev.active ? 'text-amber-400' : 'text-slate-500'}`} />
                  <span>{ev.def.title}</span>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold font-mono-num ${
                    ev.active
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {ev.active
                    ? `LIVE · ${formatCountdown(ev.remainingSec)}`
                    : `In ${formatCountdown(ev.startsInSec)}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{ev.def.description}</p>
              <div className="text-[10.5px] font-mono-num text-amber-200">
                Zone: {ev.def.zone} (Floor {ev.def.floor}) · {Math.round(ev.def.bonusXpMult * 100)}% XP ·{' '}
                {Math.round(ev.def.bonusGoldMult * 100)}% Gold
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface HousingPanelProps {
  characterId: string;
  characterGold: number;
  hasPortalAccount: boolean;
  backpackItemIds?: string[];
  onBalanceChanged?: () => void;
}

export const HousingAndDecorPanel: React.FC<HousingPanelProps> = ({
  characterId,
  characterGold,
  hasPortalAccount,
  backpackItemIds,
  onBalanceChanged,
}) => {
  const [definitions, setDefinitions] = useState<HouseDefinition[]>([]);
  const [records, setRecords] = useState<HouseOwnershipRecord[]>([]);
  const [catalog, setCatalog] = useState<FurnitureCatalogDef[]>([]);
  const [districtFilter, setDistrictFilter] = useState<'all' | 'eldoria' | 'frozen_harbor'>('all');
  const [decoratingId, setDecoratingId] = useState<string | null>(null);
  const [draftFurniture, setDraftFurniture] = useState<PlacedFurnitureItem[]>([]);
  const [selectedFurnUid, setSelectedFurnUid] = useState<string | null>(null);
  const [visitorMode, setVisitorMode] = useState<HouseVisitorAccessMode>('private');
  const [visitorNamesText, setVisitorNamesText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [chestItems, setChestItems] = useState<Array<{ itemId: string; itemName: string; qty: number }>>([]);
  const [chestMaxSlots, setChestMaxSlots] = useState(24);

  const loadHouseChest = useCallback(async (houseId: string) => {
    try {
      const res = await portalApi.getHouseChest(houseId);
      setChestItems(res.chest?.items || []);
      setChestMaxSlots(res.maxSlots || 24);
    } catch {
      setChestItems([]);
    }
  }, []);

  useEffect(() => {
    if (!decoratingId || !hasPortalAccount) return;
    void loadHouseChest(decoratingId);
    const onChestUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ houseId?: string }>).detail;
      if (!detail?.houseId || detail.houseId === decoratingId) {
        void loadHouseChest(decoratingId);
      }
    };
    window.addEventListener('er:house-chest-updated', onChestUpdated);
    return () => window.removeEventListener('er:house-chest-updated', onChestUpdated);
  }, [decoratingId, hasPortalAccount, loadHouseChest]);

  const handleChestWithdraw = async (itemId: string) => {
    if (!decoratingId) return;
    setBusy(true);
    try {
      await portalApi.updateHouseChest(decoratingId, {
        action: 'withdraw',
        itemId,
        qty: 1,
        characterId,
      });
      await loadHouseChest(decoratingId);
      setMsg('Withdrew 1 item from house storage chest.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to withdraw item.');
    } finally {
      setBusy(false);
    }
  };

  const ownedRelics = React.useMemo(() => new Set(backpackItemIds || []), [backpackItemIds]);

  const loadHouses = useCallback(async () => {
    try {
      const res = await portalApi.listHouses();
      setDefinitions(res.definitions || []);
      setRecords(res.records || []);
      setCatalog(res.furnitureCatalog || []);
    } catch {
      // ignore offline state
    }
  }, []);

  useEffect(() => {
    void loadHouses();
  }, [loadHouses]);

  const handleBuyHouse = async (houseId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await portalApi.buyHouse(houseId, characterId);
      setMsg(`Purchased deed! Remaining carried gold: ${res.remainingGold} gp.`);
      await loadHouses();
      onBalanceChanged?.();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to purchase house.');
    } finally {
      setBusy(false);
    }
  };

  const handleSellHouse = async (houseId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await portalApi.sellHouse(houseId);
      setDecoratingId(null);
      setMsg(`Sold house for ${res.refundGold} gp refund.`);
      await loadHouses();
      onBalanceChanged?.();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to sell house.');
    } finally {
      setBusy(false);
    }
  };

  const openDecorate = (def: HouseDefinition, rec?: HouseOwnershipRecord) => {
    setDecoratingId(def.id);
    const items = rec?.furniture ? [...rec.furniture] : [];
    setDraftFurniture(items);
    setSelectedFurnUid(items[0]?.uid || null);
    setVisitorMode(rec?.visitorAccessMode || 'private');
    setVisitorNamesText(Array.isArray(rec?.allowedVisitorNames) ? rec!.allowedVisitorNames.join(', ') : '');
    setMsg(null);
  };

  const handleAddFurniture = (def: HouseDefinition, item: FurnitureCatalogDef) => {
    if (item.unlockedByItemId && !ownedRelics.has(item.unlockedByItemId)) {
      const itemName = ITEMS[item.unlockedByItemId]?.name || item.unlockedByItemId;
      setMsg(`Requires collectible drop "${itemName}" in your backpack.`);
      return;
    }
    if (draftFurniture.length >= def.maxFurniture) {
      setMsg(`House limit (${def.maxFurniture} items) reached.`);
      return;
    }
    const cx = Number(((def.minX + def.maxX) / 2).toFixed(2));
    const cz = Number(((def.minZ + def.maxZ) / 2).toFixed(2));
    const uid = `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const nextItem: PlacedFurnitureItem = { uid, itemId: item.id, x: cx, z: cz, rotationDeg: 0 };
    setDraftFurniture((prev) => [...prev, nextItem]);
    setSelectedFurnUid(uid);
  };

  const handleSaveFurniture = async () => {
    if (!decoratingId) return;
    setBusy(true);
    setMsg(null);
    try {
      await portalApi.saveHouseFurniture(decoratingId, draftFurniture);
      setMsg('House interior layout saved persistently.');
      await loadHouses();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not save furniture layout.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVisitors = async () => {
    if (!decoratingId) return;
    setBusy(true);
    setMsg(null);
    try {
      const names = visitorNamesText
        .split(',')
        .map((n) => n.trim())
        .filter((n) => n.length >= 2);
      await portalApi.saveHouseVisitors(decoratingId, visitorMode, names);
      setMsg('Visitor access rules updated.');
      await loadHouses();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not update visitor rules.');
    } finally {
      setBusy(false);
    }
  };

  const activeDef = definitions.find((d) => d.id === decoratingId) || null;
  const visibleDefinitions = definitions.filter((def) => {
    if (districtFilter === 'frozen_harbor') return def.id.startsWith('frozen_house_');
    if (districtFilter === 'eldoria') return !def.id.startsWith('frozen_house_');
    return true;
  });

  return (
    <div className="space-y-3" data-testid="housing-panel">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#f6d365]">
          <Home className="h-4 w-4" />
          <span>Realm Real Estate &amp; Decoration</span>
        </div>
        <span className="font-mono-num text-[11px] text-amber-300">Gold: {characterGold} gp</span>
      </div>

      {msg && (
        <div className="rounded-lg border border-amber-500/40 bg-[#1c180f] px-3 py-1.5 text-xs text-amber-200">
          {msg}
        </div>
      )}

      {!hasPortalAccount && (
        <div className="rounded-xl border border-slate-700 bg-[#141c28] p-2.5 text-xs text-slate-300">
          Sign in with an Eternal Realms or Google account to buy Eldoria deeds & decorate interiors.
        </div>
      )}

      {activeDef ? (
        <div className="rounded-xl border border-[#b8914c]/50 bg-[#141c29] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[#f6d365]">{activeDef.name} — Decor Mode</div>
              <div className="text-[10.5px] text-slate-400">
                Tap room floor to move selected piece · {draftFurniture.length}/{activeDef.maxFurniture} items
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDecoratingId(null)}
              className="rounded-lg border border-slate-600 px-2.5 py-1 text-[11px] text-slate-300"
            >
              Back
            </button>
          </div>

          {/* Interactive Top-Down Room Grid */}
          <div
            role="grid"
            aria-label={`${activeDef.name} room layout grid`}
            onClick={(e) => {
              if (!selectedFurnUid) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const rx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
              const rz = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
              const nx = Number((activeDef.minX + rx * (activeDef.maxX - activeDef.minX)).toFixed(2));
              const nz = Number((activeDef.minZ + rz * (activeDef.maxZ - activeDef.minZ)).toFixed(2));
              setDraftFurniture((prev) =>
                prev.map((it) => (it.uid === selectedFurnUid ? { ...it, x: nx, z: nz } : it))
              );
            }}
            className="relative h-44 w-full cursor-crosshair rounded-lg border border-[#b8914c]/45 bg-[#0c111a] overflow-hidden"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(184,145,76,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(184,145,76,0.12) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            {draftFurniture.map((it) => {
              const leftPct = ((it.x - activeDef.minX) / Math.max(1, activeDef.maxX - activeDef.minX)) * 100;
              const topPct = ((it.z - activeDef.minZ) / Math.max(1, activeDef.maxZ - activeDef.minZ)) * 100;
              const cat = catalog.find((c) => c.id === it.itemId);
              const isSel = it.uid === selectedFurnUid;
              return (
                <button
                  key={it.uid}
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setSelectedFurnUid(it.uid);
                  }}
                  style={{ left: `${leftPct}%`, top: `${topPct}%`, transform: `translate(-50%, -50%) rotate(${it.rotationDeg}deg)` }}
                  className={`absolute rounded px-1.5 py-0.5 text-[9.5px] font-bold transition-colors ${
                    isSel
                      ? 'bg-[#f6d365] text-[#0d1117] ring-2 ring-white'
                      : 'bg-[#253147] text-amber-200 border border-[#b8914c]/50'
                  }`}
                  title={`${cat?.name || it.itemId} (${it.rotationDeg}°)`}
                >
                  {(cat?.name || it.itemId).slice(0, 8)} ↑
                </button>
              );
            })}
          </div>

          {selectedFurnUid && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraftFurniture((prev) =>
                    prev.map((it) =>
                      it.uid === selectedFurnUid ? { ...it, rotationDeg: (it.rotationDeg + 90) % 360 } : it
                    )
                  )
                }
                className="flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-600 bg-[#1a2436] px-2.5 text-[11px] text-white"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Rotate 90°
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftFurniture((prev) => prev.filter((it) => it.uid !== selectedFurnUid));
                  setSelectedFurnUid(null);
                }}
                className="flex min-h-[34px] items-center gap-1 rounded-lg border border-red-500/50 bg-red-950/40 px-2.5 text-[11px] text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveFurniture()}
                className="ml-auto min-h-[34px] rounded-lg bg-emerald-500 px-3 text-[11px] font-bold text-[#051a0f]"
              >
                Save Decor
              </button>
            </div>
          )}

          {!selectedFurnUid && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveFurniture()}
              className="w-full min-h-[34px] rounded-lg bg-emerald-500 px-3 text-[11px] font-bold text-[#051a0f]"
            >
              Save Decor Layout
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-1 max-h-40 overflow-y-auto pr-0.5">
            {catalog.map((f) => {
              const unlocked = !f.unlockedByItemId || ownedRelics.has(f.unlockedByItemId);
              const relicName = f.unlockedByItemId ? ITEMS[f.unlockedByItemId]?.name || f.unlockedByItemId : null;
              return (
                <button
                  key={f.id}
                  type="button"
                  disabled={!unlocked}
                  title={relicName ? (unlocked ? `Unlocked by ${relicName}` : `Requires drop: ${relicName}`) : f.name}
                  onClick={() => handleAddFurniture(activeDef, f)}
                  className={`flex flex-col items-start rounded-lg border px-2 py-1.5 text-left text-[10.5px] ${
                    unlocked
                      ? 'border-slate-700 bg-[#111722] text-slate-200 hover:border-[#b8914c]'
                      : 'border-sky-900/50 bg-[#0d131d] text-slate-500 opacity-65 cursor-not-allowed'
                  }`}
                >
                  <span className="w-full truncate font-medium">+ {f.name}</span>
                  {f.unlockedByItemId && (
                    <span className={`text-[9px] truncate ${unlocked ? 'text-sky-300' : 'text-amber-300/80'}`}>
                      {unlocked ? 'Relic Unlocked' : `Drop: ${relicName}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-slate-700/80 bg-[#0f1622] p-2.5 space-y-2">
            <div className="text-[11px] font-bold text-sky-200">Visitor Access Rules (Owner Only)</div>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'private', label: 'Private' },
                  { id: 'friends', label: 'Guest List' },
                  { id: 'public', label: 'Public' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVisitorMode(m.id)}
                  className={`flex-1 min-h-[30px] rounded-md text-[10.5px] font-bold transition-colors ${
                    visitorMode === m.id
                      ? 'bg-sky-500 text-[#04121f]'
                      : 'border border-slate-700 bg-[#141d2c] text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {visitorMode === 'friends' && (
              <input
                type="text"
                value={visitorNamesText}
                onChange={(e) => setVisitorNamesText(e.target.value)}
                placeholder="Allowed character names (comma separated)..."
                className="w-full rounded-md border border-slate-700 bg-[#090d14] px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-sky-400"
              />
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveVisitors()}
              className="w-full min-h-[32px] rounded-lg border border-sky-500/60 bg-sky-950/50 px-3 text-[11px] font-bold text-sky-200 disabled:opacity-50"
            >
              Save Visitor Rules
            </button>
          </div>

          {/* House Storage Chest (drag Backpack or ground items here) */}
          <div
            data-drop-house-chest={activeDef.id}
            data-testid="house-storage-chest"
            className="rounded-lg border border-dashed border-[#c5a059]/60 bg-[#0d1320] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#f6d365]">House Storage Chest</span>
              <span className="font-mono-num text-[10px] text-slate-400">
                {chestItems.length}/{chestMaxSlots} slots
              </span>
            </div>
            <div className="text-[10px] text-slate-400">
              Drag items from your Backpack or ground directly here to store them.
            </div>
            {chestItems.length === 0 ? (
              <div className="rounded border border-slate-800 bg-[#090d14] px-2 py-2 text-center text-[10.5px] text-slate-500">
                Empty storage chest
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1 max-h-[120px] overflow-y-auto">
                {chestItems.map((slot) => (
                  <div
                    key={slot.itemId}
                    className="flex items-center justify-between gap-1 rounded border border-slate-700/80 bg-[#141c29] px-2 py-1 text-[10px]"
                  >
                    <span className="truncate text-slate-200">
                      {slot.qty}× {ITEMS[slot.itemId]?.name || slot.itemName}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleChestWithdraw(slot.itemId)}
                      className="shrink-0 rounded bg-slate-700 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 hover:bg-slate-600"
                    >
                      Take
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Districts' },
                { id: 'eldoria', label: 'Eldoria' },
                { id: 'frozen_harbor', label: 'Frozen Harbor' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                data-testid={`house-district-${d.id}`}
                onClick={() => setDistrictFilter(d.id)}
                className={`flex-1 min-h-[30px] rounded-lg px-2 text-[10.5px] font-bold transition-colors ${
                  districtFilter === d.id
                    ? 'bg-[#b8914c] text-[#0d1117]'
                    : 'border border-slate-700 bg-[#121926] text-slate-300'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {visibleDefinitions.map((def) => {
              const rec = records.find((r) => r.houseId === def.id);
              const isOwned = Boolean(rec?.ownerAccountId);
              const ownedByMe = Boolean(rec?.ownerCharacterId && rec.ownerCharacterId === characterId);
              return (
                <div
                  key={def.id}
                  data-testid={`house-card-${def.id}`}
                  className="rounded-xl border border-slate-700/80 bg-[#141c29] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-[#f6d365] truncate">{def.name}</span>
                      {def.premiumRequired && (
                        <span className="shrink-0 rounded border border-sky-400/50 bg-sky-950/70 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                          30d Premium
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-slate-400">
                      {def.district} · Door ({def.doorX}, {def.doorZ})
                    </div>
                    <div className="text-[10.5px] font-mono-num text-slate-300 mt-0.5">
                      {isOwned
                        ? `Owner: ${rec?.ownerName || 'Citizen'} · ${rec?.furniture?.length || 0} props · ${rec?.visitorAccessMode || 'private'}`
                        : `Price: ${def.priceGold} gp · Rent ${def.rentWeeklyGold} gp/wk`}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isOwned && hasPortalAccount && (
                      <button
                        type="button"
                        disabled={busy || characterGold < def.priceGold}
                        onClick={() => void handleBuyHouse(def.id)}
                        className="min-h-[34px] rounded-lg bg-[#b8914c] px-2.5 text-[11px] font-bold text-[#0d1117] disabled:opacity-45"
                      >
                        Buy
                      </button>
                    )}
                    {ownedByMe && (
                      <>
                        <button
                          type="button"
                          onClick={() => openDecorate(def, rec)}
                          className="min-h-[34px] rounded-lg bg-sky-600/85 px-2.5 text-[11px] font-bold text-white"
                        >
                          Decorate
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSellHouse(def.id)}
                          title={`Sell for ${computeHouseSellRefund(def)} gp`}
                          className="min-h-[34px] rounded-lg border border-red-500/50 px-2 text-[11px] text-red-300"
                        >
                          Sell
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

interface PremiumPanelProps {
  hasPortalAccount: boolean;
  livePremiumStatus?: PremiumStatusSnapshot | null;
}

export const PremiumSanctumPanel: React.FC<PremiumPanelProps> = ({
  hasPortalAccount,
  livePremiumStatus,
}) => {
  const [status, setStatus] = useState<
    (PremiumStatusSnapshot & {
      canonicalAccountId?: string;
      unlockedPremiumCities?: string[];
      sanctumGate?: { name: string; floor: number; x: number; z: number; minLevel: number; description: string };
    }) | null
  >(null);
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [refreshBusy, setRefreshBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!hasPortalAccount) return;
    try {
      const res = await portalApi.getPremiumStatus();
      setStatus(res);
    } catch {
      // ignore unauthenticated
    }
  }, [hasPortalAccount]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus, livePremiumStatus?.syncVersion, livePremiumStatus?.active]);

  const effective = livePremiumStatus
    ? {
        ...status,
        ...livePremiumStatus,
        canonicalAccountId: status?.canonicalAccountId,
        unlockedPremiumCities: status?.unlockedPremiumCities,
        sanctumGate: status?.sanctumGate,
      }
    : status;

  const handleRefreshStatus = async () => {
    if (!hasPortalAccount) return;
    setRefreshBusy(true);
    setGateMsg(null);
    try {
      const idToken = await getCurrentFirebaseIdToken();
      const res = await portalApi.refreshPremiumStatus(idToken);
      setStatus(res);
      setGateMsg(
        res.active
          ? `Verified active (${res.daysRemaining}d left). All 5 Premium cities & Ice Continent unlocked.`
          : `Status verified: ${res.status === 'expired' ? 'Expired' : res.status === 'revoked' ? 'Revoked' : 'Free Account'}.`
      );
    } catch (err) {
      setGateMsg(err instanceof Error ? err.message : 'Unable to refresh Premium status right now.');
    } finally {
      setRefreshBusy(false);
    }
  };

  const handleTestGate = async () => {
    setGateMsg(null);
    try {
      const res = await portalApi.enterPremiumSanctum();
      setGateMsg(`Access Granted: Welcome to ${res.sanctum.name}!`);
    } catch (err) {
      setGateMsg(err instanceof Error ? err.message : 'Sanctum gate locked.');
    }
  };

  return (
    <div className="space-y-3" data-testid="premium-panel">
      <div className="rounded-xl border border-amber-400/50 bg-[#1d180e] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#f6d365]">
            <Crown className="h-4 w-4 text-amber-300" />
            <span>Eternal Realms Premium Account</span>
          </div>
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
              effective?.active
                ? 'bg-emerald-500/20 text-emerald-300'
                : effective?.status === 'expired'
                ? 'bg-amber-500/20 text-amber-300'
                : effective?.status === 'revoked'
                ? 'bg-rose-500/20 text-rose-300'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {effective?.active
              ? `ACTIVE · ${effective.daysRemaining}d left`
              : effective?.status === 'expired'
              ? 'EXPIRED'
              : effective?.status === 'revoked'
              ? 'REVOKED'
              : 'FREE ACCOUNT'}
          </span>
        </div>
        <p className="text-[11px] text-slate-300">
          Authoritative 30-day Premium unlocks the Ice Continent, Aurelion, Sylvaris, Azrakar, Frosthaven, Dreadmoor, Frozen Harbor housing, and Crown of Aether Sanctum.
        </p>
        {effective && (
          <div className="space-y-1 text-[10px] text-slate-300 border-t border-amber-500/20 pt-1.5">
            {effective.canonicalAccountId && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-400">Account ID</span>
                <span className="font-mono text-slate-200">{effective.canonicalAccountId}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {effective.expiresAtMs > 0
                  ? `${effective.active ? 'Expires' : 'Expired'} ${new Date(effective.expiresAtMs).toLocaleDateString()}`
                  : effective.planName || 'Standard Account'}
              </span>
              <span
                className={`font-semibold uppercase ${
                  effective.syncStatus === 'failed'
                    ? 'text-rose-400'
                    : effective.syncStatus === 'pending'
                    ? 'text-amber-300'
                    : 'text-cyan-300'
                }`}
              >
                Sync: {effective.syncStatus || 'synced'}
              </span>
            </div>
            {effective.lastSyncedAtMs ? (
              <div className="text-[10px] text-slate-400">
                Last synced: {new Date(effective.lastSyncedAtMs).toLocaleString()}
              </div>
            ) : null}
            {effective.lastSyncError ? (
              <div className="text-[10px] text-rose-300">
                Sync error: {effective.lastSyncError}
              </div>
            ) : null}
          </div>
        )}
        {!hasPortalAccount ? (
          <div className="text-[11px] text-amber-200/80">Sign in to inspect your Premium entitlement.</div>
        ) : (
          <div className="space-y-2">
            <div className="rounded-lg border border-slate-700 bg-[#111722] p-2.5 text-[11px] text-slate-200 space-y-1">
              <div className="flex items-center gap-1 font-semibold text-amber-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{effective?.sanctumGate?.name || 'Crown of Aether Sanctum'}</span>
              </div>
              <div className="text-slate-400">
                {effective?.sanctumGate?.description ||
                  'A gilded sanctuary overlooking Aetherport reserved for Premium adventurers.'}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="premium-refresh-status-btn"
                disabled={refreshBusy}
                onClick={() => void handleRefreshStatus()}
                className="min-h-[36px] rounded-lg border border-cyan-500/50 bg-cyan-950/40 px-3 text-xs font-semibold text-cyan-200 disabled:opacity-60"
              >
                {refreshBusy ? 'Refreshing...' : 'Refresh Status'}
              </button>
              <button
                type="button"
                data-testid="premium-test-gate-btn"
                onClick={() => void handleTestGate()}
                className="min-h-[36px] rounded-lg bg-[#b8914c] px-3 text-xs font-bold text-[#0d1117]"
              >
                Verify Sanctum Gate Access
              </button>
            </div>
            {gateMsg && (
              <div className="rounded-lg border border-slate-600 bg-[#0e141f] px-3 py-1.5 text-xs text-amber-200">
                {gateMsg}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
