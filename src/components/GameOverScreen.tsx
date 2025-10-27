import { useGameStore } from '../store/gameStore';
import { useTranslation } from 'react-i18next';

export function GameOverScreen() {
  const { t } = useTranslation();
  const gameState = useGameStore((state) => state.gameState);
  const player = useGameStore((state) => state.player);
  const kills = useGameStore((state) => state.kills);
  const time = useGameStore((state) => state.time);
  const setGameState = useGameStore((state) => state.setGameState);

  if (gameState !== 'GAME_OVER') return null;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleRestart = () => {
    setGameState('MENU');
  };

  return (
    <div className="fixed inset-0 bg-black/95 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl text-center">
        {/* Title */}
        <h1 className="text-5xl md:text-7xl font-bold text-red-600 drop-shadow-[0_0_30px_rgba(255,0,0,0.8)] mb-8 animate-pulse">
          💀 {t('gameover.title')} 💀
        </h1>

        {/* Stats */}
        <div className="bg-black/70 border-4 border-red-900 rounded-xl p-8 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-gradient-to-br from-purple-900/50 to-purple-950/50 rounded-lg p-4">
              <p className="text-gray-400 text-sm mb-2">{t('gameover.survived')}</p>
              <p className="text-yellow-300 text-3xl font-bold">⏱️ {formatTime(time)}</p>
            </div>

            <div className="bg-gradient-to-br from-purple-900/50 to-purple-950/50 rounded-lg p-4">
              <p className="text-gray-400 text-sm mb-2">{t('gameover.kills')}</p>
              <p className="text-red-300 text-3xl font-bold">💀 {kills}</p>
            </div>

            <div className="bg-gradient-to-br from-purple-900/50 to-purple-950/50 rounded-lg p-4">
              <p className="text-gray-400 text-sm mb-2">{t('gameover.levelReached')}</p>
              <p className="text-cyan-300 text-3xl font-bold">⭐ {player.level}</p>
            </div>

            <div className="bg-gradient-to-br from-purple-900/50 to-purple-950/50 rounded-lg p-4">
              <p className="text-gray-400 text-sm mb-2">{t('gameover.weaponCount')}</p>
              <p className="text-orange-300 text-3xl font-bold">⚔️ {player.weapons.length}</p>
            </div>
          </div>
        </div>

        {/* Restart Button */}
        <button
          onClick={handleRestart}
          className="bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white text-2xl md:text-3xl font-bold py-6 px-12 rounded-full border-4 border-yellow-400 shadow-[0_0_40px_rgba(255,100,0,0.8)] hover:shadow-[0_0_60px_rgba(255,100,0,1)] transform hover:scale-110 active:scale-95 transition-all duration-200"
        >
          🔄 {t('gameover.retry')}
        </button>
      </div>
    </div>
  );
}
