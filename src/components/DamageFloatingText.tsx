import { useEffect, useRef } from 'react';
import { useGameStore } from '../store/gameStore';
import * as THREE from 'three';

export function DamageFloatingText() {
  const damageFloats = useGameStore((state) => state.damageFloats);
  const removeDamageFloat = useGameStore((state) => state.removeDamageFloat);

  // 定期清理过期飘字
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      damageFloats.forEach((df) => {
        const elapsed = (now - df.createdAt) / 1000;
        if (elapsed >= df.duration) {
          removeDamageFloat(df.id);
        }
      });
    }, 100);
    return () => clearInterval(timer);
  }, [damageFloats, removeDamageFloat]);

  return (
    <div className="fixed inset-0 pointer-events-none z-50">
      {damageFloats.map((df) => (
        <DamageFloatItem key={df.id} damageFloat={df} />
      ))}
    </div>
  );
}

function DamageFloatItem({ damageFloat }: { damageFloat: {
  id: string;
  position: THREE.Vector3;
  damage: number;
  isPlayerDamage: boolean;
  createdAt: number;
  duration: number;
} }) {
  const elRef = useRef<HTMLDivElement>(null);
  const startRef = useRef(damageFloat.createdAt);

  // 世界坐标 → 屏幕坐标
  const worldToScreen = (pos: THREE.Vector3) => {
    const cam = (window as any).__gameCamera as THREE.PerspectiveCamera | THREE.Camera | undefined;
    if (!cam) {
      return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    }
    const p = pos.clone().project(cam as any);
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    return { x, y };
  };

  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const el = elRef.current;
      if (!el) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const now = Date.now();
      const elapsed = (now - startRef.current) / 1000;
      const progress = Math.min(elapsed / damageFloat.duration, 1);

      // 头顶位置：GameEngine 已将位置偏移到头顶，这里做屏幕投影并向上飘动
      const base = damageFloat.position; // 已是头顶世界坐标
      const { x, y } = worldToScreen(base);

      const floatUpPx = progress * 60; // 向上飘 60px
      const opacity = Math.max(0, 1 - progress); // 渐隐

      el.style.left = `${x}px`;
      el.style.top = `${y - floatUpPx}px`;
      el.style.opacity = String(opacity);
      el.style.transform = 'translate(-50%, -50%)';

      if (progress < 1) {
        rafId = requestAnimationFrame(loop);
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [damageFloat.id, damageFloat.position, damageFloat.duration]);

  const color = damageFloat.isPlayerDamage ? '#ff4444' : '#ffffff';
  // 敌方受击不显示符号，玩家受击显示负号
  const text = damageFloat.isPlayerDamage ? `-${Math.floor(damageFloat.damage)}` : `${Math.floor(damageFloat.damage)}`;

  return (
    <div
      ref={elRef}
      className="fixed font-bold text-base sm:text-lg pointer-events-none"
      style={{
        color,
        textShadow: '0 0 4px rgba(0,0,0,0.8)',
        whiteSpace: 'nowrap',
        willChange: 'transform, opacity, top, left',
      }}
    >
      {text}
    </div>
  );
}
