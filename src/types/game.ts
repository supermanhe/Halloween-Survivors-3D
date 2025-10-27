import * as THREE from 'three';

// Game States
export type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'LEVEL_UP' | 'GAME_OVER';

// Player
export interface Player {
  position: THREE.Vector3;
  facingYaw?: number; // radians, forward direction
  health: number;
  maxHealth: number;
  level: number;
  exp: number;
  expToNextLevel: number;
  weapons: Weapon[];
  stats: PlayerStats;
}

export interface PlayerStats {
  moveSpeed: number;
  damage: number;
  attackSpeed: number;
  projectileSpeed: number;
  range: number;
  area: number;
  duration: number;
  amount: number;
  cooldown: number;
}

// Weapons
export type WeaponType = 'WAND' | 'GARLIC' | 'SLASH';

export interface Weapon {
  type: WeaponType;
  level: number;
  cooldown: number;
  currentCooldown: number;
}

export interface WeaponConfig {
  name: string;
  description: string;
  baseDamage: number;
  baseSpeed: number;
  baseRange: number;
  maxLevel: number;
}

// Enemies
export type EnemyType = 'GHOST' | 'SKELETON' | 'ZOMBIE' | 'VAMPIRE' | 'PUMPKIN_BOSS' | 'VAMPIRE_LORD';

export interface Enemy {
  id: string;
  type: EnemyType;
  position: THREE.Vector3;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  exp: number;
  mesh?: THREE.Mesh | THREE.Group;
}

export interface EnemyConfig {
  maxHealth: number;
  speed: number;
  damage: number;
  exp: number;
} // simplified

// Projectiles
export interface Projectile {
  id: string;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  lifetime: number;
  mesh?: THREE.Mesh;
  pierce: number;
  // Visual & behavior metadata
  kind: 'bullet' | 'slash' | 'wand' | 'garlic';
  weaponType?: WeaponType; // source weapon for VFX decisions
  yaw?: number; // for orienting slash VFX
  radius?: number; // for slash arc radius
  arc?: number; // radians, for slash arc length
}

// Gems (Experience)
export interface Gem {
  id: string;
  position: THREE.Vector3;
  exp: number;
  mesh?: THREE.Mesh;
}

// Damage Floating Text
export interface DamageFloat {
  id: string;
  position: THREE.Vector3; // world position of target
  damage: number;
  isPlayerDamage: boolean; // true: red damage to player, false: white damage dealt to enemy
  createdAt: number; // timestamp
  duration: number; // total duration in seconds
}

// Level Up
export interface LevelUpOption {
  type: 'WEAPON' | 'STAT_UPGRADE';
  weaponType?: WeaponType;
  statType?: keyof PlayerStats;
  nameKey: string; // i18n key
  nameParams?: Record<string, any>;
  descriptionKey: string; // i18n key with interpolation support
  descriptionParams?: Record<string, any>;
  icon: string;
}

// Game Store
export interface GameStore {
  // State
  gameState: GameState;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  gems: Gem[];
  damageFloats: DamageFloat[];
  
  // Assets preload
  assetsStatus: 'idle' | 'loading' | 'loaded';
  assetsProgress: number;
  
  // Stats
  kills: number;
  time: number;
  coins: number;
  
  // Mobile vibration
  vibrationMinIntervalMs: number;
  
  // Debug
  invincible: boolean;
  
  // Level up
  levelUpOptions: LevelUpOption[];
  
  // Actions
  setGameState: (state: GameState) => void;
  updatePlayer: (updates: Partial<Player>) => void;
  addWeapon: (weaponType: WeaponType) => void;
  upgradeWeapon: (weaponType: WeaponType) => void;
  addEnemy: (enemy: Enemy) => void;
  removeEnemy: (id: string) => void;
  updateEnemy: (id: string, updates: Partial<Enemy>) => void;
  addProjectile: (projectile: Projectile) => void;
  removeProjectile: (id: string) => void;
  addGem: (gem: Gem) => void;
  removeGem: (id: string) => void;
  addDamageFloat: (damageFloat: DamageFloat) => void;
  removeDamageFloat: (id: string) => void;
  collectGem: (gem: Gem) => void;
  addCoins: (amount: number) => void;
  damagePlayer: (damage: number) => void;
  healPlayer: (amount: number) => void;
  addExp: (exp: number) => void;
  levelUp: () => void;
  selectLevelUpOption: (option: LevelUpOption) => void;
  reset: () => void;
  tick: (deltaTime: number) => void;
  setInvincible: (invincible: boolean) => void;
  setAssetsStatus: (status: 'idle' | 'loading' | 'loaded') => void;
  setAssetsProgress: (progress: number) => void;
  setVibrationMinInterval: (ms: number) => void;
}
