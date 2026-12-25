import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (dx: number, dy: number) => void;
  size?: number;
  disabled?: boolean;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = React.memo(
  ({ onChange, size = 96, disabled = false }) => {
    const outerRadius = Math.max(36, Math.round(size / 2));
    const knobMax = Math.round(outerRadius * 0.68);
    const knobSize = Math.max(34, Math.round(outerRadius * 0.88));
    const baseRef = useRef<HTMLDivElement>(null);
    const pointerIdRef = useRef<number | null>(null);
    const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

    const updateFromClient = (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > knobMax) {
        dx = (dx / dist) * knobMax;
        dy = (dy / dist) * knobMax;
      }
      setKnob({ x: dx, y: dy, active: true });
      onChange(dx / knobMax, dy / knobMax);
    };

    const reset = () => {
      pointerIdRef.current = null;
      setKnob({ x: 0, y: 0, active: false });
      onChange(0, 0);
    };

    return (
      <div
        ref={baseRef}
        role="slider"
        aria-label="Movement joystick"
        aria-valuenow={Math.round(Math.hypot(knob.x, knob.y))}
        onTouchStart={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (disabled) return;
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic pointer events
          }
          pointerIdRef.current = e.pointerId;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (disabled || pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          reset();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          reset();
        }}
        className={`relative flex items-center justify-center rounded-full border transition-colors touch-none select-none shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
          knob.active
            ? 'border-[#f6d365]/75 bg-[#0b1018]/88'
            : 'border-[#c5a059]/45 bg-[#0a0e16]/72'
        }`}
        style={{ width: outerRadius * 2, height: outerRadius * 2 }}
      >
        <div className="pointer-events-none absolute inset-2.5 rounded-full border border-[#c5a059]/28 shadow-[inset_0_0_12px_rgba(197,160,89,0.08)]" />
        <div className="pointer-events-none absolute inset-5 rounded-full border border-dashed border-[#c5a059]/14" />
        <span className="pointer-events-none absolute top-1.5 text-[8px] font-mono-num font-bold text-[#f6d365]/70">N</span>
        <span className="pointer-events-none absolute bottom-1.5 text-[8px] font-mono-num font-bold text-[#c5a059]/65">S</span>
        <span className="pointer-events-none absolute left-2 text-[8px] font-mono-num font-bold text-[#c5a059]/65">W</span>
        <span className="pointer-events-none absolute right-2 text-[8px] font-mono-num font-bold text-[#c5a059]/65">E</span>

        <div
          className={`pointer-events-none rounded-full border-2 transition-colors ${
            knob.active
              ? 'border-[#f6d365] bg-gradient-to-b from-[#d8b162] to-[#9c7430] shadow-[0_0_12px_rgba(246,211,101,0.4)]'
              : 'border-[#c5a059]/75 bg-gradient-to-b from-[#252f40] to-[#141a24]'
          }`}
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>
    );
  }
);

VirtualJoystick.displayName = 'VirtualJoystick';
