export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type GameStatus = 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type Grid = number[][]; // 9x9, 0 = empty

export type NotesGrid = number[][][]; // 9x9 array of sorted candidate digits (1-9)

export interface CellPos {
  row: number;
  col: number;
}

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  cluesRange: [number, number];
  maxHints: number;
  description: string;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Dễ',
    cluesRange: [42, 45],
    maxHints: 5,
    description: 'Phù hợp làm quen, nhiều ô gợi ý sẵn.',
  },
  medium: {
    id: 'medium',
    label: 'Trung bình',
    cluesRange: [34, 37],
    maxHints: 4,
    description: 'Cân bằng giữa thư giãn và suy luận.',
  },
  hard: {
    id: 'hard',
    label: 'Khó',
    cluesRange: [28, 31],
    maxHints: 3,
    description: 'Đòi hỏi kỹ năng loại trừ và ghi chú.',
  },
  expert: {
    id: 'expert',
    label: 'Chuyên gia',
    cluesRange: [23, 26],
    maxHints: 3,
    description: 'Thử thách sâu cho người chơi kỳ cựu.',
  },
};

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

export interface HistoryEntry {
  board: Grid;
  notes: NotesGrid;
  hiddenCells: CellPos[];
}

export interface HintInfo {
  row: number;
  col: number;
  value: number;
  reason: string;
  technique: 'single_candidate' | 'hidden_single' | 'solution_reveal';
}

export interface DifficultyStats {
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  bestStreak: number;
  bestTimeSeconds: number | null;
  totalTimeSeconds: number;
}

export type StatsMap = Record<Difficulty, DifficultyStats>;

export type HiddenCount = 0 | 2 | 4;

export interface GameSettings {
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  autoCheckErrors: boolean;
  autoRemoveNotes: boolean;
  highlightMatchingDigits: boolean;
  mistakeLimitEnabled: boolean;
  hiddenMode: boolean;
  hiddenCount: HiddenCount;
  fadedNumbers: boolean;
}

export interface SavedGameState {
  difficulty: Difficulty;
  initialPuzzle: Grid;
  solution: Grid;
  board: Grid;
  notes: NotesGrid;
  elapsedSeconds: number;
  mistakes: number;
  maxMistakes: number;
  hintsUsed: number;
  status: GameStatus;
  unlimitedContinuation: boolean;
  hiddenCells?: CellPos[];
  hiddenModeUsed?: boolean;
  hiddenCountUsed?: HiddenCount;
  fadedNumbersUsed?: boolean;
  savedAt: number;
}
