import { Timestamp } from 'firebase/firestore';
import { Difficulty } from './sudoku';

export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 8;
export const MAX_NICKNAME_LENGTH = 24;
export const ROOM_CODE_LENGTH = 6;

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomDoc {
  code: string;
  hostUid: string;
  status: RoomStatus;
  maxPlayers: number;
  minPlayers: number;
  playerCount: number;
  selectedDifficulty: Difficulty;
  selectedHiddenMode: boolean;
  puzzle: string;
  solution: string;
  winnerUid: string;
  winnerName: string;
  winnerTimeSeconds: number;
  roundNumber: number;
  startedAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomPlayerDoc {
  uid: string;
  roomCode: string;
  name: string;
  voteDifficulty: Difficulty;
  voteHidden: boolean;
  filledCount: number;
  mistakes: number;
  finished: boolean;
  finishTimeSeconds: number;
  roundNumber: number;
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DifficultyVoteSummary {
  counts: Record<Difficulty, number>;
  leaders: Difficulty[];
}

export interface HiddenVoteSummary {
  on: number;
  off: number;
  leader: 'on' | 'off' | 'tie';
}
