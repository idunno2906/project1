import { Timestamp } from 'firebase/firestore';
import { Difficulty } from './sudoku';

export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 8;
export const MAX_NICKNAME_LENGTH = 24;
export const MAX_ROOM_NAME_LENGTH = 32;
export const ROOM_CODE_LENGTH = 6;

export type RoomStatus = 'lobby' | 'playing' | 'finished';
export type RoomVisibility = 'public' | 'private';

export interface RoomDoc {
  id: string;
  name: string;
  visibility: RoomVisibility;
  hostUid: string;
  hostName: string;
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
  roomId: string;
  name: string;
  joinCode: string;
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
