import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';
import { audio } from '../utils/audio';

export function PauseOverlay() {
  const { t } = useTranslation();
  const gameState = useGameStore((s) => s.gameState);
  const setGameState = useGameStore((s) => s.setGameState);
  const [muted, setMuted] = useState<boolean>(audio.muted);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gameState === 'PAUSED') {
        setGameState('PLAYING');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, setGameState]);

  if (gameState !== 'PAUSED') return null;

  const toggleAudio = () => {
    audio.toggleMute();
    setMuted(audio.muted);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" style={{
      backgroundImage: 'url(/assets/halloween_bg.png)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    }}>
      <div className="absolute inset-0 bg-black/40" />
      <div className="relative w-[90%] max-w-[480px] bg-black/70 border-2 border-orange-600 rounded-xl p-6 text-white shadow-[0_0_30px_rgba(255,120,0,0.5)]">
        <h2 className="text-2xl md:text-3xl font-bold text-center mb-4">{t('pause.title', { defaultValue: '游戏暂停中' })}</h2>
        <div className="flex flex-col gap-3">
          <button
            onClick={toggleAudio}
            className="px-4 py-3 rounded-lg border-2 border-yellow-400 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 font-semibold"
          >
            {muted ? `🔇 ${t('pause.audioOff', { defaultValue: '音量已关' })}` : `🔊 ${t('pause.audioOn', { defaultValue: '音量开启' })}`}
          </button>
          <button
            onClick={() => setGameState('PLAYING')}
            className="px-4 py-3 rounded-lg border-2 border-green-400 bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-500 hover:to-teal-500 font-bold"
          >
            ▶ {t('pause.resume', { defaultValue: '继续游戏' })}
          </button>
        </div>
      </div>
    </div>
  );
}
