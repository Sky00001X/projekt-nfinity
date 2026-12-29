import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LandscapeGate } from './components/LandscapeGate';
import { SettingsModal } from './components/SettingsModal';
import { GameOverModal, PauseModal, StoryNoteModal } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { HorrorGameEngine } from './game/engine';
import type { WorldSnapshot } from './game/types';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 920;
}

function detectPortraitLocked(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth && window.innerWidth < 900;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorGameEngine | null>(null);
  const [snap, setSnap] = useState<WorldSnapshot | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(detectTouchDevice);
  const [isPortrait, setIsPortrait] = useState<boolean>(detectPortraitLocked);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new HorrorGameEngine(el, (nextSnap) => setSnap(nextSnap), autostart);
    engineRef.current = engine;

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onResize = () => {
      setIsPortrait(detectPortraitLocked());
      if (window.innerWidth < 920) setTouchEnabled(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const click = () => engineRef.current?.playUiClick();

  const toggleFullscreen = async () => {
    click();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orient = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
        await orient?.lock?.('landscape').catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback for restricted sandbox iframe environments
      setIsFullscreen((v) => !v);
    }
  };

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0d100e]">
      {/* Isolated WebGL canvas host */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Subtle atmospheric lens vignette */}
      <div className="fixed inset-0 pointer-events-none horror-vignette" />

      {snap?.phase === 'title' && (
        <TitleScreen
          onStart={() => {
            click();
            engineRef.current?.startGame(true);
          }}
          onContinue={() => {
            click();
            engineRef.current?.continueSavedGame(true);
          }}
          hasSavedGame={snap.hasSavedGame}
          bestTimeSeconds={snap.bestTimeSeconds}
          bestNotes={snap.bestNotes}
          totalNotes={snap.totalNotes}
          muted={snap.muted}
          isFullscreen={isFullscreen}
          onToggleMute={() => {
            click();
            engineRef.current?.toggleMute();
          }}
          onToggleFullscreen={toggleFullscreen}
          onOpenSettings={() => {
            click();
            setSettingsOpen(true);
          }}
        />
      )}

      {snap?.phase === 'playing' && (
        <>
          <GameHud
            snap={snap}
            isFullscreen={isFullscreen}
            touchEnabled={touchEnabled}
            onToggleFullscreen={toggleFullscreen}
            onToggleMute={() => {
              click();
              engineRef.current?.toggleMute();
            }}
            onPause={() => {
              click();
              engineRef.current?.pauseGame();
            }}
            onToggleTouch={() => {
              click();
              setTouchEnabled((v) => !v);
            }}
            onTogglePhone={() => engineRef.current?.togglePhone()}
            onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
          />
          {touchEnabled && !snap.activeNote && (
            <TouchControls
              engineRef={engineRef}
              hasNearbyPrompt={Boolean(snap.nearbyPrompt)}
              phoneOpen={snap.phoneOpen}
            />
          )}
          {snap.activeNote && (
            <StoryNoteModal
              note={snap.activeNote}
              onClose={() => {
                click();
                engineRef.current?.closeNote();
              }}
            />
          )}
        </>
      )}

      {snap?.phase === 'paused' && !settingsOpen && (
        <PauseModal
          onResume={() => {
            click();
            engineRef.current?.resumeGame();
          }}
          onSettings={() => {
            click();
            setSettingsOpen(true);
          }}
          onRestart={() => {
            click();
            engineRef.current?.startGame(true);
          }}
          onTitle={() => {
            click();
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {snap && settingsOpen && (
        <SettingsModal
          settings={snap.settings}
          onChange={(next) => engineRef.current?.updateSettings(next)}
          onTestClick={click}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {snap?.phase === 'gameover' && (
        <GameOverModal
          snap={snap}
          onRestart={() => {
            click();
            engineRef.current?.startGame(true);
          }}
          onTitle={() => {
            click();
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* Landscape-only enforcement gate on narrow portrait screens */}
      {isPortrait && <LandscapeGate onRequestFullscreen={toggleFullscreen} />}
    </main>
  );
}
