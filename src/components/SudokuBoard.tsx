import React from 'react';
import { EyeOff, Play } from 'lucide-react';
import { CellPos, Grid, HintInfo, NotesGrid } from '../types/sudoku';

interface SudokuBoardProps {
  board: Grid;
  initialPuzzle: Grid;
  solution: Grid;
  notes: NotesGrid;
  selectedCell: CellPos | null;
  lockedDigit: number | null;
  duplicateConflicts: Set<string>;
  autoCheckErrors: boolean;
  highlightMatchingDigits: boolean;
  hintInfo: HintInfo | null;
  hiddenCells: CellPos[];
  recentlyRevealedCells: CellPos[];
  hiddenSwapNonce: number;
  isPaused: boolean;
  lastChangedCell: { row: number; col: number; kind: 'place' | 'error'; nonce: number } | null;
  flashUnits: {
    rows: number[];
    cols: number[];
    boxes: number[];
    digits: number[];
    nonce: number;
  } | null;
  onSelectCell: (pos: CellPos) => void;
  onResume: () => void;
}

export const SudokuBoard: React.FC<SudokuBoardProps> = ({
  board,
  initialPuzzle,
  solution,
  notes,
  selectedCell,
  lockedDigit,
  duplicateConflicts,
  autoCheckErrors,
  highlightMatchingDigits,
  hintInfo,
  hiddenCells,
  recentlyRevealedCells,
  hiddenSwapNonce,
  isPaused,
  lastChangedCell,
  flashUnits,
  onSelectCell,
  onResume,
}) => {
  const hiddenSet = new Set(hiddenCells.map((p) => `${p.row},${p.col}`));
  const revealedSet = new Set(recentlyRevealedCells.map((p) => `${p.row},${p.col}`));

  const isSelectedHidden =
    selectedCell !== null && hiddenSet.has(`${selectedCell.row},${selectedCell.col}`);

  const activeDigit =
    lockedDigit !== null
      ? lockedDigit
      : selectedCell && !isSelectedHidden && board[selectedCell.row][selectedCell.col] !== 0
      ? board[selectedCell.row][selectedCell.col]
      : null;

  const isCellFlashing = (row: number, col: number, value: number) => {
    if (!flashUnits) return false;
    const boxIndex = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    return (
      flashUnits.rows.includes(row) ||
      flashUnits.cols.includes(col) ||
      flashUnits.boxes.includes(boxIndex) ||
      (value !== 0 && flashUnits.digits.includes(value))
    );
  };

  return (
    <div className="relative w-full max-w-[540px] mx-auto select-none">
      {/* Main 9x9 Grid Container */}
      <div
        role="grid"
        aria-label="Bảng Sudoku 9 nhân 9"
        className="relative grid grid-cols-9 aspect-square w-full bg-white dark:bg-[#161d27] border-2 border-[#1b2430] dark:border-[#94a3b8] rounded-md overflow-hidden shadow-[0_6px_28px_-12px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_36px_-14px_rgba(0,0,0,0.6)]"
      >
        {board.map((rowValues, row) =>
          rowValues.map((value, col) => {
            const isGiven = initialPuzzle[row][col] !== 0;
            const cellKey = `${row},${col}`;
            const isHidden = hiddenSet.has(cellKey) && value !== 0;
            const isRecentlyRevealed = revealedSet.has(cellKey) && !isHidden && value !== 0;
            const isSelected =
              selectedCell?.row === row && selectedCell?.col === col;
            const isHintTarget =
              hintInfo?.row === row && hintInfo?.col === col;
            const sameRow = selectedCell?.row === row;
            const sameCol = selectedCell?.col === col;
            const sameBox =
              selectedCell !== null &&
              Math.floor(selectedCell.row / 3) === Math.floor(row / 3) &&
              Math.floor(selectedCell.col / 3) === Math.floor(col / 3);
            const isPeer = !isSelected && (sameRow || sameCol || sameBox);

            // Crucial: never leak a hidden cell's digit through matching-digit highlight
            const isMatchingDigit =
              !isHidden &&
              highlightMatchingDigits &&
              activeDigit !== null &&
              value !== 0 &&
              value === activeDigit &&
              !isSelected;

            const isDuplicate = !isHidden && duplicateConflicts.has(cellKey);
            const isWrongAgainstSolution =
              !isHidden &&
              autoCheckErrors &&
              !isGiven &&
              value !== 0 &&
              value !== solution[row][col];
            const isError = isDuplicate || isWrongAgainstSolution;

            const isRightBoxBorder = col === 2 || col === 5;
            const isBottomBoxBorder = row === 2 || row === 5;

            const cellNotes = notes[row][col];
            const isFlashing = isCellFlashing(row, col, value);
            const isLastChanged =
              lastChangedCell?.row === row && lastChangedCell?.col === col;

            // Surface color layering (subtle, high contrast, calm archival palette)
            let bgClass = 'bg-white dark:bg-[#161d27]';
            if (isHidden) {
              bgClass = isSelected
                ? 'bg-[#e2e8f0] dark:bg-[#273449] hidden-cell-pattern'
                : 'bg-[#e9eef5] dark:bg-[#1f2937] hidden-cell-pattern';
            } else if (isHintTarget) {
              bgClass = 'bg-amber-100/90 dark:bg-amber-500/20';
            } else if (isSelected) {
              bgClass = 'bg-[#dbeafe] dark:bg-[#1e3a6d]';
            } else if (isMatchingDigit) {
              bgClass = 'bg-[#e0ecff] dark:bg-[#1b3259]';
            } else if (isError && !isGiven) {
              bgClass = 'bg-[#fff1f2] dark:bg-[#351722] conflict-stripe';
            } else if (isPeer) {
              bgClass = 'bg-[#f1f5fa] dark:bg-[#1c2533]';
            } else if (isError && isGiven) {
              bgClass = 'bg-[#fff5f6] dark:bg-[#2c1922]';
            }

            // Text color
            let textClass = 'text-[#111827] dark:text-[#eef2f7] font-semibold';
            if (isError && !isGiven) {
              textClass = 'text-[#be123c] dark:text-[#fb7185] font-semibold';
            } else if (isHintTarget && !isGiven) {
              textClass = 'text-[#92400e] dark:text-[#fcd34d] font-semibold';
            } else if (!isGiven) {
              textClass = 'text-[#1d4ed8] dark:text-[#7cb4ff] font-medium';
            } else if (isError && isGiven) {
              textClass = 'text-[#9f1239] dark:text-[#fda4af] font-semibold';
            }

            const borderRightClass =
              col === 8
                ? ''
                : isRightBoxBorder
                ? 'border-r-2 border-r-[#1b2430] dark:border-r-[#7c8ba1]'
                : 'border-r border-r-[#d7dee8] dark:border-r-[#2a3444]';

            const borderBottomClass =
              row === 8
                ? ''
                : isBottomBoxBorder
                ? 'border-b-2 border-b-[#1b2430] dark:border-b-[#7c8ba1]'
                : 'border-b border-b-[#d7dee8] dark:border-b-[#2a3444]';

            const errorLabel = isError ? ', lỗi trùng lặp hoặc sai giá trị' : '';
            const stateLabel = isHidden
              ? 'ô đang bị ẩn trong chế độ ghi nhớ'
              : isGiven
              ? `số gốc ${value}`
              : value !== 0
              ? `đã điền ${value}`
              : cellNotes.length > 0
              ? `ghi chú ${cellNotes.join(', ')}`
              : 'ô trống';

            return (
              <button
                key={`${row}-${col}`}
                type="button"
                role="gridcell"
                aria-selected={isSelected}
                aria-label={`Hàng ${row + 1}, cột ${col + 1}, ${stateLabel}${errorLabel}`}
                tabIndex={isSelected ? 0 : row === 0 && col === 0 && !selectedCell ? 0 : -1}
                onClick={() => onSelectCell({ row, col })}
                className={[
                  'relative flex items-center justify-center w-full h-full p-0 transition-colors duration-150',
                  'focus:outline-none focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] dark:focus-visible:ring-[#60a5fa]',
                  bgClass,
                  borderRightClass,
                  borderBottomClass,
                  isSelected
                    ? isHidden
                      ? 'z-10 shadow-[inset_0_0_0_2px_#475569] dark:shadow-[inset_0_0_0_2px_#94a3b8]'
                      : 'z-10 shadow-[inset_0_0_0_2px_#1d4ed8] dark:shadow-[inset_0_0_0_2px_#60a5fa]'
                    : '',
                  isHintTarget && !isSelected
                    ? 'z-10 shadow-[inset_0_0_0_2px_#d97706] dark:shadow-[inset_0_0_0_2px_#fbbf24]'
                    : '',
                  isPaused ? 'blur-md pointer-events-none' : 'cursor-pointer',
                ].join(' ')}
              >
                {/* Completion pulse overlay */}
                {isFlashing && !isHidden && (
                  <span
                    key={`flash-${flashUnits?.nonce}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[#1d4ed8]/20 dark:bg-[#60a5fa]/25 animate-unit-flash"
                  />
                )}

                {/* Tiny corner error marker for color-blind accessibility */}
                {isError && !isGiven && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[2px] right-[3px] text-[9px] leading-none font-bold text-[#be123c] dark:text-[#fb7185]"
                  >
                    !
                  </span>
                )}

                {isHidden ? (
                  <span
                    key={`hidden-${hiddenSwapNonce}`}
                    aria-hidden="true"
                    className="flex items-center justify-center text-[#475569] dark:text-[#94a3b8] animate-cell-hide"
                  >
                    <EyeOff className="w-[18px] h-[18px] sm:w-[22px] sm:h-[22px]" strokeWidth={1.9} />
                  </span>
                ) : value !== 0 ? (
                  <span
                    key={
                      isLastChanged
                        ? `val-${lastChangedCell?.nonce}`
                        : isRecentlyRevealed
                        ? `rev-${hiddenSwapNonce}`
                        : `val-static-${value}`
                    }
                    className={[
                      'font-mono tabular-nums text-[clamp(1.25rem,4.6vw,1.95rem)] leading-none tracking-tight',
                      textClass,
                      isLastChanged && lastChangedCell?.kind === 'place'
                        ? 'animate-cell-pop'
                        : '',
                      isLastChanged && lastChangedCell?.kind === 'error'
                        ? 'animate-cell-shake'
                        : '',
                      isRecentlyRevealed ? 'animate-cell-reveal' : '',
                    ].join(' ')}
                  >
                    {value}
                  </span>
                ) : cellNotes.length > 0 ? (
                  <span className="grid grid-cols-3 grid-rows-3 w-full h-full p-[2px] sm:p-[3px]">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
                      const hasNote = cellNotes.includes(n);
                      const isHighlightedNote =
                        hasNote && highlightMatchingDigits && activeDigit === n;
                      return (
                        <span
                          key={n}
                          className={[
                            'flex items-center justify-center font-mono tabular-nums text-[clamp(0.5rem,1.65vw,0.68rem)] leading-none',
                            hasNote
                              ? isHighlightedNote
                                ? 'font-bold text-[#1d4ed8] dark:text-[#93c5fd]'
                                : 'font-medium text-[#526074] dark:text-[#94a3b8]'
                              : 'text-transparent',
                          ].join(' ')}
                        >
                          {hasNote ? n : ''}
                        </span>
                      );
                    })}
                  </span>
                ) : null}
              </button>
            );
          })
        )}

        {/* Pause Curtain Overlay */}
        {isPaused && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#f3f5f8]/88 dark:bg-[#0e131b]/88 backdrop-blur-sm animate-modal-enter">
            <p className="font-display text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
              Đang tạm dừng
            </p>
            <p className="text-sm text-[#4b5563] dark:text-[#94a3b8]">
              Bảng được che lại để đảm bảo tính công bằng.
            </p>
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1d4ed8]"
            >
              <Play className="w-4 h-4 fill-current" />
              Tiếp tục chơi
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
