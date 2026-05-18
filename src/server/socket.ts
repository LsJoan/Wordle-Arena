import { Server, Socket } from 'socket.io';
import { ClientToServerEvents, ServerToClientEvents, Room, Player, GuessEvaluation, ClientRoom, PublicRoomInfo } from '../types.js';
import { generateWord, isValidWord } from './words.js';

const rooms: Record<string, Room> = {};
const roomCleanupTimeouts: Record<string, NodeJS.Timeout> = {};

function broadcastPublicRooms(io: Server<ClientToServerEvents, ServerToClientEvents>) {
  const publicRooms: PublicRoomInfo[] = Object.values(rooms)
    .filter(r => r.state === 'waiting')
    .map(r => ({
      id: r.id,
      hostName: r.players[r.hostId]?.username || 'Unknown',
      playerCount: Object.values(r.players).filter(p => p.connected).length,
      maxPlayers: r.maxPlayers,
    }));
  io.emit('publicRoomsUpdate', publicRooms);
}

function toClientRoom(room: Room): ClientRoom {
  return {
    id: room.id,
    hostId: room.hostId,
    players: Object.fromEntries(Object.entries(room.players).map(([k, v]) => [k, { ...v }])),
    state: room.state,
    maxPlayers: room.maxPlayers,
    wordLength: room.wordLength,
    maxAttempts: room.maxAttempts,
    gameTimeMinutes: room.gameTimeMinutes,
    startTime: room.startTime,
    endTime: room.endTime
  };
}

function evaluateGuess(guess: string, word: string): GuessEvaluation[] {
  const result: GuessEvaluation[] = guess.split('').map(letter => ({ letter, state: 'absent' }));
  const targetLetters: (string | null)[] = word.split('');
  
  // First pass: find correct letters
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === targetLetters[i]) {
      result[i].state = 'correct';
      targetLetters[i] = null; // Mark as used
    }
  }

  // Second pass: find present letters
  for (let i = 0; i < guess.length; i++) {
    if (result[i].state !== 'correct') {
      const index = targetLetters.indexOf(guess[i]);
      if (index !== -1) {
        result[i].state = 'present';
        targetLetters[index] = null; // Mark as used
      }
    }
  }

  return result;
}

