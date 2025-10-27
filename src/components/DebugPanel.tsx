import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import type { WeaponType } from '../types/game';

declare global {
  interface Window {
    __debugKeys?: string[];
    __gyroDebug?: any;
    __calibrateGyro?: () => void;
    __flipGyroAxis?: (axis: 'x' | 'z') => void;
  }
}

export function DebugPanel() {
  const { t } = useTranslation();
  const gameState = useGameStore((s) => s.gameState);
  const player = useGameStore((s) => s.player);
  const time = useGameStore((s) => s.time);
  const kills = useGameStore((s) => s.kills);
  const enemies = useGameStore((s) => s.enemies);
  const addEnemy = useGameStore((s) => s.addEnemy);
  const removeEnemy = useGameStore((s) => s.removeEnemy);
  const invincible = useGameStore((s) => s.invincible);
  const setInvincible = useGameStore((s) => s.setInvincible);
  const addWeapon = useGameStore((s) => s.addWeapon);

  const [keys, setKeys] = useState<string[]>([]);
  const [gyro, setGyro] = useState<any>(null);
  const [visible, setVisible] = useState(false);

  // Poll debug keys and gyro info
  useEffect(() => {
    const id = setInterval(() => {
      setKeys((window as any).__debugKeys || []);
      setGyro((window as any).__gyroDebug || null);
    }, 100);
    return () => clearInterval(id);
  }, []);

  // PC: toggle with "G"
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key && e.key.toLowerCase() === 'g') {
        setVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mobile: long press to show (600ms)
  useEffect(() => {
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (!isMobile) return;
    let pressTimer: number | null = null;
    let moved = false;

    const clearTimer = () => {
      if (pressTimer) {
        window.clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    const onPointerDown = () => {
      moved = false;
      clearTimer();
      pressTimer = window.setTimeout(() => {
        if (!moved) setVisible(true);
      }, 600);
    };

    const onPointerMove = () => {
      if (pressTimer) {
        moved = true;
        clearTimer();
      }
    };

    const onPointerUp = () => {
      clearTimer();
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      clearTimer();
    };
  }, []);

  // Do not render panel when hidden to avoid intercepting interactions
  if (!visible || !(gameState === 'PLAYING' || gameState === 'LEVEL_UP')) {
    return null;
  }

  const allWeapons: WeaponType[] = ['WAND','GARLIC','SLASH'];
  const levelOf = (w: WeaponType) => player.weapons.find((x) => x.type === w)?.level ?? 0;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 pointer-events-auto">
      <div className="relative mx-auto max-w-[720px] bg-black/80 text-green-300 text-xs p-3 rounded-t border border-green-600">
        {/* Close button (top-right) */}
        <button
          onClick={() => setVisible(false)}
          className="absolute top-2 right-2 px-2 py-1 bg-gray-700 text-white rounded border border-gray-500"
        >
          {t('debug.close', { defaultValue: '关闭' })}
        </button>

        <div>{t('debug.state')}: {gameState}</div>
        <div>{t('debug.pos')}: x {player.position.x.toFixed(2)} z {player.position.z.toFixed(2)}</div>
        <div>{t('debug.speed')}: {player.stats.moveSpeed}</div>
        <div>{t('debug.timeKills', { time: time.toFixed(2), kills })}</div>
        <div>{t('debug.keys')}: {keys.join(', ') || t('debug.none')}</div>

        {gyro && (
          <div className="mt-2">
            <div>{t('debug.gyroPortrait')}: {String(gyro.isPortrait)}</div>
            <div>beta: {gyro.beta?.toFixed?.(1)} base: {gyro.baseBeta?.toFixed?.(1)} Δ: {gyro.dBeta?.toFixed?.(1)}</div>
            <div>gamma: {gyro.gamma?.toFixed?.(1)} base: {gyro.baseGamma?.toFixed?.(1)} Δ: {gyro.dGamma?.toFixed?.(1)}</div>
            <div>flipX: {gyro.flipX} flipZ: {gyro.flipZ}</div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-2">
          <button
            onClick={() => (window as any).__calibrateGyro && (window as any).__calibrateGyro()}
            className="px-2 py-1 bg-green-700 text-white rounded border border-green-400"
          >
            {t('debug.recalibrateGyro')}
          </button>
          <button
            onClick={() => (window as any).__flipGyroAxis && (window as any).__flipGyroAxis('z')}
            className="px-2 py-1 bg-blue-700 text-white rounded border border-blue-400"
          >
            {t('debug.flipForward')}
          </button>
          <button
            onClick={() => setInvincible(!invincible)}
            className="px-2 py-1 bg-yellow-700 text-white rounded border border-yellow-400"
          >
            {invincible ? t('debug.invincibleOn', { defaultValue: '无敌：开' }) : t('debug.invincibleOff', { defaultValue: '无敌：关' })}
          </button>
          <button
            onClick={() => {
              const angle = Math.random() * Math.PI * 2;
              const distance = 10;
              const pos = new THREE.Vector3(
                player.position.x + Math.cos(angle) * distance,
                0.5,
                player.position.z + Math.sin(angle) * distance
              );
              addEnemy({
                id: `boss-${Date.now()}-${Math.random()}`,
                type: 'PUMPKIN_BOSS',
                position: pos,
                health: 300,
                maxHealth: 300,
                speed: 3.2,
                damage: 40,
                exp: 25,
              });
            }}
            className="px-2 py-1 bg-purple-700 text-white rounded border border-purple-400"
          >
            {t('debug.spawnBoss', { defaultValue: '生成BOSS' })}
          </button>
          <button
            onClick={() => {
              const radius = 25;
              enemies.forEach((e) => {
                if (e.position.distanceTo(player.position) <= radius) {
                  removeEnemy(e.id);
                }
              });
            }}
            className="px-2 py-1 bg-red-700 text-white rounded border border-red-400"
          >
            {t('debug.killOnScreen', { defaultValue: '秒杀屏幕怪' })}
          </button>
        </div>

        {/* Weapon quick level-up */}
        <div className="mt-3">
          <div className="mb-1 text-green-400">技能快捷 +1</div>
          <div className="flex flex-wrap gap-2">
            {allWeapons.map((w) => (
              <button
                key={w}
                onClick={() => addWeapon(w)}
                className="px-2 py-1 bg-teal-700 text-white rounded border border-teal-400"
                title={`Upgrade ${w}`}
              >
                {w} Lv{levelOf(w)}+1
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
