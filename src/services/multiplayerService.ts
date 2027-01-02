import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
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
  MAX_ROOM_NAME_LENGTH,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  ROOM_CODE_LENGTH,
  RoomDoc,
  RoomPlayerDoc,
  RoomVisibility,
} from '../types/multiplayer';
import { DIFFICULTY_ORDER, Difficulty, Grid } from '../types/sudoku';
import { generatePuzzle } from '../utils/sudokuEngine';

export function generatePinCode(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Math.floor(Math.random() * 1_000_000);
  }
  return String(arr[0] % 1_000_000).padStart(ROOM_CODE_LENGTH, '0');
}

export function normalizePinCode(raw: string): string {
  return raw.replace(/[^0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function sanitizeNickname(raw: string, fallback = 'Người chơi'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NICKNAME_LENGTH);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, MAX_NICKNAME_LENGTH);
}

export function sanitizeRoomName(raw: string, fallback = 'Phòng Sudoku'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_ROOM_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, MAX_ROOM_NAME_LENGTH);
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
  roomName: string,
  visibility: RoomVisibility,
  defaultDifficulty: Difficulty = 'medium',
  defaultHidden = false
): Promise<{ roomId: string; pinCode: string }> {
  const safeName = sanitizeNickname(nickname, user.displayName || 'Chủ phòng');
  const safeRoomName = sanitizeRoomName(roomName, `Phòng của ${safeName}`);
  const roomRef = doc(collection(db, 'rooms'));
  const roomId = roomRef.id;
  const pinCode = generatePinCode();
  const roomPath = `rooms/${roomId}`;

  try {
    const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);
    const secretRef = doc(db, 'rooms', roomId, 'private', 'access');
    const gateRef = doc(db, 'rooms', roomId, 'access', pinCode);
    const batch = writeBatch(db);

    batch.set(roomRef, {
      id: roomId,
      name: safeRoomName,
      visibility,
      hostUid: user.uid,
      hostName: safeName,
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
      roomId,
      name: safeName,
      joinCode: '',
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

    batch.set(secretRef, {
      roomId,
      code: pinCode,
      hostUid: user.uid,
      createdAt: serverTimestamp(),
    });

    batch.set(gateRef, {
      roomId,
      hostUid: user.uid,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { roomId, pinCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function fetchRoomPinCode(roomId: string): Promise<string | null> {
  const path = `rooms/${roomId}/private/access`;
  try {
    const snap = await getDoc(doc(db, 'rooms', roomId, 'private', 'access'));
    if (!snap.exists()) return null;
    const data = snap.data() as { code?: string };
    return typeof data.code === 'string' ? data.code : null;
  } catch (error) {
    console.warn('fetchRoomPinCode notice:', path, error);
    return null;
  }
}

export type JoinRoomResult =
  | { ok: true; roomId: string }
  | {
      ok: false;
      reason: 'invalid_code' | 'wrong_code' | 'not_found' | 'full' | 'already_started';
    };

export async function joinRoom(
  user: User,
  roomId: string,
  nickname: string,
  rawPinCode = '',
  defaultDifficulty: Difficulty = 'medium',
  defaultHidden = false
): Promise<JoinRoomResult> {
  const roomPath = `rooms/${roomId}`;
  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);

  try {
    const roomSnap = await getDoc(roomRef);
    if (!roomSnap.exists()) {
      return { ok: false, reason: 'not_found' };
    }

    const room = roomSnap.data() as RoomDoc;
    const playerSnap = await getDoc(playerRef);

    // Allow seamless rejoin if the player already belongs to this room
    if (playerSnap.exists()) {
      return { ok: true, roomId };
    }

    if (room.status !== 'lobby') {
      return { ok: false, reason: 'already_started' };
    }

    if (room.playerCount >= MAX_ROOM_PLAYERS) {
      return { ok: false, reason: 'full' };
    }

    let verifiedPin = '';
    if (room.visibility === 'private') {
      const cleanPin = normalizePinCode(rawPinCode);
      if (cleanPin.length !== ROOM_CODE_LENGTH) {
        return { ok: false, reason: 'invalid_code' };
      }
      const gateSnap = await getDoc(doc(db, 'rooms', roomId, 'access', cleanPin));
      if (!gateSnap.exists()) {
        return { ok: false, reason: 'wrong_code' };
      }
      verifiedPin = cleanPin;
    }

    const safeName = sanitizeNickname(nickname, user.displayName || 'Người chơi');
    const batch = writeBatch(db);

    batch.set(playerRef, {
      uid: user.uid,
      roomId,
      name: safeName,
      joinCode: verifiedPin,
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
    return { ok: true, roomId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function leaveRoom(
  user: User,
  roomId: string,
  room: RoomDoc | null,
  knownPinCode?: string | null
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);

  try {
    const batch = writeBatch(db);
    batch.delete(playerRef);
    if (room && room.hostUid === user.uid && room.playerCount <= 1) {
      batch.delete(doc(db, 'rooms', roomId, 'private', 'access'));
      if (knownPinCode && knownPinCode.length === ROOM_CODE_LENGTH) {
        batch.delete(doc(db, 'rooms', roomId, 'access', knownPinCode));
      }
      batch.delete(roomRef);
    } else if (room && room.playerCount > 0) {
      batch.update(roomRef, {
        playerCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    console.warn('leaveRoom notice:', error);
  }
}

export async function updatePlayerVote(
  roomId: string,
  uid: string,
  patch: Partial<{ name: string; voteDifficulty: Difficulty; voteHidden: boolean }>
): Promise<void> {
  const path = `rooms/${roomId}/players/${uid}`;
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
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startMatch(
  roomId: string,
  players: RoomPlayerDoc[]
): Promise<void> {
  if (players.length < MIN_ROOM_PLAYERS) {
    throw new Error('Cần tối thiểu 2 người chơi để bắt đầu trận đấu.');
  }

  const chosenDifficulty = resolveWinningDifficulty(players);
  const chosenHiddenMode = resolveWinningHiddenMode(players);
  const { puzzle, solution } = generatePuzzle(chosenDifficulty);

  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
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
  roomId: string,
  uid: string,
  roundNumber: number,
  filledCount: number,
  mistakes: number
): Promise<void> {
  const path = `rooms/${roomId}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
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
  roomId: string,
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
  const roomRef = doc(db, 'rooms', roomId);
  const playerRef = doc(db, 'rooms', roomId, 'players', user.uid);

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
      // Another player likely claimed first place right before us.
    }
  }

  const path = `rooms/${roomId}/players/${user.uid}`;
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
  roomId: string,
  currentRoundNumber: number
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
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
  roomId: string,
  uid: string,
  roundNumber: number
): Promise<void> {
  const path = `rooms/${roomId}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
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

export function subscribeToOpenRooms(
  onData: (rooms: RoomDoc[]) => void,
  onError: (err: unknown) => void
) {
  const q = query(
    collection(db, 'rooms'),
    where('status', '==', 'lobby'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as RoomDoc);
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      console.error('Open rooms listener error:', error);
      onError(error);
    }
  );
}

export function subscribeToRoom(
  roomId: string,
  onData: (room: RoomDoc | null) => void,
  onError: (err: unknown) => void
) {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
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
  roomId: string,
  onData: (players: RoomPlayerDoc[]) => void,
  onError: (err: unknown) => void
) {
  const path = `rooms/${roomId}/players`;
  return onSnapshot(
    collection(db, 'rooms', roomId, 'players'),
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
