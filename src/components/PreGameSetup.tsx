import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  EyeOff,
  Grid2x2,
  Hash,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  Difficulty,
  HiddenCount,
} from '../types/sudoku';

export interface GameModeSelection {
  difficulty: Difficulty;
  hiddenCount: HiddenCount;
  fadedNumbers: boolean;
}

interface PreGameSetupProps {
  initialDifficulty: Difficulty;
  initialHiddenCount: HiddenCount;
  initialFadedNumbers: boolean;
  savedGameSummary: {
    difficulty: Difficulty;
    filledCount: number;
  } | null;
  onStartNewGame: (selection: GameModeSelection) => void;
  onResumeSavedGame: () => void;
  onBackToTitle: () => void;
}

const DIFFICULTY_ACCENT: Record<Difficulty, string> = {
  easy: 'border-t-emerald-600 dark:border-t-emerald-500',
  medium: 'border-t-[#1d4ed8] dark:border-t-[#60a5fa]',
  hard: 'border-t-amber-600 dark:border-t-amber-500',
  expert: 'border-t-rose-600 dark:border-t-rose-500',
};

const DIFFICULTY_TEXT_ACCENT: Record<Difficulty, string> = {
  easy: 'text-emerald-700 dark:text-emerald-400',
  medium: 'text-[#1d4ed8] dark:text-[#7cb4ff]',
  hard: 'text-amber-700 dark:text-amber-400',
  expert: 'text-rose-700 dark:text-rose-400',
};

