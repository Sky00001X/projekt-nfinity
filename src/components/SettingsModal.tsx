import { Volume2, X } from 'lucide-react';
import type { GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: Partial<GameSettings>) => void;
  onTestClick: () => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onTestClick, onClose }: SettingsModalProps) {
  const sliderRow = (
    label: string,
    key: 'uiClickVolume' | 'sfxVolume' | 'ambientVolume' | 'voiceVolume',
    hint: string
  ) => (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs font-hud uppercase tracking-[0.12em]">
        <span className="text-[#e8e4da]">{label}</span>
        <span className="text-[#c89a4c] tabular-nums">{Math.round(settings[key] * 100)}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(settings[key] * 100)}
        onChange={(e) => onChange({ [key]: Number(e.target.value) / 100 })}
        onPointerUp={onTestClick}
        className="w-full accent-[#c89a4c] h-2 cursor-pointer"
      />
      <span className="text-[11px] text-[#9b9688]">{hint}</span>
    </div>
  );

  const qualityOptions: Array<{ id: GraphicsQuality; label: string }> = [
    { id: 'auto', label: 'Auto' },
    { id: 'low', label: 'Flüssig (A73)' },
    { id: 'high', label: 'Hoch' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060907]/82 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto border border-[#e8e4da]/25 bg-[#101512] p-5 sm:p-7 flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-[#e8e4da]/15 pb-3">
          <div className="flex items-center gap-2.5">
            <Volume2 className="h-5 w-5 text-[#c89a4c]" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#f0ece2]">
              Einstellungen
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onTestClick();
              onClose();
            }}
            aria-label="Einstellungen schließen"
            className="flex h-9 w-9 items-center justify-center border border-[#e8e4da]/20 text-[#e8e4da] hover:border-[#c89a4c]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {sliderRow('Klick-Audio (UI)', 'uiClickVolume', 'Tastenklicks & Menü-Töne')}
          {sliderRow('Effekte (SFX)', 'sfxVolume', 'Schritte, Schüsse & Handy')}
          {sliderRow('Atmosphäre', 'ambientVolume', 'Wind, Stadt & Spannung')}
          {sliderRow('Sprache (Englisch)', 'voiceVolume', 'Story-Stimmen auf Englisch')}
        </div>

        <div className="border-t border-[#e8e4da]/12 pt-4 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs font-hud uppercase tracking-[0.12em]">
              <span className="text-[#e8e4da]">Blick-Empfindlichkeit</span>
              <span className="text-[#c89a4c] tabular-nums">
                {settings.lookSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={200}
              step={10}
              value={Math.round(settings.lookSensitivity * 100)}
              onChange={(e) => onChange({ lookSensitivity: Number(e.target.value) / 100 })}
              className="w-full accent-[#c89a4c] h-2 cursor-pointer"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-hud uppercase tracking-[0.12em] text-[#e8e4da]">
              Deutsche Untertitel
            </span>
            <button
              type="button"
              onClick={() => {
                onChange({ subtitlesEnabled: !settings.subtitlesEnabled });
                onTestClick();
              }}
              className={`min-h-[38px] px-4 border font-hud text-xs font-bold tracking-[0.14em] uppercase transition-colors ${
                settings.subtitlesEnabled
                  ? 'border-[#c89a4c] bg-[#c89a4c]/25 text-[#f0ece2]'
                  : 'border-[#e8e4da]/25 bg-transparent text-[#9b9688]'
              }`}
            >
              {settings.subtitlesEnabled ? 'An (EN Audio → DE Text)' : 'Aus'}
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-hud uppercase tracking-[0.12em] text-[#e8e4da]">
              Grafikqualität
            </span>
            <div className="grid grid-cols-3 gap-2">
              {qualityOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange({ graphicsQuality: opt.id });
                    onTestClick();
                  }}
                  className={`min-h-[38px] border font-hud text-xs font-bold tracking-[0.1em] uppercase transition-colors ${
                    settings.graphicsQuality === opt.id
                      ? 'border-[#c89a4c] bg-[#c89a4c] text-[#0c0e0c]'
                      : 'border-[#e8e4da]/20 bg-[#0c100e]/60 text-[#d4cfc3] hover:border-[#c89a4c]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#e8e4da]/15 pt-4">
          <span className="text-[11px] text-[#9b9688]">
            Steuerung: Tab = Handy-Karte · R = Nachladen
          </span>
          <button
            type="button"
            onClick={() => {
              onTestClick();
              onClose();
            }}
            className="min-h-[42px] px-6 bg-[#c89a4c] text-[#0c0e0c] font-hud text-sm font-bold tracking-[0.14em] uppercase hover:bg-[#dfb468]"
          >
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}
