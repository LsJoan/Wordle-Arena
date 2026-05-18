export type MatchState = 'waiting' | 'playing' | 'finished';

export interface Player {
  id: string; // Socket ID
  username: string;
  avatar: string;
  isReady: boolean;
  connected: boolean;
  progress: number; // 0 to 6 attempts used
  won: boolean;
  score: number;
}

export interface GuessEvaluation {
  letter: string;
  state: 'correct' | 'present' | 'absent';
}

export interface Room {
  id: string;
  hostId: string;
  players: Record<string, Player>;
  state: MatchState;
  wordToGuess: string | null;
  maxPlayers: number;
  wordLength: number;
  maxAttempts: number;
  gameTimeMinutes: number;
  startTime?: number;
  endTime?: number;
}

export interface ClientRoom {
  id: string;
  hostId: string;
  players: Record<string, Player>;
  state: MatchState;
  maxPlayers: number;
  wordLength: number;
  maxAttempts: number;
  gameTimeMinutes: number;
  startTime?: number;
  endTime?: number;
}

export interface PublicRoomInfo {
  id: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
}

export interface ServerToClientEvents {
  roomState: (room: ClientRoom) => void;
  error: (message: string) => void;
  gameStarted: (data: { startTime: number }) => void;
  gameFinished: (data: { winnerId: string | null; word: string; results: any }) => void;
  playerProgress: (data: { playerId: string; progress: number, won: boolean, lastResult?: {state: 'correct' | 'present' | 'absent'}[] }) => void;
  guessResult: (data: { attempt: number, result: GuessEvaluation[], isWin: boolean, isGameOver: boolean }) => void;
  playerTyping: (data: { playerId: string }) => void;
  chatMessage: (data: { playerId: string, message: string, timestamp: number }) => void;
  publicRoomsUpdate: (rooms: PublicRoomInfo[]) => void;
}

export interface ClientToServerEvents {
  joinRoom: (data: { roomId: string, username: string, avatar: string }, callback: (res: { error?: string, room?: ClientRoom }) => void) => void;
  createRoom: (data: { username: string, avatar: string, maxPlayers?: number, gameTimeMinutes?: number, wordLength?: number }, callback: (res: { error?: string, roomId?: string }) => void) => void;
  leaveRoom: () => void;
  toggleReady: () => void;
  startGame: () => void;
  submitGuess: (guess: string) => void;
  typing: () => void;
  sendMessage: (message: string) => void;
  rematch: () => void;
  requestPublicRooms: () => void;
}
