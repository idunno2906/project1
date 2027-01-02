import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Crown,
  Moon,
  RotateCcw,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  resetPlayerForNewRound,
  resetRoomToLobby,
  stringToGrid,
  submitPlayerFinish,
  syncPlayerProgress,
} from '../services/multiplayerService';
import { RoomDoc, RoomPlayerDoc } from '../types/multiplayer';
import {
  CellPos,
  DIFFICULTIES,
  GameSettings,
  Grid,
  HistoryEntry,
  NotesGrid,
} from '../types/sudoku';
import { soundFX } from '../utils/sound';
import {
  cloneGrid,
  cloneNotes,
  computeAutoNotes,
  countFilledCells,
  createEmptyNotes,
  findDuplicateConflicts,
  formatTime,
  getCompletedUnits,
  getRemainingCounts,
  isBoardComplete,
  pickRandomHiddenCells,
  removeNotesInPeers,
} from '../utils/sudokuEngine';
import { ControlsPanel } from './ControlsPanel';
import { SudokuBoard } from './SudokuBoard';

interface MultiplayerMatchProps {
  user: User;
  room: RoomDoc;
  players: RoomPlayerDoc[];
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onOpenSettings: () => void;
  onLeaveRoom: () => void;
}

const MAX_HISTORY = 120;

