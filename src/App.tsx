/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Moon,
  Pause,
  Play,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { ControlsPanel } from './components/ControlsPanel';
import {
  GameOverModal,
  SettingsModal,
  StatsModal,
  VictoryModal,
} from './components/Modals';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { MultiplayerMatch } from './components/MultiplayerMatch';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PreGameSetup } from './components/PreGameSetup';
import { SudokuBoard } from './components/SudokuBoard';
import { TitleScreen } from './components/TitleScreen';
import { auth, testConnection } from './lib/firebase';
import {
  fetchRoomPinCode,
  leaveRoom,
  resetPlayerForNewRound,
  subscribeToPlayers,
  subscribeToRoom,
} from './services/multiplayerService';
import { RoomDoc, RoomPlayerDoc } from './types/multiplayer';
import {
  CellPos,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  Difficulty,
  GameSettings,
  GameStatus,
  Grid,
  HiddenCount,
  HintInfo,
  HistoryEntry,
  NotesGrid,
  StatsMap,
} from './types/sudoku';
import { soundFX } from './utils/sound';
import {
  createEmptyStats,
  loadSavedGame,
  loadSettings,
  loadStats,
  recordGameLost,
  recordGameStarted,
  recordGameWon,
  saveGame,
  saveSettings,
  saveStats,
} from './utils/storage';
import {
  cloneGrid,
  cloneNotes,
  computeAutoNotes,
  countFilledCells,
  createEmptyNotes,
  findDuplicateConflicts,
  formatTime,
  generatePuzzle,
  getCompletedUnits,
  getRemainingCounts,
  getSmartHint,
  isBoardComplete,
  pickRandomHiddenCells,
  removeNotesInPeers,
} from './utils/sudokuEngine';

const DEFAULT_MAX_MISTAKES = 3;
const MAX_HISTORY = 120;

type AppScreen = 'TITLE' | 'PRE_GAME' | 'SINGLE' | 'MULTI_LOBBY' | 'MULTI_MATCH';

interface InitialBundle {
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
  hiddenCells: CellPos[];
  hiddenModeUsed: boolean;
  hiddenCountUsed: HiddenCount;
  fadedNumbersUsed: boolean;
  stats: StatsMap;
  settings: GameSettings;
}

function buildInitialBundle(): InitialBundle {
  const settings = loadSettings();
  let stats = loadStats();
  const saved = loadSavedGame();

  if (saved && saved.status !== 'VICTORY') {
    return {
      difficulty: saved.difficulty,
      initialPuzzle: saved.initialPuzzle,
      solution: saved.solution,
      board: saved.board,
      notes: saved.notes || createEmptyNotes(),
      elapsedSeconds: saved.elapsedSeconds || 0,
      mistakes: saved.mistakes || 0,
      maxMistakes: saved.maxMistakes || DEFAULT_MAX_MISTAKES,
      hintsUsed: saved.hintsUsed || 0,
      status: saved.status === 'PAUSED' ? 'PAUSED' : 'PLAYING',
      unlimitedContinuation: Boolean(saved.unlimitedContinuation),
      hiddenCells: settings.hiddenCount > 0 && Array.isArray(saved.hiddenCells) ? saved.hiddenCells : [],
      hiddenModeUsed: Boolean(saved.hiddenModeUsed || settings.hiddenCount > 0),
      hiddenCountUsed: saved.hiddenCountUsed ?? (settings.hiddenCount > 0 ? settings.hiddenCount : saved.hiddenModeUsed ? 2 : 0),
      fadedNumbersUsed: Boolean(saved.fadedNumbersUsed || settings.fadedNumbers),
      stats,
      settings,
    };
  }

  const defaultDifficulty: Difficulty = saved?.difficulty || 'medium';
  const { puzzle, solution } = generatePuzzle(defaultDifficulty);
  stats = recordGameStarted(stats, defaultDifficulty);

  return {
    difficulty: defaultDifficulty,
    initialPuzzle: puzzle,
    solution,
    board: cloneGrid(puzzle),
    notes: createEmptyNotes(),
    elapsedSeconds: 0,
    mistakes: 0,
    maxMistakes: DEFAULT_MAX_MISTAKES,
    hintsUsed: 0,
    status: 'PLAYING',
    unlimitedContinuation: false,
    hiddenCells: [],
    hiddenModeUsed: settings.hiddenCount > 0,
    hiddenCountUsed: settings.hiddenCount,
    fadedNumbersUsed: settings.fadedNumbers,
    stats,
    settings,
  };
}

