import {
  CellPos,
  DIFFICULTIES,
  Difficulty,
  Grid,
  HintInfo,
  NotesGrid,
} from '../types/sudoku';

export const GRID_SIZE = 9;
export const BOX_SIZE = 3;

export function createEmptyGrid(): Grid {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(0));
}

export function createEmptyNotes(): NotesGrid {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => [])
  );
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => [...row]);
}

export function cloneNotes(notes: NotesGrid): NotesGrid {
  return notes.map((row) => row.map((cell) => [...cell]));
}

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function isValidPlacement(
  grid: Grid,
  row: number,
  col: number,
  num: number
): boolean {
  for (let i = 0; i < GRID_SIZE; i++) {
    if (grid[row][i] === num || grid[i][col] === num) {
      return false;
    }
  }
  const boxRow = Math.floor(row / BOX_SIZE) * BOX_SIZE;
  const boxCol = Math.floor(col / BOX_SIZE) * BOX_SIZE;
  for (let r = boxRow; r < boxRow + BOX_SIZE; r++) {
    for (let c = boxCol; c < boxCol + BOX_SIZE; c++) {
      if (grid[r][c] === num) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Generates a complete valid 9x9 Sudoku solution using randomized backtracking.
 */
function fillCompleteGrid(grid: Grid): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === 0) {
        const candidates = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        for (const num of candidates) {
          if (isValidPlacement(grid, r, c, num)) {
            grid[r][c] = num;
            if (fillCompleteGrid(grid)) {
              return true;
            }
            grid[r][c] = 0;
          }
        }
        return false;
      }
    }
  }
  return true;
}

/**
 * Fast solver that stops as soon as `limit` solutions are found.
 * Used with limit = 2 to guarantee puzzle uniqueness.
 */
function countSolutions(grid: Grid, limit = 2): number {
  let bestRow = -1;
  let bestCol = -1;
  let bestCandidates: number[] | null = null;

  // MRV (Minimum Remaining Values) heuristic for speed
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === 0) {
        const cands: number[] = [];
        for (let num = 1; num <= 9; num++) {
          if (isValidPlacement(grid, r, c, num)) {
            cands.push(num);
          }
        }
        if (cands.length === 0) {
          return 0;
        }
        if (bestCandidates === null || cands.length < bestCandidates.length) {
          bestRow = r;
          bestCol = c;
          bestCandidates = cands;
          if (cands.length === 1) break;
        }
      }
    }
    if (bestCandidates && bestCandidates.length === 1) break;
  }

  if (bestRow === -1 || bestCandidates === null) {
    return 1;
  }

  let total = 0;
  for (const num of bestCandidates) {
    grid[bestRow][bestCol] = num;
    total += countSolutions(grid, limit - total);
    grid[bestRow][bestCol] = 0;
    if (total >= limit) {
      return total;
    }
  }
  return total;
}

/**
 * Generates a fresh Sudoku puzzle with a guaranteed unique solution.
 */
export function generatePuzzle(difficulty: Difficulty): {
  puzzle: Grid;
  solution: Grid;
} {
  const solution = createEmptyGrid();
  fillCompleteGrid(solution);

  const puzzle = cloneGrid(solution);
  const [minClues, maxClues] = DIFFICULTIES[difficulty].cluesRange;
  const targetClues =
    minClues + Math.floor(Math.random() * (maxClues - minClues + 1));

  const positions = shuffle(
    Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => ({
      row: Math.floor(idx / GRID_SIZE),
      col: idx % GRID_SIZE,
    }))
  );

  let clues = GRID_SIZE * GRID_SIZE;

  // Prefer symmetric removal first for aesthetic balance, then single removal if needed
  const visited = new Set<string>();

  for (const pos of positions) {
    if (clues <= targetClues) break;
    const key = `${pos.row},${pos.col}`;
    if (visited.has(key)) continue;

    const mirrorRow = GRID_SIZE - 1 - pos.row;
    const mirrorCol = GRID_SIZE - 1 - pos.col;
    const mirrorKey = `${mirrorRow},${mirrorCol}`;

    visited.add(key);
    visited.add(mirrorKey);

    const isCenter = pos.row === mirrorRow && pos.col === mirrorCol;
    const removeCount = isCenter ? 1 : 2;
    if (clues - removeCount < minClues - 1) {
      continue;
    }

    const savedA = puzzle[pos.row][pos.col];
    const savedB = puzzle[mirrorRow][mirrorCol];

    puzzle[pos.row][pos.col] = 0;
    if (!isCenter) {
      puzzle[mirrorRow][mirrorCol] = 0;
    }

    const testGrid = cloneGrid(puzzle);
    if (countSolutions(testGrid, 2) === 1) {
      clues -= removeCount;
    } else {
      puzzle[pos.row][pos.col] = savedA;
      if (!isCenter) {
        puzzle[mirrorRow][mirrorCol] = savedB;
      }
    }
  }

  // Fallback single-cell pass if symmetric removal left too many clues
  if (clues > maxClues) {
    const remaining = shuffle(
      Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, idx) => ({
        row: Math.floor(idx / GRID_SIZE),
        col: idx % GRID_SIZE,
      }))
    );
    for (const pos of remaining) {
      if (clues <= targetClues) break;
      if (puzzle[pos.row][pos.col] === 0) continue;
      const saved = puzzle[pos.row][pos.col];
      puzzle[pos.row][pos.col] = 0;
      const testGrid = cloneGrid(puzzle);
      if (countSolutions(testGrid, 2) === 1) {
        clues -= 1;
      } else {
        puzzle[pos.row][pos.col] = saved;
      }
    }
  }

  return { puzzle, solution };
}