export const MultiplayerMatch: React.FC<MultiplayerMatchProps> = ({
  user,
  room,
  players,
  settings,
  onUpdateSettings,
  onOpenSettings,
  onLeaveRoom,
}) => {
  const initialPuzzle = useMemo(() => stringToGrid(room.puzzle), [room.puzzle]);
  const solution = useMemo(() => stringToGrid(room.solution), [room.solution]);
  const hiddenModeActive = room.selectedHiddenMode;
  const isHost = room.hostUid === user.uid;

  const [board, setBoard] = useState<Grid>(() => cloneGrid(initialPuzzle));
  const [notes, setNotes] = useState<NotesGrid>(() => createEmptyNotes());
  const [mistakes, setMistakes] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [finishedLocally, setFinishedLocally] = useState<boolean>(false);
  const [showResultsModal, setShowResultsModal] = useState<boolean>(false);
  const [resettingLobby, setResettingLobby] = useState<boolean>(false);

  const [selectedCell, setSelectedCell] = useState<CellPos | null>({ row: 4, col: 4 });
  const [notesMode, setNotesMode] = useState<boolean>(false);
  const [lockModeEnabled, setLockModeEnabled] = useState<boolean>(false);
  const [lockedDigit, setLockedDigit] = useState<number | null>(null);

  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);

  const [hiddenCells, setHiddenCells] = useState<CellPos[]>([]);
  const [recentlyRevealedCells, setRecentlyRevealedCells] = useState<CellPos[]>([]);
  const [hiddenSwapNonce, setHiddenSwapNonce] = useState<number>(0);
  const [noticeText, setNoticeText] = useState<string | null>(null);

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
  const lastSyncedRef = useRef<{ filled: number; mistakes: number }>({
    filled: -1,
    mistakes: -1,
  });
  const resultsShownForStatusRef = useRef<boolean>(false);

  const myPlayer = useMemo(
    () => players.find((p) => p.uid === user.uid) ?? null,
    [players, user.uid]
  );

  const showNotice = useCallback((message: string) => {
    setNoticeText(message);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNoticeText(null), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  // Reset local board whenever a new round starts
  useEffect(() => {
    const startGrid = stringToGrid(room.puzzle);
    setBoard(cloneGrid(startGrid));
    setNotes(createEmptyNotes());
    setMistakes(0);
    setElapsedSeconds(0);
    setFinishedLocally(false);
    setShowResultsModal(false);
    setUndoStack([]);
    setRedoStack([]);
    setHiddenCells([]);
    setRecentlyRevealedCells([]);
    setLockedDigit(null);
    setLastChangedCell(null);
    setFlashUnits(null);
    resultsShownForStatusRef.current = false;
    const initialFilled = countFilledCells(startGrid);
    lastSyncedRef.current = { filled: initialFilled, mistakes: 0 };

    // Sync initial filled clues count once for accurate progress bar
    void resetPlayerForNewRound(room.id, user.uid, room.roundNumber)
      .then(() =>
        syncPlayerProgress(room.id, user.uid, room.roundNumber, initialFilled, 0)
      )
      .catch(() => {
        // Ignore transient errors on initial sync
      });
  }, [room.id, room.roundNumber, room.puzzle, user.uid]);

  // Show results modal automatically once when someone wins
  useEffect(() => {
    if (room.status === 'finished' && !resultsShownForStatusRef.current) {
      resultsShownForStatusRef.current = true;
      setShowResultsModal(true);
    }
  }, [room.status]);

  // Match timer (runs until the local player finishes)
  useEffect(() => {
    if (finishedLocally) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [finishedLocally]);

  const duplicateConflicts = useMemo(() => findDuplicateConflicts(board), [board]);
  const remainingCounts = useMemo(
    () => getRemainingCounts(board, solution),
    [board, solution]
  );
  const filledCount = useMemo(() => countFilledCells(board), [board]);

  const selectedDigit = useMemo(() => {
    if (!selectedCell) return null;
    const v = board[selectedCell.row][selectedCell.col];
    return v !== 0 ? v : null;
  }, [selectedCell, board]);

  // Sorted live leaderboard
  const rankedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      if (a.finished && !b.finished) return -1;
      if (!a.finished && b.finished) return 1;
      if (a.finished && b.finished) {
        return a.finishTimeSeconds - b.finishTimeSeconds;
      }
      if (b.filledCount !== a.filledCount) return b.filledCount - a.filledCount;
      return a.mistakes - b.mistakes;
    });
  }, [players]);

  // Sync progress to Firestore only when filledCount or mistakes actually changes
  useEffect(() => {
    if (finishedLocally) return;
    if (
      lastSyncedRef.current.filled === filledCount &&
      lastSyncedRef.current.mistakes === mistakes
    ) {
      return;
    }
    if (lastSyncedRef.current.filled === -1) return;
    lastSyncedRef.current = { filled: filledCount, mistakes };
    void syncPlayerProgress(
      room.id,
      user.uid,
      room.roundNumber,
      filledCount,
      mistakes
    ).catch(() => {
      // Ignore transient write errors during live race
    });
  }, [filledCount, mistakes, finishedLocally, room.id, room.roundNumber, user.uid]);

  const isCellHidden = useCallback(
    (pos: CellPos) => hiddenCells.some((p) => p.row === pos.row && p.col === pos.col),
    [hiddenCells]
  );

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

  const applyDigitToCell = useCallback(
    (pos: CellPos, num: number) => {
      if (finishedLocally) return;
      const { row, col } = pos;
      if (initialPuzzle[row][col] !== 0) return;

      if (isCellHidden(pos)) {
        showNotice('Ô này đang bị ẩn — điền một ô khác để hiện lại.');
        return;
      }

      const currentVal = board[row][col];

      if (notesMode) {
        if (currentVal !== 0) return;
        pushHistory(board, notes, hiddenCells);
        const nextNotes = cloneNotes(notes);
        const existing = nextNotes[row][col];
        nextNotes[row][col] = existing.includes(num)
          ? existing.filter((n) => n !== num)
          : [...existing, num].sort((a, b) => a - b);
        setNotes(nextNotes);
        if (settings.soundEnabled) soundFX.note();
        return;
      }

      if (currentVal === num) {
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

      nonceRef.current += 1;
      const currentNonce = nonceRef.current;

      const rotateHiddenCells = () => {
        if (!hiddenModeActive) return false;
        const prevHidden = hiddenCells;
        const nextHidden = pickRandomHiddenCells(nextBoard, pos, prevHidden, 2);
        setRecentlyRevealedCells(prevHidden);
        setHiddenCells(nextHidden);
        setHiddenSwapNonce((n) => n + 1);
        return true;
      };

      const hasImmediateError =
        (settings.autoCheckErrors && !isCorrect) ||
        findDuplicateConflicts(nextBoard).has(`${row},${col}`);

      if (hasImmediateError) {
        setLastChangedCell({ row, col, kind: 'error', nonce: currentNonce });
        if (settings.soundEnabled) soundFX.error();
        if (settings.autoCheckErrors && !isCorrect) {
          setMistakes((prev) => prev + 1);
        }
        rotateHiddenCells();
      } else {
        setLastChangedCell({ row, col, kind: 'place', nonce: currentNonce });

        if (isBoardComplete(nextBoard, solution)) {
          const finalTime = Math.max(1, elapsedSeconds);
          const finalMistakes = mistakes;
          setRecentlyRevealedCells(hiddenCells);
          setHiddenCells([]);
          setFinishedLocally(true);
          setShowResultsModal(true);
          if (settings.soundEnabled) soundFX.victory();

          const displayName = myPlayer?.name || user.displayName || 'Người chơi';
          void submitPlayerFinish(
            room.id,
            user,
            displayName,
            room.roundNumber,
            finalMistakes,
            finalTime,
            room.status,
            room.winnerUid
          ).then((wonFirst) => {
            if (wonFirst) {
              showNotice('Chúc mừng! Bạn đã về nhất!');
            } else {
              showNotice('Bạn đã hoàn thành bảng đấu!');
            }
          });
          return;
        }

        const didSwap = rotateHiddenCells();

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
          flashTimerRef.current = window.setTimeout(() => setFlashUnits(null), 500);
          if (settings.soundEnabled) soundFX.unitComplete();
        } else if (settings.soundEnabled) {
          if (didSwap) soundFX.hideSwap();
          else soundFX.place();
        }
      }
    },
    [
      finishedLocally,
      initialPuzzle,
      isCellHidden,
      showNotice,
      board,
      notes,
      hiddenCells,
      notesMode,
      pushHistory,
      settings.soundEnabled,
      settings.autoRemoveNotes,
      settings.autoCheckErrors,
      solution,
      hiddenModeActive,
      elapsedSeconds,
      mistakes,
      myPlayer?.name,
      user,
      room.id,
      room.roundNumber,
      room.status,
      room.winnerUid,
    ]
  );

  const handleSelectCell = useCallback(
    (pos: CellPos) => {
      if (finishedLocally) return;
      setSelectedCell(pos);
      if (isCellHidden(pos)) return;
      if (
        lockModeEnabled &&
        lockedDigit !== null &&
        initialPuzzle[pos.row][pos.col] === 0
      ) {
        if (
          notesMode ||
          board[pos.row][pos.col] === 0 ||
          board[pos.row][pos.col] !== solution[pos.row][pos.col]
        ) {
          applyDigitToCell(pos, lockedDigit);
        }
      }
    },
    [
      finishedLocally,
      isCellHidden,
      lockModeEnabled,
      lockedDigit,
      initialPuzzle,
      notesMode,
      board,
      solution,
      applyDigitToCell,
    ]
  );

  const handleNumberPress = useCallback(
    (num: number) => {
      if (finishedLocally) return;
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
    [
      finishedLocally,
      lockModeEnabled,
      selectedCell,
      isCellHidden,
      initialPuzzle,
      applyDigitToCell,
      showNotice,
    ]
  );

  const handleErase = useCallback(() => {
    if (finishedLocally || !selectedCell) return;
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
  }, [
    finishedLocally,
    selectedCell,
    isCellHidden,
    showNotice,
    initialPuzzle,
    board,
    notes,
    hiddenCells,
    pushHistory,
    settings.soundEnabled,
  ]);

  const handleUndo = useCallback(() => {
    if (finishedLocally || undoStack.length === 0) return;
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
    setHiddenCells(hiddenModeActive ? previous.hiddenCells : []);
    setHiddenSwapNonce((n) => n + 1);
    if (settings.soundEnabled) soundFX.erase();
  }, [
    finishedLocally,
    undoStack,
    board,
    notes,
    hiddenCells,
    hiddenModeActive,
    settings.soundEnabled,
  ]);

  const handleRedo = useCallback(() => {
    if (finishedLocally || redoStack.length === 0) return;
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
    setHiddenCells(hiddenModeActive ? next.hiddenCells : []);
    setHiddenSwapNonce((n) => n + 1);
    if (settings.soundEnabled) soundFX.note();
  }, [
    finishedLocally,
    redoStack,
    board,
    notes,
    hiddenCells,
    hiddenModeActive,
    settings.soundEnabled,
  ]);

  const handleAutoNotes = useCallback(() => {
    if (finishedLocally) return;
    pushHistory(board, notes, hiddenCells);
    setNotes(computeAutoNotes(board));
    if (settings.soundEnabled) soundFX.note();
    showNotice('Đã tự động điền các số nháp hợp lệ.');
  }, [finishedLocally, board, notes, hiddenCells, pushHistory, settings.soundEnabled, showNotice]);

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

  const handleReturnToLobby = async () => {
    if (!isHost || room.status !== 'finished') return;
    setResettingLobby(true);
    try {
      await resetRoomToLobby(room.id, room.roundNumber);
    } catch {
      showNotice('Không thể quay lại sảnh lúc này.');
    } finally {
      setResettingLobby(false);
    }
  };

  // Keyboard shortcuts during multiplayer match
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showResultsModal) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'Escape' && lockModeEnabled) {
        setLockModeEnabled(false);
        setLockedDigit(null);
        return;
      }

      if (finishedLocally) return;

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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showResultsModal,
    lockModeEnabled,
    finishedLocally,
    handleUndo,
    handleRedo,
    handleNumberPress,
    handleErase,
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f5f8] dark:bg-[#0e131b] text-[#111827] dark:text-[#e6ecf5] transition-colors duration-200 pb-[env(safe-area-inset-bottom)]">
      {/* Header */}
      <header className="w-full pt-[env(safe-area-inset-top)] border-b border-[#e2e7ef] dark:border-[#1f2937] bg-white/85 dark:bg-[#121822]/85 backdrop-blur-sm">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#e7ecf3] dark:hover:bg-[#1c2533] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Rời phòng</span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <img
                src="/pwa-192x192.png"
                alt="Logo project1"
                className="w-7 h-7 rounded bg-white p-[1px] border border-[#dce2ec] dark:border-transparent object-contain"
              />
              <span className="font-display text-lg font-bold tracking-tight truncate max-w-[200px] sm:max-w-xs">
                {room.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {room.status === 'finished' && (
              <button
                type="button"
                onClick={() => setShowResultsModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Xem kết quả</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ soundEnabled: !settings.soundEnabled })
              }
              aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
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
                onUpdateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={
                settings.theme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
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
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-4 sm:py-6">
        {/* Status Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#e2e7ef] dark:border-[#1f2937]">
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-[#475569] dark:text-[#94a3b8] tabular-nums">
            <span className="font-semibold text-[#111827] dark:text-[#eef2f7]">
              {DIFFICULTIES[room.selectedDifficulty].label}
            </span>
            <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
            <span>Lỗi: {mistakes}</span>
            <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
            <span className="font-mono font-medium text-[#111827] dark:text-[#eef2f7]">
              {formatTime(elapsedSeconds)}
            </span>
            <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
            <span className="text-xs text-[#64748b] dark:text-[#7c8ba1]">
              {filledCount}/81 ô
            </span>
            {hiddenModeActive && (
              <>
                <span aria-hidden="true" className="text-[#94a3b8] dark:text-[#475569]">·</span>
                <span className="text-xs font-medium text-[#1d4ed8] dark:text-[#7cb4ff]">
                  Chế độ ẩn (Theo vote)
                </span>
              </>
            )}
          </div>

          {room.status === 'finished' && room.winnerName && (
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
              Đã có người về nhất: {room.winnerName} ({formatTime(room.winnerTimeSeconds)})
            </p>
          )}
        </div>

        {/* Transient Notice */}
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

        {/* Main Workspace: Live Leaderboard + Board + Controls */}
        <div className="flex flex-col xl:flex-row items-center xl:items-start justify-center gap-6">
          {/* Live Leaderboard */}
          <aside className="w-full xl:w-[230px] shrink-0 bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2a3444] rounded-lg p-4 order-3 xl:order-1">
            <h2 className="font-display text-sm font-semibold text-[#111827] dark:text-[#eef2f7] pb-2 border-b border-[#e8edf4] dark:border-[#253041]">
              Bảng xếp hạng ({players.length})
            </h2>
            <ul className="mt-2.5 space-y-2.5">
              {rankedPlayers.map((p, idx) => {
                const isSelf = p.uid === user.uid;
                const isWinner = room.winnerUid === p.uid && p.finished;
                const pct = Math.round((p.filledCount / 81) * 100);
                return (
                  <li key={p.uid} className="text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={[
                          'truncate flex items-center gap-1',
                          isSelf
                            ? 'font-semibold text-[#1d4ed8] dark:text-[#7cb4ff]'
                            : 'font-medium text-[#111827] dark:text-[#eef2f7]',
                        ].join(' ')}
                      >
                        <span className="font-mono text-[11px] text-[#64748b] dark:text-[#94a3b8] w-4 shrink-0">
                          {idx + 1}.
                        </span>
                        {isWinner && (
                          <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                        )}
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-[#475569] dark:text-[#94a3b8] shrink-0">
                        {p.finished
                          ? formatTime(p.finishTimeSeconds)
                          : `${p.filledCount}/81`}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#e2e8f0] dark:bg-[#253041] overflow-hidden">
                      <div
                        className={[
                          'h-full transition-all duration-200',
                          p.finished
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : isSelf
                            ? 'bg-[#1d4ed8] dark:bg-[#60a5fa]'
                            : 'bg-[#64748b] dark:bg-[#475569]',
                        ].join(' ')}
                        style={{ width: `${p.finished ? 100 : pct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Sudoku Board */}
          <div className="w-full flex-1 flex justify-center order-1 xl:order-2">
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
              hintInfo={null}
              hiddenCells={hiddenCells}
              recentlyRevealedCells={recentlyRevealedCells}
              hiddenSwapNonce={hiddenSwapNonce}
              isPaused={false}
              lastChangedCell={lastChangedCell}
              flashUnits={flashUnits}
              onSelectCell={handleSelectCell}
              onResume={() => {}}
            />
          </div>

          {/* Controls Panel */}
          <div className="w-full lg:w-auto order-2 xl:order-3">
            <ControlsPanel
              notesMode={notesMode}
              lockedDigit={lockedDigit}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              hintsRemaining={0}
              maxHints={0}
              remainingCounts={remainingCounts}
              selectedDigit={selectedDigit}
              hintInfo={null}
              isPaused={finishedLocally}
              lockModeEnabled={lockModeEnabled}
              hiddenMode={hiddenModeActive}
              competitiveMode={true}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onErase={handleErase}
              onToggleNotes={() => setNotesMode((prev) => !prev)}
              onHint={() => {}}
              onApplyHint={() => {}}
              onDismissHint={() => {}}
              onNumberPress={handleNumberPress}
              onAutoNotes={handleAutoNotes}
              onToggleLockMode={handleToggleLockMode}
              onToggleHiddenMode={() => {}}
              onOpenSettings={onOpenSettings}
            />
          </div>
        </div>
      </main>

      {/* Match Results Modal */}
      {showResultsModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/45 dark:bg-black/65 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget && !finishedLocally) {
              setShowResultsModal(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Kết quả trận đấu"
            className="w-full max-w-md bg-white dark:bg-[#161d27] border border-[#dce2ec] dark:border-[#2c384a] rounded-lg shadow-2xl p-6 animate-modal-enter"
          >
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-[#e8f0fe] dark:bg-[#1b3259] text-[#1d4ed8] dark:text-[#7cb4ff] flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
              <h2 className="mt-3 font-display text-2xl font-semibold text-[#111827] dark:text-[#eef2f7]">
                {room.winnerUid === user.uid
                  ? 'Bạn đã chiến thắng!'
                  : finishedLocally
                  ? 'Bạn đã hoàn thành!'
                  : 'Đã có người về nhất!'}
              </h2>
              {room.winnerName && (
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#94a3b8] tabular-nums">
                  Hạng 1:{' '}
                  <strong className="font-semibold text-[#111827] dark:text-[#eef2f7]">
                    {room.winnerName}
                  </strong>{' '}
                  · {formatTime(room.winnerTimeSeconds)}
                </p>
              )}
            </div>

            <div className="mt-5 max-h-60 overflow-y-auto divide-y divide-[#eef2f6] dark:divide-[#222c3b] border-y border-[#e8edf4] dark:border-[#253041]">
              {rankedPlayers.map((p, idx) => (
                <div
                  key={p.uid}
                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs text-[#64748b] dark:text-[#94a3b8] w-5 shrink-0">
                      #{idx + 1}
                    </span>
                    {room.winnerUid === p.uid && p.finished && (
                      <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span
                      className={[
                        'truncate',
                        p.uid === user.uid
                          ? 'font-semibold text-[#1d4ed8] dark:text-[#7cb4ff]'
                          : 'font-medium text-[#111827] dark:text-[#eef2f7]',
                      ].join(' ')}
                    >
                      {p.name}
                    </span>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#475569] dark:text-[#94a3b8] shrink-0">
                    {p.finished
                      ? `${formatTime(p.finishTimeSeconds)} · ${p.mistakes} lỗi`
                      : `${p.filledCount}/81 ô`}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              {!finishedLocally && (
                <button
                  type="button"
                  onClick={() => setShowResultsModal(false)}
                  className="w-full h-10 px-4 text-sm font-semibold text-white bg-[#1d4ed8] hover:bg-[#1e40af] rounded-md transition-colors cursor-pointer"
                >
                  Tiếp tục giải để xếp hạng
                </button>
              )}

              {isHost && room.status === 'finished' ? (
                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  disabled={resettingLobby}
                  className={[
                    'w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60',
                    finishedLocally
                      ? 'text-white bg-[#1d4ed8] hover:bg-[#1e40af]'
                      : 'text-[#111827] dark:text-[#eef2f7] bg-[#e7ecf3] dark:bg-[#1f2937] hover:bg-[#dbe3ee] dark:hover:bg-[#2a364a]',
                  ].join(' ')}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {resettingLobby ? 'Đang mở sảnh...' : 'Về sảnh bình chọn lại'}
                  </span>
                </button>
              ) : room.status === 'finished' ? (
                <p className="text-center text-xs text-[#64748b] dark:text-[#94a3b8]">
                  Đang chờ chủ phòng mở lại sảnh bình chọn ván mới...
                </p>
              ) : null}

              <button
                type="button"
                onClick={onLeaveRoom}
                className="w-full h-10 px-4 text-sm font-medium text-[#475569] dark:text-[#94a3b8] hover:text-[#111827] dark:hover:text-[#eef2f7] hover:bg-[#f1f5f9] dark:hover:bg-[#1f2937] rounded-md transition-colors cursor-pointer"
              >
                Rời phòng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