export function setupSocket(io: Server<ClientToServerEvents, ServerToClientEvents>) {
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);
    
    // Disconnect logic
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
      // Find room user was in
      for (const roomId in rooms) {
        const room = rooms[roomId];
        if (room.players[socket.id]) {
          room.players[socket.id].connected = false;
          
          const activePlayers = Object.values(room.players).filter(p => p.connected).length;
          
          if (activePlayers === 0) {
            // Give 60 seconds to reconnect before deleting room
            console.log(`Room ${roomId} empty. Starting cleanup timeout.`);
            if (roomCleanupTimeouts[roomId]) clearTimeout(roomCleanupTimeouts[roomId]);
            roomCleanupTimeouts[roomId] = setTimeout(() => {
              if (rooms[roomId]) {
                const stillEmpty = Object.values(rooms[roomId].players).filter(p => p.connected).length === 0;
                if (stillEmpty) {
                  console.log(`Deleting empty room ${roomId}`);
                  delete rooms[roomId];
                  delete roomCleanupTimeouts[roomId];
                  broadcastPublicRooms(io);
                }
              }
            }, 60000); // 1 minute grace period
          } else {
            // Re-assign host if host disconnected and room NOT empty
            if (socket.id === room.hostId) {
              const nextHost = Object.values(room.players).find(p => p.connected);
              if (nextHost) {
                room.hostId = nextHost.id;
              } else {
                // If no connected players, the first one that was in the room and might reconnect
                const anyHost = Object.values(room.players)[0];
                if (anyHost) room.hostId = anyHost.id;
              }
            }
            io.to(roomId).emit('roomState', toClientRoom(room));
            broadcastPublicRooms(io);
          }
          break;
        }
      }
    });

    socket.on('createRoom', (data, callback) => {
      const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      
      const newPlayer: Player = {
        id: socket.id,
        username: data.username,
        avatar: data.avatar,
        isReady: false,
        connected: true,
        progress: 0,
        won: false,
        score: 0
      };

      rooms[roomId] = {
        id: roomId,
        hostId: socket.id,
        players: { [socket.id]: newPlayer },
        state: 'waiting',
        wordToGuess: null,
        maxPlayers: data.maxPlayers || 4,
        wordLength: data.wordLength || 5,
        maxAttempts: 6,
        gameTimeMinutes: data.gameTimeMinutes || 1
      };

      socket.join(roomId);
      callback({ roomId });
      io.to(roomId).emit('roomState', toClientRoom(rooms[roomId]));
      broadcastPublicRooms(io);
    });

    socket.on('joinRoom', (data, callback) => {
      let roomId = data.roomId.toUpperCase();
      let room = rooms[roomId];

      // If room not found by ID, try to find by host's username
      if (!room) {
        roomId = Object.keys(rooms).find(id => {
          const r = rooms[id];
          const hostPlayer = r.players[r.hostId];
          return hostPlayer && hostPlayer.username.toUpperCase() === data.roomId.toUpperCase();
        }) || '';
        
        if (roomId) {
          room = rooms[roomId];
        }
      }

      if (!room) {
        return callback({ error: 'Sala no encontrada. Comprueba el código o el nombre de tu amigo.' });
      }

      // Clear cleanup timeout if it exists
      if (roomCleanupTimeouts[room.id]) {
        console.log(`Clearing cleanup timeout for room ${room.id} as someone joined/reconnected`);
        clearTimeout(roomCleanupTimeouts[room.id]);
        delete roomCleanupTimeouts[room.id];
      }

      if (room.state !== 'waiting' && !room.players[socket.id]) {
        // Try to allow join if username matches a disconnected player (reconnection with new ID)
        const disconnectedPlayerWithSameName = Object.values(room.players).find(p => !p.connected && p.username === data.username);
        if (disconnectedPlayerWithSameName) {
           console.log(`Player ${data.username} rejoining with new socket ID ${socket.id} (replacing ${disconnectedPlayerWithSameName.id})`);
           // Replace the old player ID with the new one
           const oldId = disconnectedPlayerWithSameName.id;
           const playerData = { ...disconnectedPlayerWithSameName, id: socket.id, connected: true };
           delete room.players[oldId];
           room.players[socket.id] = playerData;
           if (room.hostId === oldId) room.hostId = socket.id;
        } else {
           return callback({ error: 'La partida ya ha comenzado' });
        }
      }
      
      if (Object.keys(room.players).length >= room.maxPlayers && !room.players[socket.id]) {
        return callback({ error: 'La sala está llena' });
      }

      // Reconnect logic or fresh join
      if (!room.players[socket.id]) {
        room.players[socket.id] = {
          id: socket.id,
          username: data.username,
          avatar: data.avatar,
          isReady: false,
          connected: true,
          progress: 0,
          won: false,
          score: 0
        };
      } else {
        room.players[socket.id].connected = true;
      }

      socket.join(room.id);
      io.to(room.id).emit('roomState', toClientRoom(room));
      callback({ room: toClientRoom(room) });
      broadcastPublicRooms(io);
    });

    socket.on('leaveRoom', () => {
      console.log(`User ${socket.id} explicitly leaving room`);
      for (const roomId in rooms) {
        const room = rooms[roomId];
        if (room.players[socket.id]) {
          delete room.players[socket.id];
          
          const activePlayers = Object.values(room.players).filter(p => p.connected).length;
          if (activePlayers === 0 && Object.keys(room.players).length === 0) {
             delete rooms[roomId];
          } else {
            // Re-assign host if needed
            if (socket.id === room.hostId) {
              const nextHost = Object.values(room.players).find(p => p.connected) || Object.values(room.players)[0];
              if (nextHost) room.hostId = nextHost.id;
            }
            io.to(roomId).emit('roomState', toClientRoom(room));
          }
          broadcastPublicRooms(io);
          socket.leave(roomId);
          break;
        }
      }
    });

    socket.on('requestPublicRooms', () => {
      broadcastPublicRooms(io);
    });

    socket.on('toggleReady', () => {
      for (const roomId in rooms) {
        const room = rooms[roomId];
        if (room.players[socket.id]) {
          room.players[socket.id].isReady = !room.players[socket.id].isReady;
          io.to(roomId).emit('roomState', toClientRoom(room));
          break;
        }
      }
    });

    socket.on('typing', () => {
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id]) {
          socket.to(roomId).emit('playerTyping', { playerId: socket.id });
          break;
        }
      }
    });

    socket.on('sendMessage', (message) => {
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id]) {
          io.to(roomId).emit('chatMessage', { playerId: socket.id, message, timestamp: Date.now() });
          break;
        }
      }
    });

    socket.on('startGame', () => {
      let currentRoomId: string | null = null;
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id] && rooms[roomId].hostId === socket.id) {
          currentRoomId = roomId;
          break;
        }
      }

      if (currentRoomId) {
        const room = rooms[currentRoomId];
        room.state = 'playing';
        room.wordToGuess = generateWord(room.wordLength).toUpperCase();
        const currentStartTime = Date.now() + 3000;
        room.startTime = currentStartTime;
        const gameDurationMs = room.gameTimeMinutes * 60000;
        room.endTime = currentStartTime + gameDurationMs;

        Object.values(room.players).forEach(p => {
          p.progress = 0;
          p.won = false;
        });

        io.to(currentRoomId).emit('roomState', toClientRoom(room));
        io.to(currentRoomId).emit('gameStarted', { startTime: room.startTime });
        broadcastPublicRooms(io);
        
        setTimeout(() => {
          if (rooms[currentRoomId!]) {
            const currentRoom = rooms[currentRoomId!];
            if (currentRoom.state === 'playing' && currentRoom.startTime === currentStartTime) {
               currentRoom.state = 'finished';
               io.to(currentRoomId!).emit('gameFinished', {
                 winnerId: null,
                 word: currentRoom.wordToGuess!,
                 results: {}
               });
               io.to(currentRoomId!).emit('roomState', toClientRoom(currentRoom));
            }
          }
        }, gameDurationMs + 3000);
      }
    });

    socket.on('rematch', () => {
      let currentRoomId: string | null = null;
      for (const roomId in rooms) {
        if (rooms[roomId].players[socket.id] && rooms[roomId].hostId === socket.id) {
          currentRoomId = roomId;
          break;
        }
      }

      if (currentRoomId) {
        const room = rooms[currentRoomId];
        room.state = 'waiting';
        
        Object.values(room.players).forEach(p => {
          p.isReady = false;
          p.progress = 0;
          p.won = false;
        });

        io.to(currentRoomId).emit('roomState', toClientRoom(room));
      }
    });

    socket.on('submitGuess', (guess: string) => {
      // Basic rate limiting
      const now = Date.now();
      const lastTime = socket.data.lastGuessTime || 0;
      if (now - lastTime < 1000) {
        socket.emit('error', 'Too fast! Wait a moment.');
        return;
      }
      socket.data.lastGuessTime = now;

      for (const roomId in rooms) {
        const room = rooms[roomId];
        const player = room.players[socket.id];
        if (player && room.state === 'playing') {
          guess = guess.toUpperCase();
          if (guess.length !== room.wordLength || !isValidWord(guess, room.wordLength)) {
             socket.emit('error', 'Palabra no válida');
             return;
          }

          player.progress += 1;
          const result = evaluateGuess(guess, room.wordToGuess!);
          const isWin = guess === room.wordToGuess;
          const isGameOver = player.progress >= room.maxAttempts || isWin;
          
          if (isWin) {
            player.won = true;
            player.score += (room.maxAttempts - player.progress + 1) * 10;
          }

          socket.emit('guessResult', { attempt: player.progress, result, isWin, isGameOver });
          io.to(roomId).emit('playerProgress', { 
            playerId: socket.id, 
            progress: player.progress, 
            won: player.won,
            lastResult: result.map(r => ({ state: r.state })) 
          });

          // Check if everyone finished
          const allFinished = Object.values(room.players).every(p => p.progress >= room.maxAttempts || p.won);
          if (allFinished || isWin) { // Or finish game instantly if someone wins? Request said "Gana quien descubra la palabra primero". So instant win.
             room.state = 'finished';
             let winnerId = null;
             
             if (isWin) {
               winnerId = socket.id;
             } else if (allFinished) {
                 // Calculate best (most correct letters)
                 let bestPlayerId = null;
                 let maxCorrectCount = -1;
                 
                 for (const [pid, p] of Object.entries(room.players)) {
                   // This is a rough estimation since we don't store all guesses in memory server side easily
                   // We have player.score which gets increased implicitly normally on win. 
                   // Let's just fallback to a draw or rely on score if we modify it.
                   // To do this perfectly we'd need to track correct counts per player on server.
                   // As a quick UX workaround we'll say no one won if winnerId is null.
                 }
             }

             io.to(roomId).emit('gameFinished', { winnerId, word: room.wordToGuess!, results: {} });
             io.to(roomId).emit('roomState', toClientRoom(room));
          }

          break;
        }
      }
    });
  });
}
