import { useRef, useState } from 'react';
import { Crosshair, EyeOff, Flashlight, Hand, HeartPulse, Map as MapIcon, RefreshCw, Wine, Zap } from 'lucide-react';
import type { HorrorGameEngine } from '../game/engine';

interface TouchControlsProps {
  engineRef: React.RefObject<HorrorGameEngine | null>;
  hasNearbyPrompt: boolean;
  phoneOpen: boolean;
}

export function TouchControls({ engineRef, hasNearbyPrompt, phoneOpen }: TouchControlsProps) {
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const MAX_JOY = 42;

  const safeCapture = (el: HTMLElement, pointerId: number) => {
    try {
      if (!el.hasPointerCapture?.(pointerId)) {
        el.setPointerCapture?.(pointerId);
      }
    } catch {
      // Mobile WebView / cancelled touch may throw InvalidStateError or NotFoundError
    }
  };

  const safeRelease = (el: HTMLElement, pointerId: number) => {
    try {
      if (el.hasPointerCapture?.(pointerId)) {
        el.releasePointerCapture?.(pointerId);
      }
    } catch {
      // ignore release errors
    }
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    safeCapture(e.currentTarget, e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyPointerId.current = e.pointerId;
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyCenter.current.x;
    const dy = cy - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_JOY);
    const ang = Math.atan2(dy, dx);
    const ox = Math.cos(ang) * clamped;
    const oy = Math.sin(ang) * clamped;
    setKnobOffset({ x: ox, y: oy });
    engineRef.current?.setTouchMove(ox / MAX_JOY, oy / MAX_JOY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    safeRelease(e.currentTarget, e.pointerId);
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engineRef.current?.setTouchMove(0, 0);
  };

  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    safeCapture(e.currentTarget, e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.lookBy(dx * 1.45, dy * 1.35);
  };

  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    safeRelease(e.currentTarget, e.pointerId);
    lookPointerId.current = null;
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Right-half invisible drag-to-look area */}
      <div
        className="fixed inset-y-16 right-0 left-1/3 pointer-events-auto touch-none"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
        onLostPointerCapture={onLookUp}
      />

      {/* Left Virtual Movement Joystick */}
      <div
        className="fixed bottom-20 left-4 h-24 w-24 rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/55 pointer-events-auto touch-none flex items-center justify-center"
        onPointerDown={onJoyDown}
        onPointerMove={onJoyMove}
        onPointerUp={onJoyUp}
        onPointerCancel={onJoyUp}
        onLostPointerCapture={onJoyUp}
        aria-label="Bewegungs-Joystick"
      >
        <div
          className="h-10 w-10 rounded-full bg-[#e8e4da]/40 border border-[#e8e4da]/60"
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
        />
      </div>

      {/* Left-above-stick quick Phone Map toggle (GTA 5 style!) */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          engineRef.current?.triggerAction('phone');
        }}
        aria-label="Handy-Karte"
        className={`fixed bottom-48 left-6 flex h-11 px-3 items-center gap-1.5 rounded-full border font-hud text-xs font-bold tracking-[0.1em] uppercase pointer-events-auto ${
          phoneOpen
            ? 'border-[#6be09d] bg-[#6be09d]/35 text-[#fff]'
            : 'border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#d4cfc3]'
        }`}
      >
        <MapIcon className="h-4 w-4" />
        <span>Karte</span>
      </button>

      {/* Right Thumb Action Cluster (>= 44px touch targets) */}
      <div className="fixed bottom-16 right-4 grid grid-cols-3 gap-2 pointer-events-auto">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('flashlight');
          }}
          aria-label="Taschenlampe"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#e8cf91] active:bg-[#c89a4c]/40"
        >
          <Flashlight className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('throw');
          }}
          aria-label="Flasche werfen"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#d4cfc3] active:bg-[#c89a4c]/40"
        >
          <Wine className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('cycleWeapon');
          }}
          aria-label="Waffe wechseln"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#d4cfc3] active:bg-[#c89a4c]/40"
        >
          <RefreshCw className="h-5 w-5" />
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('crouch');
          }}
          aria-label="Ducken"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#8fc49c] active:bg-[#8fc49c]/35"
        >
          <EyeOff className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.setTouchSprint(true);
          }}
          onPointerUp={() => engineRef.current?.setTouchSprint(false)}
          onPointerCancel={() => engineRef.current?.setTouchSprint(false)}
          aria-label="Sprinten"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#e8e4da] active:bg-[#c89a4c]/40"
        >
          <Zap className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('heal');
          }}
          aria-label="Heilen"
          className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#df8679] active:bg-[#c94134]/40"
        >
          <HeartPulse className="h-5 w-5" />
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('interact');
          }}
          aria-label="Interagieren"
          className={`col-span-1 flex h-14 w-14 items-center justify-center rounded-full border active:bg-[#c89a4c]/50 ${
            hasNearbyPrompt
              ? 'border-[#e8ba61] bg-[#c89a4c]/45 text-[#fff]'
              : 'border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#d4cfc3]'
          }`}
        >
          <Hand className="h-6 w-6" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            engineRef.current?.triggerAction('attack');
          }}
          aria-label="Angriff oder Schießen"
          className="col-span-2 flex h-14 w-full items-center justify-center gap-2 rounded-full border border-[#c89a4c] bg-[#c89a4c]/35 text-[#f0ece2] font-hud text-sm font-bold tracking-[0.12em] uppercase active:bg-[#c89a4c]/70"
        >
          <Crosshair className="h-5 w-5" />
          <span>Aktion</span>
        </button>
      </div>
    </div>
  );
}
