import { useEffect } from 'react';
import { useGameStore } from '../store/gameStore';
import { audio } from '../utils/audio';

export function AudioController() {
  const gameState = useGameStore((s) => s.gameState);

  useEffect(() => {
    if (gameState === 'PLAYING') {
      audio.startBGM();
    } else if (gameState === 'MENU' || gameState === 'GAME_OVER') {
      audio.stopBGM();
    }
  }, [gameState]);

  // One-shot SFX on state changes
  useEffect(() => {
    if (gameState === 'LEVEL_UP') audio.play('levelup');
    if (gameState === 'GAME_OVER') audio.play('gameover');
  }, [gameState]);

  return null;
}