/**
 * Returns legal candidate numbers for a given empty cell based on current board state.
 */
export function getCandidates(grid: Grid, row: number, col: number): number[] {
  if (grid[row][col] !== 0) return [];
  const used = new Set<number>();
  for (let i = 0; i < GRID_SIZE; i++) {
    if (grid[row][i] !== 0) used.add(grid[row][i]);
    if (grid[i][col] !== 0) used.add(grid[i][col]);
  }
  const br = Math.floor(row / BOX_SIZE) * BOX_SIZE;
  const bc = Math.floor(col / BOX_SIZE) * BOX_SIZE;
  for (let r = br; r < br + BOX_SIZE; r++) {
    for (let c = bc; c < bc + BOX_SIZE; c++) {
      if (grid[r][c] !== 0) used.add(grid[r][c]);
    }
  }
  const out: number[] = [];
  for (let n = 1; n <= 9; n++) {
    if (!used.has(n)) out.push(n);
  }
  return out;
}

/**
 * Fills pencil notes on all empty cells with their valid legal candidates.
 */
export function computeAutoNotes(grid: Grid): NotesGrid {
  const notes = createEmptyNotes();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === 0) {
        notes[r][c] = getCandidates(grid, r, c);
      }
    }
  }
  return notes;
}

/**
 * Removes a placed digit from notes in the same row, column, and 3x3 box.
 */
export function removeNotesInPeers(
  notes: NotesGrid,
  row: number,
  col: number,
  value: number
): NotesGrid {
  const next = cloneNotes(notes);
  next[row][col] = [];
  const br = Math.floor(row / BOX_SIZE) * BOX_SIZE;
  const bc = Math.floor(col / BOX_SIZE) * BOX_SIZE;

  for (let i = 0; i < GRID_SIZE; i++) {
    if (next[row][i].includes(value)) {
      next[row][i] = next[row][i].filter((n) => n !== value);
    }
    if (next[i][col].includes(value)) {
      next[i][col] = next[i][col].filter((n) => n !== value);
    }
  }
  for (let r = br; r < br + BOX_SIZE; r++) {
    for (let c = bc; c < bc + BOX_SIZE; c++) {
      if (next[r][c].includes(value)) {
        next[r][c] = next[r][c].filter((n) => n !== value);
      }
    }
  }
  return next;
}

/**
 * Returns a Set of "row,col" keys that violate row/col/box uniqueness on the board.
 */
export function findDuplicateConflicts(board: Grid): Set<string> {
  const conflicts = new Set<string>();

  for (let r = 0; r < GRID_SIZE; r++) {
    const seen = new Map<number, number[]>();
    for (let c = 0; c < GRID_SIZE; c++) {
      const val = board[r][c];
      if (val === 0) continue;
      if (!seen.has(val)) seen.set(val, []);
      seen.get(val)!.push(c);
    }
    seen.forEach((cols) => {
      if (cols.length > 1) {
        cols.forEach((c) => conflicts.add(`${r},${c}`));
      }
    });
  }

  for (let c = 0; c < GRID_SIZE; c++) {
    const seen = new Map<number, number[]>();
    for (let r = 0; r < GRID_SIZE; r++) {
      const val = board[r][c];
      if (val === 0) continue;
      if (!seen.has(val)) seen.set(val, []);
      seen.get(val)!.push(r);
    }
    seen.forEach((rows) => {
      if (rows.length > 1) {
        rows.forEach((r) => conflicts.add(`${r},${c}`));
      }
    });
  }

  for (let br = 0; br < GRID_SIZE; br += BOX_SIZE) {
    for (let bc = 0; bc < GRID_SIZE; bc += BOX_SIZE) {
      const seen = new Map<number, CellPos[]>();
      for (let r = br; r < br + BOX_SIZE; r++) {
        for (let c = bc; c < bc + BOX_SIZE; c++) {
          const val = board[r][c];
          if (val === 0) continue;
          if (!seen.has(val)) seen.set(val, []);
          seen.get(val)!.push({ row: r, col: c });
        }
      }
      seen.forEach((cells) => {
        if (cells.length > 1) {
          cells.forEach((cell) => conflicts.add(`${cell.row},${cell.col}`));
        }
      });
    }
  }

  return conflicts;
}

