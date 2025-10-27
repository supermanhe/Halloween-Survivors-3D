import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../store/gameStore';

/**
 * MotionPermissionPrompt
 * - On iOS 13+ mobile Safari, DeviceOrientation/Motion requires a user-gesture permission.
 * - This component shows a modal on app entry (MENU state) to request permission ASAP.
 */
export function MotionPermissionPrompt() {
  const { t } = useTranslation();
  const gameState = useGameStore((s) => s.gameState);
  const [visible, setVisible] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // Only care on small screens (mobile-like)
    const isMobile = window.innerWidth < 768;
    const needIOSPermission =
      typeof (window as any).DeviceOrientationEvent?.requestPermission === 'function' ||
      typeof (window as any).DeviceMotionEvent?.requestPermission === 'function';

    const alreadyGranted = (window as any).__motionGranted ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('motion-permission') === 'granted');

    const shouldShow = isMobile && needIOSPermission && !alreadyGranted && gameState === 'MENU';
    setVisible(shouldShow);
    setChecking(false);
  }, [gameState]);

  if (checking || !visible) return null;

  const requestNow = async () => {
    try {
      let granted = false;
      const ask = async (api: any) => {
        try {
          const r = await api?.requestPermission?.();
          return r === 'granted';
        } catch {
          return false;
        }
      };
      // Try both Orientation and Motion; some iOS versions gate on Motion API
      const o = (window as any).DeviceOrientationEvent;
      const m = (window as any).DeviceMotionEvent;
      if (typeof o?.requestPermission === 'function') {
        granted = (await ask(o)) || granted;
      }
      if (typeof m?.requestPermission === 'function') {
        granted = (await ask(m)) || granted;
      }
      if (granted) {
        (window as any).__motionGranted = true;
        try { localStorage.setItem('motion-permission', 'granted'); } catch {}
        window.dispatchEvent(new Event('motion-permission-granted'));
        setVisible(false);
      } else {
        // Keep modal hidden after user interaction even if denied, to avoid loop.
        setVisible(false);
      }
    } catch {
      setVisible(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60">
      <div className="w-[90%] max-w-[420px] bg-[#111]/95 border border-orange-600 rounded-xl p-5 text-white shadow-[0_0_30px_rgba(255,120,0,0.4)]">
        <div className="text-lg font-bold text-orange-300 mb-2">
          {t('motion.title', { defaultValue: '需要“动作与方向访问”权限' })}
        </div>
        <div className="text-sm text-gray-200 mb-4">
          {t('motion.desc', { defaultValue: '为了启用手机倾斜操控，请点击允许授予“动作与方向访问”权限。' })}
        </div>
        <div className="mb-4">
          <img src="/assets/example.png" alt={t('motion.guideAlt')} className="w-full rounded-md border border-gray-700" />
          <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs md:text-sm text-gray-300">
            <div>{t('motion.tiltLeft')}</div>
            <div>{t('motion.holdFlat')}</div>
            <div>{t('motion.tiltRight')}</div>
          </div>
        </div>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setVisible(false)}
            className="px-3 py-2 rounded border border-gray-500 bg-gray-700 hover:bg-gray-600"
          >
            {t('motion.later', { defaultValue: '稍后' })}
          </button>
          <button
            onClick={requestNow}
            className="px-3 py-2 rounded border-2 border-yellow-400 bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500 font-semibold"
          >
            {t('motion.allow', { defaultValue: '允许' })}
          </button>
        </div>
      </div>
    </div>
  );
}
