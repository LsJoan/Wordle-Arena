/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect } from 'react';
import { Home } from './components/Home';
import { RoomLobby } from './components/RoomLobby';
import { Game } from './components/Game';
import { useGameStore } from './store/gameStore';
import { getSocket } from './lib/socketClient';

export default function App() {
  const username = useGameStore(state => state.username);
  const avatar = useGameStore(state => state.avatar);
  const room = useGameStore(state => state.room);
  const setRoom = useGameStore(state => state.setRoom);
  const setGameOver = useGameStore(state => state.setGameOver);
  const setGameStarted = useGameStore(state => state.setGameStarted);
  const setPublicRooms = useGameStore(state => state.setPublicRooms);
  const addGuess = useGameStore(state => state.addGuess);
  const addOpponentResult = useGameStore(state => state.addOpponentResult);
  const addOpponentTyping = useGameStore(state => state.addOpponentTyping);

  const socket = getSocket();

  useEffect(() => {
    const handleConnect = () => {
      console.log('Socket connected/reconnected');
      socket.emit('requestPublicRooms');
      
      // Auto-rejoin room if we have one in state
      if (room && username) {
        console.log(`Attempting to auto-rejoin room ${room.id} as ${username}`);
        socket.emit('joinRoom', { roomId: room.id, username, avatar }, (res) => {
          if (res.error) {
            console.error('Failed to auto-rejoin room:', res.error);
            setRoom(null); // Clear room if we can't join back
          } else if (res.room) {
            console.log('Successfully rejoined room after reconnection');
            setRoom(res.room);
          }
        });
      }
    };

    socket.on('connect', handleConnect);
    
    socket.on('publicRoomsUpdate', (rooms) => {
      setPublicRooms(rooms);
    });

    socket.on('roomState', (newRoom) => {
      setRoom(newRoom);
    });

    socket.on('gameStarted', (data) => {
      setGameStarted(data.startTime);
    });

    socket.on('gameFinished', (data) => {
      setGameOver(data.winnerId, data.word);
    });

    socket.on('guessResult', (data) => {
      addGuess({ word: 'XXXXX', result: data.result }); // Word is not stored in state here to avoid leak, only result
    });

    socket.on('playerProgress', (data) => {
      if (data.playerId !== socket.id && data.lastResult) {
        // We typecast it or just pass it since the state is 'correct'|'present'|'absent'
        addOpponentResult(data.playerId, data.lastResult as any);
      }
    });

    socket.on('playerTyping', (data) => {
      addOpponentTyping(data.playerId);
    });

    socket.on('error', (msg) => {
      alert(msg); // simple error handling
    });

    return () => {
      socket.off('connect', handleConnect);
      socket.off('publicRoomsUpdate');
      socket.off('roomState');
      socket.off('gameStarted');
      socket.off('gameFinished');
      socket.off('guessResult');
      socket.off('playerProgress');
      socket.off('playerTyping');
      socket.off('error');
    };
  }, [socket, room, username, avatar, setRoom, setGameStarted, setGameOver, addGuess, addOpponentResult, addOpponentTyping, setPublicRooms]);

  if (!room) {
    return <Home />;
  }

  if (room.state === 'waiting') {
    return <RoomLobby />;
  }

  if (room.state === 'playing' || room.state === 'finished') {
    return <Game />;
  }

  return <div>Unknown state</div>;
}
