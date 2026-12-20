import React, { useEffect, useState } from 'react';
import { Shield, Skull } from 'lucide-react';
import type {
  FloatingCombatText,
  FloatingSpeechBubble,
  GameEngine,
  ProjectedLabel,
  QuestGuideProjection,
} from '../game/GameEngine';

interface WorldOverlayLayerProps {
  engineRef: React.RefObject<GameEngine | null>;
  active: boolean;
}

interface OverlaySnapshot {
  labels: ProjectedLabel[];
  floaters: FloatingCombatText[];
  questGuide: QuestGuideProjection | null;
  speechBubbles: FloatingSpeechBubble[];
}

/**
 * Isolated 2D projection overlay layer subscribing directly to GameEngine.
 * Prevents 18-20Hz overhead nameplate/damage updates from re-rendering the root App tree.
 */
export const WorldOverlayLayer: React.FC<WorldOverlayLayerProps> = React.memo(
  ({ engineRef, active }) => {
    const [frame, setFrame] = useState<OverlaySnapshot>({
      labels: [],
      floaters: [],
      questGuide: null,
      speechBubbles: [],
    });

    useEffect(() => {
      if (!active) {
        setFrame({ labels: [], floaters: [], questGuide: null, speechBubbles: [] });
        return;
      }
      let unsub: (() => void) | null = null;
      let retryId: number | null = null;

      const attach = () => {
        const engine = engineRef.current;
        if (!engine) {
          retryId = window.setTimeout(attach, 60);
          return;
        }
        unsub = engine.subscribeOverlay((labels, floaters, questGuide, speechBubbles) => {
          setFrame({ labels, floaters, questGuide, speechBubbles: speechBubbles || [] });
        });
      };

      attach();
      return () => {
        if (retryId !== null) window.clearTimeout(retryId);
        if (unsub) unsub();
      };
    }, [engineRef, active]);

    if (!active) return null;

    const { labels, floaters, questGuide, speechBubbles } = frame;

    return (
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {labels.map((lb) => {
          const skullColorClass =
            lb.skull === 'red'
              ? 'text-red-500'
              : lb.skull === 'black'
              ? 'text-purple-400 fill-zinc-950'
              : lb.skull === 'white'
              ? 'text-white'
              : '';
          return (
            <div
              key={lb.id}
              className="absolute -translate-x-1/2 -translate-y-full text-center"
              style={{
                transform: `translate3d(${lb.screenX}px, ${lb.screenY}px, 0) translate(-50%, -100%)`,
              }}
            >
              <div
                className="flex items-center justify-center gap-1 whitespace-nowrap text-[11px] font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
                style={{ color: lb.color }}
              >
                {lb.skull && lb.skull !== 'none' && (
                  <Skull
                    className={`h-3 w-3 shrink-0 ${skullColorClass} drop-shadow-[0_1px_2px_rgba(0,0,0,1)]`}
                    aria-label={`${lb.skull} skull`}
                  />
                )}
                {lb.respawnProtected && (
                  <Shield
                    className="h-3 w-3 shrink-0 text-sky-300 drop-shadow-[0_1px_2px_rgba(0,0,0,1)]"
                    aria-label="Spawn protection"
                  />
                )}
                <span>
                  {lb.name} {lb.sub ? `· ${lb.sub}` : ''}
                </span>
                {lb.disconnected && (
                  <span className="rounded bg-slate-900/90 px-1 text-[9px] font-bold text-amber-300 border border-amber-400/50">
                    DC
                  </span>
                )}
              </div>
              {lb.hpRatio < 1 || lb.isTarget ? (
                <div className="mx-auto mt-0.5 h-1.5 w-14 overflow-hidden rounded-full bg-black/80 border border-black/80">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${Math.round(lb.hpRatio * 100)}%`,
                      backgroundColor: lb.isTarget ? '#ef4444' : lb.color,
                    }}
                  />
                </div>
              ) : null}
            </div>
          );
        })}

        {speechBubbles.map((sb) => (
          <div
            key={sb.id}
            className={`absolute max-w-[180px] truncate rounded-lg border px-2 py-0.5 text-[11px] font-semibold shadow-md ${
              sb.isSpellWords
                ? 'border-amber-400/75 bg-[#291707]/92 text-amber-200'
                : 'border-slate-500/60 bg-[#0d121a]/92 text-slate-100'
            }`}
            style={{
              opacity: Math.min(1, Math.max(0, (sb.duration - sb.age) * 1.4)),
              transform: `translate3d(${sb.screenX}px, ${sb.screenY}px, 0) translate(-50%, -100%)`,
            }}
          >
            {sb.text}
          </div>
        ))}

        {floaters.map((fl) => {
          const isCrit = fl.variant === 'crit';
          const isMiss = fl.variant === 'miss';
          const isBlocked = fl.variant === 'blocked';
          const popScale = isCrit ? 1 + Math.max(0, 1 - fl.age / 0.22) * 0.35 : 1;
          const variantCls = isCrit
            ? 'text-base sm:text-lg font-extrabold tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.98)]'
            : isMiss
            ? 'text-xs font-semibold italic tracking-wider drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
            : isBlocked
            ? 'text-xs font-bold tracking-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]'
            : 'text-sm font-bold drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)]';
          return (
            <div
              key={fl.id}
              data-floater-variant={fl.variant}
              className={`absolute font-mono-num ${variantCls}`}
              style={{
                color: fl.color,
                opacity: Math.max(0, 1 - fl.age / fl.duration),
                transform: `translate3d(${fl.screenX}px, ${fl.screenY}px, 0) translate(-50%, -50%) scale(${popScale.toFixed(2)})`,
              }}
            >
              {isCrit ? `CRIT ${fl.text}` : fl.text}
            </div>
          );
        })}

        {/* Floating Distance Badge for 3D Quest Arrow */}
        {questGuide && !questGuide.nearTarget && questGuide.arrowLabelPos && (
          <div
            data-testid="quest-arrow-dist"
            className="absolute rounded-md border border-[#f6d365]/75 bg-[#0d121a]/92 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#fde68a] shadow-md"
            style={{
              transform: `translate3d(${questGuide.arrowLabelPos.screenX}px, ${questGuide.arrowLabelPos.screenY}px, 0) translate(-50%, -100%)`,
            }}
          >
            {questGuide.distMeters}m
          </div>
        )}

        {/* Off-Screen Screen-Edge Quest Guidance Arrow */}
        {questGuide?.edgeArrow && (
          <div
            data-testid="quest-edge-arrow"
            className="absolute flex flex-col items-center"
            style={{
              transform: `translate3d(${questGuide.edgeArrow.screenX}px, ${questGuide.edgeArrow.screenY}px, 0) translate(-50%, -50%)`,
            }}
          >
            <div
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#f6d365] bg-[#1b1407]/95 shadow-lg"
              style={{ transform: `rotate(${questGuide.edgeArrow.angleDeg}deg)` }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                <path d="M12 7L3 2.2L5.2 7L3 11.8L12 7Z" fill="#fde047" />
              </svg>
            </div>
            <span className="mt-0.5 whitespace-nowrap rounded bg-[#0d121a]/92 px-1 py-0.5 font-mono-num text-[9px] font-bold text-[#fde68a] border border-[#f6d365]/45">
              {questGuide.edgeArrow.distMeters}m
            </span>
          </div>
        )}
      </div>
    );
  }
);

WorldOverlayLayer.displayName = 'WorldOverlayLayer';
