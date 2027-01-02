import React from 'react';
import { Moon, Play, Settings, Sun, Users, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTIES, Difficulty, GameSettings } from '../types/sudoku';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  settings: GameSettings;
  savedGameSummary: {
    difficulty: Difficulty;
    filledCount: number;
  } | null;
  onPlayOffline: () => void;
  onPlayMultiplayer: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  savedGameSummary,
  onPlayOffline,
  onPlayMultiplayer,
  onOpenSettings,
  onToggleTheme,
  onToggleSound,
}) => {
  return (
    <div className="relative min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131b] text-[#111827] dark:text-[#e6ecf5] transition-colors duration-200 overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Subtle archival grid watermark in the background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.045] dark:opacity-[0.055]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      {/* Quiet top utility bar */}
      <header className="relative z-10 w-full max-w-[1040px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-end gap-1.5">
        <PWAInstallButton variant="inline" />

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          title={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          className="inline-flex items-center justify-center w-9 h-9 text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          {settings.soundEnabled ? (
            <Volume2 className="w-[18px] h-[18px]" />
          ) : (
            <VolumeX className="w-[18px] h-[18px]" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            settings.theme === 'dark'
              ? 'Chuyển sang giao diện sáng'
              : 'Chuyển sang giao diện tối'
          }
          title={
            settings.theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'
          }
          className="inline-flex items-center justify-center w-9 h-9 text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          {settings.theme === 'dark' ? (
            <Sun className="w-[18px] h-[18px]" />
          ) : (
            <Moon className="w-[18px] h-[18px]" />
          )}
        </button>
      </header>

      {/* Centered Title Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-8">
        <div className="w-full max-w-[380px] flex flex-col items-center text-center animate-modal-enter">
          {/* Custom Game Emblem */}
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-white p-2 border-2 border-[#1b2430] dark:border-[#94a3b8] shadow-[0_10px_30px_-14px_rgba(15,23,42,0.28)] dark:shadow-[0_14px_38px_-14px_rgba(0,0,0,0.65)]">
            <img
              src="/pwa-192x192.png"
              alt="Logo project1"
              className="w-full h-full object-contain rounded-md"
            />
          </div>

          <h1 className="mt-6 font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#111827] dark:text-[#f1f5f9]">
            project1
          </h1>

          <p className="mt-2.5 text-sm sm:text-[15px] text-[#475569] dark:text-[#94a3b8]">
            Sudoku ngoại tuyến &amp; thi đấu trực tuyến
          </p>

          {/* Primary Menu Buttons */}
          <div className="mt-9 w-full flex flex-col gap-3">
            <button
              type="button"
              onClick={onPlayOffline}
              className="w-full inline-flex items-center justify-center gap-2.5 h-12 px-6 text-[15px] font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md shadow-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1d4ed8]"
            >
              <Play className="w-[18px] h-[18px] fill-current" />
              <span>{savedGameSummary ? 'Tiếp tục chơi' : 'Chơi ngay'}</span>
            </button>

            <button
              type="button"
              onClick={onPlayMultiplayer}
              className="w-full inline-flex items-center justify-center gap-2.5 h-12 px-6 text-[15px] font-semibold text-[#111827] dark:text-[#eef2f7] bg-white dark:bg-[#161d27] hover:bg-[#f8fafc] dark:hover:bg-[#1f2937] border border-[#cbd5e1] dark:border-[#334155] hover:border-[#94a3b8] dark:hover:border-[#475569] rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1d4ed8]"
            >
              <Users className="w-[18px] h-[18px] text-[#1d4ed8] dark:text-[#7cb4ff]" />
              <span>Nhiều người chơi</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
            >
              <Settings className="w-4 h-4" />
              <span>Cài đặt</span>
            </button>
          </div>

          {/* Unboxed quiet metadata note */}
          {savedGameSummary && (
            <p className="mt-5 text-xs text-[#64748b] dark:text-[#7c8ba1] tabular-nums">
              Ván offline đang dở · {DIFFICULTIES[savedGameSummary.difficulty].label} ·{' '}
              {savedGameSummary.filledCount}/81 ô
            </p>
          )}
        </div>
      </main>
    </div>
  );
};
