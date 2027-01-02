import {
  Difficulty,
  DifficultyStats,
  GameSettings,
  SavedGameState,
  StatsMap,
} from '../types/sudoku';

const STORAGE_KEYS = {
  GAME: 'sudoku_vn_saved_game_v1',
  STATS: 'sudoku_vn_stats_v1',
  SETTINGS: 'sudoku_vn_settings_v1',
};

export function createEmptyDifficultyStats(): DifficultyStats {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    bestStreak: 0,
    bestTimeSeconds: null,
    totalTimeSeconds: 0,
  };
}

export function createEmptyStats(): StatsMap {
  return {
    easy: createEmptyDifficultyStats(),
    medium: createEmptyDifficultyStats(),
    hard: createEmptyDifficultyStats(),
    expert: createEmptyDifficultyStats(),
  };
}

export const DEFAULT_SETTINGS: GameSettings = {
  theme: 'light',
  soundEnabled: true,
  autoCheckErrors: true,
  autoRemoveNotes: true,
  highlightMatchingDigits: true,
  mistakeLimitEnabled: true,
  hiddenMode: false,
  hiddenCount: 0,
  fadedNumbers: false,
};

export function loadSavedGame(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GAME);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameState;
    if (
      !parsed ||
      !Array.isArray(parsed.board) ||
      parsed.board.length !== 9 ||
      !Array.isArray(parsed.solution) ||
      parsed.solution.length !== 9 ||
      !Array.isArray(parsed.initialPuzzle) ||
      parsed.initialPuzzle.length !== 9
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGame(state: SavedGameState | null): void {
  try {
    if (!state) {
      localStorage.removeItem(STORAGE_KEYS.GAME);
      return;
    }
    localStorage.setItem(STORAGE_KEYS.GAME, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadStats(): StatsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STATS);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<StatsMap>;
    return {
      easy: { ...createEmptyDifficultyStats(), ...(parsed.easy || {}) },
      medium: { ...createEmptyDifficultyStats(), ...(parsed.medium || {}) },
      hard: { ...createEmptyDifficultyStats(), ...(parsed.hard || {}) },
      expert: { ...createEmptyDifficultyStats(), ...(parsed.expert || {}) },
    };
  } catch {
    return createEmptyStats();
  }
}

export function saveStats(stats: StatsMap): void {
  try {
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const merged: GameSettings = { ...DEFAULT_SETTINGS, ...parsed };
    if (parsed.hiddenCount === undefined) {
      merged.hiddenCount = merged.hiddenMode ? 2 : 0;
    }
    merged.hiddenMode = merged.hiddenCount > 0;
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordGameStarted(stats: StatsMap, difficulty: Difficulty): StatsMap {
  const next = {
    ...stats,
    [difficulty]: {
      ...stats[difficulty],
      gamesPlayed: stats[difficulty].gamesPlayed + 1,
    },
  };
  saveStats(next);
  return next;
}

export function recordGameWon(
  stats: StatsMap,
  difficulty: Difficulty,
  timeSeconds: number
): { stats: StatsMap; isNewBest: boolean } {
  const current = stats[difficulty];
  const isNewBest =
    current.bestTimeSeconds === null || timeSeconds < current.bestTimeSeconds;
  const newStreak = current.currentStreak + 1;

  const updated: DifficultyStats = {
    ...current,
    gamesWon: current.gamesWon + 1,
    currentStreak: newStreak,
    bestStreak: Math.max(current.bestStreak, newStreak),
    bestTimeSeconds: isNewBest ? timeSeconds : current.bestTimeSeconds,
    totalTimeSeconds: current.totalTimeSeconds + timeSeconds,
  };

  const next = { ...stats, [difficulty]: updated };
  saveStats(next);
  return { stats: next, isNewBest };
}

export function recordGameLost(stats: StatsMap, difficulty: Difficulty): StatsMap {
  const next = {
    ...stats,
    [difficulty]: {
      ...stats[difficulty],
      currentStreak: 0,
    },
  };
  saveStats(next);
  return next;
}