/**
 * Checks if the player's board completely and accurately matches the solution.
 */
export function isBoardComplete(board: Grid, solution: Grid): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] !== solution[r][c]) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Checks if a specific row, column, or 3x3 box is completely solved (matches solution).
 */
export function getCompletedUnits(
  board: Grid,
  solution: Grid,
  row: number,
  col: number,
  value: number
): { row: boolean; col: boolean; box: boolean; digit: boolean } {
  let rowDone = true;
  let colDone = true;
  let boxDone = true;
  let digitCount = 0;

  for (let i = 0; i < GRID_SIZE; i++) {
    if (board[row][i] !== solution[row][i]) rowDone = false;
    if (board[i][col] !== solution[i][col]) colDone = false;
  }

  const br = Math.floor(row / BOX_SIZE) * BOX_SIZE;
  const bc = Math.floor(col / BOX_SIZE) * BOX_SIZE;
  for (let r = br; r < br + BOX_SIZE; r++) {
    for (let c = bc; c < bc + BOX_SIZE; c++) {
      if (board[r][c] !== solution[r][c]) boxDone = false;
    }
  }

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === value && board[r][c] === solution[r][c]) {
        digitCount++;
      }
    }
  }

  return { row: rowDone, col: colDone, box: boxDone, digit: digitCount === 9 };
}

/**
 * Generates remaining count for each digit 1..9 relative to the valid solution.
 */
export function getRemainingCounts(board: Grid, solution: Grid): Record<number, number> {
  const counts: Record<number, number> = {
    1: 9,
    2: 9,
    3: 9,
    4: 9,
    5: 9,
    6: 9,
    7: 9,
    8: 9,
    9: 9,
  };
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const val = board[r][c];
      if (val >= 1 && val <= 9 && val === solution[r][c]) {
        counts[val] = Math.max(0, counts[val] - 1);
      }
    }
  }
  return counts;
}

/**
 * Smart hint generator that prioritizes logical deductions (Naked Single, Hidden Single)
 * and explains the reasoning in Vietnamese.
 */
