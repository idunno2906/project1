import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import {
  DifficultyVoteSummary,
  HiddenVoteSummary,
  MAX_NICKNAME_LENGTH,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  ROOM_CODE_LENGTH,
  RoomDoc,
  RoomPlayerDoc,
} from '../types/multiplayer';
import { DIFFICULTY_ORDER, Difficulty, Grid } from '../types/sudoku';
import { generatePuzzle } from '../utils/sudokuEngine';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code +=
      ROOM_CODE_ALPHABET[
        Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)
      ];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function sanitizeNickname(raw: string, fallback = 'Người chơi'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NICKNAME_LENGTH);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, MAX_NICKNAME_LENGTH);
}

export function gridToString(grid: Grid): string {
  return grid.map((row) => row.join('')).join('');
}

export function stringToGrid(str: string): Grid {
  const grid: Grid = [];
  for (let r = 0; r < 9; r++) {
    const row: number[] = [];
    for (let c = 0; c < 9; c++) {
      row.push(Number(str[r * 9 + c]) || 0);
    }
    grid.push(row);
  }
  return grid;
}

export function tallyDifficultyVotes(
  players: RoomPlayerDoc[]
): DifficultyVoteSummary {
  const counts: Record<Difficulty, number> = {
    easy: 0,
    medium: 0,
    hard: 0,
    expert: 0,
  };
  for (const p of players) {
    if (p.voteDifficulty in counts) {
      counts[p.voteDifficulty] += 1;
    }
  }
  let max = 0;
  for (const d of DIFFICULTY_ORDER) {
    if (counts[d] > max) max = counts[d];
  }
  const leaders =
    max === 0
      ? (['medium'] as Difficulty[])
      : DIFFICULTY_ORDER.filter((d) => counts[d] === max);
  return { counts, leaders };
}

export function tallyHiddenVotes(players: RoomPlayerDoc[]): HiddenVoteSummary {
  let on = 0;
  let off = 0;
  for (const p of players) {
    if (p.voteHidden) on += 1;
    else off += 1;
  }
  const leader = on > off ? 'on' : off > on ? 'off' : 'tie';
  return { on, off, leader };
}

export function resolveWinningDifficulty(players: RoomPlayerDoc[]): Difficulty {
  const { leaders } = tallyDifficultyVotes(players);
  return leaders[Math.floor(Math.random() * leaders.length)];
}

export function resolveWinningHiddenMode(players: RoomPlayerDoc[]): boolean {
  const { leader } = tallyHiddenVotes(players);
  if (leader === 'on') return true;
  if (leader === 'off') return false;
  return Math.random() < 0.5;
}

