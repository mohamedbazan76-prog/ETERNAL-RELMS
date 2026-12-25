import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Compass, MapPin, Search, Skull, Sword, X } from 'lucide-react';
import { searchRealmCodex, type CodexSearchResultKind } from '../shared/portalShowcase';

interface RealmSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

const KIND_LABELS: Record<CodexSearchResultKind, string> = {
  location: 'Region',
  creature: 'Creature',
  item: 'Item',
  quest: 'Quest',
  class: 'Class',
};

const KindIcon: React.FC<{ kind: CodexSearchResultKind }> = ({ kind }) => {
  if (kind === 'location') return <MapPin className="h-4 w-4 text-sky-300" />;
  if (kind === 'creature') return <Skull className="h-4 w-4 text-rose-300" />;
  if (kind === 'item') return <Sword className="h-4 w-4 text-[#f6d365]" />;
  if (kind === 'quest') return <BookOpen className="h-4 w-4 text-emerald-300" />;
  return <Compass className="h-4 w-4 text-[#c5a059]" />;
};

export const RealmSearchModal: React.FC<RealmSearchModalProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(() => searchRealmCodex(query, 14), [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const tid = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(tid);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const selectResult = (routePath: string) => {
    onClose();
    onNavigate(routePath);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (results.length > 0 ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (results.length > 0 ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      selectResult(results[activeIndex].routePath);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search Eternal Realms Codex"
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/75 px-4 pt-16 sm:pt-24 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#c5a059]/35 bg-[#0c1018] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-[#c5a059] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Search creatures, items, quests, regions, or classes..."
            className="w-full bg-transparent text-sm text-[#f3efe6] placeholder:text-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Realm Search"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-800/60">
          {results.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-400">
              No codex entries found for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            results.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectResult(item.routePath)}
                  className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                    selected ? 'bg-[#161e2d]' : 'hover:bg-[#111723]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#080b11]">
                      <KindIcon kind={item.kind} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#f3efe6] truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-[#b7afa0] truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-medium text-[#c5a059]">
                      {KIND_LABELS[item.kind]}
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-400">{item.meta}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-[#080b11] px-4 py-2.5 text-[11px] text-slate-400">
          <span>Use Up / Down and Enter to jump directly</span>
          <span className="font-mono-num">Esc to close</span>
        </div>
      </div>
    </div>
  );
};
