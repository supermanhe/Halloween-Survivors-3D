import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../store/gameStore';
import type { Enemy, EnemyType, Projectile, Gem } from '../types/game';
import { audio } from '../utils/audio';

export function GameEngine() {
  const lastUpdateTime = useRef(Date.now());
  const spawnTimerRef = useRef(0);
  const weaponCooldownsRef = useRef<Record<string, number>>({});
  
  const gameState = useGameStore((state) => state.gameState);
  const player = useGameStore((state) => state.player);
  const enemies = useGameStore((state) => state.enemies);
  const projectiles = useGameStore((state) => state.projectiles);
  const gems = useGameStore((state) => state.gems);
  const time = useGameStore((state) => state.time);

  const gameStateRef = useRef(gameState);
  const playerRef = useRef(player);
  const enemiesRef = useRef(enemies);
  const projectilesRef = useRef(projectiles);
  const gemsRef = useRef(gems);
  const timeRef = useRef(time);
  const enemyHitCooldownsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    enemiesRef.current = enemies;
  }, [enemies]);

  useEffect(() => {
    projectilesRef.current = projectiles;
  }, [projectiles]);

  useEffect(() => {
    gemsRef.current = gems;
  }, [gems]);

  useEffect(() => {
    timeRef.current = time;
  }, [time]);
  
  const addEnemy = useGameStore((state) => state.addEnemy);
  const removeEnemy = useGameStore((state) => state.removeEnemy);
  const updateEnemy = useGameStore((state) => state.updateEnemy);
  const addProjectile = useGameStore((state) => state.addProjectile);
  const removeProjectile = useGameStore((state) => state.removeProjectile);
  const addGem = useGameStore((state) => state.addGem);
  const collectGem = useGameStore((state) => state.collectGem);
  const damagePlayer = useGameStore((state) => state.damagePlayer);
  const addDamageFloat = useGameStore((state) => state.addDamageFloat);
  const tick = useGameStore((state) => state.tick);
  const addCoins = useGameStore((state) => state.addCoins);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    let rafId: number;
    lastUpdateTime.current = performance.now();

    const loop = () => {
      const currentState = gameStateRef.current;
      const currentPlayer = playerRef.current;
      const currentTimeState = timeRef.current;

      if (currentState !== 'PLAYING' || !currentPlayer) {
        rafId = requestAnimationFrame(loop);
        return;
      }

      const now = performance.now();
      const deltaTime = (now - lastUpdateTime.current) / 1000;
      lastUpdateTime.current = now;

      // Update game time
      tick(deltaTime);

      // Spawn enemies
      spawnTimerRef.current -= deltaTime;
      if (spawnTimerRef.current <= 0) {
        spawnEnemy();
        // Increase spawn rate over time
        const baseSpawnRate = 2;
        const timeMultiplier = Math.max(0.3, 1 - (currentTimeState ?? 0) / 300);
        spawnTimerRef.current = baseSpawnRate * timeMultiplier;
      }

      // Update enemies
      updateEnemies(deltaTime);

      // Update projectiles
      updateProjectiles(deltaTime);

      // Update gems (attract to player)
      updateGems(deltaTime);

      // Fire weapons
      fireWeapons(deltaTime);

      // Check collisions
      checkCollisions();

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [gameState]);

  const spawnEnemy = () => {
    const currentPlayer = playerRef.current;
    const currentTimeState = timeRef.current ?? 0;
    if (!currentPlayer) return;

    // Unlock stronger enemies as player level rises
    const pl = currentPlayer.level;
    const pool: EnemyType[] = [];
    if (pl >= 1) pool.push('GHOST', 'SKELETON');
    if (pl >= 3) pool.push('ZOMBIE');
    if (pl >= 5) pool.push('VAMPIRE');
    if (pl >= 10 && currentTimeState > 60) pool.push('PUMPKIN_BOSS');

    const type = pool[Math.floor(Math.random() * pool.length)];
    const config = getEnemyConfig(type, pl);

    // Spawn around player
    const angle = Math.random() * Math.PI * 2;
    const distance = 20 + Math.random() * 5;
    const position = new THREE.Vector3(
      currentPlayer.position.x + Math.cos(angle) * distance,
      0.5,
      currentPlayer.position.z + Math.sin(angle) * distance
    );

    const enemy: Enemy = {
      id: `enemy-${Date.now()}-${Math.random()}`,
      type,
      position,
      health: config.maxHealth,
      maxHealth: config.maxHealth,
      speed: config.speed,
      damage: config.damage,
      exp: config.exp,
    };

    addEnemy(enemy);
  };

  const updateEnemies = (deltaTime: number) => {
    const currentEnemies = enemiesRef.current ?? [];
    const currentPlayer = playerRef.current;
    if (!currentPlayer) return;

    currentEnemies.forEach((enemy) => {
      // Move towards player
      const direction = new THREE.Vector3()
        .subVectors(currentPlayer.position, enemy.position)
        .normalize();
      
      const newPosition = enemy.position.clone();
      newPosition.add(direction.multiplyScalar(enemy.speed * deltaTime));
      
      updateEnemy(enemy.id, { position: newPosition });

      // Check if enemy reached player
      const distance = enemy.position.distanceTo(currentPlayer.position);
      const collisionRadius = enemy.type === 'PUMPKIN_BOSS' ? 2 : 1;
      if (distance < collisionRadius) {
        const nowT = timeRef.current ?? 0;
        const nextAtk = enemyHitCooldownsRef.current[enemy.id] ?? 0;
        if (nowT >= nextAtk) {
          // Player takes contact damage
          damagePlayer(enemy.damage);
          audio.play('hurt');
          addDamageFloat({
            id: `dmg-${Date.now()}-${Math.random()}`,
            position: currentPlayer.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
            damage: Math.floor(enemy.damage),
            isPlayerDamage: true,
            createdAt: Date.now(),
            duration: 1.0,
          });

          // Uniform contact damage to enemy (including boss)
          const contactDamage = Math.floor(currentPlayer.stats.damage);
          const newHealth = Math.max(0, enemy.health - contactDamage);
          updateEnemy(enemy.id, { health: newHealth });
          // Enemy damage float
          addDamageFloat({
            id: `dmg-${Date.now()}-${Math.random()}`,
            position: enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
            damage: contactDamage,
            isPlayerDamage: false,
            createdAt: Date.now(),
            duration: 0.9,
          });

          enemyHitCooldownsRef.current[enemy.id] = nowT + 0.8; // 0.8s attack cooldown
        }
      }

      // Remove enemy if health <= 0
      if (enemy.health <= 0) {
        removeEnemy(enemy.id);

        // Spawn exp gem
        const gem: Gem = {
          id: `gem-${Date.now()}-${Math.random()}`,
          position: enemy.position.clone(),
          exp: enemy.exp,
        };
        addGem(gem);

        // Drop coins based on enemy type and player level
        const pl = playerRef.current?.level ?? 1;
        const coins = getEnemyCoins(enemy.type, pl);
        addCoins(coins);
      }
    });
  };

  const updateProjectiles = (deltaTime: number) => {
    const currentProjectiles = projectilesRef.current ?? [];
    const currentPlayer = playerRef.current;
    if (!currentPlayer) return;

    currentProjectiles.forEach((projectile) => {
      // Move projectile
      const newPosition = projectile.position.clone();
      newPosition.add(projectile.velocity.clone().multiplyScalar(deltaTime));
      projectile.position.copy(newPosition);

      // Update lifetime
      projectile.lifetime -= deltaTime;
      if (projectile.lifetime <= 0) {
        removeProjectile(projectile.id);
      }

      // Check distance from player
      const distance = projectile.position.distanceTo(currentPlayer.position);
      if (distance > 30) {
        removeProjectile(projectile.id);
      }
    });
  };

  const updateGems = (deltaTime: number) => {
    const currentGems = gemsRef.current ?? [];
    const currentPlayer = playerRef.current;
    if (!currentPlayer) return;

    currentGems.forEach((gem) => {
      const distance = gem.position.distanceTo(currentPlayer.position);
      
      // Attract to player
      if (distance < 5) {
        const direction = new THREE.Vector3()
          .subVectors(currentPlayer.position, gem.position)
          .normalize();
        gem.position.add(direction.multiplyScalar(10 * deltaTime));
      }

      // Collect gem
      if (distance < 0.8) {
        audio.play('gem');
        collectGem(gem);
      }
    });
  };

  const fireWeapons = (deltaTime: number) => {
    const currentPlayer = playerRef.current;
    const currentEnemies = enemiesRef.current ?? [];
    if (!currentPlayer || currentEnemies.length === 0) return;

    currentPlayer.weapons.forEach((weapon) => {
      const cooldownKey = `weapon-${weapon.type}`;
      
      if (!weaponCooldownsRef.current[cooldownKey]) {
        weaponCooldownsRef.current[cooldownKey] = 0;
      }

      weaponCooldownsRef.current[cooldownKey] -= deltaTime;

      if (weaponCooldownsRef.current[cooldownKey] <= 0) {
        // Fire weapon
        fireWeapon(weapon.type, weapon.level, currentPlayer, currentEnemies);
        weaponCooldownsRef.current[cooldownKey] = weapon.cooldown / currentPlayer.stats.attackSpeed;
      }
    });
  };

  const fireWeapon = (type: string, level: number, currentPlayer: typeof player, currentEnemies: typeof enemies) => {
    if (currentEnemies.length === 0) return;

    if (type === 'GARLIC') {
      // GARLIC: circular AOE centered on player
      const baseRadius = 2.2;
      const radius = baseRadius * (1 + 0.15 * (level - 1)) * (currentPlayer.stats.area || 1);
      const dmg = Math.floor(currentPlayer.stats.damage * 0.6 * level);

      // Apply damage to all enemies within radius (XZ plane)
      currentEnemies.forEach((enemy) => {
        const dx = enemy.position.x - currentPlayer.position.x;
        const dz = enemy.position.z - currentPlayer.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= radius) {
          const newHealth = enemy.health - dmg;
          updateEnemy(enemy.id, { health: newHealth });
          addDamageFloat({
            id: `dmg-${Date.now()}-${Math.random()}`,
            position: enemy.position.clone().add(new THREE.Vector3(0, 1.0, 0)),
            damage: dmg,
            isPlayerDamage: false,
            createdAt: Date.now(),
            duration: 0.6,
          });
        }
      });

      // Spawn visual VFX projectile that follows the player (handled in Game3DScene)
      const projectile: Projectile = {
        id: `garlic-${Date.now()}-${Math.random()}`,
        position: currentPlayer.position.clone().add(new THREE.Vector3(0, 0.02, 0)),
        velocity: new THREE.Vector3(0, 0, 0),
        damage: 0,
        lifetime: 0.5, // short pulse matching tick
        pierce: 0,
        kind: 'garlic',
        radius: radius,
        weaponType: 'GARLIC',
      };
      addProjectile(projectile);
      audio.play('garlic');
      return;
    }

    if (type === 'WAND') {
      // WAND: fire up to level (max 4) projectiles that home to the nearest enemies
      const count = Math.min(level, 4);
      const withDist = currentEnemies.map((e) => ({ e, d: currentPlayer.position.distanceTo(e.position) }));
      withDist.sort((a, b) => a.d - b.d);
      const range = currentPlayer.stats.range || 8;
      const targets = withDist.filter((x) => x.d <= range).slice(0, count).map((x) => x.e);
      if (targets.length === 0) return;
      targets.forEach((target) => {
        const direction = new THREE.Vector3().subVectors(target.position, currentPlayer.position).normalize();
        const projectile: Projectile = {
          id: `wand-${Date.now()}-${Math.random()}`,
          position: currentPlayer.position.clone().add(new THREE.Vector3(0, 0.6, 0)),
          velocity: direction.multiplyScalar(currentPlayer.stats.projectileSpeed),
          damage: currentPlayer.stats.damage * level,
          lifetime: 2.0,
          pierce: 0,
          kind: 'wand',
          weaponType: 'WAND',
        };
        addProjectile(projectile);
      });
      audio.play('wand');
      return;
    }

    if (type === 'SLASH') {
      // SLASH: Lv1 front, Lv2 add back, Lv3 add left, Lv4 add right (max Lv4)
      const baseRange = 4;
      const slashRange = baseRange * (1 + 0.1 * (level - 1)) * (currentPlayer.stats.area || 1);
      const halfAngle = (85 * Math.PI) / 180; // approx 170° cone
      const forwardYaw = currentPlayer.facingYaw ?? 0;
      const dirs: number[] = [forwardYaw];
      if (level >= 2) dirs.push(forwardYaw + Math.PI);
      if (level >= 3) dirs.push(forwardYaw + Math.PI / 2);
      if (level >= 4) dirs.push(forwardYaw - Math.PI / 2);

      dirs.forEach((dirYaw) => {
        const forward = new THREE.Vector3(Math.sin(dirYaw), 0, Math.cos(dirYaw));
        const cosThreshold = Math.cos(halfAngle);
        // Damage enemies in the cone for this direction
        currentEnemies.forEach((enemy) => {
          const toEnemy = new THREE.Vector3().subVectors(enemy.position, currentPlayer.position);
          const distance = Math.sqrt(toEnemy.x * toEnemy.x + toEnemy.z * toEnemy.z);
          if (distance <= slashRange) {
            const dir = toEnemy.clone().setY(0).normalize();
            const dot = dir.x * forward.x + dir.z * forward.z;
            if (dot >= cosThreshold) {
              const newHealth = enemy.health - Math.floor(currentPlayer.stats.damage * level);
              updateEnemy(enemy.id, { health: newHealth });
              addDamageFloat({
                id: `dmg-${Date.now()}-${Math.random()}`,
                position: enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
                damage: Math.floor(currentPlayer.stats.damage * level),
                isPlayerDamage: false,
                createdAt: Date.now(),
                duration: 0.9,
              });
            }
          }
        });
        // VFX for this direction (30° arc), rotate -90° to align visual
        const vfxArc = (30 * Math.PI) / 180;
        const projectile: Projectile = {
          id: `slash-${Date.now()}-${Math.random()}`,
          position: currentPlayer.position.clone().add(new THREE.Vector3(0, 0.2, 0)),
          velocity: new THREE.Vector3(0, 0, 0),
          damage: 0,
          lifetime: 0.2,
          pierce: 0,
          kind: 'slash',
          yaw: dirYaw - Math.PI / 2,
          radius: slashRange,
          arc: vfxArc,
        };
        addProjectile(projectile);
      });
      audio.play('slash');
      return;
    }

    // Default ranged behavior
    let nearestEnemy = currentEnemies[0];
    let minDistance = currentPlayer.position.distanceTo(currentEnemies[0].position);
    
    currentEnemies.forEach((enemy) => {
      const distance = currentPlayer.position.distanceTo(enemy.position);
      if (distance < minDistance) {
        minDistance = distance;
        nearestEnemy = enemy;
      }
    });

    if (minDistance > currentPlayer.stats.range) return;

    const direction = new THREE.Vector3()
      .subVectors(nearestEnemy.position, currentPlayer.position)
      .normalize();

    const projectile: Projectile = {
      id: `projectile-${Date.now()}-${Math.random()}`,
      position: currentPlayer.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
      velocity: direction.multiplyScalar(currentPlayer.stats.projectileSpeed),
      damage: currentPlayer.stats.damage * level,
      lifetime: 3,
      pierce: 0,
      kind: 'bullet',
    };

    addProjectile(projectile);
  };

  const checkCollisions = () => {
    const currentProjectiles = projectilesRef.current ?? [];
    const currentEnemies = enemiesRef.current ?? [];
    const currentPlayer = playerRef.current;

    currentProjectiles.forEach((projectile) => {
      const k = (projectile as any).kind;
      if (k !== 'bullet' && k !== 'wand') return; // collide for bullet-like projectiles
      currentEnemies.forEach((enemy) => {
        const distance = projectile.position.distanceTo(enemy.position);
        if (distance < 0.8) {
          // Hit enemy
          const newHealth = enemy.health - projectile.damage;
          updateEnemy(enemy.id, { health: newHealth });
          audio.play('hit');
          // Add damage float above enemy head
          addDamageFloat({
            id: `dmg-${Date.now()}-${Math.random()}`,
            position: enemy.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
            damage: Math.floor(projectile.damage),
            isPlayerDamage: false,
            createdAt: Date.now(),
            duration: 1.0,
          });
          
          // Remove projectile if no pierce
          if (projectile.pierce <= 0) {
            removeProjectile(projectile.id);
          }
        }
      });
    });


  };

  return null;
}