export async function createRoom(
  user: User,
  nickname: string,
  defaultDifficulty: Difficulty = 'medium',
  defaultHidden = false
): Promise<string> {
  const safeName = sanitizeNickname(nickname, user.displayName || 'Chủ phòng');

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode();
    const roomPath = `rooms/${code}`;
    const roomRef = doc(db, 'rooms', code);

    try {
      const existing = await getDoc(roomRef);
      if (existing.exists()) continue;

      const playerRef = doc(db, 'rooms', code, 'players', user.uid);
      const batch = writeBatch(db);

      batch.set(roomRef, {
        code,
        hostUid: user.uid,
        status: 'lobby',
        maxPlayers: MAX_ROOM_PLAYERS,
        minPlayers: MIN_ROOM_PLAYERS,
        playerCount: 1,
        selectedDifficulty: defaultDifficulty,
        selectedHiddenMode: defaultHidden,
        puzzle: '',
        solution: '',
        winnerUid: '',
        winnerName: '',
        winnerTimeSeconds: 0,
        roundNumber: 1,
        startedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(playerRef, {
        uid: user.uid,
        roomCode: code,
        name: safeName,
        voteDifficulty: defaultDifficulty,
        voteHidden: defaultHidden,
        filledCount: 0,
        mistakes: 0,
        finished: false,
        finishTimeSeconds: 0,
        roundNumber: 1,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return code;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, roomPath);
    }
  }
  throw new Error('Không thể tạo mã phòng mới. Vui lòng thử lại.');
}

export type JoinRoomResult =
  | { ok: true; roomCode: string }
  | { ok: false; reason: 'invalid_code' | 'not_found' | 'full' | 'already_started' };

export async function joinRoom(
  user: User,
  rawCode: string,
  nickname: string,
  defaultDifficulty: Difficulty = 'medium',
  defaultHidden = false
): Promise<JoinRoomResult> {
  const code = normalizeRoomCode(rawCode);
  if (code.length !== ROOM_CODE_LENGTH) {
    return { ok: false, reason: 'invalid_code' };
  }

  const roomPath = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', user.uid);

  try {
    const roomSnap = await getDoc(roomRef);

    if (!roomSnap.exists()) {
      return { ok: false, reason: 'not_found' };
    }

    const playerSnap = await getDoc(playerRef);
    const room = roomSnap.data() as RoomDoc;

    // Allow seamless rejoin if the player already belongs to this room
    if (playerSnap.exists()) {
      return { ok: true, roomCode: code };
    }

    if (room.status !== 'lobby') {
      return { ok: false, reason: 'already_started' };
    }

    if (room.playerCount >= MAX_ROOM_PLAYERS) {
      return { ok: false, reason: 'full' };
    }

    const safeName = sanitizeNickname(nickname, user.displayName || 'Người chơi');
    const batch = writeBatch(db);

    batch.set(playerRef, {
      uid: user.uid,
      roomCode: code,
      name: safeName,
      voteDifficulty: defaultDifficulty,
      voteHidden: defaultHidden,
      filledCount: 0,
      mistakes: 0,
      finished: false,
      finishTimeSeconds: 0,
      roundNumber: room.roundNumber || 1,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(roomRef, {
      playerCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { ok: true, roomCode: code };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function leaveRoom(
  user: User,
  roomCode: string,
  room: RoomDoc | null
): Promise<void> {
  const code = normalizeRoomCode(roomCode);
  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', user.uid);
  const roomPath = `rooms/${code}`;

  try {
    const batch = writeBatch(db);
    batch.delete(playerRef);
    if (room && room.hostUid === user.uid && room.playerCount <= 1) {
      batch.delete(roomRef);
    } else if (room && room.playerCount > 0) {
      batch.update(roomRef, {
        playerCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    // Swallow quietly if room was already deleted
    console.warn('leaveRoom notice:', error);
    void roomPath;
  }
}

export async function updatePlayerVote(
  roomCode: string,
  uid: string,
  patch: Partial<{ name: string; voteDifficulty: Difficulty; voteHidden: boolean }>
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) {
    cleanPatch.name = sanitizeNickname(patch.name);
  }
  if (patch.voteDifficulty !== undefined) {
    cleanPatch.voteDifficulty = patch.voteDifficulty;
  }
  if (patch.voteHidden !== undefined) {
    cleanPatch.voteHidden = patch.voteHidden;
  }
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startMatch(
  roomCode: string,
  players: RoomPlayerDoc[]
): Promise<void> {
  if (players.length < MIN_ROOM_PLAYERS) {
    throw new Error('Cần tối thiểu 2 người chơi để bắt đầu trận đấu.');
  }

  const chosenDifficulty = resolveWinningDifficulty(players);
  const chosenHiddenMode = resolveWinningHiddenMode(players);
  const { puzzle, solution } = generatePuzzle(chosenDifficulty);

  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'playing',
      selectedDifficulty: chosenDifficulty,
      selectedHiddenMode: chosenHiddenMode,
      puzzle: gridToString(puzzle),
      solution: gridToString(solution),
      winnerUid: '',
      winnerName: '',
      winnerTimeSeconds: 0,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPlayerProgress(
  roomCode: string,
  uid: string,
  roundNumber: number,
  filledCount: number,
  mistakes: number
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      roundNumber,
      filledCount: Math.max(0, Math.min(81, filledCount)),
      mistakes: Math.max(0, Math.min(999, mistakes)),
      finished: false,
      finishTimeSeconds: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPlayerFinish(
  roomCode: string,
  user: User,
  playerName: string,
  roundNumber: number,
  mistakes: number,
  finishTimeSeconds: number,
  roomStatus: RoomDoc['status'],
  currentWinnerUid: string
): Promise<boolean> {
  const safeTime = Math.max(1, Math.min(86400, Math.floor(finishTimeSeconds)));
  const safeName = sanitizeNickname(playerName, user.displayName || 'Người chơi');
  const roomRef = doc(db, 'rooms', roomCode);
  const playerRef = doc(db, 'rooms', roomCode, 'players', user.uid);

  // Attempt atomic win claim if no one has claimed first place yet
  if (roomStatus === 'playing' && !currentWinnerUid) {
    try {
      const batch = writeBatch(db);
      batch.update(playerRef, {
        roundNumber,
        filledCount: 81,
        mistakes: Math.max(0, Math.min(999, mistakes)),
        finished: true,
        finishTimeSeconds: safeTime,
        updatedAt: serverTimestamp(),
      });
      batch.update(roomRef, {
        status: 'finished',
        winnerUid: user.uid,
        winnerName: safeName,
        winnerTimeSeconds: safeTime,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    } catch {
      // Another player likely claimed first place right before us; record finish only.
    }
  }

  const path = `rooms/${roomCode}/players/${user.uid}`;
  try {
    await updateDoc(playerRef, {
      roundNumber,
      filledCount: 81,
      mistakes: Math.max(0, Math.min(999, mistakes)),
      finished: true,
      finishTimeSeconds: safeTime,
      updatedAt: serverTimestamp(),
    });
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetRoomToLobby(
  roomCode: string,
  currentRoundNumber: number
): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'lobby',
      roundNumber: currentRoundNumber + 1,
      puzzle: '',
      solution: '',
      winnerUid: '',
      winnerName: '',
      winnerTimeSeconds: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetPlayerForNewRound(
  roomCode: string,
  uid: string,
  roundNumber: number
): Promise<void> {
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      roundNumber,
      filledCount: 0,
      mistakes: 0,
      finished: false,
      finishTimeSeconds: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRoom(
  roomCode: string,
  onData: (room: RoomDoc | null) => void,
  onError: (err: unknown) => void
) {
  const path = `rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rooms', roomCode),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as RoomDoc) : null);
    },
    (error) => {
      console.error('Room listener error:', path, error);
      onError(error);
    }
  );
}

export function subscribeToPlayers(
  roomCode: string,
  onData: (players: RoomPlayerDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = `rooms/${roomCode}/players`;
  return onSnapshot(
    collection(db, 'rooms', roomCode, 'players'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as RoomPlayerDoc);
      list.sort((a, b) => {
        const ta = a.joinedAt?.toMillis?.() ?? 0;
        const tb = b.joinedAt?.toMillis?.() ?? 0;
        return ta - tb;
      });
      onData(list);
    },
    (error) => {
      console.error('Players listener error:', path, error);
      onError(error);
    }
  );
}

export { limit };