export const PreGameSetup: React.FC<PreGameSetupProps> = ({
  initialDifficulty,
  initialHiddenCount,
  initialFadedNumbers,
  savedGameSummary,
  onStartNewGame,
  onResumeSavedGame,
  onBackToTitle,
}) => {
  const [step, setStep] = useState<'difficulty' | 'mods'>('difficulty');
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>(initialDifficulty);
  const [hiddenCount, setHiddenCount] = useState<HiddenCount>(initialHiddenCount);
  const [fadedNumbers, setFadedNumbers] = useState<boolean>(initialFadedNumbers);

  const isNoMod = hiddenCount === 0 && !fadedNumbers;

  const handlePickDifficulty = (diff: Difficulty) => {
    setSelectedDifficulty(diff);
    setStep('mods');
  };

  const handleSelectNoMod = () => {
    setHiddenCount(0);
    setFadedNumbers(false);
  };

  const handleToggleHidden = (count: 2 | 4) => {
    setHiddenCount((prev) => (prev === count ? 0 : count));
  };

  const handleToggleFadedNumbers = () => {
    setFadedNumbers((prev) => !prev);
  };

  const activeModLabels: string[] = [];
  if (hiddenCount === 2) activeModLabels.push('Hidden');
  if (hiddenCount === 4) activeModLabels.push('Hidden 2.0');
  if (fadedNumbers) activeModLabels.push('Faded Numbers');
  const summaryText =
    activeModLabels.length === 0 ? 'No Mod' : activeModLabels.join(' + ');

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131b] text-[#111827] dark:text-[#e6ecf5] transition-colors duration-200 pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <header className="w-full pt-[env(safe-area-inset-top)] border-b border-[#e2e7ef] dark:border-[#1f2937] bg-white/85 dark:bg-[#121822]/85 backdrop-blur-sm">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={step === 'mods' ? () => setStep('difficulty') : onBackToTitle}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{step === 'mods' ? 'Đổi độ khó' : 'Trang chủ'}</span>
            </button>

            <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1] dark:text-[#334155]">
              |
            </span>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="Logo project1"
                className="w-7 h-7 rounded bg-white p-[1px] border border-[#dce2ec] dark:border-transparent object-contain"
              />
              <span className="font-display text-lg font-bold tracking-tight text-[#111827] dark:text-[#f1f5f9]">
                project1
              </span>
            </div>
          </div>

          <span className="text-xs font-medium text-[#64748b] dark:text-[#94a3b8] tabular-nums whitespace-nowrap shrink-0">
            {step === 'difficulty' ? 'Bước 1/2 · Độ khó' : 'Bước 2/2 · Chế độ thêm'}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[820px] mx-auto px-4 sm:px-6 py-7 sm:py-12 flex flex-col justify-center">
        {step === 'difficulty' ? (
          <div className="animate-modal-enter">
            <div className="text-center">
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                Chọn độ khó
              </h1>
              <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8]">
                Chọn một mức độ phù hợp trước khi chọn chế độ chơi thêm.
              </p>
            </div>

            {/* Quiet optional resume bar if an offline game is already in progress */}
            {savedGameSummary && (
              <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444]">
                <p className="text-sm text-[#334155] dark:text-[#cbd5e1] tabular-nums">
                  Đang có ván offline giải dở:{' '}
                  <strong className="font-semibold text-[#111827] dark:text-[#eef2f7]">
                    {DIFFICULTIES[savedGameSummary.difficulty].label}
                  </strong>{' '}
                  · {savedGameSummary.filledCount}/81 ô
                </p>
                <button
                  type="button"
                  onClick={onResumeSavedGame}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#1d4ed8] dark:text-[#7cb4ff] bg-[#e8f0fe] dark:bg-[#1b3259] hover:bg-[#dbeafe] dark:hover:bg-[#234072] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Tiếp tục ván cũ</span>
                </button>
              </div>
            )}

            {/* 4 Rectangular Difficulty Cards */}
            <div
              role="group"
              aria-label="Chọn độ khó Sudoku"
              className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {DIFFICULTY_ORDER.map((diff) => {
                const cfg = DIFFICULTIES[diff];
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => handlePickDifficulty(diff)}
                    className={[
                      'group relative flex flex-col justify-between text-left min-h-[144px] p-6 rounded-lg bg-white dark:bg-[#161d27]',
                      'border border-[#dce2ec] dark:border-[#2a3444] border-t-4',
                      DIFFICULTY_ACCENT[diff],
                      'hover:border-[#94a3b8] dark:hover:border-[#475569] hover:-translate-y-0.5 shadow-xs hover:shadow-md',
                      'transition-all duration-150 cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                    ].join(' ')}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-2xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                          {cfg.label}
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${DIFFICULTY_TEXT_ACCENT[diff]}`}
                        >
                          {cfg.cluesRange[0]}–{cfg.cluesRange[1]} ô
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#94a3b8]">
                        {cfg.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#eef2f6] dark:border-[#222c3b] flex items-center justify-between text-xs text-[#64748b] dark:text-[#7c8ba1] tabular-nums">
                      <span>Tối đa {cfg.maxHints} gợi ý</span>
                      <span className="font-semibold text-[#111827] dark:text-[#e2e8f0] group-hover:text-[#1d4ed8] dark:group-hover:text-[#7cb4ff] transition-colors">
                        Chọn →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="animate-modal-enter">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1d4ed8] dark:text-[#7cb4ff]">
                Độ khó đã chọn: {DIFFICULTIES[selectedDifficulty].label}
              </p>
              <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold text-[#111827] dark:text-[#f1f5f9]">
                Chọn chế độ thêm
              </h1>
              <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8]">
                Có thể chọn chơi bình thường (No Mod), bật thử thách ẩn ô hoặc kết hợp cùng Faded Numbers.
              </p>
            </div>

            {/* 4 Modifier Options Grid */}
            <div
              role="group"
              aria-label="Chọn chế độ thêm"
              className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {/* No Mod */}
              <button
                type="button"
                aria-pressed={isNoMod}
                onClick={handleSelectNoMod}
                className={[
                  'relative flex flex-col justify-between text-left min-h-[144px] p-5 rounded-lg border transition-all duration-150 cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                  isNoMod
                    ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa] shadow-sm'
                    : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={[
                        'w-9 h-9 rounded-md flex items-center justify-center shrink-0',
                        isNoMod
                          ? 'bg-[#1d4ed8] text-white'
                          : 'bg-[#f1f5f9] dark:bg-[#1f2937] text-[#475569] dark:text-[#94a3b8]',
                      ].join(' ')}
                    >
                      <Grid2x2 className="w-[18px] h-[18px]" />
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-[#111827] dark:text-[#f1f5f9]">
                        No Mod
                      </p>
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                        Cổ điển · Bình thường
                      </p>
                    </div>
                  </div>
                  {isNoMod && (
                    <Check className="w-5 h-5 text-[#1d4ed8] dark:text-[#93c5fd] shrink-0" />
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  Chơi Sudoku tiêu chuẩn, không ẩn ô và vẫn hiển thị đầy đủ số lượng còn lại.
                </p>
              </button>

              {/* Hidden (2 cells) */}
              <button
                type="button"
                aria-pressed={hiddenCount === 2}
                onClick={() => handleToggleHidden(2)}
                className={[
                  'relative flex flex-col justify-between text-left min-h-[144px] p-5 rounded-lg border transition-all duration-150 cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                  hiddenCount === 2
                    ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa] shadow-sm'
                    : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={[
                        'w-9 h-9 rounded-md flex items-center justify-center shrink-0',
                        hiddenCount === 2
                          ? 'bg-[#1d4ed8] text-white'
                          : 'bg-[#f1f5f9] dark:bg-[#1f2937] text-[#475569] dark:text-[#94a3b8]',
                      ].join(' ')}
                    >
                      <EyeOff className="w-[18px] h-[18px]" />
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-[#111827] dark:text-[#f1f5f9]">
                        Hidden
                      </p>
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                        Tạm ẩn 2 ô
                      </p>
                    </div>
                  </div>
                  {hiddenCount === 2 && (
                    <Check className="w-5 h-5 text-[#1d4ed8] dark:text-[#93c5fd] shrink-0" />
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  Sau mỗi lần điền số, 2 ô ngẫu nhiên khác sẽ tạm ẩn đi và hiện lại ở lượt tiếp theo.
                </p>
              </button>

              {/* Hidden 2.0 (4 cells) */}
              <button
                type="button"
                aria-pressed={hiddenCount === 4}
                onClick={() => handleToggleHidden(4)}
                className={[
                  'relative flex flex-col justify-between text-left min-h-[144px] p-5 rounded-lg border transition-all duration-150 cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                  hiddenCount === 4
                    ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa] shadow-sm'
                    : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={[
                        'w-9 h-9 rounded-md flex items-center justify-center shrink-0',
                        hiddenCount === 4
                          ? 'bg-[#1d4ed8] text-white'
                          : 'bg-[#f1f5f9] dark:bg-[#1f2937] text-[#475569] dark:text-[#94a3b8]',
                      ].join(' ')}
                    >
                      <Layers className="w-[18px] h-[18px]" />
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-[#111827] dark:text-[#f1f5f9]">
                        Hidden 2.0
                      </p>
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                        Tạm ẩn 4 ô · Khó hơn
                      </p>
                    </div>
                  </div>
                  {hiddenCount === 4 && (
                    <Check className="w-5 h-5 text-[#1d4ed8] dark:text-[#93c5fd] shrink-0" />
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  Thay vì ẩn 2 ô như bản gốc, sau mỗi lần điền số sẽ tạm ẩn 4 ô ngẫu nhiên cùng lúc.
                </p>
              </button>

              {/* Faded Numbers */}
              <button
                type="button"
                aria-pressed={fadedNumbers}
                onClick={handleToggleFadedNumbers}
                className={[
                  'relative flex flex-col justify-between text-left min-h-[144px] p-5 rounded-lg border transition-all duration-150 cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]',
                  fadedNumbers
                    ? 'bg-[#e8f0fe] dark:bg-[#1b3259] border-[#1d4ed8] dark:border-[#60a5fa] shadow-sm'
                    : 'bg-white dark:bg-[#161d27] border-[#dce2ec] dark:border-[#2a3444] hover:border-[#94a3b8] dark:hover:border-[#475569]',
                ].join(' ')}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={[
                        'w-9 h-9 rounded-md flex items-center justify-center shrink-0',
                        fadedNumbers
                          ? 'bg-[#1d4ed8] text-white'
                          : 'bg-[#f1f5f9] dark:bg-[#1f2937] text-[#475569] dark:text-[#94a3b8]',
                      ].join(' ')}
                    >
                      <Hash className="w-[18px] h-[18px]" />
                    </div>
                    <div>
                      <p className="font-display text-lg font-bold text-[#111827] dark:text-[#f1f5f9]">
                        Faded Numbers
                      </p>
                      <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
                        Ẩn số lượng còn lại
                      </p>
                    </div>
                  </div>
                  {fadedNumbers && (
                    <Check className="w-5 h-5 text-[#1d4ed8] dark:text-[#93c5fd] shrink-0" />
                  )}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#cbd5e1]">
                  Ẩn dòng &ldquo;còn ...&rdquo; dưới mỗi phím số 1–9 để bạn tự quan sát và đếm trên bảng.
                </p>
              </button>
            </div>

            {/* Bottom Summary + Start Action */}
            <div className="mt-7 pt-5 border-t border-[#dce2ec] dark:border-[#253041] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm text-[#475569] dark:text-[#94a3b8]">
                <Sparkles className="w-4 h-4 text-[#1d4ed8] dark:text-[#7cb4ff] shrink-0" />
                <span>
                  Đã chọn:{' '}
                  <strong className="font-semibold text-[#111827] dark:text-[#eef2f7]">
                    {DIFFICULTIES[selectedDifficulty].label} · {summaryText}
                  </strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  onStartNewGame({
                    difficulty: selectedDifficulty,
                    hiddenCount,
                    fadedNumbers,
                  })
                }
                className="inline-flex items-center justify-center gap-2 h-11 px-7 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1d4ed8]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Bắt đầu chơi</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
