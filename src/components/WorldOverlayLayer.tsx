import React, { useEffect, useRef } from 'react';
import type { GameEngine } from '../game/GameEngine';

interface WorldOverlayLayerProps {
  engineRef: React.RefObject<GameEngine | null>;
  active: boolean;
}

/**
 * Single shared HiDPI 2D Canvas overlay driven directly by GameEngine's rAF loop.
 * Renders all nameplates, health bars, skull/party/guild/boss markers, speech bubbles,
 * floating damage/heal numbers, and quest arrow with zero per-frame React re-renders.
 */
export const WorldOverlayLayer: React.FC<WorldOverlayLayerProps> = React.memo(
  ({ engineRef, active }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      let retryId: number | null = null;
      let boundEngine: GameEngine | null = null;

      const syncSize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bw = Math.max(1, Math.round(w * dpr));
        const bh = Math.max(1, Math.round(h * dpr));
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
      };
      syncSize();
      window.addEventListener('resize', syncSize);

      const attach = () => {
        const engine = engineRef.current;
        if (!engine) {
          retryId = window.setTimeout(attach, 60);
          return;
        }
        boundEngine = engine;
        engine.setOverlayCanvas(canvas);
      };
      attach();

      return () => {
        window.removeEventListener('resize', syncSize);
        if (retryId !== null) window.clearTimeout(retryId);
        if (boundEngine) {
          boundEngine.setOverlayCanvas(null);
        }
      };
    }, [engineRef, active]);

    if (!active) return null;

    return (
      <canvas
        ref={canvasRef}
        data-testid="world-overlay-canvas"
        className="pointer-events-none fixed inset-0 z-10 h-full w-full"
        aria-hidden="true"
      />
    );
  }
);

WorldOverlayLayer.displayName = 'WorldOverlayLayer';