function getEnemyConfig(type: EnemyType, playerLevel = 1) {
  const base = {
    GHOST:   { maxHealth: 30,  speed: 3.0, damage: 10, exp: 1,   tier: 1 },
    SKELETON:{ maxHealth: 40,  speed: 2.8, damage: 12, exp: 1.2, tier: 2 },
    ZOMBIE:  { maxHealth: 55,  speed: 2.5, damage: 16, exp: 1.6, tier: 3 },
    VAMPIRE: { maxHealth: 80,  speed: 2.4, damage: 22, exp: 2.4, tier: 4 },
    PUMPKIN_BOSS:{ maxHealth: 300, speed: 3.2, damage: 40, exp: 25, tier: 5 },
  } as const;
  const b = base[type];
  const scale = 1 + (b.tier - 1) * 0.4 + playerLevel * 0.18;
  return {
    maxHealth: Math.floor(b.maxHealth * scale),
    speed: b.speed,
    damage: Math.floor(b.damage * (1 + (b.tier - 1) * 0.3 + playerLevel * 0.12)),
    exp: Math.ceil(b.exp * (1 + playerLevel * 0.1)),
  };
}

function getEnemyCoins(type: EnemyType, playerLevel = 1) {
  const baseCoins = { GHOST: 1, SKELETON: 2, ZOMBIE: 3, VAMPIRE: 5, PUMPKIN_BOSS: 50 } as const;
  const tierBonus = { GHOST: 0, SKELETON: 1, ZOMBIE: 2, VAMPIRE: 3, PUMPKIN_BOSS: 10 } as const;
  return Math.ceil((baseCoins[type] + tierBonus[type]) * (1 + playerLevel * 0.15));
}