export function getSmartHint(
  board: Grid,
  solution: Grid,
  selected: CellPos | null
): HintInfo | null {
  // 1. If the user selected an empty/wrong cell that happens to be a Naked Single, explain it right away
  const isCandidateCell = (r: number, c: number) =>
    board[r][c] === 0 || board[r][c] !== solution[r][c];

  if (selected && isCandidateCell(selected.row, selected.col)) {
    const cleanBoard = cloneGrid(board);
    cleanBoard[selected.row][selected.col] = 0;
    const cands = getCandidates(cleanBoard, selected.row, selected.col);
    if (cands.length === 1 && cands[0] === solution[selected.row][selected.col]) {
      return {
        row: selected.row,
        col: selected.col,
        value: cands[0],
        technique: 'single_candidate',
        reason: `Ô hàng ${selected.row + 1}, cột ${selected.col + 1} chỉ còn duy nhất số ${cands[0]} có thể điền mà không trùng lặp.`,
      };
    }
  }

  // Build clean board excluding wrong entries so deduction doesn't break
  const cleanBoard = createEmptyGrid();
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === solution[r][c]) {
        cleanBoard[r][c] = board[r][c];
      }
    }
  }

  // 2. Scan for any Naked Single
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (cleanBoard[r][c] !== 0) continue;
      const cands = getCandidates(cleanBoard, r, c);
      if (cands.length === 1) {
        return {
          row: r,
          col: c,
          value: cands[0],
          technique: 'single_candidate',
          reason: `Tại hàng ${r + 1}, cột ${c + 1}, mọi số khác đều đã xuất hiện ở hàng, cột hoặc ô 3×3 liên quan nên chỉ còn số ${cands[0]}.`,
        };
      }
    }
  }

  // 3. Scan for Hidden Single in rows
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let num = 1; num <= 9; num++) {
      if (cleanBoard[r].includes(num)) continue;
      const spots: number[] = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        if (cleanBoard[r][c] === 0 && isValidPlacement(cleanBoard, r, c, num)) {
          spots.push(c);
        }
      }
      if (spots.length === 1) {
        const c = spots[0];
        return {
          row: r,
          col: c,
          value: num,
          technique: 'hidden_single',
          reason: `Trong hàng ${r + 1}, số ${num} chỉ có thể đặt duy nhất ở cột ${c + 1}.`,
        };
      }
    }
  }

  // 4. Scan for Hidden Single in columns
  for (let c = 0; c < GRID_SIZE; c++) {
    for (let num = 1; num <= 9; num++) {
      let exists = false;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (cleanBoard[r][c] === num) exists = true;
      }
      if (exists) continue;
      const spots: number[] = [];
      for (let r = 0; r < GRID_SIZE; r++) {
        if (cleanBoard[r][c] === 0 && isValidPlacement(cleanBoard, r, c, num)) {
          spots.push(r);
        }
      }
      if (spots.length === 1) {
        const r = spots[0];
        return {
          row: r,
          col: c,
          value: num,
          technique: 'hidden_single',
          reason: `Trong cột ${c + 1}, số ${num} chỉ còn duy nhất một vị trí hợp lệ ở hàng ${r + 1}.`,
        };
      }
    }
  }

  // 5. Scan for Hidden Single in 3x3 boxes
  for (let br = 0; br < GRID_SIZE; br += BOX_SIZE) {
    for (let bc = 0; bc < GRID_SIZE; bc += BOX_SIZE) {
      const boxIndex = Math.floor(br / BOX_SIZE) * 3 + Math.floor(bc / BOX_SIZE) + 1;
      for (let num = 1; num <= 9; num++) {
        let exists = false;
        const spots: CellPos[] = [];
        for (let r = br; r < br + BOX_SIZE; r++) {
          for (let c = bc; c < bc + BOX_SIZE; c++) {
            if (cleanBoard[r][c] === num) exists = true;
            else if (
              cleanBoard[r][c] === 0 &&
              isValidPlacement(cleanBoard, r, c, num)
            ) {
              spots.push({ row: r, col: c });
            }
          }
        }
        if (!exists && spots.length === 1) {
          const { row, col } = spots[0];
          return {
            row,
            col,
            value: num,
            technique: 'hidden_single',
            reason: `Trong khối 3×3 số ${boxIndex}, số ${num} chỉ có thể điền tại hàng ${row + 1}, cột ${col + 1}.`,
          };
        }
      }
    }
  }

  // 6. Fallback: reveal selected empty/wrong cell, or the first empty cell
  if (selected && isCandidateCell(selected.row, selected.col)) {
    const val = solution[selected.row][selected.col];
    return {
      row: selected.row,
      col: selected.col,
      value: val,
      technique: 'solution_reveal',
      reason: `Mở gợi ý trực tiếp cho ô hàng ${selected.row + 1}, cột ${selected.col + 1}: giá trị đúng là ${val}.`,
    };
  }

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (isCandidateCell(r, c)) {
        const val = solution[r][c];
        return {
          row: r,
          col: c,
          value: val,
          technique: 'solution_reveal',
          reason: `Mở gợi ý cho ô hàng ${r + 1}, cột ${c + 1}: giá trị đúng là ${val}.`,
        };
      }
    }
  }

  return null;
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function countFilledCells(board: Grid): number {
  let count = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] !== 0) count++;
    }
  }
  return count;
}

/**
 * Picks up to `count` random filled cells to temporarily hide in Hidden Mode.
 * Always excludes `excludeCell` (the cell just filled) and avoids repeating
 * `previousHidden` cells whenever enough other filled cells exist.
 */
export function pickRandomHiddenCells(
  board: Grid,
  excludeCell: CellPos,
  previousHidden: CellPos[],
  count = 2
): CellPos[] {
  const prevKeys = new Set(previousHidden.map((p) => `${p.row},${p.col}`));
  const freshCandidates: CellPos[] = [];
  const fallbackCandidates: CellPos[] = [];

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c] === 0) continue;
      if (r === excludeCell.row && c === excludeCell.col) continue;
      if (prevKeys.has(`${r},${c}`)) {
        fallbackCandidates.push({ row: r, col: c });
      } else {
        freshCandidates.push({ row: r, col: c });
      }
    }
  }

  const primary = shuffle(freshCandidates);
  const secondary = shuffle(fallbackCandidates);
  return [...primary, ...secondary].slice(0, count);
}

