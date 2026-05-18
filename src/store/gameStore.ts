import { create } from 'zustand';
import { ClientRoom, GuessEvaluation, Player, PublicRoomInfo } from '../types';

interface GameState {
  room: ClientRoom | null;
  me: Player | null; // Using me's state here
  username: string;
  avatar: string;
  guesses: { word: string; result: GuessEvaluation[] }[];
  currentGuess: string;
  myProgress: number;
  winnerId: string | null;
  secretWord: string | null;
  gameStartTime: number | null;
  isGameOver: boolean;
  opponentBoards: Record<string, {state: string}[][]>;
  opponentTyping: Record<string, number>; // Maps playerId to last typing timestamp
  publicRooms: PublicRoomInfo[];
  
  setRoom: (room: ClientRoom | null) => void;
  setUsername: (username: string) => void;
  setAvatar: (avatar: string) => void;
  setMe: (me: Player | null) => void;
  addGuess: (guess: { word: string; result: GuessEvaluation[] }) => void;
  setCurrentGuess: (guess: string) => void;
  setMyProgress: (progress: number) => void;
  setGameOver: (winnerId: string | null, word: string) => void;
  setGameStarted: (startTime: number) => void;
  resetGameStats: () => void;
  addOpponentResult: (playerId: string, result: {state: string}[]) => void;
  addOpponentTyping: (playerId: string) => void;
  setPublicRooms: (rooms: PublicRoomInfo[]) => void;
}

export const useGameStore = create<GameState>((set) => ({
  room: null,
  me: null,
  username: typeof window !== 'undefined' ? localStorage.getItem('username') || '' : '',
  avatar: typeof window !== 'undefined' ? localStorage.getItem('avatar') || '🐺' : '🐺',
  guesses: [],
  currentGuess: '',
  myProgress: 0,
  winnerId: null,
  secretWord: null,
  gameStartTime: null,
  isGameOver: false,
  opponentBoards: {},
  opponentTyping: {},
  publicRooms: [],

  setRoom: (room) => set({ room }),
  setUsername: (username) => {
    if (typeof window !== 'undefined') localStorage.setItem('username', username);
    set({ username });
  },
  setAvatar: (avatar) => {
    if (typeof window !== 'undefined') localStorage.setItem('avatar', avatar);
    set({ avatar });
  },
  setMe: (me) => set({ me }),
  addGuess: (guess) => set((state) => ({ 
    guesses: [...state.guesses, guess],
    currentGuess: '',
    myProgress: state.guesses.length + 1
  })),
  setCurrentGuess: (currentGuess) => set({ currentGuess }),
  setMyProgress: (progress) => set({ myProgress: progress }),
  setGameOver: (winnerId, word) => set({ winnerId, secretWord: word, isGameOver: true }),
  setGameStarted: (startTime) => set({ gameStartTime: startTime, isGameOver: false, guesses: [], currentGuess: '', myProgress: 0, winnerId: null, secretWord: null, opponentBoards: {}, opponentTyping: {} }),
  resetGameStats: () => set({ guesses: [], currentGuess: '', myProgress: 0, winnerId: null, secretWord: null, isGameOver: false, gameStartTime: null, opponentBoards: {}, opponentTyping: {} }),
  addOpponentResult: (playerId, result) => set((state) => ({
    opponentBoards: {
      ...state.opponentBoards,
      [playerId]: [...(state.opponentBoards[playerId] || []), result]
    }
  })),
  addOpponentTyping: (playerId) => set((state) => ({
    opponentTyping: {
      ...state.opponentTyping,
      [playerId]: Date.now()
    }
  })),
  setPublicRooms: (rooms) => set({ publicRooms: rooms })
}));
