import React from 'react';
import { useGameStore } from '../store/gameStore';
import { getSocket } from '../lib/socketClient';
import { Button } from './ui/button';
import { motion } from 'framer-motion';

export function RoomLobby() {
  const { room, username } = useGameStore();
  const socket = getSocket();

  if (!room) return null;

  const isHost = room.hostId === socket.id;
  const mePlayer = room.players[socket.id];
  const allReady = Object.values(room.players).every(p => p.isReady);

  const handleToggleReady = () => {
    socket.emit('toggleReady');
  };

  const handleStartGame = () => {
    socket.emit('startGame');
  };

  const copyInviteLink = () => {
    const link = `${window.location.origin}${window.location.pathname}?room=${room.id}`;
    navigator.clipboard.writeText(link).then(() => {
      alert('¡Enlace copiado! Compártelo con tu amigo.');
    }).catch(() => {
      alert(`Hubo un problema copiando el enlace. CÓDIGO: ${room.id}`);
    });
  };

  const handleLeaveRoom = () => {
    socket.emit('leaveRoom');
    useGameStore.getState().setRoom(null);
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-950 text-slate-100 p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md p-6 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl flex flex-col gap-6 relative"
      >
        <button 
          onClick={handleLeaveRoom}
          className="absolute top-4 right-4 text-slate-500 hover:text-slate-300 p-2 transition-colors"
        >
          ✕
        </button>
        <div className="text-center space-y-2">
          <div 
            onClick={copyInviteLink}
            className="inline-flex items-center gap-2 px-4 py-2 hover:bg-slate-700 cursor-pointer rounded-full bg-slate-800 border border-slate-700 transition-colors mb-2 group"
          >
            <div className="text-xs font-mono">
              CÓDIGO SALA: <span className="text-indigo-400 font-bold text-sm tracking-widest">{room.id}</span>
            </div>
            <div className="opacity-0 group-hover:opacity-100 text-xs text-slate-300 transition-opacity whitespace-nowrap bg-slate-900 px-2 py-1 rounded-md absolute -top-8 left-1/2 -translate-x-1/2">
              Copiar Enlace
            </div>
          </div>
          <h2 className="text-2xl font-bold">Lobby</h2>
          <p className="text-sm text-slate-400">Esperando jugadores...</p>
          <div className="flex flex-wrap gap-2 justify-center items-center mt-2 text-xs font-medium text-slate-500">
            <span className="bg-slate-800/50 px-2 py-1 rounded">Letras: {room.wordLength}</span>
            <span className="bg-slate-800/50 px-2 py-1 rounded">Tiempo: {room.gameTimeMinutes} min</span>
            <span className="bg-slate-800/50 px-2 py-1 rounded">Jugadores: {Object.keys(room.players).length}/{room.maxPlayers}</span>
          </div>
        </div>

        <div className="space-y-3">
          {Object.values(room.players).map((p) => (
            <motion.div 
              layout
              key={p.id} 
              className={`flex items-center justify-between p-3 rounded-lg border ${p.id === socket.id ? 'bg-slate-800/80 border-indigo-500/30' : 'bg-slate-800/30 border-slate-700/50'} ${!p.connected ? 'opacity-50' : ''}`}
            >
              <div className="flex items-center gap-3">
                <div className="text-2xl">{p.avatar}</div>
                <div className="flex flex-col">
                  <span className="font-medium text-slate-200">
                    {p.username} {p.id === room.hostId && <span className="text-xs text-yellow-400 ml-1">👑</span>}
                  </span>
                  {!p.connected && <span className="text-xs text-red-400">Desconectado</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {p.isReady ? (
                  <span className="text-green-400 text-sm font-semibold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" /> Listo
                  </span>
                ) : (
                  <span className="text-slate-500 text-sm">No Listo</span>
                )}
              </div>
            </motion.div>
          ))}
        </div>

        <div className="pt-4 flex flex-col gap-3">
          <Button variant={mePlayer?.isReady ? "outline" : "default"} size="lg" onClick={handleToggleReady} className="w-full">
            {mePlayer?.isReady ? "Cancelar" : "¡Estoy Listo!"}
          </Button>

          {isHost && (
            <Button 
              size="lg" 
              onClick={handleStartGame} 
              disabled={!allReady || Object.keys(room.players).length < 2 && process.env.NODE_ENV === 'production'} 
              className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white border-0"
            >
              Empezar Juego
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
