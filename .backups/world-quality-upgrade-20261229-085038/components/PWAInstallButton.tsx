import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#f6d365]/60 bg-[#b8914c] text-xs font-semibold text-[#0d1117] transition-colors hover:bg-[#d4aa5a] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2' : 'w-full px-4 py-2.5'
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Install Android App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#b8914c]/50 bg-[#151c27] text-xs font-medium text-[#f0ece2] hover:bg-[#1e2736] whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2' : 'w-full px-4 py-2.5'
          }`}
        >
          <Smartphone className="h-4 w-4 shrink-0 text-[#f6d365]" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#b8914c]/40 bg-[#121822] p-5 text-[#f0ece2]">
              <h3 className="font-display text-base font-bold text-[#f6d365]">
                Install Eternal Realms
              </h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 min-h-[44px] w-full rounded-xl bg-[#b8914c] py-2 text-sm font-semibold text-[#0d1117]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-2 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/60 bg-[#2a1d0c] px-3 py-1.5 text-xs font-medium text-amber-200">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline Mode — Reconnecting to realm server</span>
    </div>
  );
};
