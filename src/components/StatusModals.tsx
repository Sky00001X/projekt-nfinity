import type { StoryNote, WorldSnapshot } from '../game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PauseModal({
  onResume,
  onSettings,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onSettings: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060907]/75 p-4">
      <div className="w-full max-w-sm border border-[#e8e4da]/20 bg-[#111613] p-6 sm:p-8 flex flex-col gap-5">
        <h2 className="font-display text-3xl font-bold tracking-wide text-[#f0ece2]">Pause</h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[44px] w-full bg-[#c89a4c] text-[#0c0e0c] font-hud text-base font-bold tracking-[0.12em] uppercase hover:bg-[#dfb468]"
          >
            Fortsetzen
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="min-h-[44px] w-full border border-[#e8e4da]/25 text-[#e8e4da] font-hud text-base font-semibold tracking-[0.12em] uppercase hover:border-[#c89a4c]"
          >
            Einstellungen
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="min-h-[44px] w-full border border-[#e8e4da]/25 text-[#e8e4da] font-hud text-base font-semibold tracking-[0.12em] uppercase hover:border-[#c89a4c]"
          >
            Neustart
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="min-h-[44px] w-full border border-[#e8e4da]/15 text-[#b5afa0] font-hud text-base font-semibold tracking-[0.12em] uppercase hover:text-[#e8e4da]"
          >
            Zum Titelbild
          </button>
        </div>
      </div>
    </div>
  );
}

export function GameOverModal({
  snap,
  onRestart,
  onTitle,
}: {
  snap: WorldSnapshot;
  onRestart: () => void;
  onTitle: () => void;
}) {
  const isVictory = snap.outcome === 'victory';
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060907]/82 p-4">
      <div className="w-full max-w-md border border-[#e8e4da]/25 bg-[#101412] p-6 sm:p-8 flex flex-col gap-5">
        <div>
          <div className="text-xs font-hud uppercase tracking-[0.2em] text-[#c89a4c]">
            {isVictory ? 'Evakuierung bestätigt' : 'Verbindung verloren'}
          </div>
          <h2 className="font-display text-4xl font-bold text-[#f0ece2] mt-1">
            {isVictory ? 'Signal empfangen' : 'Du bist gefallen'}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-3 border-y border-[#e8e4da]/15 py-4 tabular-nums">
          <div>
            <div className="text-[11px] font-hud uppercase tracking-[0.12em] text-[#9e998b]">Zeit</div>
            <div className="text-xl font-hud font-bold text-[#f0ece2]">{formatTime(snap.elapsedSeconds)}</div>
          </div>
          <div>
            <div className="text-[11px] font-hud uppercase tracking-[0.12em] text-[#9e998b]">Zellen</div>
            <div className="text-xl font-hud font-bold text-[#f0ece2]">
              {snap.batteries}/{snap.batteriesRequired}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-hud uppercase tracking-[0.12em] text-[#9e998b]">Notizen</div>
            <div className="text-xl font-hud font-bold text-[#f0ece2]">
              {snap.notesFoundCount}/{snap.totalNotes}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="min-h-[46px] w-full bg-[#c89a4c] text-[#0c0e0c] font-hud text-base font-bold tracking-[0.14em] uppercase hover:bg-[#dfb468]"
          >
            {isVictory ? 'Erneut spielen' : 'Nochmal versuchen'}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="min-h-[44px] w-full border border-[#e8e4da]/25 text-[#e8e4da] font-hud text-base font-semibold tracking-[0.12em] uppercase hover:border-[#c89a4c]"
          >
            Zum Titelbild
          </button>
        </div>
      </div>
    </div>
  );
}

export function StoryNoteModal({ note, onClose }: { note: StoryNote; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060907]/75 p-4">
      <div className="w-full max-w-lg border border-[#c8b99a]/35 bg-[#e6dec9] text-[#242019] p-6 sm:p-8 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#242019]/20 pb-3">
          <div>
            <div className="text-xs font-hud uppercase tracking-[0.16em] text-[#6d593c]">{note.date}</div>
            <h3 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">{note.title}</h3>
          </div>
        </div>
        <p className="text-sm sm:text-base leading-relaxed font-sans">{note.body}</p>
        <div className="text-xs italic text-[#5c5242]">— {note.author}</div>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 self-end min-h-[40px] px-6 bg-[#242019] text-[#e6dec9] font-hud text-sm font-bold tracking-[0.14em] uppercase hover:bg-[#3d3629]"
        >
          Schließen [E]
        </button>
      </div>
    </div>
  );
}
