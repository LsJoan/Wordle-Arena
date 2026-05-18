import React, { useState, useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { getSocket } from '../lib/socketClient';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { motion } from 'framer-motion';

const avatars = ['🐺', '🦊', '🐱', '🐶', '🐼', '🐯', '🐰', '🐭'];

export function Home() {
  const { username, avatar, setUsername, setAvatar, publicRooms } = useGameStore();
  const [roomIdInput, setRoomIdInput] = useState('');
  const [gameTimeMinutes, setGameTimeMinutes] = useState(1);
  const [wordLength, setWordLength] = useState(5);
  const [error, setError] = useState('');
  const socket = getSocket();

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
      setRoomIdInput(roomFromUrl.toUpperCase());
    }
  }, []);

  const handleCreateRoom = () => {
    if (!username) {
      setError('Por favor ingresa un nombre de usuario');
      return;
    }
    const myAvatar = avatar || avatars[0];
    if(!avatar) setAvatar(myAvatar);

    socket.emit('createRoom', { username, avatar: myAvatar, gameTimeMinutes, wordLength }, (res) => {
      if (res.error) {
        setError(res.error);
      }
    });
  };

  const handleJoinRoom = () => {
    if (!username) {
      setError('Por favor ingresa un nombre de usuario');
      return;
    }
    if (!roomIdInput) {
      setError('Por favor ingresa el código de la sala');
      return;
    }
    const myAvatar = avatar || avatars[0];
    if(!avatar) setAvatar(myAvatar);

    socket.emit('joinRoom', { roomId: roomIdInput, username, avatar: myAvatar }, (res) => {
      if (res.error) {
        setError(res.error);
      } else {
        // Clear URL if joined successfully
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    });
  };

  const handleShareInvite = () => {
    if (!username) {
      setError('Por favor ingresa un nombre de usuario primero');
      return;
    }
    const myAvatar = avatar || avatars[0];
    if(!avatar) setAvatar(myAvatar);

    // Create room and then generate invite link
    socket.emit('createRoom', { username, avatar: myAvatar, gameTimeMinutes, wordLength }, (res) => {
      if (res.error) {
        setError(res.error);
      } else if (res.roomId) {
        const link = `${window.location.origin}${window.location.pathname}?room=${res.roomId}`;
        navigator.clipboard.writeText(link).then(() => {
          alert('¡Enlace de invitación copiado! Compártelo con tu amigo.');
        }).catch(() => {
          alert(`Hubo un problema copiando el enlace. Comparte este código: ${res.roomId}`);
        });
      }
    });
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-slate-100 p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm p-6 bg-slate-900 border border-slate-800 rounded-xl shadow-xl flex flex-col gap-6"
      >
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">
            WORDLE ARENA
          </h1>
          <p className="text-sm text-slate-400">Multiplayer Real-Time Wordle</p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Usuario</label>
            <Input 
              placeholder="Tu nombre" 
              value={username} 
              onChange={(e) => setUsername(e.target.value)} 
              maxLength={12}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Elige un Avatar</label>
            <div className="flex flex-wrap gap-2 justify-center">
              {avatars.map(a => (
                <button
                  key={a}
                  onClick={() => setAvatar(a)}
                  className={`text-2xl p-2 rounded-lg transition-all ${avatar === a ? 'bg-indigo-600 shadow-md scale-110' : 'bg-slate-800 hover:bg-slate-700'}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Longitud de palabra</label>
            <div className="flex gap-2">
              {[5, 6, 7, 8].map(l => (
                <button
                  key={l}
                  onClick={() => setWordLength(l)}
                  className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    wordLength === l 
                    ? 'bg-purple-600 text-white' 
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Tiempo de partida</label>
            <div className="flex gap-2">
              {[1, 2, 3, 5].map(t => (
                <button
                  key={t}
                  onClick={() => setGameTimeMinutes(t)}
                  className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    gameTimeMinutes === t 
                    ? 'bg-indigo-600 text-white' 
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {t} min
                </button>
              ))}
            </div>
          </div>

          {error && <div className="text-red-400 text-sm text-center font-medium">{error}</div>}

          <div className="pt-2 flex flex-col gap-3">
            <Button variant="default" className="w-full font-semibold bg-indigo-600 hover:bg-indigo-700 text-white" onClick={handleCreateRoom}>
              Crear sala
            </Button>
            
            <div className="relative mt-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-700" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-slate-900 px-2 text-slate-400">O unirse con código / nombre amigo</span>
              </div>
            </div>

            <div className="flex gap-2">
              <Input 
                placeholder="CÓDIGO o NOMBRE" 
                value={roomIdInput} 
                onChange={(e) => setRoomIdInput(e.target.value.toUpperCase())}
                className="font-mono text-center uppercase text-[11px]"
                maxLength={12}
              />
              <Button variant="secondary" onClick={handleJoinRoom}>
                Unirse
              </Button>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Active Public Rooms Section */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="w-full max-w-sm mt-6 flex flex-col gap-3"
      >
        <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider pl-1">Salas Públicas Activas</h3>
        
        {(!publicRooms || publicRooms.length === 0) ? (
           <div className="text-center p-4 bg-slate-900/50 border border-slate-800/80 rounded-lg text-slate-500 text-sm italic">
             No hay salas disponibles en este momento. ¡Crea una!
           </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
            {publicRooms.map(r => (
              <div key={r.id} className="flex items-center justify-between p-3 bg-slate-900 border border-slate-800 rounded-lg hover:border-slate-700 transition-colors group">
                <div className="flex flex-col">
                  <span className="text-indigo-300 font-semibold text-sm">Sala de {r.hostName}</span>
                  <span className="text-xs text-slate-500">{r.playerCount} / {r.maxPlayers} Jugadores</span>
                </div>
                <Button 
                  size="sm" 
                  variant="secondary" 
                  className="opacity-80 group-hover:opacity-100"
                  onClick={() => {
                    setRoomIdInput(r.id);
                    // Give it a tiny tick to update state before joining
                    setTimeout(() => {
                      if (!username) {
                        setError('Por favor ingresa un nombre de usuario primero');
                        return;
                      }
                      socket.emit('joinRoom', { roomId: r.id, username, avatar: avatar || avatars[0] }, (res) => {
                        if (res.error) setError(res.error);
                      });
                    }, 50);
                  }}
                >
                  Unirse
                </Button>
              </div>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