export default function App() {
  const initialRef = useRef<InitialBundle | null>(null);
  if (initialRef.current === null) {
    initialRef.current = buildInitialBundle();
  }
  const init = initialRef.current;

  const [difficulty, setDifficulty] = useState<Difficulty>(init.difficulty);
  const [initialPuzzle, setInitialPuzzle] = useState<Grid>(init.initialPuzzle);
  const [solution, setSolution] = useState<Grid>(init.solution);
  const [board, setBoard] = useState<Grid>(init.board);
  const [notes, setNotes] = useState<NotesGrid>(init.notes);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(init.elapsedSeconds);
  const [mistakes, setMistakes] = useState<number>(init.mistakes);
  const [hintsUsed, setHintsUsed] = useState<number>(init.hintsUsed);
  const [status, setStatus] = useState<GameStatus>(init.status);
  const [unlimitedContinuation, setUnlimitedContinuation] = useState<boolean>(
    init.unlimitedContinuation
  );

  const [stats, setStats] = useState<StatsMap>(init.stats);
  const [settings, setSettings] = useState<GameSettings>(init.settings);

  const [selectedCell, setSelectedCell] = useState<CellPos | null>({ row: 4, col: 4 });
  const [notesMode, setNotesMode] = useState<boolean>(false);
  const [lockModeEnabled, setLockModeEnabled] = useState<boolean>(false);
  const [lockedDigit, setLockedDigit] = useState<number | null>(null);

  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);

  const [hintInfo, setHintInfo] = useState<HintInfo | null>(null);
  const [hiddenCells, setHiddenCells] = useState<CellPos[]>(init.hiddenCells);
  const [recentlyRevealedCells, setRecentlyRevealedCells] = useState<CellPos[]>([]);
  const [hiddenSwapNonce, setHiddenSwapNonce] = useState<number>(0);
  const [hiddenModeUsed, setHiddenModeUsed] = useState<boolean>(init.hiddenModeUsed);
  const [hiddenCountUsed, setHiddenCountUsed] = useState<HiddenCount>(init.hiddenCountUsed);
  const [fadedNumbersUsed, setFadedNumbersUsed] = useState<boolean>(init.fadedNumbersUsed);
  const [isNewBest, setIsNewBest] = useState<boolean>(false);
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [screen, setScreen] = useState<AppScreen>('TITLE');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomPinCode, setRoomPinCode] = useState<string | null>(null);
  const [roomDoc, setRoomDoc] = useState<RoomDoc | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayerDoc[]>([]);
  const [roomError, setRoomError] = useState<string | null>(null);
  const screenRef = useRef<AppScreen>('TITLE');
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const [showStatsModal, setShowStatsModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [pendingNewGameDiff, setPendingNewGameDiff] = useState<Difficulty | null>(null);

  const [lastChangedCell, setLastChangedCell] = useState<{
    row: number;
    col: number;
    kind: 'place' | 'error';
    nonce: number;
  } | null>(null);
  const [flashUnits, setFlashUnits] = useState<{
    rows: number[];
    cols: number[];
    boxes: number[];
    digits: number[];
    nonce: number;
  } | null>(null);

  const nonceRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((message: string) => {
    setNoticeText(message);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNoticeText(null);
    }, 2400);
  }, []);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Sync dark theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    saveSettings(settings);
  }, [settings]);

  // Initialize Firebase connection test and Auth listener once
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Subscribe to active multiplayer room & player list
  useEffect(() => {
    if (!activeRoomId || !user) {
      setRoomDoc(null);
      setRoomPlayers([]);
      setRoomPinCode(null);
      return;
    }
    setRoomError(null);
    void fetchRoomPinCode(activeRoomId).then((code) => {
      if (code) setRoomPinCode(code);
    });

    const unsubRoom = subscribeToRoom(
      activeRoomId,
      (nextRoom) => {
        setRoomDoc(nextRoom);
        if (!nextRoom) {
          setRoomError('Phòng thi đấu đã được đóng hoặc không còn tồn tại.');
          setActiveRoomId(null);
          setRoomPinCode(null);
          setRoomPlayers([]);
          setScreen((prev) => (prev === 'MULTI_MATCH' ? 'MULTI_LOBBY' : prev));
          return;
        }
        if (nextRoom.status === 'playing') {
          setScreen('MULTI_MATCH');
        } else if (nextRoom.status === 'lobby' && screenRef.current === 'MULTI_MATCH') {
          void resetPlayerForNewRound(
            nextRoom.id,
            user.uid,
            nextRoom.roundNumber
          ).catch(() => {});
          setScreen('MULTI_LOBBY');
        }
      },
      () => {
        setRoomError('Mất kết nối tạm thời với phòng thi đấu. Vui lòng thử lại.');
      }
    );

    const unsubPlayers = subscribeToPlayers(
      activeRoomId,
      (list) => setRoomPlayers(list),
      () => {
        setRoomError('Không thể cập nhật danh sách người chơi lúc này.');
      }
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [activeRoomId, user]);

  // Persist game state whenever core fields change
  useEffect(() => {
    saveGame({
      difficulty,
      initialPuzzle,
      solution,
      board,
      notes,
      elapsedSeconds,
      mistakes,
      maxMistakes: DEFAULT_MAX_MISTAKES,
      hintsUsed,
      status,
      unlimitedContinuation,
      hiddenCells,
      hiddenModeUsed,
      hiddenCountUsed,
      fadedNumbersUsed,
      savedAt: Date.now(),
    });
  }, [
    difficulty,
    initialPuzzle,
    solution,
    board,
    notes,
    elapsedSeconds,
    mistakes,
    hintsUsed,
    status,
    unlimitedContinuation,
    hiddenCells,
    hiddenModeUsed,
    hiddenCountUsed,
    fadedNumbersUsed,
  ]);

  // Timer loop (pauses outside single-player, when modal open, game paused/ended, or browser tab hidden)
  const isTimerActive =
    screen === 'SINGLE' &&
    status === 'PLAYING' &&
    !showStatsModal &&
    !showSettingsModal &&
    pendingNewGameDiff === null;

  useEffect(() => {
    if (!isTimerActive) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimerActive]);

  const duplicateConflicts = useMemo(
    () => findDuplicateConflicts(board),
    [board]
  );

  const remainingCounts = useMemo(
    () => getRemainingCounts(board, solution),
    [board, solution]
  );

  const filledCount = useMemo(() => countFilledCells(board), [board]);
  const initialCluesCount = useMemo(
    () => countFilledCells(initialPuzzle),
    [initialPuzzle]
  );
  const hasPlayerProgress = filledCount > initialCluesCount && status === 'PLAYING';

  const maxHints = DIFFICULTIES[difficulty].maxHints;
  const hintsRemaining = Math.max(0, maxHints - hintsUsed);

  const selectedDigit = useMemo(() => {
    if (!selectedCell) return null;
    const v = board[selectedCell.row][selectedCell.col];
    return v !== 0 ? v : null;
  }, [selectedCell, board]);

  const pushHistory = useCallback(
    (currentBoard: Grid, currentNotes: NotesGrid, currentHidden: CellPos[]) => {
      setUndoStack((prev) => {
        const next = [
          ...prev,
          {
            board: cloneGrid(currentBoard),
            notes: cloneNotes(currentNotes),
            hiddenCells: currentHidden.map((p) => ({ ...p })),
          },
        ];
        return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
      });
      setRedoStack([]);
    },
    []
  );

  const isCellHidden = useCallback(
    (pos: CellPos) =>
      hiddenCells.some((p) => p.row === pos.row && p.col === pos.col),
    [hiddenCells]
  );

  const startNewGame = useCallback(
    (
      targetDiff?: Difficulty,
      overrides?: { hiddenCount?: HiddenCount; fadedNumbers?: boolean }
    ) => {
      const nextDiff = targetDiff || difficulty;
      const nextHiddenCount: HiddenCount =
        overrides?.hiddenCount !== undefined ? overrides.hiddenCount : settings.hiddenCount;
      const nextFadedNumbers: boolean =
        overrides?.fadedNumbers !== undefined ? overrides.fadedNumbers : settings.fadedNumbers;

      if (overrides !== undefined) {
        setSettings((prev) => ({
          ...prev,
          hiddenCount: nextHiddenCount,
          hiddenMode: nextHiddenCount > 0,
          fadedNumbers: nextFadedNumbers,
        }));
      }

      const { puzzle, solution: nextSol } = generatePuzzle(nextDiff);
      setDifficulty(nextDiff);
      setInitialPuzzle(puzzle);
      setSolution(nextSol);
      setBoard(cloneGrid(puzzle));
      setNotes(createEmptyNotes());
      setElapsedSeconds(0);
      setMistakes(0);
      setHintsUsed(0);
      setStatus('PLAYING');
      setUnlimitedContinuation(false);
      setUndoStack([]);
      setRedoStack([]);
      setHintInfo(null);
      setHiddenCells([]);
      setRecentlyRevealedCells([]);
      setHiddenModeUsed(nextHiddenCount > 0);
      setHiddenCountUsed(nextHiddenCount);
      setFadedNumbersUsed(nextFadedNumbers);
      setIsNewBest(false);
      setLockedDigit(null);
      setLastChangedCell(null);
      setFlashUnits(null);
      setPendingNewGameDiff(null);
      setSelectedCell({ row: 4, col: 4 });
      setStats((prev) => recordGameStarted(prev, nextDiff));

      const modTags: string[] = [];
      if (nextHiddenCount === 2) modTags.push('Hidden');
      if (nextHiddenCount === 4) modTags.push('Hidden 2.0');
      if (nextFadedNumbers) modTags.push('Faded Numbers');
      const suffix = modTags.length > 0 ? ` · ${modTags.join(' + ')}` : '';
      showNotice(`Đã tạo ván mới mức ${DIFFICULTIES[nextDiff].label}${suffix}.`);
    },
    [difficulty, settings.hiddenCount, settings.fadedNumbers, showNotice]
  );

  const requestNewGame = useCallback(
    (targetDiff?: Difficulty) => {
      const nextDiff = targetDiff || difficulty;
      if (hasPlayerProgress) {
        setPendingNewGameDiff(nextDiff);
      } else {
        startNewGame(nextDiff);
      }
    },
    [difficulty, hasPlayerProgress, startNewGame]
  );

  const restartCurrentPuzzle = useCallback(() => {
    setBoard(cloneGrid(initialPuzzle));
    setNotes(createEmptyNotes());
    setElapsedSeconds(0);
    setMistakes(0);
    setHintsUsed(0);
    setStatus('PLAYING');
    setUnlimitedContinuation(false);
    setUndoStack([]);
    setRedoStack([]);
    setHintInfo(null);
    setHiddenCells([]);
    setRecentlyRevealedCells([]);
    setHiddenModeUsed(settings.hiddenCount > 0);
    setHiddenCountUsed(settings.hiddenCount);
    setFadedNumbersUsed(settings.fadedNumbers);
    setIsNewBest(false);
    setLastChangedCell(null);
    setFlashUnits(null);
    showNotice('Đã làm lại ván hiện tại từ đầu.');
  }, [initialPuzzle, settings.hiddenCount, settings.fadedNumbers, showNotice]);

  const applyDigitToCell = useCallback(
    (pos: CellPos, num: number, forceValue = false) => {
      if (status !== 'PLAYING') return;
      const { row, col } = pos;
      if (initialPuzzle[row][col] !== 0) return;

      if (isCellHidden(pos) && !forceValue) {
        showNotice('Ô này đang bị ẩn — điền một ô khác để hiện lại.');
        return;
      }

      const currentVal = board[row][col];

      // Note mode (unless forced by Hint apply)
      if (notesMode && !forceValue) {
        if (currentVal !== 0) return;
        pushHistory(board, notes, hiddenCells);
        const nextNotes = cloneNotes(notes);
        const existing = nextNotes[row][col];
        if (existing.includes(num)) {
          nextNotes[row][col] = existing.filter((n) => n !== num);
        } else {
          nextNotes[row][col] = [...existing, num].sort((a, b) => a - b);
        }
        setNotes(nextNotes);
        if (settings.soundEnabled) soundFX.note();
        return;
      }

      // Toggle off if pressing the exact same valid or invalid number
      if (!forceValue && currentVal === num) {
        pushHistory(board, notes, hiddenCells);
        const nextBoard = cloneGrid(board);
        nextBoard[row][col] = 0;
        setBoard(nextBoard);
        if (settings.soundEnabled) soundFX.erase();
        return;
      }

      pushHistory(board, notes, hiddenCells);
      const nextBoard = cloneGrid(board);
      nextBoard[row][col] = num;

      let nextNotes = cloneNotes(notes);
      const isCorrect = num === solution[row][col];

      if (isCorrect && settings.autoRemoveNotes) {
        nextNotes = removeNotesInPeers(nextNotes, row, col, num);
      } else {
        nextNotes[row][col] = [];
      }

      setBoard(nextBoard);
      setNotes(nextNotes);

      if (hintInfo && hintInfo.row === row && hintInfo.col === col && isCorrect) {
        setHintInfo(null);
      }

      nonceRef.current += 1;
      const currentNonce = nonceRef.current;

      // Helper to advance Hidden / Hidden 2.0 swap after placing a digit
      const rotateHiddenCells = () => {
        if (settings.hiddenCount <= 0) return false;
        const prevHidden = hiddenCells;
        const nextHidden = pickRandomHiddenCells(
          nextBoard,
          pos,
          prevHidden,
          settings.hiddenCount
        );
        setRecentlyRevealedCells(prevHidden);
        setHiddenCells(nextHidden);
        setHiddenSwapNonce((n) => n + 1);
        setHiddenModeUsed(true);
        setHiddenCountUsed((prev) =>
          settings.hiddenCount > prev ? settings.hiddenCount : prev
        );
        return true;
      };

      const hasImmediateError =
        (settings.autoCheckErrors && !isCorrect) ||
        findDuplicateConflicts(nextBoard).has(`${row},${col}`);

      if (hasImmediateError) {
        setLastChangedCell({ row, col, kind: 'error', nonce: currentNonce });
        if (settings.soundEnabled) soundFX.error();

        if (settings.autoCheckErrors && !isCorrect) {
          const nextMistakes = mistakes + 1;
          setMistakes(nextMistakes);
          if (
            settings.mistakeLimitEnabled &&
            !unlimitedContinuation &&
            nextMistakes >= DEFAULT_MAX_MISTAKES
          ) {
            setHiddenCells([]);
            setRecentlyRevealedCells(hiddenCells);
            setStatus('GAME_OVER');
            setStats((prev) => recordGameLost(prev, difficulty));
            return;
          }
        }
        rotateHiddenCells();
      } else {
        setLastChangedCell({ row, col, kind: 'place', nonce: currentNonce });

        if (isBoardComplete(nextBoard, solution)) {
          // Reveal all hidden cells on victory so the full solved board shines
          setRecentlyRevealedCells(hiddenCells);
          setHiddenCells([]);
          setStatus('VICTORY');
          const { stats: updatedStats, isNewBest: newBestFlag } = recordGameWon(
            stats,
            difficulty,
            elapsedSeconds
          );
          setStats(updatedStats);
          setIsNewBest(newBestFlag);
          if (settings.soundEnabled) soundFX.victory();
          return;
        }

        const didSwap = rotateHiddenCells();

        // Check completed row/col/box/digit before playing sound
        const unitsBefore = getCompletedUnits(board, solution, row, col, num);
        const unitsAfter = getCompletedUnits(nextBoard, solution, row, col, num);

        const newlyRow = !unitsBefore.row && unitsAfter.row;
        const newlyCol = !unitsBefore.col && unitsAfter.col;
        const newlyBox = !unitsBefore.box && unitsAfter.box;
        const newlyDigit = !unitsBefore.digit && unitsAfter.digit;

        if (newlyRow || newlyCol || newlyBox || newlyDigit) {
          const boxIndex = Math.floor(row / 3) * 3 + Math.floor(col / 3);
          setFlashUnits({
            rows: newlyRow ? [row] : [],
            cols: newlyCol ? [col] : [],
            boxes: newlyBox ? [boxIndex] : [],
            digits: newlyDigit ? [num] : [],
            nonce: currentNonce,
          });
          if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = window.setTimeout(() => {
            setFlashUnits(null);
          }, 500);
          if (settings.soundEnabled) soundFX.unitComplete();
        } else if (settings.soundEnabled) {
          if (didSwap) soundFX.hideSwap();
          else soundFX.place();
        }
      }
    },
    [
      status,
      initialPuzzle,
      isCellHidden,
      showNotice,
      board,
      notes,
      hiddenCells,
      notesMode,
      pushHistory,
      settings,
      solution,
      hintInfo,
      mistakes,
      unlimitedContinuation,
      difficulty,
      stats,
      elapsedSeconds,
    ]
  );

  const handleSelectCell = useCallback(
    (pos: CellPos) => {
      if (status !== 'PLAYING') return;
      setSelectedCell(pos);

      if (isCellHidden(pos)) {
        return;
      }

      if (
        lockModeEnabled &&
        lockedDigit !== null &&
        initialPuzzle[pos.row][pos.col] === 0
      ) {
        if (notesMode || board[pos.row][pos.col] === 0 || board[pos.row][pos.col] !== solution[pos.row][pos.col]) {
          applyDigitToCell(pos, lockedDigit);
        }
      }
    },
    [status, isCellHidden, lockModeEnabled, lockedDigit, initialPuzzle, notesMode, board, solution, applyDigitToCell]
  );

  const handleNumberPress = useCallback(
    (num: number) => {
      if (status !== 'PLAYING') return;
      if (lockModeEnabled) {
        setLockedDigit((prev) => (prev === num ? null : num));
        return;
      }
      if (!selectedCell) {
        showNotice('Hãy chọn một ô trống trên bảng trước khi điền số.');
        return;
      }
      if (isCellHidden(selectedCell)) {
        showNotice('Ô này đang bị ẩn — điền một ô khác để hiện lại.');
        return;
      }
      if (initialPuzzle[selectedCell.row][selectedCell.col] !== 0) {
        showNotice('Đây là ô số gốc, không thể thay đổi.');
        return;
      }
      applyDigitToCell(selectedCell, num);
    },
    [status, lockModeEnabled, selectedCell, isCellHidden, initialPuzzle, applyDigitToCell, showNotice]
  );

  const handleErase = useCallback(() => {
    if (status !== 'PLAYING' || !selectedCell) return;
    if (isCellHidden(selectedCell)) {
      showNotice('Ô này đang bị ẩn — điền một ô khác để hiện lại.');
      return;
    }
    const { row, col } = selectedCell;
    if (initialPuzzle[row][col] !== 0) return;
    if (board[row][col] === 0 && notes[row][col].length === 0) return;

    pushHistory(board, notes, hiddenCells);
    const nextBoard = cloneGrid(board);
    const nextNotes = cloneNotes(notes);
    nextBoard[row][col] = 0;
    nextNotes[row][col] = [];
    setBoard(nextBoard);
    setNotes(nextNotes);
    if (settings.soundEnabled) soundFX.erase();
  }, [status, selectedCell, isCellHidden, showNotice, initialPuzzle, board, notes, hiddenCells, pushHistory, settings.soundEnabled]);

  const handleUndo = useCallback(() => {
    if (status !== 'PLAYING' || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [
      ...prev,
      {
        board: cloneGrid(board),
        notes: cloneNotes(notes),
        hiddenCells: hiddenCells.map((p) => ({ ...p })),
      },
    ]);
    setUndoStack((prev) => prev.slice(0, -1));
    setBoard(previous.board);
    setNotes(previous.notes);
    setRecentlyRevealedCells(hiddenCells);
    setHiddenCells(settings.hiddenCount > 0 ? previous.hiddenCells : []);
    setHiddenSwapNonce((n) => n + 1);
    setHintInfo(null);
    if (settings.soundEnabled) soundFX.erase();
  }, [status, undoStack, board, notes, hiddenCells, settings.hiddenCount, settings.soundEnabled]);

  const handleRedo = useCallback(() => {
    if (status !== 'PLAYING' || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [
      ...prev,
      {
        board: cloneGrid(board),
        notes: cloneNotes(notes),
        hiddenCells: hiddenCells.map((p) => ({ ...p })),
      },
    ]);
    setRedoStack((prev) => prev.slice(0, -1));
    setBoard(next.board);
    setNotes(next.notes);
    setRecentlyRevealedCells(hiddenCells);
    setHiddenCells(settings.hiddenCount > 0 ? next.hiddenCells : []);
    setHiddenSwapNonce((n) => n + 1);
    setHintInfo(null);
    if (settings.soundEnabled) soundFX.note();
  }, [status, redoStack, board, notes, hiddenCells, settings.hiddenCount, settings.soundEnabled]);

  const handleHint = useCallback(() => {
    if (status !== 'PLAYING') return;
    if (hintsRemaining <= 0) {
      showNotice('Bạn đã dùng hết lượt gợi ý cho ván này.');
      return;
    }
    const hint = getSmartHint(board, solution, selectedCell);
    if (!hint) return;
    setSelectedCell({ row: hint.row, col: hint.col });
    setHintInfo(hint);
    setHintsUsed((prev) => prev + 1);
    if (settings.soundEnabled) soundFX.hint();
  }, [status, hintsRemaining, board, solution, selectedCell, settings.soundEnabled, showNotice]);

  const handleApplyHint = useCallback(() => {
    if (!hintInfo) return;
    const target: CellPos = { row: hintInfo.row, col: hintInfo.col };
    setSelectedCell(target);
    applyDigitToCell(target, hintInfo.value, true);
    setHintInfo(null);
  }, [hintInfo, applyDigitToCell]);

  const handleAutoNotes = useCallback(() => {
    if (status !== 'PLAYING') return;
    pushHistory(board, notes, hiddenCells);
    const auto = computeAutoNotes(board);
    setNotes(auto);
    if (settings.soundEnabled) soundFX.note();
    showNotice('Đã tự động điền các số nháp hợp lệ.');
  }, [status, board, notes, hiddenCells, pushHistory, settings.soundEnabled, showNotice]);

  const handleToggleLockMode = useCallback(() => {
    setLockModeEnabled((prev) => {
      const next = !prev;
      if (!next) setLockedDigit(null);
      else if (selectedDigit !== null && remainingCounts[selectedDigit] > 0) {
        setLockedDigit(selectedDigit);
      } else {
        const firstAvailable = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(
          (n) => remainingCounts[n] > 0
        );
        setLockedDigit(firstAvailable ?? null);
      }
      return next;
    });
  }, [selectedDigit, remainingCounts]);

  const handleTogglePause = useCallback(() => {
    setStatus((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      const normalized: Partial<GameSettings> = { ...patch };
      if (patch.hiddenCount !== undefined) {
        normalized.hiddenMode = patch.hiddenCount > 0;
      } else if (patch.hiddenMode !== undefined) {
        normalized.hiddenCount = patch.hiddenMode
          ? settings.hiddenCount > 0
            ? settings.hiddenCount
            : 2
          : 0;
      }

      if (
        normalized.hiddenCount !== undefined &&
        normalized.hiddenCount !== settings.hiddenCount
      ) {
        if (normalized.hiddenCount === 0) {
          setRecentlyRevealedCells(hiddenCells);
          setHiddenCells([]);
          setHiddenSwapNonce((n) => n + 1);
          showNotice('Đã tắt Chế độ ẩn và hiện lại toàn bộ ô.');
        } else if (normalized.hiddenCount === 2) {
          setHiddenModeUsed(true);
          setHiddenCountUsed((prev) => (prev < 2 ? 2 : prev));
          showNotice('Đã bật Hidden: mỗi lần điền số sẽ tạm ẩn 2 ô ngẫu nhiên.');
        } else {
          setHiddenModeUsed(true);
          setHiddenCountUsed(4);
          showNotice('Đã bật Hidden 2.0: mỗi lần điền số sẽ tạm ẩn 4 ô ngẫu nhiên.');
        }
      }

      if (
        normalized.fadedNumbers !== undefined &&
        normalized.fadedNumbers !== settings.fadedNumbers
      ) {
        if (normalized.fadedNumbers) {
          setFadedNumbersUsed(true);
          showNotice('Đã bật Faded Numbers: ẩn bộ đếm số còn lại.');
        } else {
          showNotice('Đã tắt Faded Numbers: hiện lại bộ đếm số.');
        }
      }

      setSettings((prev) => ({ ...prev, ...normalized }));
    },
    [settings.hiddenCount, settings.fadedNumbers, hiddenCells, showNotice]
  );

  const handleToggleHiddenMode = useCallback(() => {
    const nextCount: HiddenCount =
      settings.hiddenCount === 0 ? 2 : settings.hiddenCount === 2 ? 4 : 0;
    handleUpdateSettings({ hiddenCount: nextCount, hiddenMode: nextCount > 0 });
  }, [handleUpdateSettings, settings.hiddenCount]);

  const handleResetStats = useCallback(() => {
    const empty = createEmptyStats();
    setStats(empty);
    saveStats(empty);
    showNotice('Đã xóa toàn bộ thống kê thành tích.');
  }, [showNotice]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      // Close modals on Escape
      if (e.key === 'Escape') {
        if (pendingNewGameDiff !== null) {
          setPendingNewGameDiff(null);
          return;
        }
        if (showSettingsModal) {
          setShowSettingsModal(false);
          return;
        }
        if (showStatsModal) {
          setShowStatsModal(false);
          return;
        }
        if (hintInfo) {
          setHintInfo(null);
          return;
        }
        if (lockModeEnabled) {
          setLockModeEnabled(false);
          setLockedDigit(null);
        }
        return;
      }

      // Ignore game keys when modal is open or not on Single Player board
      if (
        screen !== 'SINGLE' ||
        showStatsModal ||
        showSettingsModal ||
        pendingNewGameDiff !== null
      ) {
        return;
      }

      if (e.key === ' ' || e.key.toLowerCase() === 'p') {
        if (status === 'PLAYING' || status === 'PAUSED') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (status !== 'PLAYING') return;

      // Undo / Redo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Arrow / WASD movement
      const key = e.key.toLowerCase();
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd'
      ) {
        e.preventDefault();
        setSelectedCell((prev) => {
          const cur = prev || { row: 4, col: 4 };
          if (e.key === 'ArrowUp' || key === 'w')
            return { row: (cur.row + 8) % 9, col: cur.col };
          if (e.key === 'ArrowDown' || key === 's')
            return { row: (cur.row + 1) % 9, col: cur.col };
          if (e.key === 'ArrowLeft' || key === 'a')
            return { row: cur.row, col: (cur.col + 8) % 9 };
          return { row: cur.row, col: (cur.col + 1) % 9 };
        });
        return;
      }

      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        handleNumberPress(Number(e.key));
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleErase();
        return;
      }

      if (key === 'n') {
        e.preventDefault();
        setNotesMode((prev) => !prev);
        return;
      }

      if (key === 'h') {
        e.preventDefault();
        handleHint();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    status,
    showStatsModal,
    showSettingsModal,
    pendingNewGameDiff,
    hintInfo,
    lockModeEnabled,
    handleTogglePause,
    handleUndo,
    handleRedo,
    handleNumberPress,
    handleErase,
    handleHint,
  ]);

  const handleLeaveMultiplayerRoom = useCallback(async () => {
    const idToLeave = activeRoomId;
    const roomToLeave = roomDoc;
    const pinToDelete = roomPinCode;
    setActiveRoomId(null);
    setRoomPinCode(null);
    setRoomDoc(null);
    setRoomPlayers([]);
    setRoomError(null);
    setScreen('MULTI_LOBBY');
    if (user && idToLeave) {
      await leaveRoom(user, idToLeave, roomToLeave, pinToDelete);
    }
  }, [activeRoomId, roomDoc, roomPinCode, user]);

  const savedGameSummary =
    filledCount > initialCluesCount &&
    status !== 'VICTORY' &&
    status !== 'GAME_OVER'
      ? { difficulty, filledCount }
      : null;

  const mistakeText =
    settings.mistakeLimitEnabled && !unlimitedContinuation
      ? `Lỗi: ${mistakes}/${DEFAULT_MAX_MISTAKES}`
      : `Lỗi: ${mistakes}`;

  if (screen === 'TITLE') {
    return (
      <>
        <TitleScreen
          settings={settings}
          savedGameSummary={savedGameSummary}
          onPlayOffline={() => setScreen('PRE_GAME')}
          onPlayMultiplayer={() => {
            setRoomError(null);
            setScreen('MULTI_LOBBY');
          }}
          onOpenSettings={() => setShowSettingsModal(true)}
          onToggleTheme={() =>
            handleUpdateSettings({
              theme: settings.theme === 'dark' ? 'light' : 'dark',
            })
          }
          onToggleSound={() =>
            handleUpdateSettings({ soundEnabled: !settings.soundEnabled })
          }
        />

        {showSettingsModal && (
          <SettingsModal
            settings={settings}
            onUpdate={handleUpdateSettings}
            onClose={() => setShowSettingsModal(false)}
          />
        )}

        <OfflineIndicator />
      </>
    );
  }

  if (screen === 'PRE_GAME') {
    return (
      <>
        <PreGameSetup
          initialDifficulty={difficulty}
          initialHiddenCount={settings.hiddenCount}
          initialFadedNumbers={settings.fadedNumbers}
          savedGameSummary={savedGameSummary}
          onStartNewGame={({ difficulty: d, hiddenCount: hc, fadedNumbers: fn }) => {
            startNewGame(d, { hiddenCount: hc, fadedNumbers: fn });
            setScreen('SINGLE');
          }}
          onResumeSavedGame={() => setScreen('SINGLE')}
          onBackToTitle={() => setScreen('TITLE')}
        />

        <OfflineIndicator />
      </>
    );
  }

  if (screen === 'MULTI_LOBBY') {
    return (
      <>
        <MultiplayerLobby
          user={user}
          authLoading={authLoading}
          room={roomDoc}
          roomPinCode={roomPinCode}
          players={roomPlayers}
          activeRoomId={activeRoomId}
          roomError={roomError}
          defaultDifficulty={difficulty}
          defaultHiddenMode={settings.hiddenMode}
          onEnterRoom={(roomId, pinCode) => {
            setRoomError(null);
            setRoomPinCode(pinCode ?? null);
            setActiveRoomId(roomId);
          }}
          onLeaveRoom={handleLeaveMultiplayerRoom}
          onBackToTitle={() => {
            setRoomError(null);
            setScreen('TITLE');
          }}
        />

        <OfflineIndicator />
      </>
    );
  }

  if (screen === 'MULTI_MATCH' && user && roomDoc && roomDoc.puzzle) {
    return (
      <>
        <MultiplayerMatch
          user={user}
          room={roomDoc}
          players={roomPlayers}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onOpenSettings={() => setShowSettingsModal(true)}
          onLeaveRoom={handleLeaveMultiplayerRoom}
        />

        {showSettingsModal && (
          <SettingsModal
            settings={settings}
            onUpdate={handleUpdateSettings}
            onClose={() => setShowSettingsModal(false)}
          />
        )}

        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131b] text-[#111827] dark:text-[#e6ecf5] transition-colors duration-200 pb-[env(safe-area-inset-bottom)]">
      {/* Top Bar Contract: 3 zones, 1 row, crisp single-line controls */}
      <header className="w-full pt-[env(safe-area-inset-top)] border-b border-[#e2e7ef] dark:border-[#1f2937] bg-white/85 dark:bg-[#121822]/85 backdrop-blur-sm">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark & wordmark (click to return to Title Screen) */}
          <button
            type="button"
            onClick={() => setScreen('TITLE')}
            aria-label="Về màn hình chính"
            title="Về màn hình chính"
            className="flex items-center gap-2.5 shrink-0 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
          >
            <img
              src="/pwa-192x192.png"
              alt="Logo project1"
              className="w-8 h-8 rounded bg-white p-[1px] border border-[#dce2ec] dark:border-transparent object-contain shrink-0"
            />
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] dark:text-[#f1f5f9] whitespace-nowrap shrink-0">
              project1
            </h1>
          </button>

          {/* Zone 2: Difficulty links (desktop) */}
          <nav
            aria-label="Chọn độ khó"
            className="hidden md:flex items-center gap-6"
          >
            {DIFFICULTY_ORDER.map((diff) => {
              const isActive = difficulty === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => requestNewGame(diff)}
                  className={[
                    'relative py-1 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] rounded-sm',
                    isActive
                      ? 'font-semibold text-[#1d4ed8] dark:text-[#7cb4ff]'
                      : 'font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7]',
                  ].join(' ')}
                >
                  {DIFFICULTIES[diff].label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#1d4ed8] dark:bg-[#60a5fa]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => requestNewGame(difficulty)}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] dark:bg-[#2563eb] dark:hover:bg-[#3b82f6] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1d4ed8]"
          >
            Ván mới
          </button>
        </div>
      </header>

      {/* Main Play Workspace */}
      <main className="flex-1 w-full max-w-[1040px] mx-auto px-4 sm:px-6 py-5 sm:py-8">
        {/* Mobile Difficulty Selector */}
        <div
          aria-label="Chọn độ khó"
          className="flex md:hidden items-center gap-1 p-1 mb-4 bg-[#e7ecf3] dark:bg-[#161d27] rounded-md"
        >
          {DIFFICULTY_ORDER.map((diff) => {
            const isActive = difficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                onClick={() => requestNewGame(diff)}
                className={[
                  'flex-1 py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  isActive
                    ? 'bg-white dark:bg-[#223047] text-[#1d4ed8] dark:text-[#93c5fd] shadow-xs font-semibold'
                    : 'text-[#475569] dark:text-[#94a3b8]',
                ].join(' ')}
              >
                {DIFFICULTIES[diff].label}
              </button>
            );
          })}
        </div>

        {/* Unboxed Status Metadata Strip (Zero-Pill Discipline) */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4 sm:mb-5 pb-3 border-b border-[#e2e7ef] dark:border-[#1f2937]">
          <div className="flex items-center gap-2.5 text-sm text-[#475569] dark:text-[#94a3b8] tabular-nums">
            <span className="font-semibold text-[#111827] dark:text-[#eef2f7]">
              {DIFFICULTIES[difficulty].label}
            </span>
            <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
            <span
              className={
                settings.mistakeLimitEnabled &&
                !unlimitedContinuation &&
                mistakes >= DEFAULT_MAX_MISTAKES - 1 &&
                mistakes > 0
                  ? 'font-semibold text-[#be123c] dark:text-[#fb7185]'
                  : ''
              }
            >
              {mistakeText}
            </span>
            <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
            <span className="font-mono font-medium text-[#111827] dark:text-[#eef2f7]">
              {formatTime(elapsedSeconds)}
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[#94a3b8] dark:text-[#475569]">·</span>
            <span className="hidden sm:inline text-xs text-[#64748b] dark:text-[#7c8ba1]">
              {filledCount}/81 ô
            </span>
            {settings.hiddenCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
                <span className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
                  {settings.hiddenCount === 4 ? 'Hidden 2.0' : 'Hidden'}
                  {hiddenCells.length > 0 ? ` (${hiddenCells.length} ô)` : ''}
                </span>
              </>
            )}
            {settings.fadedNumbers && (
              <>
                <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
                <span className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
                  Faded Numbers
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <PWAInstallButton variant="inline" />

            <button
              type="button"
              onClick={handleTogglePause}
              disabled={status !== 'PLAYING' && status !== 'PAUSED'}
              aria-label={status === 'PAUSED' ? 'Tiếp tục' : 'Tạm dừng'}
              title={status === 'PAUSED' ? 'Tiếp tục (Space)' : 'Tạm dừng (Space)'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              {status === 'PAUSED' ? (
                <Play className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {status === 'PAUSED' ? 'Tiếp tục' : 'Tạm dừng'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowStatsModal(true)}
              aria-label="Thống kê và hướng dẫn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Thống kê</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ soundEnabled: !settings.soundEnabled })
              }
              aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              title={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
              className="inline-flex items-center justify-center w-8 h-8 text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors shrink-0 cursor-pointer"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={
                settings.theme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
              }
              title={
                settings.theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'
              }
              className="inline-flex items-center justify-center w-8 h-8 text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors shrink-0 cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Transient subtle inline notification */}
        <div className="min-h-[20px] mb-2 flex items-center">
          {noticeText && (
            <p
              role="status"
              aria-live="polite"
              className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]"
            >
              {noticeText}
            </p>
          )}
        </div>

        {/* Balanced 2-Column Game Layout */}
        <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-10">
          <div className="w-full flex-1 flex justify-center">
            <SudokuBoard
              board={board}
              initialPuzzle={initialPuzzle}
              solution={solution}
              notes={notes}
              selectedCell={selectedCell}
              lockedDigit={lockModeEnabled ? lockedDigit : null}
              duplicateConflicts={duplicateConflicts}
              autoCheckErrors={settings.autoCheckErrors}
              highlightMatchingDigits={settings.highlightMatchingDigits}
              hintInfo={hintInfo}
              hiddenCells={hiddenCells}
              recentlyRevealedCells={recentlyRevealedCells}
              hiddenSwapNonce={hiddenSwapNonce}
              isPaused={status === 'PAUSED'}
              lastChangedCell={lastChangedCell}
              flashUnits={flashUnits}
              onSelectCell={handleSelectCell}
              onResume={handleTogglePause}
            />
          </div>

          <ControlsPanel
            notesMode={notesMode}
            lockedDigit={lockedDigit}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            hintsRemaining={hintsRemaining}
            maxHints={maxHints}
            remainingCounts={remainingCounts}
            selectedDigit={selectedDigit}
            hintInfo={hintInfo}
            isPaused={status === 'PAUSED'}
            lockModeEnabled={lockModeEnabled}
            hiddenMode={settings.hiddenCount > 0}
            hiddenCount={settings.hiddenCount}
            fadedNumbers={settings.fadedNumbers}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onErase={handleErase}
            onToggleNotes={() => setNotesMode((prev) => !prev)}
            onHint={handleHint}
            onApplyHint={handleApplyHint}
            onDismissHint={() => setHintInfo(null)}
            onNumberPress={handleNumberPress}
            onAutoNotes={handleAutoNotes}
            onToggleLockMode={handleToggleLockMode}
            onToggleHiddenMode={handleToggleHiddenMode}
            onOpenSettings={() => setShowSettingsModal(true)}
          />
        </div>
      </main>

      {/* Modals */}
      {status === 'VICTORY' && (
        <VictoryModal
          difficulty={difficulty}
          elapsedSeconds={elapsedSeconds}
          mistakes={mistakes}
          hintsUsed={hintsUsed}
          isNewBest={isNewBest}
          hiddenModeUsed={hiddenModeUsed}
          hiddenCountUsed={hiddenCountUsed}
          fadedNumbersUsed={fadedNumbersUsed}
          bestTimeSeconds={stats[difficulty].bestTimeSeconds}
          onNewGame={(d) => startNewGame(d)}
          onViewStats={() => setShowStatsModal(true)}
        />
      )}

      {status === 'GAME_OVER' && (
        <GameOverModal
          mistakes={mistakes}
          maxMistakes={DEFAULT_MAX_MISTAKES}
          onContinueUnlimited={() => {
            setUnlimitedContinuation(true);
            setStatus('PLAYING');
            showNotice('Đã mở chế độ tiếp tục không giới hạn lỗi.');
          }}
          onRestartPuzzle={restartCurrentPuzzle}
          onNewGame={() => startNewGame(difficulty)}
        />
      )}

      {pendingNewGameDiff !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/45 dark:bg-black/65 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingNewGameDiff(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận tạo ván mới"
            className="w-full max-w-sm bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2c384a] rounded-lg shadow-2xl p-6 animate-modal-enter"
          >
            <h2 className="font-display text-lg font-semibold text-[#111827] dark:text-[#eef2f7]">
              Bắt đầu ván mới?
            </h2>
            <p className="mt-2 text-sm text-[#475569] dark:text-[#94a3b8] leading-relaxed">
              Ván Sudoku hiện tại vẫn đang giải dở. Bạn có muốn chuyển sang ván mới mức{' '}
              <strong className="font-semibold text-[#111827] dark:text-[#eef2f7]">
                {DIFFICULTIES[pendingNewGameDiff].label}
              </strong>{' '}
              không?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingNewGameDiff(null)}
                className="px-4 py-2 text-sm font-medium text-[#334155] dark:text-[#cbd5e1] bg-[#f1f5f9] dark:bg-[#1e2736] hover:bg-[#e2e8f0] dark:hover:bg-[#2a364a] rounded-md transition-colors cursor-pointer"
              >
                Tiếp tục ván cũ
              </button>
              <button
                type="button"
                onClick={() => startNewGame(pendingNewGameDiff)}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
              >
                Bắt đầu mới
              </button>
            </div>
          </div>
        </div>
      )}

      {showStatsModal && (
        <StatsModal
          stats={stats}
          initialDifficulty={difficulty}
          onClose={() => setShowStatsModal(false)}
          onResetStats={handleResetStats}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          onUpdate={handleUpdateSettings}
          onRestartPuzzle={restartCurrentPuzzle}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
