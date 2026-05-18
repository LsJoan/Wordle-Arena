import React, { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { getSocket } from '../lib/socketClient';
import { motion, AnimatePresence } from 'framer-motion';

export function Game() {
  const { room, guesses, currentGuess, myProgress, isGameOver, winnerId, secretWord, gameStartTime } = useGameStore();
  const socket = getSocket();
  const [countdown, setCountdown] = useState<number | null>(null);
  const [gameTimer, setGameTimer] = useState<number | null>(null);

  useEffect(() => {
    if (!gameStartTime) return;
    
    const tick = () => {
      const now = Date.now();
      const startRemaining = Math.ceil((gameStartTime - now) / 1000);
      
      if (startRemaining > 0) {
        setCountdown(startRemaining);
        setGameTimer(null);
      } else {
        setCountdown(null);
        if (room?.endTime) {
          const gameRemaining = Math.max(0, Math.ceil((room.endTime - now) / 1000));
          setGameTimer(gameRemaining);
        }
      }
    };
    
    tick();
    const interval = setInterval(tick, 200);
    return () => clearInterval(interval);
  }, [gameStartTime, room?.endTime]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isGameOver || countdown !== null || gameTimer === 0) return;
      
      const key = e.key.toUpperCase();
      
      if (key === 'ENTER') {
        if (currentGuess.length === room?.wordLength) {
          socket.emit('submitGuess', currentGuess);
        }
      } else if (key === 'BACKSPACE') {
        useGameStore.getState().setCurrentGuess(currentGuess.slice(0, -1));
      } else if (/^[A-ZÑ]$/.test(key) && currentGuess.length < (room?.wordLength || 5)) {
        useGameStore.getState().setCurrentGuess(currentGuess + key);
        socket.emit('typing');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentGuess, room, isGameOver, countdown, gameTimer]);

  const handleLeaveRoom = () => {
    socket.emit('leaveRoom');
    useGameStore.getState().setRoom(null);
  };

  if (!room) return null;

  const maxAttempts = room.maxAttempts;
  const wordLength = room.wordLength;

  return (
    <div className="flex flex-col md:flex-row h-screen bg-slate-950 text-slate-100 overflow-hidden">
      
      {/* Sidebar for Opponents */}
      <div className="md:w-80 w-full bg-slate-900 border-b md:border-b-0 md:border-r border-slate-800 p-4 flex flex-row md:flex-col gap-4 overflow-x-auto md:overflow-y-auto shrink-0 flex-nowrap">
        <h3 className="hidden md:block text-slate-400 text-sm font-semibold uppercase tracking-wider mb-2">Oponentes</h3>
        {Object.values(room.players).filter(p => p.id !== socket.id).map(p => (
          <OpponentCard key={p.id} player={p} wordLength={wordLength} maxAttempts={maxAttempts} />
        ))}
      </div>

      {/* Main Game Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 relative">
        
        {/* Header */}
        <div className="absolute top-6 left-6 right-6 flex justify-between items-center z-10 pointer-events-none">
           <div className="bg-slate-800/80 backdrop-blur border border-slate-700 px-4 py-2 rounded-full text-sm font-medium shadow-lg flex items-center gap-4 pointer-events-auto">
             <span>Sala: {room.id}</span>
             {gameTimer !== null && (
               <div className={`font-mono font-bold ${gameTimer <= 10 ? 'text-red-400 animate-pulse' : 'text-indigo-400'}`}>
                 00:{gameTimer.toString().padStart(2, '0')}
               </div>
             )}
           </div>
           
           <div className="bg-slate-800/80 backdrop-blur border border-slate-700 px-4 py-2 rounded-full text-sm font-medium shadow-lg flex gap-2 items-center pointer-events-auto">
             <span>{myProgress} / {maxAttempts} Intentos</span>
           </div>
        </div>

        {/* Board */}
        <div className="flex flex-col gap-2 relative z-0">
          {Array.from({ length: maxAttempts }).map((_, i) => {
            const isCurrentRow = i === guesses.length;
            const pastGuess = guesses[i];

            return (
              <div key={i} className="flex gap-2">
                {Array.from({ length: wordLength }).map((_, j) => {
                  let letter = '';
                  let state = 'empty';

                  if (pastGuess) {
                    letter = pastGuess.result[j].letter;
                    state = pastGuess.result[j].state;
                  } else if (isCurrentRow && j < currentGuess.length) {
                    letter = currentGuess[j];
                    state = 'filled';
                  } else if (isCurrentRow && j === currentGuess.length) {
                    state = 'active';
                  }

                  return (
                    <LetterBox key={j} letter={letter} state={state} delay={j * 0.1} isRevealing={!!pastGuess} />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Keyboard Placeholder / Mobile Help */}
        <div className="mt-auto md:mt-12 w-full max-w-lg mb-4">
          <Keyboard />
        </div>

        {/* Game Over Overlay */}
        <AnimatePresence>
          {countdown !== null && !isGameOver && (
            <motion.div 
               initial={{ opacity: 0, scale: 0.5 }}
               animate={{ opacity: 1, scale: 1 }}
               exit={{ opacity: 0, scale: 1.5 }}
               className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm"
            >
               <motion.div
                 key={countdown}
                 initial={{ opacity: 0, scale: 0.5 }}
                 animate={{ opacity: 1, scale: 1 }}
                 exit={{ opacity: 0, scale: 1.5 }}
                 className="text-8xl font-black text-indigo-400 drop-shadow-[0_0_15px_rgba(99,102,241,0.5)]"
               >
                 {countdown}
               </motion.div>
            </motion.div>
          )}
          
          {isGameOver && (
            <motion.div 
              initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
              className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/60"
            >
               <motion.div 
                 initial={{ scale: 0.8, y: 20 }}
                 animate={{ scale: 1, y: 0 }}
                 className="bg-slate-900 border border-slate-700 p-8 rounded-2xl shadow-2xl max-w-sm w-full text-center"
               >
                 <div className="text-5xl mb-4">
                   {winnerId === socket.id ? '🏆' : (winnerId ? '😞' : '⏰')}
                 </div>
                 <h2 className="text-3xl font-bold mb-2">
                   {winnerId === socket.id ? '¡Ganaste!' : winnerId ? `¡Ganó ${room.players[winnerId as string]?.username}!` : '¡Tiempo Agotado!'}
                 </h2>
                 <p className="text-slate-400 mb-6 flex flex-col gap-1">
                   <span>La palabra era:</span>
                   <span className="text-3xl font-mono font-bold text-white tracking-[0.2em]">{secretWord}</span>
                 </p>
                 <div className="flex gap-3">
                   <button 
                    onClick={handleLeaveRoom}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-medium py-3 rounded-lg transition-colors"
                   >
                     Salir
                   </button>
                   {room.hostId === socket.id ? (
                     <button 
                      onClick={() => socket.emit('rematch')}
                      className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-3 rounded-lg transition-colors shadow-lg shadow-indigo-500/20"
                     >
                       Volver a Jugar
                     </button>
                   ) : (
                     <div className="flex-1 bg-slate-800/50 border border-slate-700 text-slate-400 text-sm font-medium py-3 rounded-lg flex items-center justify-center">
                       Esperando al host...
                     </div>
                   )}
                 </div>
               </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

    </div>
  );
}

const LetterBox: React.FC<{ letter: string, state: string, delay: number, isRevealing: boolean }> = ({ letter, state, delay, isRevealing }) => {
  const getVariants = () => {
    switch(state) {
      case 'correct': return { bg: 'bg-green-500', border: 'border-2 border-green-500', text: 'text-white' };
      case 'present': return { bg: 'bg-yellow-500', border: 'border-2 border-yellow-500', text: 'text-white' };
      case 'absent': return { bg: 'bg-slate-700', border: 'border-2 border-slate-700', text: 'text-white' };
      case 'filled': return { bg: 'bg-transparent', border: 'border-[3px] border-slate-300', text: 'text-slate-100' };
      case 'active': return { bg: 'bg-indigo-900/20', border: 'border-[3px] border-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.5)]', text: 'text-transparent' };
      default: return { bg: 'bg-transparent', border: 'border-2 border-slate-800', text: 'text-transparent' };
    }
  };

  const colors = getVariants();

  return (
    <motion.div 
      initial={isRevealing ? { rotateX: 0 } : false}
      animate={isRevealing ? { rotateX: [0, 90, 0] } : false}
      transition={{ duration: 0.6, delay }}
      className={`w-12 h-12 sm:w-14 sm:h-14 md:w-16 md:h-16 flex items-center justify-center text-2xl md:text-3xl font-bold rounded-lg uppercase ${isRevealing ? '' : colors.bg} ${colors.border} ${colors.text} shrink-0`}
      style={isRevealing ? { backgroundColor: colors.bg.replace('bg-', '') } : {}} // Hacky for framer motion bg color sync during flip
    >
      {/* We need proper flip animations, simplifying for now */}
      <span className={isRevealing ? colors.text : ''}>{letter}</span>
    </motion.div>
  );
}

const OpponentCard: React.FC<{ player: any, wordLength: number, maxAttempts: number }> = ({ player, wordLength, maxAttempts }) => {
  const opponentBoards = useGameStore(state => state.opponentBoards);
  const opponentTyping = useGameStore(state => state.opponentTyping);
  const boards = opponentBoards[player.id] || [];
  const progressPercent = Math.round((player.progress / maxAttempts) * 100);
  
  const lastTyping = opponentTyping[player.id] || 0;
  
  const [isTyping, setIsTyping] = useState(false);
  
  useEffect(() => {
    const check = () => {
      setIsTyping(Date.now() - lastTyping < 2000);
    };
    check();
    const interval = setInterval(check, 500);
    return () => clearInterval(interval);
  }, [lastTyping]);
  
  return (
    <div className="bg-slate-800/50 border border-slate-700 p-3 rounded-xl min-w-[140px] shrink-0 relative">
      {isTyping && (
        <span className="absolute top-1 right-2 flex gap-1">
          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-1 h-1 bg-indigo-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </span>
      )}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{player.avatar}</span>
        <span className="font-medium text-sm truncate">{player.username}</span>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
          <motion.div 
            className="h-full bg-indigo-500" 
            animate={{ width: `${progressPercent}%` }}
            transition={{ type: 'spring' }}
          />
        </div>
        <span className="text-xs text-slate-400 font-mono">{player.progress}/{maxAttempts}</span>
      </div>
      
      {/* Mini board */}
      <div className="grid gap-[2px] w-max mx-auto opacity-70">
        {Array.from({ length: maxAttempts }).map((_, i) => (
          <div key={i} className="flex gap-[2px]">
            {Array.from({ length: wordLength }).map((_, j) => {
              const rowData = boards[i];
              let colorClasses = 'bg-slate-800 border border-slate-700/50'; // Default Empty
              
              if (rowData) {
                const cellState = rowData[j]?.state;
                if (cellState === 'correct') colorClasses = 'bg-green-500 border-green-500';
                else if (cellState === 'present') colorClasses = 'bg-yellow-500 border-yellow-500';
                else if (cellState === 'absent') colorClasses = 'bg-slate-600 border-slate-600';
              }

              return (
                <div key={j} className={`w-3 h-3 rounded-[2px] ${colorClasses}`} />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const Keyboard: React.FC = () => {
  const { currentGuess, guesses, room, isGameOver } = useGameStore();
  const socket = getSocket();

  const handleKeyClick = (key: string) => {
    if (isGameOver) return;
    
    if (key === 'ENTER') {
      if (currentGuess.length === room?.wordLength) {
        socket.emit('submitGuess', currentGuess);
      }
    } else if (key === '⌫') {
      useGameStore.getState().setCurrentGuess(currentGuess.slice(0, -1));
    } else if (currentGuess.length < (room?.wordLength || 5)) {
      useGameStore.getState().setCurrentGuess(currentGuess + key);
      socket.emit('typing');
    }
  };

  const rows = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
    ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
  ];

  const getKeyStatus = (key: string) => {
    let status = 'bg-slate-800 text-slate-100 hover:bg-slate-700';
    for (const guess of guesses) {
      const match = guess.result.find(r => r.letter === key);
      if (match) {
        if (match.state === 'correct') {
          status = 'bg-green-500 text-white';
          break; 
        } else if (match.state === 'present' && status !== 'bg-green-500 text-white') {
          status = 'bg-yellow-500 text-white'; 
        } else if (match.state === 'absent' && status === 'bg-slate-800 text-slate-100 hover:bg-slate-700') {
          status = 'bg-slate-900 text-slate-500 opacity-50'; 
        }
      }
    }
    return status;
  };

  return (
    <div className="flex flex-col gap-2 w-full px-1 z-10">
      {rows.map((row, i) => (
        <div key={i} className="flex justify-center gap-1 sm:gap-2">
          {row.map((key) => {
            const isSpecial = key === 'ENTER' || key === '⌫';
            return (
              <button
                key={key}
                onClick={() => handleKeyClick(key)}
                className={`font-semibold rounded flex items-center justify-center transition-colors shadow-sm select-none
                  ${isSpecial ? 'px-3 sm:px-4 text-xs sm:text-sm' : 'flex-1 max-w-[40px] text-sm sm:text-base'} 
                  h-12 sm:h-14
                  ${isSpecial ? 'bg-slate-700 hover:bg-slate-600 text-white' : getKeyStatus(key)}
                `}
              >
                {key}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
