import { Maximize2 } from 'lucide-react';

interface LandscapeGateProps {
  onRequestFullscreen: () => void;
}

/**
 * Enforces landscape-only orientation on phones/narrow portrait viewports.
 */
export function LandscapeGate({ onRequestFullscreen }: LandscapeGateProps) {
  return (
    <div
      data-testid="landscape-gate"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[#080c0a] p-8 text-center"
    >
      <svg
        viewBox="0 0 120 84"
        className="h-20 w-28 text-[#c89a4c]"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        aria-hidden="true"
      >
        <rect x="38" y="10" width="44" height="64" rx="6" opacity="0.28" strokeDasharray="5 4" />
        <rect x="14" y="22" width="92" height="44" rx="6" />
        <circle cx="96" cy="44" r="3" fill="currentColor" stroke="none" />
        <path d="M22 14 C 34 4, 52 4, 62 12" strokeWidth="2.5" />
        <path d="M58 6 L 63 13 L 55 15" strokeWidth="2.5" />
      </svg>

      <div className="max-w-xs space-y-2">
        <div className="text-xs font-hud uppercase tracking-[0.2em] text-[#c89a4c]">
          Querformat erforderlich
        </div>
        <h2 className="font-display text-3xl font-bold text-[#f0ece2]">
          Bitte drehe dein Gerät
        </h2>
        <p className="text-sm text-[#b9b3a4] leading-relaxed">
          Die Stille ist für das Spielen im Querformat ausgelegt — für volle Sicht auf Hände, Waffen und Handy-Karte.
        </p>
      </div>

      <button
        type="button"
        onClick={onRequestFullscreen}
        className="inline-flex min-h-[44px] items-center gap-2 bg-[#c89a4c] px-6 py-2.5 font-hud text-sm font-bold uppercase tracking-[0.14em] text-[#0c0e0c] hover:bg-[#dfb468]"
      >
        <Maximize2 className="h-4 w-4" />
        <span>Vollbild &amp; Querformat</span>
      </button>
    </div>
  );
}
