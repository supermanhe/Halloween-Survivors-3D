import { create } from 'zustand';
import * as THREE from 'three';
import type { GameStore, Player, Enemy, Projectile, Gem, WeaponType, LevelUpOption, GameState, DamageFloat } from '../types/game';
import { vibrateThrottled } from '../utils/mobileFeatures';

const createInitialPlayer = (): Player => ({
  position: new THREE.Vector3(0, 0.5, 0),
  facingYaw: 0,
  health: 100,
  maxHealth: 100,
  level: 1,
  exp: 0,
  expToNextLevel: 5,
  weapons: [{ type: 'WAND', level: 1, cooldown: 1.0, currentCooldown: 0 }],
  stats: {
    moveSpeed: 5,
    damage: 12,
    attackSpeed: 1,
    projectileSpeed: 10,
    range: 8,
    area: 1,
    duration: 1,
    amount: 1,
    cooldown: 1,
  },
});

const getWeaponMaxLevel = (weaponType: WeaponType): number => {
  switch (weaponType) {
    case 'WAND':
    case 'SLASH':
      return 4;
    default:
      return 8;
  }
};

export const useGameStore = create<GameStore>((set, get) => ({
  // Initial State
  gameState: 'MENU',
  player: createInitialPlayer(),
  enemies: [],
  projectiles: [],
  gems: [],
  damageFloats: [],
  kills: 0,
  time: 0,
  coins: 0,
  invincible: false,
  levelUpOptions: [],
  assetsStatus: 'idle',
  assetsProgress: 0,
  vibrationMinIntervalMs: 200,

  // Actions
  setGameState: (gameState: GameState) => set({ gameState }),
  setAssetsStatus: (status: 'idle' | 'loading' | 'loaded') => set({ assetsStatus: status }),
  setAssetsProgress: (p: number) => set({ assetsProgress: p }),
  setVibrationMinInterval: (ms: number) => set({ vibrationMinIntervalMs: Math.max(0, ms) }),

  updatePlayer: (updates) =>
    set((state) => ({
      player: { ...state.player, ...updates },
    })),

  addWeapon: (weaponType) =>
    set((state) => {
      const existingWeapon = state.player.weapons.find((w) => w.type === weaponType);
      const maxLv = getWeaponMaxLevel(weaponType);
      if (existingWeapon) {
        // Upgrade existing weapon
        return {
          player: {
            ...state.player,
            weapons: state.player.weapons.map((w) =>
              w.type === weaponType ? { ...w, level: Math.min(w.level + 1, maxLv) } : w
            ),
          },
        };
      }
      // Add new weapon (level starts at 1)
      return {
        player: {
          ...state.player,
          weapons: [
            ...state.player.weapons,
            { type: weaponType, level: 1, cooldown: 1.5, currentCooldown: 0 },
          ],
        },
      };
    }),

  upgradeWeapon: (weaponType) =>
    set((state) => ({
      player: {
        ...state.player,
        weapons: state.player.weapons.map((w) => {
          if (w.type !== weaponType) return w;
          const maxLv = getWeaponMaxLevel(w.type);
          return { ...w, level: Math.min(w.level + 1, maxLv) };
        }),
      },
    })),

  addEnemy: (enemy) =>
    set((state) => ({
      enemies: [...state.enemies, enemy],
    })),

  removeEnemy: (id) =>
    set((state) => ({
      enemies: state.enemies.filter((e) => e.id !== id),
      kills: state.kills + 1,
    })),

  addCoins: (amount) => set((state) => ({ coins: state.coins + amount })),

  updateEnemy: (id, updates) =>
    set((state) => ({
      enemies: state.enemies.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    })),

  addProjectile: (projectile) =>
    set((state) => ({
      projectiles: [...state.projectiles, projectile],
    })),

  removeProjectile: (id) =>
    set((state) => ({
      projectiles: state.projectiles.filter((p) => p.id !== id),
    })),

  addGem: (gem) =>
    set((state) => ({
      gems: [...state.gems, gem],
    })),

  removeGem: (id) =>
    set((state) => ({
      gems: state.gems.filter((g) => g.id !== id),
    })),

  addDamageFloat: (damageFloat) =>
    set((state) => ({
      damageFloats: [...state.damageFloats, damageFloat],
    })),

  removeDamageFloat: (id) =>
    set((state) => ({
      damageFloats: state.damageFloats.filter((d) => d.id !== id),
    })),

  collectGem: (gem) => {
    const state = get();
    set({ gems: state.gems.filter((g) => g.id !== gem.id) });
    // Haptic feedback on pickup with throttle on mobile
    vibrateThrottled(35, get().vibrationMinIntervalMs);
    get().addExp(gem.exp);
  },

  damagePlayer: (damage) =>
    set((state) => {
      const incoming = state.invincible ? 0 : damage;
      const newHealth = Math.max(0, state.player.health - incoming);
      return {
        player: { ...state.player, health: newHealth },
        gameState: newHealth <= 0 ? 'GAME_OVER' : state.gameState,
      };
    }),

  healPlayer: (amount) =>
    set((state) => ({
      player: {
        ...state.player,
        health: Math.min(state.player.maxHealth, state.player.health + amount),
      },
    })),

  addExp: (exp) => {
    const state = get();
    const newExp = state.player.exp + exp;
    
    if (newExp >= state.player.expToNextLevel) {
      get().levelUp();
    } else {
      set((state) => ({
        player: { ...state.player, exp: newExp },
      }));
    }
  },

  levelUp: () => {
    set((state) => {
      const newLevel = state.player.level + 1;
      const newExpToNextLevel = Math.floor(state.player.expToNextLevel * 1.2);
      
      // Generate level up options
      const options = generateLevelUpOptions(state.player);
      
      return {
        player: {
          ...state.player,
          level: newLevel,
          exp: 0,
          expToNextLevel: newExpToNextLevel,
          maxHealth: state.player.maxHealth + 10,
          health: state.player.maxHealth + 10,
        },
        levelUpOptions: options,
        gameState: 'LEVEL_UP',
      };
    });
  },

  selectLevelUpOption: (option) => {
    const state = get();
    
    if (option.type === 'WEAPON') {
      if (option.weaponType) {
        get().addWeapon(option.weaponType);
      }
    } else if (option.type === 'STAT_UPGRADE' && option.statType) {
      const statMultiplier = option.statType === 'moveSpeed' ? 1.1 : 1.2;
      set((state) => ({
        player: {
          ...state.player,
          stats: {
            ...state.player.stats,
            [option.statType!]: state.player.stats[option.statType!] * statMultiplier,
          },
        },
      }));
    }
    
    set({ gameState: 'PLAYING', levelUpOptions: [] });
  },

  reset: () =>
    set({
      gameState: 'MENU',
      player: createInitialPlayer(),
      enemies: [],
      projectiles: [],
      gems: [],
      damageFloats: [],
      kills: 0,
      time: 0,
      coins: 0,
      invincible: false,
      levelUpOptions: [],
    }),

  tick: (deltaTime) =>
    set((state) => ({
      time: state.time + deltaTime,
    })),
  setInvincible: (invincible) => set({ invincible }),
}));

