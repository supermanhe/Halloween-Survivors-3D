import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';

interface PlayerControllerProps {
  onMove?: (direction: THREE.Vector3) => void;
}

export function PlayerController({ onMove }: PlayerControllerProps) {
  const keysPressed = useRef<Set<string>>(new Set());
  const gyroEnabled = useRef(false);
  const lastOrientation = useRef<{ beta: number; gamma: number }>({ beta: 0, gamma: 0 });
  const baselineRef = useRef<{ beta: number; gamma: number }>({ beta: 25, gamma: 0 });
  const hasCalibratedRef = useRef<boolean>(false);
  const lastLogTimeRef = useRef<number>(0);
  const smoothRef = useRef<{ beta: number; gamma: number }>({ beta: 0, gamma: 0 });
  const axisFlipRef = useRef<{ x: number; z: number }>({ x: 1, z: 1 }); // 默认flipZ=+1，再反一次；仍可在调试面板翻转

  const isPortrait = () =>
    (window.screen && (window.screen.orientation?.type || '')?.startsWith('portrait')) ||
    window.innerHeight >= window.innerWidth;
  
  const gameState = useGameStore((state) => state.gameState);
  const player = useGameStore((state) => state.player);
  const updatePlayer = useGameStore((state) => state.updatePlayer);
  const playerRef = useRef(player);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    // Keyboard controls for PC
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING') {
        console.log('[Input] keydown ignored (not PLAYING)', e.code, { gameState });
        return;
      }
      keysPressed.current.add(e.code);
      (window as any).__debugKeys = Array.from(keysPressed.current);
      console.log('[Input] keydown', e.code, 'keys:', Array.from(keysPressed.current));
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
      (window as any).__debugKeys = Array.from(keysPressed.current);
      console.log('[Input] keyup', e.code, 'keys:', Array.from(keysPressed.current));
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Gyroscope controls for mobile
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (gameState !== 'PLAYING' || !gyroEnabled.current) return;
      
      const beta = event.beta ?? 0; // Front-back tilt (-180 to 180)
      const gamma = event.gamma ?? 0; // Left-right tilt (-90 to 90)
      
      lastOrientation.current = { beta, gamma };

      // Auto set baseline on first reading after permission
      if (!hasCalibratedRef.current) {
        // 使用当前读数作为基线（不强行固定角度）
        baselineRef.current = { beta: 25, gamma };
        hasCalibratedRef.current = true;
        smoothRef.current = { beta: 0, gamma: 0 };
        console.log('[Gyro] baseline set from reading', baselineRef.current);
      }

      const now = performance.now();
      if (now - lastLogTimeRef.current > 300) {
        console.log('[Gyro] beta,gamma', beta.toFixed(1), gamma.toFixed(1));
        lastLogTimeRef.current = now;
      }
    };

    // Permission flow
    // - iOS 13+: must be called from a user gesture; handled by MotionPermissionPrompt.
    // - Non-iOS: enable immediately and attach listener.
    const requestGyroPermission = async () => {
      const needIOSPermission = typeof (DeviceOrientationEvent as any)?.requestPermission === 'function';
      if (needIOSPermission) {
        if ((window as any).__motionGranted) {
          gyroEnabled.current = true;
          window.addEventListener('deviceorientation', handleOrientation);
        }
        // else: wait for custom event fired by MotionPermissionPrompt
      } else {
        // Non-iOS devices
        gyroEnabled.current = true;
        window.addEventListener('deviceorientation', handleOrientation);
      }
    };

    // Expose manual recalibration
    (window as any).__calibrateGyro = () => {
      const { beta, gamma } = lastOrientation.current;
      // 以当前读数作为基线（点击开始游戏时调用）
      baselineRef.current = { beta: 25, gamma };
      hasCalibratedRef.current = true;
      smoothRef.current = { beta: 0, gamma: 0 };
      console.log('[Gyro] recalibrated baseline from current reading', baselineRef.current);
    };
    (window as any).__flipGyroAxis = (axis: 'x' | 'z') => {
      axisFlipRef.current[axis] *= -1;
      console.log('[Gyro] flip axis', axis, '→', axisFlipRef.current[axis]);
    };

    // Auto-enable gyro on mobile
    if (window.innerWidth < 768) {
      requestGyroPermission();
    }

    // Listen for permission granted event from MotionPermissionPrompt (iOS)
    const onMotionGranted = () => {
      (window as any).__motionGranted = true;
      gyroEnabled.current = true;
      window.addEventListener('deviceorientation', handleOrientation);
    };
    window.addEventListener('motion-permission-granted', onMotionGranted as any);


    // Game loop for movement
    let rafId = 0;
    let lastTime = performance.now();
    const loop = () => {
      // schedule next frame first to ensure continuous updates
      rafId = requestAnimationFrame(loop);
      // compute real delta time (seconds) and clamp to avoid big jumps on stalls
      const now = performance.now();
      let dt = (now - lastTime) / 1000;
      lastTime = now;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      if (gameState !== 'PLAYING') return;
      if (gameState !== 'PLAYING') return;

      const moveDirection = new THREE.Vector3();
      
      // Keyboard input
      if (keysPressed.current.has('KeyW') || keysPressed.current.has('ArrowUp')) {
        moveDirection.z -= 1;
      }
      if (keysPressed.current.has('KeyS') || keysPressed.current.has('ArrowDown')) {
        moveDirection.z += 1;
      }
      if (keysPressed.current.has('KeyA') || keysPressed.current.has('ArrowLeft')) {
        moveDirection.x -= 1;
      }
      if (keysPressed.current.has('KeyD') || keysPressed.current.has('ArrowRight')) {
        moveDirection.x += 1;
      }

      // Gyroscope input (mobile) with baseline calibration + 平滑 + 漂移校正
      if (gyroEnabled.current) {
        const { beta, gamma } = lastOrientation.current;
        const baseline = baselineRef.current ?? { beta, gamma };
        const rawDeltaBeta = beta - baseline.beta;
        const rawDeltaGamma = gamma - baseline.gamma;

        // 漂移校正：若很接近零，则缓慢吸附到当前值，更新基线
        const driftSnap = 0.02;
        if (Math.abs(rawDeltaBeta) < 1 && Math.abs(rawDeltaGamma) < 1) {
          baselineRef.current = {
            beta: baseline.beta + rawDeltaBeta * driftSnap,
            gamma: baseline.gamma + rawDeltaGamma * driftSnap,
          };
        }

        // 低通滤波（平滑）
        const alpha = 0.2; // 平滑系数
        smoothRef.current.beta = smoothRef.current.beta * (1 - alpha) + rawDeltaBeta * alpha;
        smoothRef.current.gamma = smoothRef.current.gamma * (1 - alpha) + rawDeltaGamma * alpha;

        const tiltThreshold = 5; // 死区
        const maxTilt = 25;
        const clamp = (v: number) => Math.max(-1, Math.min(1, v));

        const dBeta = smoothRef.current.beta;
        const dGamma = smoothRef.current.gamma;

        if (isPortrait()) {
          if (Math.abs(dGamma) > tiltThreshold) {
            moveDirection.x += clamp(dGamma / maxTilt) * axisFlipRef.current.x;
          }
          if (Math.abs(dBeta) > tiltThreshold) {
            // 默认前倾为前进（负z），因此乘以 axisFlipRef.current.z（默认-1）
            moveDirection.z += clamp(dBeta / maxTilt) * axisFlipRef.current.z;
          }
        } else {
          // Landscape fallback
          if (Math.abs(dBeta) > tiltThreshold) {
            moveDirection.x += clamp(dBeta / maxTilt) * axisFlipRef.current.x;
          }
          if (Math.abs(dGamma) > tiltThreshold) {
            moveDirection.z += clamp(dGamma / maxTilt) * axisFlipRef.current.z;
          }
        }

        // Debug export
        (window as any).__gyroDebug = {
          beta,
          gamma,
          baseBeta: baseline.beta,
          baseGamma: baseline.gamma,
          dBeta: dBeta,
          dGamma: dGamma,
          isPortrait: isPortrait(),
          flipX: axisFlipRef.current.x,
          flipZ: axisFlipRef.current.z,
        };
      }

      const playerState = playerRef.current;

      // Normalize and apply movement
      if (playerState) {
        if (moveDirection.length() > 0) {
          moveDirection.normalize();
          const deltaTime = dt; // real delta-time from rAF, clamped to avoid spikes
          const newPosition = playerState.position.clone();
          
          newPosition.x += moveDirection.x * playerState.stats.moveSpeed * deltaTime;
          newPosition.z += moveDirection.z * playerState.stats.moveSpeed * deltaTime;
          
          // Clamp position to rectangular game boundaries (±80 for 160×160 world)
          const halfSize = 80;
          newPosition.x = Math.max(-halfSize, Math.min(halfSize, newPosition.x));
          newPosition.z = Math.max(-halfSize, Math.min(halfSize, newPosition.z));
          
          // Update facing yaw when moving
          const yaw = Math.atan2(moveDirection.x, moveDirection.z);
          
          updatePlayer({ position: newPosition, facingYaw: yaw });
          const now = performance.now();
          if (now - lastLogTimeRef.current > 150) {
            console.log('[Move]', {
              dir: { x: moveDirection.x.toFixed(2), z: moveDirection.z.toFixed(2) },
              pos: { x: newPosition.x.toFixed(2), z: newPosition.z.toFixed(2) },
              speed: playerState.stats.moveSpeed,
              keys: Array.from(keysPressed.current),
            });
            lastLogTimeRef.current = now;
          }
          onMove?.(moveDirection);
        } else if (keysPressed.current.size > 0) {
          const now = performance.now();
          if (now - lastLogTimeRef.current > 500) {
            console.log('[Move] keys pressed but zero direction', Array.from(keysPressed.current));
            lastLogTimeRef.current = now;
          }
        }
      }
    };

    // kick off rAF loop
    rafId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('motion-permission-granted', onMotionGranted as any);
      cancelAnimationFrame(rafId);
    };
  }, [gameState, updatePlayer, onMove]);

  return null;
}
