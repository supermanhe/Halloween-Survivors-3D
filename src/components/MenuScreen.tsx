import { useGameStore } from '../store/gameStore';
import { audio } from '../utils/audio';
import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { preloadGameAssets } from './Game3DScene';

export function MenuScreen() {
  const { t, i18n } = useTranslation();
  const gameState = useGameStore((state) => state.gameState);
  const setGameState = useGameStore((state) => state.setGameState);
  const reset = useGameStore((state) => state.reset);
  const assetsStatus = useGameStore((state) => state.assetsStatus);
  const assetsProgress = useGameStore((state) => state.assetsProgress);
  const setAssetsStatus = useGameStore((state) => state.setAssetsStatus);
  const setAssetsProgress = useGameStore((state) => state.setAssetsProgress);
  const [isStarting, setIsStarting] = useState(false);

  // IMPORTANT: Keep hooks order stable across renders.
  // Preload only while on MENU; this effect must run regardless of early return below.
  useEffect(() => {
    if (gameState === 'MENU' && assetsStatus === 'idle') {
      setAssetsStatus('loading');
      preloadGameAssets((p) => setAssetsProgress(Math.round(p * 100)))
        .then(() => setAssetsStatus('loaded'))
        .catch(() => setAssetsStatus('loaded'));
    }
  }, [assetsStatus, gameState, setAssetsProgress, setAssetsStatus]);

  const handleStart = async () => {
    console.log('[Menu] Start clicked -> preload wait + PLAYING');
    setIsStarting(true);
    await audio.unlock();
    if (assetsStatus !== 'loaded') {
      await preloadGameAssets((p) => setAssetsProgress(Math.round(p * 100)));
      setAssetsStatus('loaded');
    }
    reset();
    setGameState('PLAYING');
    audio.play('start');
    audio.startBGM();
    setIsStarting(false);
  };

  const currentLang = (i18n.resolvedLanguage || i18n.language || 'en').toLowerCase();
  const isActive = (code: string) => currentLang.startsWith(code);

  const switchLang = (code: 'zh' | 'ja' | 'en') => {
    i18n.changeLanguage(code);
    try {
      window.localStorage.setItem('i18nextLng', code);
    } catch {}
  };

  // Early return AFTER hooks to keep hook count consistent
  if (gameState !== 'MENU') return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4" style={{
      backgroundImage: 'url(/assets/halloween_bg.png)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
    }}>
      {/* Dark overlay for better readability */}
      <div className="absolute inset-0 bg-black/40 z-[-1]" />
      {/* Lang Switcher */}
      <div className="hidden">
        <div className="flex items-center gap-1 bg-black/50 border-2 border-orange-600 rounded-full p-1">
          <button
            onClick={() => switchLang('zh')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('zh') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to Chinese"
          >
            {t('menu.lang_zh')}
          </button>
          <button
            onClick={() => switchLang('ja')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('ja') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to Japanese"
          >
            {t('menu.lang_ja')}
          </button>
          <button
            onClick={() => switchLang('en')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('en') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to English"
          >
            {t('menu.lang_en')}
          </button>
        </div>
      </div>
      {/* Title */}
      <div className="text-center mb-12">
        <h1
          className="text-4xl md:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-orange-400 via-red-500 to-purple-600 drop-shadow-[0_0_30px_rgba(255,100,0,0.8)] mb-4 animate-pulse"
          style={{
            fontSize: "36px",
            fontWeight: "700",
            color: "rgba(0, 0, 0, 0)",
            textAlign: "center",
            backgroundColor: "rgba(0, 0, 0, 0)",
            borderRadius: "0px",
            margin: "52px 0px -40px",
            padding: "0px",
            marginTop: "52px",
            marginRight: "0px",
            marginBottom: "-34px",
            marginLeft: "0px",
            paddingTop: "0px",
            paddingRight: "0px",
            paddingBottom: "0px",
            paddingLeft: "0px"
          }}>{t('menu.title')}</h1>

      </div>
      {/* Lang Switcher under title */}
      <div className="mt-2 mb-8">
        <div className="flex items-center justify-center gap-1 bg-black/50 border-2 border-orange-600 rounded-full p-1">
          <button
            onClick={() => switchLang('zh')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('zh') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to Chinese"
          >
            {t('menu.lang_zh')}
          </button>
          <button
            onClick={() => switchLang('ja')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('ja') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to Japanese"
          >
            {t('menu.lang_ja')}
          </button>
          <button
            onClick={() => switchLang('en')}
            className={clsx(
              'px-3 py-1 text-sm rounded-full transition-colors',
              isActive('en') ? 'bg-orange-600 text-white' : 'text-gray-200 hover:bg-white/10'
            )}
            aria-label="Switch to English"
          >
            {t('menu.lang_en')}
          </button>
        </div>
      </div>
      {/* Features */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-12 max-w-2xl">
        <div className="bg-black/50 border-2 border-orange-600 rounded-lg p-4 text-center">
          <span className="text-3xl mb-2 block">👻</span>
          <p className="text-white text-sm">{t('menu.feature1')}</p>
        </div>
        <div className="bg-black/50 border-2 border-orange-600 rounded-lg p-4 text-center">
          <span className="text-3xl mb-2 block">⚔️</span>
          <p className="text-white text-sm">{t('menu.feature2')}</p>
        </div>
        <div className="bg-black/50 border-2 border-orange-600 rounded-lg p-4 text-center">
          <span
            className="text-3xl mb-2 block"
            style={{
              color: "#ffffff"
            }}>⌨️</span>
          <p className="text-white text-sm">{t('menu.feature_pc')}</p>
        </div>
        <div className="bg-black/50 border-2 border-orange-600 rounded-lg p-4 text-center">
          <span className="text-3xl mb-2 block">📲</span>
          <p className="text-white text-sm">{t('menu.feature_mobile')}</p>
        </div>
      </div>
      {/* Start Button */}
      <button
        onClick={handleStart}
        disabled={isStarting}
        className={clsx(
          'bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 text-white text-2xl md:text-3xl font-bold py-6 px-12 rounded-full border-4 border-yellow-400 shadow-[0_0_40px_rgba(255,100,0,0.8)] hover:shadow-[0_0_60px_rgba(255,100,0,1)] transform hover:scale-110 active:scale-95 transition-all duration-200 animate-pulse',
          isStarting && 'opacity-60 cursor-not-allowed'
        )}
      >
        🎮 {t('menu.start')} 🎮
      </button>
      {/* Loading overlay when starting but assets not loaded */}
      {(isStarting && assetsStatus !== 'loaded') && (
        <div className="fixed inset-0 bg-black/70 z-[60] flex flex-col items-center justify-center">
          <div className="w-14 h-14 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <div className="mt-4 text-orange-300 text-sm">Loading assets... {assetsProgress}%</div>
        </div>
      )}
      {/* Controls Hint */}
      <div className="mt-8 text-center text-gray-400 text-xs md:text-sm">
        <p>{t('menu.hint1')}</p>
        <p>{t('menu.hint2')}</p>
      </div>
      {/* Footer */}
      <div className="absolute bottom-4 text-center text-gray-500 text-xs">

      </div>
    </div>
  );
}