// Helper function to generate level up options
function generateLevelUpOptions(player: Player): LevelUpOption[] {
  const availableWeapons: WeaponType[] = ['WAND', 'GARLIC', 'SLASH'];
  const options: LevelUpOption[] = [];

  const playerWeaponTypes = player.weapons.map((w) => w.type);
  // Include all unused weapons; SLASH is learnable
  const newWeapons = availableWeapons.filter((w) => !playerWeaponTypes.includes(w));

  // Prioritize upgrades for existing weapons (only those below max level)
  const upgradable = player.weapons.filter((w) => w.level < getWeaponMaxLevel(w.type));
  if (upgradable.length > 0 && Math.random() > 0.3) {
    const randomWeapon = upgradable[Math.floor(Math.random() * upgradable.length)].type;
    options.push({
      type: 'WEAPON',
      weaponType: randomWeapon,
      nameKey: 'levelUp.option.weaponUpgrade',
      descriptionKey:
        randomWeapon === 'WAND'
          ? 'levelUp.option.wandUpgradeDesc'
          : randomWeapon === 'SLASH'
          ? 'levelUp.option.slashUpgradeDesc'
          : 'levelUp.option.weaponUpgradeDesc',
      icon: getWeaponIcon(randomWeapon),
    });
  }

  // Add new weapon option if available
  if (newWeapons.length > 0 && Math.random() > 0.5) {
    const randomNewWeapon = newWeapons[Math.floor(Math.random() * newWeapons.length)];
    options.push({
      type: 'WEAPON',
      weaponType: randomNewWeapon,
      nameKey: 'levelUp.option.newWeapon',
      descriptionKey: 'levelUp.option.newWeaponDesc',
      icon: getWeaponIcon(randomNewWeapon),
    });
  }

  // Add stat upgrade options
  const statOptions: Array<keyof typeof player.stats> = ['damage', 'moveSpeed', 'attackSpeed', 'range', 'area'];
  const randomStats = statOptions.sort(() => Math.random() - 0.5).slice(0, 2);

  randomStats.forEach((stat) => {
    options.push({
      type: 'STAT_UPGRADE',
      statType: stat,
      nameKey: `stat.${stat}.name`,
      descriptionKey: `stat.${stat}.desc`,
      icon: getStatIcon(stat),
    });
  });

  // Return 3 random options
  return options.sort(() => Math.random() - 0.5).slice(0, 3);
}

function getWeaponName(type: WeaponType): string {
  const names = {
    SLASH: '剑气斩',
    WHIP: '吸血鬼杀手',
    WAND: '魔法杖',
    KNIFE: '飞刀',
    AXE: '战斧',
    GARLIC: '大蒜光环',
    CROSS: '圣十字',
  } as const;
  return (names as any)[type];
}

function getWeaponIcon(type: WeaponType): string {
  const icons = {
    SLASH: '🗡️',
    WHIP: '⚡',
    WAND: '✨',
    KNIFE: '🔪',
    AXE: '🪓',
    GARLIC: '🧄',
    CROSS: '✝️',
  } as const;
  return (icons as any)[type];
}

function getStatName(stat: string): string {
  const names: Record<string, string> = {
    damage: '力量',
    moveSpeed: '速度',
    attackSpeed: '攻速',
    range: '射程',
    area: '范围',
  };
  return names[stat] || stat;
}

function getStatDescription(stat: string): string {
  const descriptions: Record<string, string> = {
    damage: '提升20%伤害',
    moveSpeed: '提升10%移动速度',
    attackSpeed: '提升20%攻击速度',
    range: '提升20%攻击范围',
    area: '提升20%技能范围',
  };
  return descriptions[stat] || '提升属性';
}

function getStatIcon(stat: string): string {
  const icons: Record<string, string> = {
    damage: '💪',
    moveSpeed: '⚡',
    attackSpeed: '⏱️',
    range: '🎯',
    area: '💥',
  };
  return icons[stat] || '📊';
}
