import { EyeOff, Flashlight, Map as MapIcon, Maximize2, Minimize2, Pause, Smartphone, Volume2, VolumeX, Waves } from 'lucide-react';
import type { WeaponMode, WorldSnapshot } from '../game/types';

interface GameHudProps {
  snap: WorldSnapshot;
  isFullscreen: boolean;
  touchEnabled: boolean;
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleTouch: () => void;
  onTogglePhone: () => void;
  onSelectWeapon: (mode: WeaponMode) => void;
}

export function GameHud({
  snap,
  isFullscreen,
  touchEnabled,
  onToggleFullscreen,
  onToggleMute,
  onPause,
  onToggleTouch,
  onTogglePhone,
  onSelectWeapon,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (snap.stamina / snap.maxStamina) * 100));
  const noisePct = Math.round(snap.noiseLevel * 100);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Peripheral damage & stealth screen vignettes */}
      {snap.hp < 40 && (
        <div
          className="fixed inset-0 pointer-events-none damage-vignette transition-opacity duration-300"
          style={{ opacity: Math.min(0.85, (40 - snap.hp) / 40) }}
        />
      )}
      {snap.crouching && (
        <div className="fixed inset-0 pointer-events-none stealth-vignette opacity-85" />
      )}

      {/* Top Row: Objective (Left) & Compact Utility Buttons (Right) */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1 max-w-xs sm:max-w-sm">
          <div className="text-[11px] font-hud uppercase tracking-[0.18em] text-[#c89a4c] hud-text-shadow">
            {snap.chapterTitle}
          </div>
          <div className="text-sm sm:text-base font-medium text-[#f0ece2] hud-text-shadow leading-snug">
            {snap.objectiveText}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-hud tracking-[0.1em] text-[#cbc4b4] hud-text-shadow tabular-nums">
            <span className="whitespace-nowrap shrink-0">{snap.objectiveDist} m</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              Zellen
              <span className="inline-flex items-center gap-1 ml-0.5">
                {Array.from({ length: snap.batteriesRequired }).map((_, i) => (
                  <span
                    key={i}
                    className={`inline-block h-2.5 w-2.5 border ${
                      i < snap.batteries
                        ? 'border-[#e8ba61] bg-[#d4a259]'
                        : 'border-[#e8e4da]/40 bg-transparent'
                    }`}
                  />
                ))}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap shrink-0">Notizen {snap.notesFoundCount}/{snap.totalNotes}</span>
          </div>
        </div>

        {/* Square Utility Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          <button
            type="button"
            tabIndex={-1}
            data-testid="phone-toggle-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePhone();
            }}
            aria-label={snap.phoneOpen ? 'Handy-Karte schließen' : 'Handy-Karte öffnen'}
            className={`flex h-9 w-9 items-center justify-center border transition-colors ${
              snap.phoneOpen
                ? 'border-[#6be09d] bg-[#6be09d]/25 text-[#f0ece2]'
                : 'border-[#e8e4da]/25 bg-[#0c100e]/70 text-[#e8e4da] hover:border-[#c89a4c]'
            }`}
          >
            <MapIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouch();
            }}
            aria-label={touchEnabled ? 'Touch-Steuerung ausblenden' : 'Touch-Steuerung einblenden'}
            className={`flex h-9 w-9 items-center justify-center border transition-colors ${
              touchEnabled
                ? 'border-[#c89a4c] bg-[#c89a4c]/25 text-[#f0ece2]'
                : 'border-[#e8e4da]/25 bg-[#0c100e]/70 text-[#e8e4da]'
            }`}
          >
            <Smartphone className="h-4 w-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            aria-label={isFullscreen ? 'Vollbild beenden' : 'Vollbild'}
            className="flex h-9 w-9 items-center justify-center border border-[#e8e4da]/25 bg-[#0c100e]/70 text-[#e8e4da] hover:border-[#c89a4c]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={snap.muted ? 'Ton an' : 'Ton aus'}
            className="flex h-9 w-9 items-center justify-center border border-[#e8e4da]/25 bg-[#0c100e]/70 text-[#e8e4da] hover:border-[#c89a4c]"
          >
            {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Spiel pausieren"
            className="flex h-9 w-9 items-center justify-center border border-[#e8e4da]/25 bg-[#0c100e]/70 text-[#e8e4da] hover:border-[#c89a4c]"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Diegetic Projected 3D Objective Waypoint Dot (pinned to target or screen edge) */}
      <div
        data-testid="objective-waypoint"
        className="fixed z-10 pointer-events-none flex flex-col items-center -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-75"
        style={{ left: `${snap.waypoint.x}%`, top: `${snap.waypoint.y}%` }}
      >
        <div className="relative flex items-center justify-center">
          <span
            className={`block h-3.5 w-3.5 rotate-45 border-2 border-[#080c0a] ${
              snap.waypoint.inView ? 'bg-[#f0bc4d]' : 'bg-[#c89a4c]/85'
            }`}
          />
          {!snap.waypoint.inView && (
            <span
              className="absolute -top-2 h-0 w-0 border-x-[4px] border-x-transparent border-b-[6px] border-b-[#f0bc4d]"
              style={{ transform: `rotate(${snap.waypoint.angleDeg + 90}deg)`, transformOrigin: 'center 15px' }}
            />
          )}
        </div>
        <span className="mt-1 px-1.5 py-0.5 bg-[#060907]/70 text-[10px] font-hud font-semibold tracking-[0.08em] text-[#f0ece2] tabular-nums whitespace-nowrap">
          {snap.waypoint.dist} m
        </span>
      </div>

      {/* Exact Center Crosshair & Hit Marker */}
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
        <div
          className={`h-1.5 w-1.5 rounded-full transition-transform duration-100 ${
            snap.threatLevel > 0.55 ? 'bg-[#e35d4b]' : 'bg-[#f0ece2]/85'
          }`}
        />
        {snap.hitMarker > 0.05 && (
          <svg
            viewBox="0 0 28 28"
            className="absolute h-7 w-7 text-[#f0ece2]"
            style={{ opacity: snap.hitMarker }}
          >
            <line x1="4" y1="4" x2="10" y2="10" stroke="currentColor" strokeWidth="2" />
            <line x1="24" y1="4" x2="18" y2="10" stroke="currentColor" strokeWidth="2" />
            <line x1="4" y1="24" x2="10" y2="18" stroke="currentColor" strokeWidth="2" />
            <line x1="24" y1="24" x2="18" y2="18" stroke="currentColor" strokeWidth="2" />
          </svg>
        )}
      </div>

      {/* Center Contextual Interaction Prompt & German Subtitle (English Audio → DE Text) */}
      <div className="fixed left-1/2 bottom-20 sm:bottom-24 -translate-x-1/2 w-[92vw] max-w-xl flex flex-col items-center gap-2 pointer-events-none text-center">
        {snap.reloading && (
          <div className="px-3 py-1 bg-[#0c100e]/85 border border-[#e8e4da]/25 text-xs font-hud tracking-[0.14em] uppercase text-[#e8cf91]">
            Lädt nach...
          </div>
        )}
        {snap.nearbyPrompt && (
          <div className="px-4 py-1.5 bg-[#0c100e]/85 border border-[#c89a4c]/60 text-sm font-hud tracking-[0.12em] uppercase text-[#f0ece2]">
            {snap.nearbyPrompt}
          </div>
        )}
        {snap.settings.subtitlesEnabled && snap.activeSubtitle && (
          <div
            data-testid="story-subtitle"
            className="px-4 py-1.5 bg-[#060907]/70 text-xs sm:text-sm text-[#f0ece2] leading-snug"
          >
            <span className="text-[#d4a259] font-semibold mr-2">{snap.activeSubtitle.speaker}:</span>
            <span>{snap.activeSubtitle.text}</span>
          </div>
        )}
      </div>

      {/* Bottom Row: Health/Stamina (Left) & Compact Equipment Strip (Right) — tucked cleanly away from touch zone */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5 w-44 sm:w-56">
          <div className="flex items-center justify-between text-[11px] font-hud uppercase tracking-[0.14em] text-[#d6d0c4] hud-text-shadow tabular-nums">
            <span>Gesundheit</span>
            <span>{snap.hp}</span>
          </div>
          <div className="h-2 w-full bg-[#0c100e]/80 border border-[#e8e4da]/25 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                snap.hp < 35 ? 'bg-[#c94134]' : 'bg-[#dcd6c8]'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="h-1 w-full bg-[#0c100e]/75 overflow-hidden mt-0.5">
            <div
              className="h-full bg-[#c89a4c] transition-all duration-100"
              style={{ width: `${stamPct}%` }}
            />
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-hud uppercase tracking-[0.1em] text-[#bfb8a8] hud-text-shadow tabular-nums mt-0.5">
            <span className={snap.noiseLevel > 0.55 ? 'text-[#e36c54]' : ''}>
              Geräusch {noisePct}%
            </span>
            {snap.crouching && (
              <span className="inline-flex items-center gap-1 text-[#8fc49c]">
                <EyeOff className="h-3 w-3" /> Still
              </span>
            )}
            {snap.inWater && (
              <span className="inline-flex items-center gap-1 text-[#8ab7ba]">
                <Waves className="h-3 w-3" /> Wasser
              </span>
            )}
            {snap.flashlightOn && (
              <span className="inline-flex items-center gap-1 text-[#e8cf91]">
                <Flashlight className="h-3 w-3" /> An
              </span>
            )}
          </div>
        </div>

        {/* Equipment Selector Strip (Desktop / non-touch only) */}
        {!touchEnabled && (
        <div className="hidden sm:flex items-end gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon('knife');
            }}
            className={`px-3 py-2 border text-left transition-colors ${
              snap.weapon === 'knife'
                ? 'border-[#c89a4c] bg-[#0c100e]/90 text-[#f0ece2]'
                : 'border-[#e8e4da]/20 bg-[#0c100e]/65 text-[#aba596]'
            }`}
          >
            <div className="text-[10px] font-hud tracking-[0.14em] uppercase opacity-75">1 · Nahkampf</div>
            <div className="text-sm font-hud font-semibold tracking-[0.06em]">Messer</div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon('pistol');
            }}
            className={`px-3 py-2 border text-left transition-colors tabular-nums ${
              snap.weapon === 'pistol'
                ? 'border-[#c89a4c] bg-[#0c100e]/90 text-[#f0ece2]'
                : 'border-[#e8e4da]/20 bg-[#0c100e]/65 text-[#aba596]'
            }`}
          >
            <div className="text-[10px] font-hud tracking-[0.14em] uppercase opacity-75">2 · Fernkampf</div>
            <div className="text-sm font-hud font-semibold tracking-[0.06em]">
              Pistole · {snap.ammo}/{snap.reserveAmmo}
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectWeapon('bandage');
            }}
            className={`px-3 py-2 border text-left transition-colors tabular-nums ${
              snap.weapon === 'bandage'
                ? 'border-[#c89a4c] bg-[#0c100e]/90 text-[#f0ece2]'
                : 'border-[#e8e4da]/20 bg-[#0c100e]/65 text-[#aba596]'
            }`}
          >
            <div className="text-[10px] font-hud tracking-[0.14em] uppercase opacity-75">3 · Heilung</div>
            <div className="text-sm font-hud font-semibold tracking-[0.06em]">
              Verband · {snap.bandages}
            </div>
          </button>

          <div className="px-3 py-2 border border-[#e8e4da]/15 bg-[#0c100e]/55 text-[#c8c2b2] tabular-nums">
            <div className="text-[10px] font-hud tracking-[0.14em] uppercase opacity-70">G · Ablenkung</div>
            <div className="text-sm font-hud font-semibold tracking-[0.06em]">Flasche · {snap.bottles}</div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
