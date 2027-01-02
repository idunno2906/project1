import React, { useState } from 'react';
import { Award, RotateCcw, Trophy, X } from 'lucide-react';
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  Difficulty,
  GameSettings,
  HiddenCount,
  StatsMap,
} from '../types/sudoku';
import { formatTime } from '../utils/sudokuEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface ModalShellProps {
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

const ModalShell: React.FC<ModalShellProps> = ({
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-md',
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/45 dark:bg-black/65 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${maxWidthClass} bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2c384a] rounded-lg shadow-2xl p-6 animate-modal-enter`}
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#e8edf4] dark:border-[#253041]">
          <h2 className="font-display text-xl font-semibold text-[#111827] dark:text-[#eef2f7]">
            {title}
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="p-1.5 rounded-md text-[#64748b] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#f1f5f9] dark:hover:bg-[#1f2937] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  difficulty: Difficulty;
  elapsedSeconds: number;
  mistakes: number;
  hintsUsed: number;
  isNewBest: boolean;
  hiddenModeUsed?: boolean;
  hiddenCountUsed?: HiddenCount;
  fadedNumbersUsed?: boolean;
  bestTimeSeconds: number | null;
  onNewGame: (difficulty?: Difficulty) => void;
  onViewStats: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  difficulty,
  elapsedSeconds,
  mistakes,
  hintsUsed,
  isNewBest,
  hiddenModeUsed,
  hiddenCountUsed,
  fadedNumbersUsed,
  bestTimeSeconds,
  onNewGame,
  onViewStats,
}) => {
  const modLabels: string[] = [];
  if (hiddenCountUsed === 4) modLabels.push('Hidden 2.0');
  else if (hiddenCountUsed === 2 || hiddenModeUsed) modLabels.push('Hidden');
  if (fadedNumbersUsed) modLabels.push('Faded Numbers');
  return (
    <ModalShell title="Hoàn thành xuất sắc">
      <div className="flex flex-col items-center text-center">
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[#e8f0fe] dark:bg-[#1b3259] text-[#1d4ed8] dark:text-[#7cb4ff]">
          <Trophy className="w-6 h-6" strokeWidth={1.9} />
        </div>
        <p className="mt-3 text-sm text-[#475569] dark:text-[#94a3b8]">
          Bạn đã giải xong bảng Sudoku mức độ{' '}
          <strong className="font-semibold text-[#111827] dark:text-[#eef2f7]">
            {DIFFICULTIES[difficulty].label}
          </strong>
          .
        </p>
        {isNewBest && (
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Award className="w-4 h-4" />
            Kỷ lục thời gian mới!
          </p>
        )}
        {modLabels.length > 0 && (
          <p className="mt-1 text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
            Đã vượt qua thử thách: {modLabels.join(' + ')}.
          </p>
        )}

        <div className="mt-6 grid grid-cols-3 gap-4 w-full py-4 border-y border-[#e8edf4] dark:border-[#253041]">
          <div>
            <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Thời gian</p>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
              {formatTime(elapsedSeconds)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Số lỗi</p>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
              {mistakes}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Gợi ý</p>
            <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
              {hintsUsed}
            </p>
          </div>
        </div>

        {bestTimeSeconds !== null && (
          <p className="mt-3 text-xs text-[#64748b] dark:text-[#94a3b8] tabular-nums">
            Kỷ lục tốt nhất mức {DIFFICULTIES[difficulty].label}: {formatTime(bestTimeSeconds)}
          </p>
        )}

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5 w-full">
          <button
            type="button"
            onClick={() => onNewGame(difficulty)}
            className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chơi ván mới
          </button>
          <button
            type="button"
            onClick={onViewStats}
            className="px-4 py-2.5 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] bg-[#f1f5f9] dark:bg-[#1e2736] hover:bg-[#e2e8f0] dark:hover:bg-[#2a364a] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Xem thống kê
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

interface GameOverModalProps {
  mistakes: number;
  maxMistakes: number;
  onContinueUnlimited: () => void;
  onRestartPuzzle: () => void;
  onNewGame: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  mistakes,
  maxMistakes,
  onContinueUnlimited,
  onRestartPuzzle,
  onNewGame,
}) => {
  return (
    <ModalShell title="Đã hết lượt sai">
      <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94a3b8]">
        Bạn đã mắc {mistakes}/{maxMistakes} lỗi ở ván này. Bạn có thể tiếp tục hoàn thành bảng hiện tại không giới hạn lỗi, làm lại từ đầu hoặc bắt đầu ván mới.
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onContinueUnlimited}
          className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors cursor-pointer"
        >
          Tiếp tục chơi ván này
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onRestartPuzzle}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] bg-[#f1f5f9] dark:bg-[#1e2736] hover:bg-[#e2e8f0] dark:hover:bg-[#2a364a] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Chơi lại
          </button>
          <button
            type="button"
            onClick={onNewGame}
            className="px-3 py-2.5 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] bg-[#f1f5f9] dark:bg-[#1e2736] hover:bg-[#e2e8f0] dark:hover:bg-[#2a364a] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            Ván mới
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

interface StatsModalProps {
  stats: StatsMap;
  initialDifficulty: Difficulty;
  onClose: () => void;
  onResetStats: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({
  stats,
  initialDifficulty,
  onClose,
  onResetStats,
}) => {
  const [tab, setTab] = useState<'stats' | 'guide'>('stats');
  const [selectedDiff, setSelectedDiff] = useState<Difficulty>(initialDifficulty);

  const current = stats[selectedDiff];
  const winRate =
    current.gamesPlayed > 0
      ? Math.round((current.gamesWon / current.gamesPlayed) * 100)
      : 0;
  const avgTime =
    current.gamesWon > 0
      ? Math.round(current.totalTimeSeconds / current.gamesWon)
      : null;

  return (
    <ModalShell
      title={tab === 'stats' ? 'Thống kê thành tích' : 'Luật chơi & Phím tắt'}
      onClose={onClose}
      maxWidthClass="max-w-lg"
    >
      {/* Modal View Switch */}
      <div className="flex items-center gap-1 p-1 mb-5 bg-[#f1f5f9] dark:bg-[#0e131b] rounded-md">
        <button
          type="button"
          onClick={() => setTab('stats')}
          className={[
            'flex-1 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap',
            tab === 'stats'
              ? 'bg-white dark:bg-[#1e2736] text-[#111827] dark:text-[#eef2f7] shadow-xs'
              : 'text-[#64748b] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7]',
          ].join(' ')}
        >
          Thống kê
        </button>
        <button
          type="button"
          onClick={() => setTab('guide')}
          className={[
            'flex-1 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap',
            tab === 'guide'
              ? 'bg-white dark:bg-[#1e2736] text-[#111827] dark:text-[#eef2f7] shadow-xs'
              : 'text-[#64748b] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7]',
          ].join(' ')}
        >
          Hướng dẫn
        </button>
      </div>

      {tab === 'stats' ? (
        <div>
          {/* Difficulty Selector */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-[#e8edf4] dark:border-[#253041]">
            {DIFFICULTY_ORDER.map((diff) => {
              const active = selectedDiff === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setSelectedDiff(diff)}
                  className={[
                    'px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    active
                      ? 'bg-[#1d4ed8] text-white'
                      : 'text-[#475569] dark:text-[#94a3b8] hover:bg-[#f1f5f9] dark:hover:bg-[#1e2736]',
                  ].join(' ')}
                >
                  {DIFFICULTIES[diff].label}
                </button>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Đã chơi</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                {current.gamesPlayed}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Tỷ lệ thắng</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                {winRate}%
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Chuỗi thắng</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                {current.currentStreak}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Chuỗi cao nhất</p>
              <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                {current.bestStreak}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#e8edf4] dark:border-[#253041] grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Thời gian nhanh nhất</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#1d4ed8] dark:text-[#7cb4ff]">
                {current.bestTimeSeconds !== null
                  ? formatTime(current.bestTimeSeconds)
                  : '--:--'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">Thời gian trung bình</p>
              <p className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
                {avgTime !== null ? formatTime(avgTime) : '--:--'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between pt-4 border-t border-[#e8edf4] dark:border-[#253041]">
            <button
              type="button"
              onClick={onResetStats}
              className="text-xs font-medium text-[#be123c] dark:text-[#fb7185] hover:underline cursor-pointer"
            >
              Xóa toàn bộ thống kê
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-[#334155] dark:text-[#cbd5e1] leading-relaxed">
          <div>
            <h3 className="font-semibold text-[#111827] dark:text-[#eef2f7] mb-1">
              Mục tiêu trò chơi
            </h3>
            <p>
              Điền các chữ số từ 1 đến 9 vào các ô trống sao cho mỗi hàng ngang, mỗi cột dọc và mỗi khối vuông 3×3 đều chứa đủ 9 chữ số từ 1 đến 9 mà không bị trùng lặp.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[#111827] dark:text-[#eef2f7] mb-1">
              Mẹo chơi nhanh
            </h3>
            <ul className="space-y-1 text-[13px] list-disc pl-5">
              <li>Bật chế độ <strong>Ghi chú</strong> để đánh dấu các số khả thi trong từng ô trống.</li>
              <li>Bật <strong>Khóa số</strong> rồi chọn một chữ số trên bàn phím để điền nhanh nhiều ô liên tiếp.</li>
              <li>Dùng <strong>Điền nháp</strong> để tự động liệt kê các ứng viên hợp lệ cho mọi ô trống.</li>
              <li>Bật <strong>Hidden</strong> (ẩn 2 ô) hoặc <strong>Hidden 2.0</strong> (ẩn 4 ô) để luyện trí nhớ sau mỗi lượt điền số.</li>
              <li>Bật <strong>Faded Numbers</strong> để ẩn dòng số lượng &ldquo;còn ...&rdquo; dưới bàn phím số.</li>
              <li>Nút <strong>Gợi ý</strong> sẽ phân tích bước suy luận logic dễ nhất trước khi điền số.</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-[#111827] dark:text-[#eef2f7] mb-1.5">
              Phím tắt bàn phím
            </h3>
            <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-[13px] tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Di chuyển ô</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">Mũi tên / WASD</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Điền số</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">1 – 9</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Ghi chú</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">N</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Xóa ô</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">Backspace / 0</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Gợi ý</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">H</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Hoàn tác</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">Ctrl + Z</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Làm lại</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">Ctrl + Y</kbd>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#64748b] dark:text-[#94a3b8]">Tạm dừng</span>
                <kbd className="font-mono text-xs text-[#111827] dark:text-[#eef2f7]">Space / P</kbd>
              </div>
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  );
};

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onRestartPuzzle?: () => void;
  onClose: () => void;
}

interface SettingRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const SettingRow: React.FC<SettingRowProps> = ({
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b border-[#eef2f6] dark:border-[#222c3b] last:border-b-0">
    <div>
      <p className="text-sm font-medium text-[#111827] dark:text-[#eef2f7]">{label}</p>
      <p className="mt-0.5 text-xs text-[#64748b] dark:text-[#94a3b8] leading-snug">
        {description}
      </p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={[
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161d27]',
        checked ? 'bg-[#1d4ed8] dark:bg-[#2563eb]' : 'bg-[#cbd5e1] dark:bg-[#334155]',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform duration-150',
          checked ? 'translate-x-6' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  </div>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onRestartPuzzle,
  onClose,
}) => {
  return (
    <ModalShell title="Cài đặt trò chơi" onClose={onClose}>
      <div className="divide-y divide-transparent">
        <SettingRow
          label="Chế độ ẩn (Hidden)"
          description="Tạm ẩn 2 ô ngẫu nhiên sau mỗi lần điền số. Chọn Hidden 2.0 (4 ô) ở màn hình chọn chế độ thêm."
          checked={settings.hiddenCount > 0}
          onToggle={() =>
            onUpdate({
              hiddenMode: settings.hiddenCount === 0,
              hiddenCount: settings.hiddenCount === 0 ? 2 : 0,
            })
          }
        />
        <SettingRow
          label="Faded Numbers"
          description="Ẩn dòng số lượng còn lại (còn :...) dưới mỗi phím số từ 1 đến 9."
          checked={settings.fadedNumbers}
          onToggle={() => onUpdate({ fadedNumbers: !settings.fadedNumbers })}
        />
        <SettingRow
          label="Tự động kiểm tra lỗi"
          description="Báo ngay khi con số bạn điền không khớp với đáp án."
          checked={settings.autoCheckErrors}
          onToggle={() => onUpdate({ autoCheckErrors: !settings.autoCheckErrors })}
        />
        <SettingRow
          label="Giới hạn 3 lần sai"
          description="Khi tắt, bạn có thể giải thoải mái không bị dừng trò chơi."
          checked={settings.mistakeLimitEnabled}
          onToggle={() =>
            onUpdate({ mistakeLimitEnabled: !settings.mistakeLimitEnabled })
          }
        />
        <SettingRow
          label="Tự xóa ghi chú trùng"
          description="Tự động bỏ con số khỏi ô nháp cùng hàng, cột và khối 3×3."
          checked={settings.autoRemoveNotes}
          onToggle={() => onUpdate({ autoRemoveNotes: !settings.autoRemoveNotes })}
        />
        <SettingRow
          label="Làm nổi bật số giống nhau"
          description="Tô sáng mọi ô có cùng giá trị với ô bạn đang chọn."
          checked={settings.highlightMatchingDigits}
          onToggle={() =>
            onUpdate({ highlightMatchingDigits: !settings.highlightMatchingDigits })
          }
        />
        <SettingRow
          label="Âm thanh phản hồi"
          description="Phát tiếng nhẹ khi điền số, ghi chú và hoàn thành khối."
          checked={settings.soundEnabled}
          onToggle={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
        />
        <SettingRow
          label="Giao diện tối"
          description="Giảm độ chói mắt khi giải đố vào buổi tối."
          checked={settings.theme === 'dark'}
          onToggle={() =>
            onUpdate({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
        />

        <div className="flex items-center justify-between gap-4 py-3 border-t border-[#eef2f6] dark:border-[#222c3b]">
          <div>
            <p className="text-sm font-medium text-[#111827] dark:text-[#eef2f7]">
              Cài đặt thành ứng dụng
            </p>
            <p className="mt-0.5 text-xs text-[#64748b] dark:text-[#94a3b8] leading-snug">
              Tải lên màn hình chính điện thoại hoặc máy tính để chơi ngoại tuyến.
            </p>
          </div>
          <PWAInstallButton variant="menu" />
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-[#e8edf4] dark:border-[#253041] flex items-center justify-between gap-3">
        {onRestartPuzzle ? (
          <button
            type="button"
            onClick={() => {
              onRestartPuzzle();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Làm lại ván hiện tại
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
        >
          Xong
        </button>
      </div>
    </ModalShell>
  );
};
