import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import type { PortalMediaAsset } from './mediaLibrary';

interface MediaLightboxProps {
  items: PortalMediaAsset[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
  onNavigate?: (path: string) => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  items,
  activeIndex,
  onChangeIndex,
  onClose,
  onNavigate,
}) => {
  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const activeItem = isOpen ? items[activeIndex!] : null;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % items.length);
      } else if (e.key === 'ArrowLeft' && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeIndex, items.length, onChangeIndex, onClose]);

  if (!activeItem || activeIndex === null) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeItem.title}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/88 p-4 sm:p-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#c5a059]/35 bg-[#0a0e15] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-3.5">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#c5a059]">
              {activeItem.mediaType === 'screenshot'
                ? 'In-Game 3D Capture'
                : activeItem.mediaType === 'photo'
                  ? 'Realm Photography'
                  : 'Concept Artwork'}
              {items.length > 1 ? ` · ${activeIndex + 1} / ${items.length}` : ''}
            </div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#f3efe6] truncate">
              {activeItem.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-[#101622] text-slate-300 hover:border-[#c5a059] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative flex items-center justify-center bg-[#06080d]">
          <img
            src={activeItem.src}
            alt={activeItem.alt}
            referrerPolicy="no-referrer"
            className="max-h-[68vh] w-full object-contain"
          />

          {items.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-[#090c12]/85 text-[#f3efe6] hover:border-[#c5a059]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border border-slate-700/80 bg-[#090c12]/85 text-[#f3efe6] hover:border-[#c5a059]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800 px-5 py-4 text-xs">
          <p className="text-[#b7afa0] leading-relaxed">{activeItem.caption}</p>
          {activeItem.locationPath && onNavigate && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate(activeItem.locationPath!);
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#f6d365] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Inspect Region Guide</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
