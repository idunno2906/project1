import React from 'react';
import {
  Eraser,
  EyeOff,
  Lightbulb,
  Lock,
  Pencil,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { HiddenCount, HintInfo } from '../types/sudoku';

interface ControlsPanelProps {
  notesMode: boolean;
  lockedDigit: number | null;
  canUndo: boolean;
  canRedo: boolean;
  hintsRemaining: number;
  maxHints: number;
  remainingCounts: Record<number, number>;
  selectedDigit: number | null;
  hintInfo: HintInfo | null;
  isPaused: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onErase: () => void;
  onToggleNotes: () => void;
  onHint: () => void;
  onApplyHint: () => void;
  onDismissHint: () => void;
  onNumberPress: (num: number) => void;
  onAutoNotes: () => void;
  onToggleLockMode: () => void;
  onToggleHiddenMode: () => void;
  onOpenSettings: () => void;
  lockModeEnabled: boolean;
  hiddenMode: boolean;
  hiddenCount?: HiddenCount;
  fadedNumbers?: boolean;
  competitiveMode?: boolean;
}

export const ControlsPanel: React.FC<ControlsPanelProps> = ({
  notesMode,
  lockedDigit,
  canUndo,
  canRedo,
  hintsRemaining,
  maxHints,
  remainingCounts,
  selectedDigit,
  hintInfo,
  isPaused,
  onUndo,
  onRedo,
  onErase,
  onToggleNotes,
  onHint,
  onApplyHint,
  onDismissHint,
  onNumberPress,
  onAutoNotes,
  onToggleLockMode,
  onToggleHiddenMode,
  onOpenSettings,
  lockModeEnabled,
  hiddenMode,
  hiddenCount,
  fadedNumbers = false,
  competitiveMode = false,
}) => {
  const activePadDigit = lockedDigit ?? selectedDigit;
  const effectiveHiddenCount: HiddenCount =
    hiddenCount !== undefined ? hiddenCount : hiddenMode ? 2 : 0;

  return (
    <div className="flex flex-col gap-4 w-full lg:w-[320px] shrink-0">
      {/* Primary Action Strip */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo || isPaused}
          title="Hoàn tác (Ctrl+Z)"
          className="flex flex-col items-center justify-center gap-1 min-h-[54px] px-1 py-2 rounded-md bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] text-[#1f2937] dark:text-[#e2e8f0] hover:bg-[#f8fafc] dark:hover:bg-[#1f2937] hover:border-[#b8c4d6] dark:hover:border-[#475569] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <Undo2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">Hoàn tác</span>
        </button>

        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo || isPaused}
          title="Làm lại (Ctrl+Y)"
          className="flex flex-col items-center justify-center gap-1 min-h-[54px] px-1 py-2 rounded-md bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] text-[#1f2937] dark:text-[#e2e8f0] hover:bg-[#f8fafc] dark:hover:bg-[#1f2937] hover:border-[#b8c4d6] dark:hover:border-[#475569] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <Redo2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">Làm lại</span>
        </button>

        <button
          type="button"
          onClick={onErase}
          disabled={isPaused}
          title="Xóa ô (Backspace)"
          className="flex flex-col items-center justify-center gap-1 min-h-[54px] px-1 py-2 rounded-md bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] text-[#1f2937] dark:text-[#e2e8f0] hover:bg-[#f8fafc] dark:hover:bg-[#1f2937] hover:border-[#b8c4d6] dark:hover:border-[#475569] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <Eraser className="w-[18px] h-[18px]" strokeWidth={1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">Xóa</span>
        </button>

        <button
          type="button"
          onClick={onToggleNotes}
          disabled={isPaused}
          aria-pressed={notesMode}
          title="Chế độ ghi chú (N)"
          className={[
            'relative flex flex-col items-center justify-center gap-1 min-h-[54px] px-1 py-2 rounded-md border transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
            notesMode
              ? 'bg-[#1d4ed8] dark:bg-[#2563eb] border-[#1d4ed8] dark:border-[#3b82f6] text-white'
              : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] text-[#1f2937] dark:text-[#e2e8f0] hover:bg-[#f8fafc] dark:hover:bg-[#1f2937] hover:border-[#b8c4d6] dark:hover:border-[#475569]',
          ].join(' ')}
        >
          <Pencil className="w-[18px] h-[18px]" strokeWidth={1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap">
            {notesMode ? 'Nháp: Bật' : 'Ghi chú'}
          </span>
        </button>

        <button
          type="button"
          onClick={onHint}
          disabled={isPaused || competitiveMode || hintsRemaining <= 0}
          title={
            competitiveMode
              ? 'Gợi ý bị tắt trong chế độ thi đấu online'
              : `Gợi ý thông minh (H) — Còn ${hintsRemaining}/${maxHints}`
          }
          className="relative flex flex-col items-center justify-center gap-1 min-h-[54px] px-1 py-2 rounded-md bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] text-[#1f2937] dark:text-[#e2e8f0] hover:bg-amber-50 dark:hover:bg-amber-950/30 hover:border-amber-300 dark:hover:border-amber-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <Lightbulb className="w-[18px] h-[18px]" strokeWidth={1.9} />
          <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
            {competitiveMode ? 'Không gợi ý' : `Gợi ý (${hintsRemaining})`}
          </span>
        </button>
      </div>

      {/* Number Pad: 9-col compact row on mobile, tactile 3x3 grid on desktop */}
      <div
        role="group"
        aria-label="Bàn phím số 1 đến 9"
        className="grid grid-cols-9 lg:grid-cols-3 gap-1.5 sm:gap-2"
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
          const left = remainingCounts[num] ?? 0;
          const isCompleted = !fadedNumbers && left === 0;
          const isActive = lockModeEnabled && lockedDigit === num;
          const isSameSelected = !lockModeEnabled && activePadDigit === num;

          return (
            <button
              key={num}
              type="button"
              onClick={() => onNumberPress(num)}
              disabled={isPaused || (isCompleted && !notesMode && !isActive)}
              aria-label={fadedNumbers ? `Số ${num}` : `Số ${num}, còn ${left} ô`}
              className={[
                'flex flex-col items-center justify-center rounded-md border transition-all duration-100 select-none',
                'h-[52px] sm:h-[58px] lg:h-[72px] cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] dark:focus-visible:ring-[#60a5fa]',
                'active:scale-[0.97]',
                isActive
                  ? 'bg-[#1d4ed8] dark:bg-[#2563eb] border-[#1d4ed8] dark:border-[#3b82f6] text-white shadow-sm'
                  : isCompleted
                  ? 'bg-[#eef2f6] dark:bg-[#131922] border-transparent text-[#9aa5b5] dark:text-[#475569] cursor-default'
                  : isSameSelected
                  ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#93c5fd] dark:border-[#3b82f6] text-[#1d4ed8] dark:text-[#93c5fd]'
                  : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] text-[#111827] dark:text-[#eef2f7] hover:bg-[#f1f5fa] dark:hover:bg-[#1f2937] hover:border-[#b8c4d6] dark:hover:border-[#475569]',
              ].join(' ')}
            >
              <span className="font-mono tabular-nums text-[22px] sm:text-[26px] lg:text-[30px] leading-none font-medium">
                {num}
              </span>
              {!fadedNumbers && (
                <span
                  className={[
                    'mt-1 text-[10px] sm:text-[11px] leading-none tabular-nums font-medium',
                    isActive
                      ? 'text-blue-100'
                      : isCompleted
                      ? 'text-[#9aa5b5] dark:text-[#475569]'
                      : 'text-[#64748b] dark:text-[#94a3b8]',
                  ].join(' ')}
                >
                  {isCompleted ? 'Xong' : `còn ${left}`}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Subtle Secondary Utilities */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5 pt-2 border-t border-[#e2e8f0] dark:border-[#253041]">
        <button
          type="button"
          onClick={onToggleHiddenMode}
          disabled={isPaused || competitiveMode}
          aria-pressed={effectiveHiddenCount > 0}
          title={
            competitiveMode
              ? 'Chế độ ẩn được khóa theo kết quả bình chọn của phòng'
              : 'Bấm để chuyển: Tắt → Hidden (2 ô) → Hidden 2.0 (4 ô)'
          }
          className={[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
            effectiveHiddenCount > 0
              ? 'bg-[#1e293b] dark:bg-[#e2e8f0] border-[#1e293b] dark:border-[#e2e8f0] text-white dark:text-[#0f172a]'
              : 'border-[#dce2ec] dark:border-[#2a3444] bg-white dark:bg-[#161d27] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#f1f5fa] dark:hover:bg-[#1f2937]',
          ].join(' ')}
        >
          <EyeOff className="w-3.5 h-3.5" />
          {competitiveMode
            ? effectiveHiddenCount > 0
              ? 'Ẩn: Theo vote (Bật)'
              : 'Ẩn: Theo vote (Tắt)'
            : effectiveHiddenCount === 4
            ? 'Hidden 2.0 (4 ô)'
            : effectiveHiddenCount === 2
            ? 'Hidden (2 ô)'
            : 'Chế độ ẩn'}
        </button>

        <button
          type="button"
          onClick={onToggleLockMode}
          disabled={isPaused}
          aria-pressed={lockModeEnabled}
          className={[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
            lockModeEnabled
              ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#93c5fd] dark:border-[#3b82f6] text-[#1d4ed8] dark:text-[#93c5fd]'
              : 'border-[#dce2ec] dark:border-[#2a3444] bg-white dark:bg-[#161d27] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#f1f5fa] dark:hover:bg-[#1f2937]',
          ].join(' ')}
        >
          <Lock className="w-3.5 h-3.5" />
          {lockModeEnabled ? 'Khóa số: Bật' : 'Khóa số'}
        </button>

        <button
          type="button"
          onClick={onAutoNotes}
          disabled={isPaused}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#dce2ec] dark:border-[#2a3444] bg-white dark:bg-[#161d27] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#f1f5fa] dark:hover:bg-[#1f2937] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Điền nháp
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-md border border-[#dce2ec] dark:border-[#2a3444] bg-white dark:bg-[#161d27] text-[#334155] dark:text-[#cbd5e1] hover:bg-[#f1f5fa] dark:hover:bg-[#1f2937] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Cài đặt
        </button>
      </div>

      {/* Contextual Smart Hint Explanation */}
      {hintInfo && (
        <div
          role="status"
          className="p-3.5 rounded-md bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 text-[#78350f] dark:text-amber-100 animate-modal-enter"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold">
              {hintInfo.technique === 'single_candidate'
                ? 'Gợi ý: Ô duy nhất một khả năng'
                : hintInfo.technique === 'hidden_single'
                ? 'Gợi ý: Vị trí duy nhất của số'
                : 'Gợi ý trực tiếp'}
            </p>
            <button
              type="button"
              onClick={onDismissHint}
              aria-label="Đóng gợi ý"
              className="text-amber-700/70 dark:text-amber-300/70 hover:text-amber-900 dark:hover:text-amber-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-[#78350f]/90 dark:text-amber-100/90">
            {hintInfo.reason}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={onApplyHint}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-700 hover:bg-amber-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Điền số {hintInfo.value}
            </button>
            <button
              type="button"
              onClick={onDismissHint}
              className="px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Để tự điền
            </button>
          </div>
        </div>
      )}

      {/* Quiet Desktop Keyboard Guide */}
      <p className="hidden lg:block text-[12px] leading-relaxed text-[#64748b] dark:text-[#7c8ba1]">
        Phím tắt: Mũi tên để di chuyển · 1–9 điền số · N bật ghi chú · H gợi ý · Backspace xóa · Space tạm dừng.
      </p>
    </div>
  );
};
