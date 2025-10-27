import { Game3DScene } from './components/Game3DScene';
import { PlayerController } from './components/PlayerController';
import { GameEngine } from './components/GameEngine';
import { GameHUD } from './components/GameHUD';
import { MenuScreen } from './components/MenuScreen';
import { LevelUpScreen } from './components/LevelUpScreen';
import { GameOverScreen } from './components/GameOverScreen';
import { AudioController } from './components/AudioController';
import { DamageFloatingText } from './components/DamageFloatingText';
import { useGameStore } from './store/gameStore';
import { DebugPanel } from './components/DebugPanel';
import { MotionPermissionPrompt } from './components/MotionPermissionPrompt';
import { PauseOverlay } from './components/PauseOverlay';
import { useEffect } from 'react';

function App() {
  const gameState = useGameStore((state) => state.gameState);
  const setGameState = useGameStore((state) => state.setGameState);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (gameState === 'PLAYING') setGameState('PAUSED');
        else if (gameState === 'PAUSED') setGameState('PLAYING');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, setGameState]);

  return (
    <div className="w-full h-dvh overflow-hidden bg-black">
      {/* 3D Scene always mounted; engine/hud only when active */}
      <>
        <Game3DScene />
        <PlayerController />
        {(gameState === 'PLAYING' || gameState === 'LEVEL_UP') && (
          <>
            <GameEngine />
            <GameHUD />
            <AudioController />
            {/* Damage floating text */}
            <DamageFloatingText />
            {/* Debug overlay */}
            <DebugPanel />
          </>
        )}
      </>

      {/* UI Overlays */}
      <MenuScreen />
      <LevelUpScreen />
      <GameOverScreen />
      <PauseOverlay />

      {/* Motion permission prompt (iOS) */}
      <MotionPermissionPrompt />
    </div>
  );
}

export default App;
