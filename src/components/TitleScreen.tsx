import { useState } from 'react';
import { Maximize2, Minimize2, Settings, Volume2, VolumeX } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  onContinue: () => void;
  hasSavedGame: boolean;
  bestTimeSeconds: number | null;
  bestNotes: number;
  totalNotes: number;
  muted: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
}

export function TitleScreen({
  onStart,
  onContinue,
  hasSavedGame,
  bestTimeSeconds,
  bestNotes,
  totalNotes,
  muted,
  isFullscreen,
  onToggleMute,
  onToggleFullscreen,
  onOpenSettings,
}: TitleScreenProps) {
  const [showControls, setShowControls] = useState(false);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none">
      {/* Subtle scrim framing bottom-left typography without obscuring the live 3D cityscape */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(12deg, rgba(6,9,7,0.88) 0%, rgba(6,9,7,0.52) 42%, rgba(6,9,7,0.12) 72%, rgba(6,9,7,0.28) 100%)',
        }}
      />

      {/* Top right minimal utility icons */}
      <div className="relative z-10 flex items-center justify-end gap-2 pointer-events-auto">
        <button
          type="button"
          data-testid="open-settings-btn"
          onClick={onOpenSettings}
          aria-label="Einstellungen öffnen"
          className="flex h-10 w-10 items-center justify-center rounded border border-[#e8e4da]/20 bg-[#0d120f]/75 text-[#e8e4da] transition-colors hover:border-[#d4a259] hover:text-[#d4a259]"
        >
          <Settings className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Ton einschalten' : 'Ton ausschalten'}
          className="flex h-10 w-10 items-center justify-center rounded border border-[#e8e4da]/20 bg-[#0d120f]/75 text-[#e8e4da] transition-colors hover:border-[#d4a259] hover:text-[#d4a259]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild starten'}
          className="flex h-10 w-10 items-center justify-center rounded border border-[#e8e4da]/20 bg-[#0d120f]/75 text-[#e8e4da] transition-colors hover:border-[#d4a259] hover:text-[#d4a259]"
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Bottom-left Asymmetric Title Lockup */}
      <div className="relative z-10 flex flex-col items-start gap-5 max-w-xl mb-4 pointer-events-auto">
        <div className="text-xs font-hud tracking-[0.22em] text-[#c8b99a] uppercase">
          Quarantäne-Sektor 4 · Letztes Licht
        </div>

        {/* Custom Inline SVG Title Emblem */}
        <svg
          viewBox="0 0 460 92"
          className="w-[300px] sm:w-[400px] md:w-[460px] h-auto"
          role="img"
          aria-label="DIE STILLE"
        >
          <defs>
            <linearGradient id="titleMetal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f0ece2" />
              <stop offset="65%" stopColor="#cbc2ae" />
              <stop offset="100%" stopColor="#8c836f" />
            </linearGradient>
          </defs>
          {/* Delicate botanical/spore hairline rule */}
          <line x1="2" y1="10" x2="128" y2="10" stroke="#c89a4c" strokeWidth="1.5" strokeOpacity="0.85" />
          <circle cx="136" cy="10" r="2.2" fill="#c89a4c" />
          <text
            x="0"
            y="68"
            fill="url(#titleMetal)"
            fontFamily="Cormorant Garamond, serif"
            fontSize="68"
            fontWeight="700"
            letterSpacing="7"
          >
            DIE STILLE
          </text>
          <line x1="2" y1="84" x2="320" y2="84" stroke="#e8e4da" strokeWidth="1" strokeOpacity="0.28" />
        </svg>

        <div className="flex flex-wrap items-center gap-3">
          {hasSavedGame ? (
            <>
              <button
                type="button"
                data-continue="true"
                onClick={onContinue}
                className="min-h-[46px] px-8 py-3 bg-[#c89a4c] text-[#0c0e0c] font-hud text-lg font-bold tracking-[0.14em] uppercase transition-colors hover:bg-[#dfb468] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e4da] whitespace-nowrap"
              >
                Fortsetzen
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="min-h-[46px] px-5 py-3 border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#e8e4da] font-hud text-base font-semibold tracking-[0.12em] uppercase transition-colors hover:border-[#c89a4c] whitespace-nowrap"
              >
                Neu
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="min-h-[46px] px-8 py-3 bg-[#c89a4c] text-[#0c0e0c] font-hud text-lg font-bold tracking-[0.14em] uppercase transition-colors hover:bg-[#dfb468] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8e4da] whitespace-nowrap"
            >
              Spiel starten
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowControls((v) => !v)}
            className="min-h-[46px] px-5 py-3 border border-[#e8e4da]/30 bg-[#0d120f]/75 text-[#e8e4da] font-hud text-base font-semibold tracking-[0.12em] uppercase transition-colors hover:border-[#c89a4c] whitespace-nowrap"
          >
            Steuerung
          </button>
        </div>

        {(bestTimeSeconds !== null || bestNotes > 0) && (
          <div className="flex items-center gap-3 text-xs text-[#b5b0a2] tabular-nums">
            {bestTimeSeconds !== null && <span>Bestzeit {Math.floor(bestTimeSeconds / 60)}:{String(bestTimeSeconds % 60).padStart(2, '0')}</span>}
            {bestTimeSeconds !== null && bestNotes > 0 && <span aria-hidden="true">·</span>}
            {bestNotes > 0 && <span>Notizen {bestNotes}/{totalNotes}</span>}
          </div>
        )}

        {showControls && (
          <div className="w-full max-w-md border border-[#e8e4da]/20 bg-[#0c100e]/92 p-4 text-sm text-[#d4cfc3] space-y-2">
            <div className="flex justify-between gap-4">
              <span className="text-[#c89a4c]">Bewegung</span>
              <span>WASD / Pfeiltasten / Touch-Stick</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#c89a4c]">Umsehen</span>
              <span>Maus / Rechts wischen</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#c89a4c]">Schleichen / Sprint</span>
              <span>C Ducken · Shift Laufen</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#c89a4c]">Werkzeuge</span>
              <span>F Licht · E Aktion · G Flasche</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#c89a4c]">Ausrüstung</span>
              <span>1 Messer · 2 Pistole · 3 Verband · R Nachladen</span>
            </div>
          </div>
        )}
      </div>

      {/* Flat borderless control hint line */}
      <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-hud tracking-[0.12em] uppercase text-[#c8c3b5]/85">
        <span>WASD Bewegen</span>
        <span aria-hidden="true">·</span>
        <span>Maus Umsehen</span>
        <span aria-hidden="true">·</span>
        <span>C Ducken</span>
        <span aria-hidden="true">·</span>
        <span>F Licht</span>
        <span aria-hidden="true">·</span>
        <span>E Interagieren</span>
        <span aria-hidden="true">·</span>
        <span>Tab Handy-Karte</span>
        <span aria-hidden="true">·</span>
        <span>1–3 Ausrüstung</span>
      </div>
    </div>
  );
}
