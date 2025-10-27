import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { useGameStore } from '../store/gameStore';

const enemyModelMap: Record<string, THREE.Group> = {};
const enemyClipMap: Record<string, THREE.AnimationClip[]> = {};
const propsModelMap: Record<string, THREE.Group> = {};
// Wand sprite atlas cache
let wandTexture: THREE.Texture | null = null;
let wandFrames: Array<{ x: number; y: number; w: number; h: number; name?: string }> = [];
let wandAtlasSize = { w: 0, h: 0 };
let wandLoaded = false;
let wandLoadPromise: Promise<void> | null = null;

// Gem sprite texture cache
let gemTexture: THREE.Texture | null = null;
let gemTextureLoaded = false;
let gemTexturePromise: Promise<void> | null = null;
function loadGemTexture() {
  if (gemTextureLoaded) return Promise.resolve();
  if (gemTexturePromise) return gemTexturePromise;
  gemTexturePromise = new Promise<void>((resolve, reject) => {
    const tl = new THREE.TextureLoader();
    tl.load(
      '/assets/effects/crystal.png',
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.ClampToEdgeWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        gemTexture = t;
        gemTextureLoaded = true;
        resolve();
      },
      undefined,
      (e) => { console.warn('[GEM] texture load failed', e); gemTextureLoaded = false; resolve(); }
    );
  });
  return gemTexturePromise;
}

// Garlic sprite atlas cache (ground-aligned circle)
let garlicTexture: THREE.Texture | null = null;
let garlicFrames: Array<{ x: number; y: number; w: number; h: number; name?: string }> = [];
let garlicAtlasSize = { w: 0, h: 0 };
let garlicLoaded = false;
let garlicLoadPromise: Promise<void> | null = null;

async function loadGarlicAtlas() {
  if (garlicLoaded) return;
  if (garlicLoadPromise) return garlicLoadPromise;
  garlicLoadPromise = (async () => {
    try {
      const res = await fetch('/assets/effects/garlic/garlic.json');
      const data = await res.json();
      const framesObj = data.frames || {};
      garlicFrames = Object.keys(framesObj)
        .sort()
        .map((k) => ({ ...framesObj[k].frame, name: k }));
      garlicAtlasSize = { w: data.meta?.size?.w || 1, h: data.meta?.size?.h || 1 };
      const tex = await new Promise<THREE.Texture>((resolve, reject) => {
        const tl = new THREE.TextureLoader();
        tl.load(
          '/assets/effects/garlic/garlic.png',
          (t) => resolve(t),
          undefined,
          (e) => reject(e)
        );
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      garlicTexture = tex;
      garlicLoaded = true;
    } catch (e) {
      console.error('[GARLIC] Failed to load atlas:', e);
      garlicLoaded = false;
    }
  })();
  return garlicLoadPromise;
}

const enemyForwardOffset: Record<string, number> = {
  GHOST: 0,
  SKELETON: 0,
  ZOMBIE: 0,
  VAMPIRE: 0,
  PUMPKIN_BOSS: 0,
}; 

// Preload caches
let heroTemplateScene: THREE.Group | null = null;
let heroTemplateClips: THREE.AnimationClip[] = [];
let preloadedEnemyColorMap: THREE.Texture | null = null;
let preloadStarted = false;
let preloadDone = false;

export async function preloadGameAssets(onProgress?: (progress: number) => void) {
  if (preloadDone) { onProgress?.(1); return; }
  if (preloadStarted) {
    return new Promise<void>((resolve) => {
      const check = () => { if (preloadDone) resolve(); else setTimeout(check, 100); };
      check();
    });
  }
  preloadStarted = true;
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => { if (total > 0) onProgress?.(loaded / total); };
  let resolveFn: (() => void) | null = null;
  const donePromise = new Promise<void>((resolve) => { resolveFn = resolve; });
  manager.onLoad = () => { preloadDone = true; onProgress?.(1); resolveFn?.(); };

  // Texture
  const texLoader = new THREE.TextureLoader(manager);
  try {
    texLoader.load('/model/colormap.png', (tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      preloadedEnemyColorMap = tex;
    });
  } catch {}

  // GLTF loader
  const gltfLoader = new GLTFLoader(manager);
  // Hero
  gltfLoader.setResourcePath('/model/hero/');
  gltfLoader.load('/model/hero/elf.gltf', (gltf) => {
    heroTemplateScene = gltf.scene as THREE.Group;
    heroTemplateClips = gltf.animations || [];
  });
  // Enemies
  const entries: Array<[string, string, number]> = [
    ['GHOST', '/model/enermy/lv1-character-ghost.glb', 0.8],
    ['SKELETON', '/model/enermy/lv2-character-skeleton.glb', 0.9],
    ['ZOMBIE', '/model/enermy/lv3-character-zombie.glb', 1.0],
    ['VAMPIRE', '/model/enermy/lv4-character-vampire.glb', 1.0],
    ['PUMPKIN_BOSS', '/model/enermy/lv5-character-BOSS.gltf', 1.6],
  ];
  entries.forEach(([key, path, scale]) => {
    const isGLTF = path.toLowerCase().endsWith('.gltf');
    if (isGLTF) {
      const dir = path.substring(0, path.lastIndexOf('/') + 1);
      gltfLoader.setResourcePath(dir);
    } else {
      gltfLoader.setResourcePath('');
    }
    gltfLoader.load(path, (gltf) => {
      const scene = gltf.scene as THREE.Group;
      const tex = preloadedEnemyColorMap;
      scene.traverse((o: any) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (tex) {
            const mat = o.material;
            if (Array.isArray(mat)) mat.forEach((m: any) => { m.map = tex; m.needsUpdate = true; });
            else { mat.map = tex; mat.needsUpdate = true; }
          }
        }
      });
      scene.scale.setScalar(key === 'PUMPKIN_BOSS' ? scale * 3 : scale * 2);
      enemyClipMap[key] = gltf.animations || [];
      enemyModelMap[key] = scene;
    });
  });

  return donePromise;
}

async function loadWandAtlas() {
  if (wandLoaded) return;
  if (wandLoadPromise) return wandLoadPromise;
  wandLoadPromise = (async () => {
    try {
      const res = await fetch('/assets/effects/wand/star.json');
      const data = await res.json();
      const framesObj = data.frames || {};
      wandFrames = Object.keys(framesObj)
        .sort() // star_01 -> star_09 order
        .map((k) => ({ ...framesObj[k].frame, name: k }));
      wandAtlasSize = { w: data.meta?.size?.w || 1, h: data.meta?.size?.h || 1 };
      const tex = await new Promise<THREE.Texture>((resolve, reject) => {
        const tl = new THREE.TextureLoader();
        tl.load(
          '/assets/effects/wand/star.png',
          (t) => resolve(t),
          undefined,
          (e) => reject(e)
        );
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      wandTexture = tex;
      wandLoaded = true;
    } catch (e) {
      console.error('[WAND] Failed to load atlas:', e);
      wandLoaded = false;
    }
  })();
  return wandLoadPromise;
}

// -------- Sprite/Plane pools for VFX --------
const wandSpritePool: THREE.Sprite[] = [];
const garlicPlanePool: THREE.Mesh[] = [];
const garlicSharedGeom = new THREE.PlaneGeometry(1, 1);

function getWandSprite(scene: THREE.Scene): THREE.Sprite {
  // Try reuse
  const s = wandSpritePool.find((x) => !x.visible);
  if (s) {
    if (!s.parent) scene.add(s);
    s.visible = true;
    // Ensure userData.map points to the material's texture for frame updates
    const mat = s.material as THREE.SpriteMaterial;
    if (mat && mat.map) {
      (s as any).userData.map = mat.map;
      // Reset to first frame to avoid leftover frame from previous use
      const first = wandFrames[0];
      if (first && wandAtlasSize.w && wandAtlasSize.h) {
        const repX = first.w / wandAtlasSize.w;
        const repY = first.h / wandAtlasSize.h;
        mat.map.repeat.set(repX, repY);
        mat.map.offset.set(first.x / wandAtlasSize.w, 1 - (first.y + first.h) / wandAtlasSize.h);
      }
    }
    return s;
  }
  // Create new
  const first = wandFrames[0];
  const map = (wandTexture as THREE.Texture).clone();
  if (first && wandAtlasSize.w && wandAtlasSize.h) {
    const repX = first.w / wandAtlasSize.w;
    const repY = first.h / wandAtlasSize.h;
    map.repeat.set(repX, repY);
    map.offset.set(first.x / wandAtlasSize.w, 1 - (first.y + first.h) / wandAtlasSize.h);
  }
  const mat = new THREE.SpriteMaterial({
    map,
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(mat);
  (sprite as any).userData.map = map; // for animation offset/repeat updates
  sprite.visible = true;
  scene.add(sprite);
  wandSpritePool.push(sprite);
  return sprite;
}

function releaseWandSprite(sprite: THREE.Sprite, scene: THREE.Scene) {
  sprite.visible = false;
  scene.remove(sprite);
}

function getGarlicPlane(scene: THREE.Scene): THREE.Mesh {
  const m = garlicPlanePool.find((x) => !x.visible) as THREE.Mesh | undefined;
  if (m) {
    if (!m.parent) scene.add(m);
    m.visible = true;
    // Ensure userData.map points to the material's texture for frame updates
    const mat = m.material as THREE.MeshBasicMaterial;
    if (mat && mat.map) {
      (m as any).userData.map = mat.map;
      // Reset to first frame to avoid leftover frame from previous use
      const first = garlicFrames[0];
      if (first && garlicAtlasSize.w && garlicAtlasSize.h) {
        const repX = first.w / garlicAtlasSize.w;
        const repY = first.h / garlicAtlasSize.h;
        mat.map.repeat.set(repX, repY);
        mat.map.offset.set(first.x / garlicAtlasSize.w, 1 - (first.y + first.h) / garlicAtlasSize.h);
      }
    }
    return m;
  }
  const first = garlicFrames[0];
  const map = (garlicTexture as THREE.Texture).clone();
  if (first && garlicAtlasSize.w && garlicAtlasSize.h) {
    const repX = first.w / garlicAtlasSize.w;
    const repY = first.h / garlicAtlasSize.h;
    map.repeat.set(repX, repY);
    map.offset.set(first.x / garlicAtlasSize.w, 1 - (first.y + first.h) / garlicAtlasSize.h);
  }
  const mat = new THREE.MeshBasicMaterial({
    map,
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const plane = new THREE.Mesh(garlicSharedGeom, mat);
  (plane as any).userData.map = map; // for animation offset/repeat updates
  plane.rotation.x = -Math.PI / 2;
  plane.visible = true;
  scene.add(plane);
  garlicPlanePool.push(plane);
  return plane;
}

function releaseGarlicPlane(plane: THREE.Mesh, scene: THREE.Scene) {
  plane.visible = false;
  scene.remove(plane);
}

export function Game3DScene() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const playerMeshRef = useRef<THREE.Group | null>(null);
  const groundRef = useRef<THREE.Group | null>(null);
  const enemyMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const projectileMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const gemMeshesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const enemyColorMapRef = useRef<THREE.Texture | null>(null);
  const enemyMixersRef = useRef<Map<string, THREE.AnimationMixer>>(new Map());
  const enemyActionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const clockRef = useRef<THREE.Clock>(new THREE.Clock());
  // Hero animation mixer and actions
  const heroMixerRef = useRef<THREE.AnimationMixer | null>(null);
  const heroActionsRef = useRef<{ run?: THREE.AnimationAction; shoot?: THREE.AnimationAction; idle?: THREE.AnimationAction }>({});
  
  const gameState = useGameStore((state) => state.gameState);
  const player = useGameStore((state) => state.player);
  const enemies = useGameStore((state) => state.enemies);
  const projectiles = useGameStore((state) => state.projectiles);
  const gems = useGameStore((state) => state.gems);

  const playerRef = useRef(player);
  const gameStateRef = useRef(gameState);
  const enemiesRef = useRef(enemies);
  const projectilesRef = useRef(projectiles);
  const gemsRef = useRef(gems);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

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
    if (!canvasRef.current) return;

    // Preload sprite atlases
    loadWandAtlas();
    loadGarlicAtlas();
    loadGemTexture();

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0520); // Dark purple night sky
    scene.fog = new THREE.Fog(0x0a0520, 50, 220);
    sceneRef.current = scene;

    // Camera setup
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      300
    );
    camera.position.set(0, 15, 15);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;
    (window as any).__gameCamera = camera;

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({
      canvas: canvasRef.current,
      antialias: true,
      alpha: false,
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    // Dynamic pixel ratio (start high, auto-downscale under load)
    const initialDPR = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(initialDPR);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    // Lighting - Halloween theme
    const ambientLight = new THREE.AmbientLight(0xff8800, 0.65); // Orange ambient
    scene.add(ambientLight);

    const moonLight = new THREE.DirectionalLight(0x8888ff, 1.6); // Blue moonlight
    moonLight.position.set(10, 20, 10);
    moonLight.castShadow = true;
    moonLight.shadow.camera.left = -30;
    moonLight.shadow.camera.right = 30;
    moonLight.shadow.camera.top = 30;
    moonLight.shadow.camera.bottom = -30;
    // Lower shadow resolution to reduce GPU cost
    moonLight.shadow.mapSize.width = 1024;
    moonLight.shadow.mapSize.height = 1024;
    scene.add(moonLight);

    // Orange point lights for spooky effect
    const orangeLight1 = new THREE.PointLight(0xff6600, 1, 20);
    orangeLight1.position.set(-10, 2, -10);
    scene.add(orangeLight1);

    const orangeLight2 = new THREE.PointLight(0xff4400, 1, 20);
    orangeLight2.position.set(10, 2, 10);
    scene.add(orangeLight2);

    // Ground - Halloween themed
    // Ground - optimized checkerboard via InstancedMesh (reduces 1600 draw calls to 2)
    const groundGroup = new THREE.Group();
    const groundSize = 160;
    const tileSize = 4;

    const cols = Math.floor(groundSize / tileSize);
    const rows = Math.floor(groundSize / tileSize);
    const half = groundSize / 2;

    const geom = new THREE.PlaneGeometry(tileSize, tileSize);
    const matA = new THREE.MeshStandardMaterial({ color: 0x1a0f2e, roughness: 0.55 });
    const matB = new THREE.MeshStandardMaterial({ color: 0x2d1b4e, roughness: 0.55 });

    const countA = Math.ceil((cols * rows) / 2);
    const countB = Math.floor((cols * rows) / 2);
    const instA = new THREE.InstancedMesh(geom, matA, countA);
    const instB = new THREE.InstancedMesh(geom, matB, countB);
    instA.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instB.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instA.receiveShadow = true;
    instB.receiveShadow = true;

    let ia = 0, ib = 0;
    const m = new THREE.Matrix4();
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = -half + i * tileSize + tileSize / 2;
        const z = -half + j * tileSize + tileSize / 2;
        m.identity();
        m.makeRotationX(-Math.PI / 2);
        m.setPosition(x, 0, z);
        const isCheckerboard = (i + j) % 2 === 0;
        if (isCheckerboard) instA.setMatrixAt(ia++, m);
        else instB.setMatrixAt(ib++, m);
      }
    }
    instA.instanceMatrix.needsUpdate = true;
    instB.instanceMatrix.needsUpdate = true;

    groundGroup.add(instA);
    groundGroup.add(instB);
    scene.add(groundGroup);
    groundRef.current = groundGroup;

    // Load official props and populate decorations
    loadPropsTemplates().then(() => {
      createSpookyDecorations(scene, groundSize);
    });

    // Player mesh - GLTF hero
    {
      const loader = new GLTFLoader();
      loader.setResourcePath('/model/hero/');
      loader.load('/model/hero/elf.gltf', (gltf) => {
        const hero = gltf.scene as THREE.Group;
        // enable shadows
        hero.traverse((o: any) => {
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        // scale to desired height ~2 units
        const box = new THREE.Box3().setFromObject(hero);
        const size = new THREE.Vector3();
        box.getSize(size);
        const desiredHeight = 2;
        const height = size.y || 1;
        const factor = desiredHeight / height;
        hero.scale.setScalar(factor);
        // place at player position
        const pos = playerRef.current?.position.clone() || new THREE.Vector3(0, 0.5, 0);
        hero.position.copy(pos);
        scene.add(hero);
        playerMeshRef.current = hero;
        // Setup hero animations
        const clips = gltf.animations || [];
        const mixer = new THREE.AnimationMixer(hero);
        heroMixerRef.current = mixer;
        const runClip = clips.find((c) => /\bRUN\b/i.test(c.name) || /run/i.test(c.name) || /walk/i.test(c.name));
        const shootClip = clips.find((c) => /Shoot_OneHanded/i.test(c.name) || /shoot/i.test(c.name));
        const idleClip = clips.find((c) => /idle/i.test(c.name));
        if (runClip) {
          const act = mixer.clipAction(runClip);
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.play();
          act.setEffectiveWeight(0);
          heroActionsRef.current.run = act;
        }
        if (shootClip) {
          const act = mixer.clipAction(shootClip);
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.play();
          act.setEffectiveWeight(0);
          heroActionsRef.current.shoot = act;
        }
        if (idleClip) {
          const act = mixer.clipAction(idleClip);
          act.setLoop(THREE.LoopRepeat, Infinity);
          act.play();
          act.setEffectiveWeight(1);
          heroActionsRef.current.idle = act;
        }
      }, undefined, (err) => {
        console.error('[Hero] GLTF load failed:', err);
        const fallback = createPlayerMesh();
        scene.add(fallback);
        playerMeshRef.current = fallback;
      });
    }

    // Animation loop
    let animationFrameId: number;
    let perfFrameCount = 0;
    let perfAccum = 0;
    let lastPerfAdjust = performance.now();
    const animate = () => {
      const frameStart = performance.now();
      animationFrameId = requestAnimationFrame(animate);
      
      const currentState = gameStateRef.current;
      const currentPlayer = playerRef.current;

      if (currentState === 'PLAYING' || currentState === 'LEVEL_UP') {
        // Update player position
        if (playerMeshRef.current && currentPlayer) {
          // Position update and facing (8-direction)
          const mesh = playerMeshRef.current;
          const prev = mesh.userData.prevPos ? mesh.userData.prevPos.clone() : mesh.position.clone();
          mesh.position.lerp(currentPlayer.position, 0.2);
          const moveVec = new THREE.Vector3().subVectors(mesh.position, prev);
          const isMoving = moveVec.lengthSq() > 1e-4;
          mesh.userData.prevPos = mesh.position.clone();
          if (isMoving) {
            const ang = Math.atan2(moveVec.x, moveVec.z);
            const step = Math.PI / 4; // 8 directions
            const snapped = Math.round(ang / step) * step;
            mesh.rotation.x = 0;
            mesh.rotation.z = 0;
            mesh.rotation.y = snapped; // adjust if needed with forward offset
          }
          // Hero animations: RUN + Shoot_OneHanded when moving, Idle when not
          if (heroMixerRef.current) {
            if (isMoving) {
              heroActionsRef.current.run?.setEffectiveWeight(1);
              heroActionsRef.current.shoot?.setEffectiveWeight(0.6);
              heroActionsRef.current.idle?.setEffectiveWeight(0);
            } else {
              // Stationary: play Shoot-OneHanded
              heroActionsRef.current.run?.setEffectiveWeight(0);
              heroActionsRef.current.shoot?.setEffectiveWeight(1);
              heroActionsRef.current.idle?.setEffectiveWeight(0);
            }
          }
        }

        // Update camera to follow player with smooth damping
        if (cameraRef.current && currentPlayer) {
          const targetPosition = new THREE.Vector3(
            currentPlayer.position.x,
            15,
            currentPlayer.position.z + 15
          );
          cameraRef.current.position.lerp(targetPosition, 0.1);
          cameraRef.current.lookAt(currentPlayer.position.x, 0, currentPlayer.position.z);
        }

        // Update enemy mesh positions every frame to avoid visual stutter
        const enemyMap = enemyMeshesRef.current;
        const currentEnemies = enemiesRef.current || [];
        for (const enemy of currentEnemies) {
          const mesh = enemyMap.get(enemy.id);
          if (mesh) {
            const prevPos = mesh.position.clone();
            const dir = new THREE.Vector3().subVectors(enemy.position, prevPos);
            if (dir.lengthSq() > 1e-6) {
              const target = new THREE.Vector3(enemy.position.x + dir.x, mesh.position.y, enemy.position.z + dir.z);
              (mesh as any).lookAt(target);
              (mesh as any).rotation.x = 0;
              (mesh as any).rotation.z = 0;
              const off = enemyForwardOffset[enemy.type] ?? Math.PI;
              (mesh as any).rotateY(off);
            }
            mesh.position.copy(enemy.position);

            // Switch animations between walk/idle based on movement
            const mixer = enemyMixersRef.current.get(enemy.id);
            const clips = enemyClipMap[enemy.type];
            if (enemy.type !== 'PUMPKIN_BOSS' && mixer && clips && clips.length > 0) {
              const isMoving = dir.lengthSq() > 1e-4;
              let desiredClip: THREE.AnimationClip | undefined;
              if (isMoving && enemy.type === 'GHOST') {
                // GHOST moving: use 'holding-both-shoot' animation
                desiredClip = clips.find((c) => /holding-both-shoot/i.test(c.name));
              }
              desiredClip = desiredClip
                || (isMoving && clips.find((c) => /(walk|run|move)/i.test(c.name)))
                || clips.find((c) => /idle/i.test(c.name))
                || clips[0];
              const currentAction = enemyActionsRef.current.get(enemy.id);
              if (!currentAction || currentAction.getClip() !== desiredClip) {
                currentAction?.fadeOut(0.2);
                const next = mixer.clipAction(desiredClip);
                next.reset().fadeIn(0.2).play();
                enemyActionsRef.current.set(enemy.id, next);
              }
            }
          }
        }

        // Handle dying enemies fade-out and cleanup
        {
          const enemyMap = enemyMeshesRef.current;
          const existingIds = new Set((enemiesRef.current || []).map((e) => e.id));
          for (const [id, mesh] of enemyMap as any) {
            if (!existingIds.has(id)) {
              if (!mesh.userData.dying) {
                // Start dying if not already (safety in case effect timing)
                mesh.userData.dying = true;
                mesh.userData.deathStart = Date.now();
                mesh.userData.deathDuration = 900;
                const fadeMats: any[] = [];
                mesh.traverse((o: any) => {
                  if (o.isMesh) {
                    const mats = Array.isArray(o.material) ? o.material : [o.material];
                    const cloned: any[] = [];
                    mats.forEach((m: any) => {
                      const cm = m.clone();
                      cm.transparent = true;
                      cm.opacity = 1;
                      cloned.push(cm);
                      fadeMats.push(cm);
                    });
                    o.material = Array.isArray(o.material) ? cloned : cloned[0];
                  }
                });
                mesh.userData.fadeMats = fadeMats;
                const mixer = enemyMixersRef.current.get(id);
                const type = mesh.userData.enemyType as string | undefined;
                const clips = type ? enemyClipMap[type] : undefined;
                if (mixer && clips && clips.length > 0) {
                  const dieClip = clips.find((c) => /(die|death)/i.test(c.name));
                  if (dieClip) {
                    const prev = enemyActionsRef.current.get(id);
                    prev?.fadeOut(0.15);
                    const dieAction = mixer.clipAction(dieClip);
                    dieAction.reset();
                    dieAction.setLoop(THREE.LoopOnce, 0);
                    dieAction.clampWhenFinished = true;
                    dieAction.play();
                    enemyActionsRef.current.set(id, dieAction);
                  }
                }
              }
              // Progress fade
              const start = mesh.userData.deathStart || Date.now();
              const dur = mesh.userData.deathDuration || 900;
              const t = Math.min(1, (Date.now() - start) / dur);
              const alpha = 1 - t;
              const mats = (mesh.userData.fadeMats as any[]) || [];
              mats.forEach((m: any) => { m.opacity = alpha; });
              if (t >= 1) {
                // Final cleanup
                scene.remove(mesh);
                enemyMap.delete(id);
                const mixer = enemyMixersRef.current.get(id);
                if (mixer) {
                  mixer.uncacheRoot(mesh as THREE.Object3D);
                  enemyMixersRef.current.delete(id);
                }
                enemyActionsRef.current.delete(id);
              }
            }
          }
        }

        // Update projectiles
        const projMap = projectileMeshesRef.current;
        const currentProjectiles = projectilesRef.current || [];
        for (const p of currentProjectiles) {
          const mesh = projMap.get(p.id);
          if (!mesh) continue;

          if (mesh.userData.kind === 'slash') {
            // Anchor to hero mesh (visual) to avoid smoothing drift
            const hero = playerMeshRef.current;
            if (hero) {
              const yaw0 = hero.rotation.y; // use rendered yaw (snapped)
              const forward = new THREE.Vector3(Math.sin(yaw0), 0, Math.cos(yaw0));
              const right = new THREE.Vector3(Math.cos(yaw0), 0, -Math.sin(yaw0));
              const handForward = 0.9; // a bit in front of chest
              const handRight = 0.25;  // slight right offset for right hand
              const handY = 0.9; // fixed hand height as requested
              const pos = hero.position
                .clone()
                .add(forward.multiplyScalar(handForward))
                .add(right.multiplyScalar(handRight));
              mesh.position.set(pos.x, handY, pos.z);
              (mesh as any).rotation.y = (p as any).yaw ?? (yaw0 - Math.PI / 2); // use projectile yaw if provided
            } else {
              // Fallback to projectile data
              mesh.position.copy(p.position);
              (mesh as any).rotation.y = (p as any).yaw || 0;
            }
            // Fade over lifetime
            const tTotal = mesh.userData.tTotal || (p as any).lifetime || 0.2;
            const frac = Math.max(0, Math.min(1, 1 - ((p as any).lifetime || 0) / tTotal));
            const mat = mesh.userData.mat as THREE.MeshBasicMaterial | undefined;
            if (mat) mat.opacity = 0.6 * (1 - frac);
            const s = 1 + 0.05 * frac;
            (mesh as any).scale.set(s, s, s);
          } else if (mesh.userData.kind === 'garlic') {
            // Anchor garlic aura to hero each frame
            const hero = playerMeshRef.current;
            const y = 0.02;
            if (hero) {
              mesh.position.set(hero.position.x, y, hero.position.z);
            } else {
              mesh.position.set(p.position.x, y, p.position.z);
            }
            // Keep scale synced with radius if provided
            const r = (p as any).radius || 2.2;
            (mesh as any).scale.set(r * 2, r * 2, 1);
          } else {
            // Bullets and others
            mesh.position.copy(p.position);
          }
        }

        // Animate wand sprites frames and update positions
        {
          const projMap = projectileMeshesRef.current;
          const currentProjectiles = projectilesRef.current || [];
          const now = performance.now();
          for (const p of currentProjectiles) {
            const m = projMap.get(p.id) as any;
            if (!m) continue;
            if (m.userData?.kind === 'wand' || m.userData?.kind === 'garlic') {
              // Update position for wand/garlic
              const ud = m.userData;
              if (ud.kind === 'wand') {
                m.position.copy(p.position);
              } else if (ud.kind === 'garlic') {
                const hero = playerMeshRef.current;
                const y = 0.02;
                if (hero) m.position.set(hero.position.x, y, hero.position.z);
                else m.position.set(p.position.x, y, p.position.z);
              }
              const fps = ud.fps || 24;
              const frameTime = 1000 / fps;
              const dt = now - (ud.lastTs || now);
              ud.lastTs = now;
              ud.acc = (ud.acc || 0) + dt;
              // Advance a bounded number of frames to avoid long catch-up loops on slow frames
              const maxSteps = 2;
              const steps = Math.min(maxSteps, Math.floor(ud.acc / frameTime));
              ud.acc -= steps * frameTime;
              for (let si = 0; si < steps; si++) {
                ud.frameIndex = ((ud.frameIndex || 0) + 1) % (ud.frames?.length || 1);
                const fr = ud.frames[ud.frameIndex] || ud.frames[0];
                if (ud.map && fr) {
                  const repX = fr.w / ud.atlasW;
                  const repY = fr.h / ud.atlasH;
                  ud.map.repeat.set(repX, repY);
                  ud.map.offset.set(fr.x / ud.atlasW, 1 - (fr.y + fr.h) / ud.atlasH);
                  // no per-frame needsUpdate; offset/repeat don't require re-upload
                }
              }
            }
          }
        }

        // Update gems with bobbing and gentle pulse
        const gemMap = gemMeshesRef.current;
        const currentGems = gemsRef.current || [];
        const cam = cameraRef.current;
        for (const g of currentGems) {
          const mesh = gemMap.get(g.id) as any;
          if (!mesh) continue;
          const ud = mesh.userData || {};
          if (!ud.startTime) ud.startTime = performance.now();
          if (ud.baseY == null) ud.baseY = g.position.y;
          const t = performance.now();
          const amp = ud.bobAmp ?? 0.07;
          const spd = ud.bobSpeed ?? 2.0;
          const offsetY = Math.sin(((t - ud.startTime) / 1000) * spd) * amp;
          // Keep X/Z synced to game state, Y uses bobbing around baseY
          mesh.position.set(g.position.x, (ud.baseY ?? g.position.y) + offsetY, g.position.z);
          // Face camera if plane mesh
          if (cam && (mesh as any).isMesh) {
            mesh.quaternion.copy(cam.quaternion);
          }
          if (ud.baseScale) {
            const pulse = 1 + Math.sin(((t - ud.startTime) / 1000) * 2.2) * 0.05;
            const s = ud.baseScale * pulse;
            mesh.scale.set(s, s, 1);
          }
        }

        // Animate lights
        const time = Date.now() * 0.001;
        orangeLight1.intensity = 0.9 + Math.sin(time * 2) * 0.5;
        orangeLight2.intensity = 0.9 + Math.cos(time * 2.5) * 0.5;
      }

      const delta = clockRef.current.getDelta();
      if (currentState === 'PLAYING' || currentState === 'LEVEL_UP') {
        enemyMixersRef.current.forEach((mixer) => mixer.update(delta));
        if (heroMixerRef.current) heroMixerRef.current.update(delta);
      }

      renderer.render(scene, camera);

      // Dynamic resolution adjustment every ~0.5s
      const frameCost = performance.now() - frameStart;
      perfAccum += frameCost;
      perfFrameCount++;
      const nowPerf = performance.now();
      if (nowPerf - lastPerfAdjust > 500 && rendererRef.current) {
        const avg = perfAccum / Math.max(1, perfFrameCount);
        perfAccum = 0; perfFrameCount = 0; lastPerfAdjust = nowPerf;
        const r = rendererRef.current;
        const currentDPR = r.getPixelRatio();
        // If heavy, drop DPR a bit (min 1.0). Only upscale back to initialDPR slowly when very light.
        if (avg > 20 && currentDPR > 1.0) {
          const next = Math.max(1.0, currentDPR - 0.25);
          r.setPixelRatio(next);
        } else if (avg < 12 && currentDPR < initialDPR) {
          const next = Math.min(initialDPR, currentDPR + 0.25);
          r.setPixelRatio(next);
        }
      }
    };
    animate();

    // Handle resize
    const handleResize = () => {
      if (!cameraRef.current || !rendererRef.current) return;
      cameraRef.current.aspect = window.innerWidth / window.innerHeight;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      renderer.dispose();
    };
  }, []);

  // Load enemy colormap texture
  useEffect(() => {
    const texLoader = new THREE.TextureLoader();
    texLoader.load('/model/colormap.png', (tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      enemyColorMapRef.current = tex;
      // apply to already-loaded enemy templates
      Object.keys(enemyModelMap).forEach((key) => {
        const tpl = enemyModelMap[key];
        tpl.traverse((o: any) => {
          if (o.isMesh) {
            const mat = o.material;
            if (Array.isArray(mat)) mat.forEach((m: any) => { m.map = tex; m.needsUpdate = true; });
            else { mat.map = tex; mat.needsUpdate = true; }
          }
        });
      });
    });
  }, []);

  // Preload enemy GLTF models once
  useEffect(() => {
    const loader = new GLTFLoader();
    loader.setResourcePath('/model/enermy/');
    const entries: Array<[string, string, number]> = [
      ['GHOST', '/model/enermy/lv1-character-ghost.glb', 0.8],
      ['SKELETON', '/model/enermy/lv2-character-skeleton.glb', 0.9],
      ['ZOMBIE', '/model/enermy/lv3-character-zombie.glb', 1.0],
      ['VAMPIRE', '/model/enermy/lv4-character-vampire.glb', 1.0],
      ['PUMPKIN_BOSS', '/model/enermy/lv5-character-BOSS.gltf', 1.6],
    ];
    entries.forEach(([key, path, scale]) => {
      const isGLTF = path.toLowerCase().endsWith('.gltf');
      if (isGLTF) {
        const dir = path.substring(0, path.lastIndexOf('/') + 1);
        loader.setResourcePath(dir);
      } else {
        loader.setResourcePath('');
      }
      loader.load(path, (gltf) => {
        const scene = gltf.scene as THREE.Group;
        const tex = enemyColorMapRef.current;
        scene.traverse((o: any) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            if (tex) {
              const mat = o.material;
              if (Array.isArray(mat)) mat.forEach((m: any) => { m.map = tex; m.needsUpdate = true; });
              else { mat.map = tex; mat.needsUpdate = true; }
            }
          }
        });
        scene.scale.setScalar(key === 'PUMPKIN_BOSS' ? scale * 3 : scale * 2);
        enemyClipMap[key] = gltf.animations || [];
        enemyModelMap[key] = scene;
        console.log(`[Model] Loaded ${key} from ${path}, clips:`, gltf.animations?.map(c=>c.name));

        // Upgrade existing enemies of this type from placeholder to GLTF
        const meshMap = enemyMeshesRef.current;
        const currentEnemies = enemiesRef.current || [];
        const sceneObj = sceneRef.current;
        currentEnemies.filter((e) => e.type === key).forEach((e) => {
          const old = meshMap.get(e.id);
          if (!old) return;
          if (!old.userData.fromGLTF) {
            if (sceneObj) sceneObj.remove(old);
            const newMesh = SkeletonUtils.clone(scene);
            newMesh.position.copy(e.position);
            newMesh.userData.isEnemy = true;
            newMesh.userData.enemyId = e.id;
            newMesh.userData.enemyType = e.type;
            newMesh.userData.fromGLTF = true;
            sceneObj?.add(newMesh);
            meshMap.set(e.id, newMesh);
            const clips2 = enemyClipMap[e.type];
            if (clips2 && clips2.length > 0) {
              const mixer = new THREE.AnimationMixer(newMesh);
              enemyMixersRef.current.set(e.id, mixer);
              const jump = clips2.find((c) => /Jump_Land/i.test(c.name));
              const run = clips2.find((c) => /Run_Arms/i.test(c.name))
                || clips2.find((c) => /(run|move|walk)/i.test(c.name))
                || clips2[0];
              if (e.type === 'PUMPKIN_BOSS' && jump) {
                const jumpAction = mixer.clipAction(jump);
                jumpAction.setLoop(THREE.LoopOnce, 0);
                jumpAction.clampWhenFinished = true;
                jumpAction.play();
                enemyActionsRef.current.set(e.id, jumpAction);
                mixer.addEventListener('finished', (ev: any) => {
                  if (ev.action === jumpAction) {
                    const runAction = mixer.clipAction(run);
                    runAction.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play();
                    enemyActionsRef.current.set(e.id, runAction);
                  }
                });
              } else {
                const runAction = mixer.clipAction(run);
                runAction.setLoop(THREE.LoopRepeat, Infinity);
                runAction.play();
                enemyActionsRef.current.set(e.id, runAction);
              }
            }
          }
        });
      });
    });
  }, []);

  // Update enemy meshes
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;
    if (!scene) return;
    const meshMap = enemyMeshesRef.current;

    // Mark meshes for enemies that no longer exist as dying (play die once, then fade)
    Array.from(meshMap.keys()).forEach((id) => {
      if (!enemies.find((enemy) => enemy.id === id)) {
        const mesh = meshMap.get(id);
        if (mesh && !mesh.userData.dying) {
          mesh.userData.dying = true;
          mesh.userData.deathStart = Date.now();
          mesh.userData.deathDuration = 900; // ms
          // Prepare materials for fade
          const fadeMats: any[] = [];
          mesh.traverse((o: any) => {
            if (o.isMesh) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              const cloned: any[] = [];
              mats.forEach((m: any) => {
                const cm = m.clone();
                cm.transparent = true;
                cm.opacity = 1;
                cloned.push(cm);
                fadeMats.push(cm);
              });
              o.material = Array.isArray(o.material) ? cloned : cloned[0];
            }
          });
          mesh.userData.fadeMats = fadeMats;
          // Play die animation if available
          const mixer = enemyMixersRef.current.get(id);
          const type = mesh.userData.enemyType as string | undefined;
          const clips = type ? enemyClipMap[type] : undefined;
          if (mixer && clips && clips.length > 0) {
            const dieClip = clips.find((c) => /(die|death)/i.test(c.name));
            if (dieClip) {
              const prev = enemyActionsRef.current.get(id);
              prev?.fadeOut(0.15);
              const dieAction = mixer.clipAction(dieClip);
              dieAction.reset();
              dieAction.setLoop(THREE.LoopOnce, 0);
              dieAction.clampWhenFinished = true;
              dieAction.play();
              enemyActionsRef.current.set(id, dieAction);
            }
          }
        }
      }
    });

    // Add or update enemy meshes
    enemies.forEach((enemy) => {
      let mesh = meshMap.get(enemy.id);
      if (!mesh) {
        mesh = createEnemyMesh(enemy.type);
        mesh.position.copy(enemy.position);
        mesh.userData.isEnemy = true;
        mesh.userData.enemyId = enemy.id;
        mesh.userData.enemyType = enemy.type;
        mesh.userData.fromGLTF = !!enemyModelMap[enemy.type];
        scene.add(mesh);
        meshMap.set(enemy.id, mesh);
        // Start animation if available
        const clips = enemyClipMap[enemy.type];
        if (clips && clips.length > 0) {
          const mixer = new THREE.AnimationMixer(mesh);
          enemyMixersRef.current.set(enemy.id, mixer);
          const jump = clips.find((c) => /Jump_Land/i.test(c.name));
          const run = clips.find((c) => /Run_Arms/i.test(c.name))
            || clips.find((c) => /(run|move|walk)/i.test(c.name))
            || clips[0];
          if (enemy.type === 'PUMPKIN_BOSS' && jump) {
            const jumpAction = mixer.clipAction(jump);
            jumpAction.setLoop(THREE.LoopOnce, 0);
            jumpAction.clampWhenFinished = true;
            jumpAction.play();
            enemyActionsRef.current.set(enemy.id, jumpAction);
            mixer.addEventListener('finished', (ev: any) => {
              if (ev.action === jumpAction) {
                const runAction = mixer.clipAction(run);
                runAction.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.2).play();
                enemyActionsRef.current.set(enemy.id, runAction);
              }
            });
          } else {
            const runAction = mixer.clipAction(run);
            runAction.setLoop(THREE.LoopRepeat, Infinity);
            runAction.play();
            enemyActionsRef.current.set(enemy.id, runAction);
          }
        }
      } else {
        // Upgrade to GLTF model if placeholder and template now available
        if (!mesh.userData.fromGLTF && enemyModelMap[enemy.type]) {
          scene.remove(mesh);
          const gltfTpl = enemyModelMap[enemy.type];
          const upgraded = SkeletonUtils.clone(gltfTpl);
          upgraded.position.copy(enemy.position);
          upgraded.userData.isEnemy = true;
          upgraded.userData.enemyId = enemy.id;
          upgraded.userData.enemyType = enemy.type;
          upgraded.userData.fromGLTF = true;
          scene.add(upgraded);
          meshMap.set(enemy.id, upgraded);
          const clips2 = enemyClipMap[enemy.type];
          if (clips2 && clips2.length > 0) {
            const mixer = new THREE.AnimationMixer(upgraded);
            enemyMixersRef.current.set(enemy.id, mixer);
            const preferred = clips2.find((c) => /(walk|run|move)/i.test(c.name))
              || clips2.find((c) => /idle/i.test(c.name))
              || clips2[0];
            const action = mixer.clipAction(preferred);
            action.play();
            enemyActionsRef.current.set(enemy.id, action);
          }
        }
      }
    });
  }, [enemies]);

  // Update projectile meshes
  useEffect(() => {
    if (!sceneRef.current) return;

    const scene = sceneRef.current;
    if (!scene) return;

    const meshMap = projectileMeshesRef.current;

    Array.from(meshMap.keys()).forEach((id) => {
      if (!projectiles.find((projectile) => projectile.id === id)) {
        const mesh = meshMap.get(id);
        if (mesh) {
          // Return projectile VFX to pools if applicable, else remove
          if ((mesh as any).userData?.kind === 'wand') {
            releaseWandSprite(mesh as THREE.Sprite, scene);
          } else if ((mesh as any).userData?.kind === 'garlic') {
            releaseGarlicPlane(mesh as THREE.Mesh, scene);
          } else {
            scene.remove(mesh);
          }
          meshMap.delete(id);
        }
      }
    });

    projectiles.forEach((projectile) => {
      let mesh = meshMap.get(projectile.id);
      if (!mesh) {
        if ((projectile as any).kind === 'slash') {
          // Create slash sector VFX
          const yaw = (projectile as any).yaw || 0;
          const radius = (projectile as any).radius || 4;
          const arc = (projectile as any).arc || Math.PI;
          const geo = new THREE.RingGeometry(0, radius, 32, 1, -arc / 2, arc);
          const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.6,
            side: THREE.DoubleSide,
            blending: THREE.NormalBlending,
            depthWrite: false,
          });
          const arcMesh = new THREE.Mesh(geo, mat);
          arcMesh.rotation.x = -Math.PI / 2; // lie on ground
          const group = new THREE.Group();
          group.add(arcMesh);
          // Place at hero hand on spawn if available
          const hero = playerMeshRef.current;
          if (hero) {
            const yaw0 = hero.rotation.y;
            const forward0 = new THREE.Vector3(Math.sin(yaw0), 0, Math.cos(yaw0));
            const right0 = new THREE.Vector3(Math.cos(yaw0), 0, -Math.sin(yaw0));
            const handForward = 0.9;
            const handRight = 0.25;
            const handY = 0.9;
            const pos0 = hero.position.clone().add(forward0.multiplyScalar(handForward)).add(right0.multiplyScalar(handRight));
            group.position.set(pos0.x, handY, pos0.z);
            group.rotation.y = yaw;
          } else {
            group.position.copy(projectile.position);
            group.position.y = 0.9;
            group.rotation.y = yaw;
          }
          group.userData.isProjectile = true;
          group.userData.kind = 'slash';
          group.userData.tTotal = (projectile as any).lifetime || 0.2;
          group.userData.mat = mat;
          scene.add(group);
          mesh = group;
          meshMap.set(projectile.id, group);
        } else if ((projectile as any).kind === 'wand') {
          // WAND projectile sprite VFX using pool
          if (wandTexture && wandFrames.length > 0) {
            const sprite = getWandSprite(scene);
            sprite.position.copy(projectile.position);
            sprite.scale.set(1.3, 1.3, 1.3);
            sprite.visible = true;
            // reset animation state
            const ud = sprite.userData;
            ud.isProjectile = true;
            ud.kind = 'wand';
            ud.fps = 24;
            ud.frameIndex = 0;
            ud.acc = 0;
            ud.lastTs = performance.now();
            ud.frames = wandFrames;
            ud.atlasW = wandAtlasSize.w;
            ud.atlasH = wandAtlasSize.h;
            mesh = sprite;
            meshMap.set(projectile.id, sprite);
          } else {
            // Fallback small glow
            const geometry = new THREE.SphereGeometry(0.18, 6, 6);
            const material = new THREE.MeshBasicMaterial({ color: 0x88ccff });
            const glow = new THREE.Mesh(geometry, material);
            glow.position.copy(projectile.position);
            glow.userData.isProjectile = true;
            glow.userData.kind = 'wand';
            scene.add(glow);
            mesh = glow;
            meshMap.set(projectile.id, glow);
          }
        } else if ((projectile as any).kind === 'garlic') {
          // GARLIC ground-aligned circular VFX using pool
          if (garlicTexture && garlicFrames.length > 0) {
            const plane = getGarlicPlane(scene);
            const y = 0.02;
            plane.position.set(projectile.position.x, y, projectile.position.z);
            const r = (projectile as any).radius || 2.2;
            plane.scale.set(r * 2, r * 2, 1);
            plane.visible = true;
            plane.userData.isProjectile = true;
            plane.userData.kind = 'garlic';
            plane.userData.fps = 20;
            plane.userData.frameIndex = 0;
            plane.userData.acc = 0;
            plane.userData.lastTs = performance.now();
            plane.userData.frames = garlicFrames;
            plane.userData.atlasW = garlicAtlasSize.w;
            plane.userData.atlasH = garlicAtlasSize.h;
            mesh = plane;
            meshMap.set(projectile.id, plane);
          } else {
            // Fallback simple ring
            const r = (projectile as any).radius || 2.2;
            const geo = new THREE.RingGeometry(r * 0.8, r, 64);
            const mat = new THREE.MeshBasicMaterial({
              color: 0x88ff88,
              transparent: true,
              opacity: 0.5,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            const ring = new THREE.Mesh(geo, mat);
            ring.rotation.x = -Math.PI / 2;
            const y = 0.02;
            ring.position.set(projectile.position.x, y, projectile.position.z);
            ring.userData.isProjectile = true;
            ring.userData.kind = 'garlic';
            scene.add(ring);
            mesh = ring;
            meshMap.set(projectile.id, ring);
          }
        } else {
          // Bullet
          const geometry = new THREE.SphereGeometry(0.2, 8, 8);
          const material = new THREE.MeshBasicMaterial({ color: 0xffff00 });
          const bullet = new THREE.Mesh(geometry, material);
          bullet.position.copy(projectile.position);
          bullet.userData.isProjectile = true;
          bullet.userData.kind = 'bullet';
          scene.add(bullet);
          mesh = bullet;
          meshMap.set(projectile.id, bullet);
        }
      } else {
        mesh.position.copy(projectile.position);
      }
    });
  }, [projectiles]);

  // Update gem meshes
  useEffect(() => {
    if (!sceneRef.current) return;

    const scene = sceneRef.current;
    if (!scene) return;

    const meshMap = gemMeshesRef.current;

    Array.from(meshMap.keys()).forEach((id) => {
      if (!gems.find((gem) => gem.id === id)) {
        const mesh = meshMap.get(id);
        if (mesh) {
          scene.remove(mesh);
          meshMap.delete(id);
        }
      }
    });

    gems.forEach((gem) => {
      let mesh = meshMap.get(gem.id);
      if (!mesh) {
        // Determine tier by exp with 5 levels (lower thresholds so colors show up earlier):
        // blue <2, green <3, yellow <5, red <8, purple >=8
        const expVal = gem.exp ?? 1;
        const tier: 'blue' | 'green' | 'yellow' | 'red' | 'purple' =
          expVal < 2 ? 'blue' : expVal < 3 ? 'green' : expVal < 5 ? 'yellow' : expVal < 8 ? 'red' : 'purple';
        const tierColor = tier === 'blue' ? 0x66ccff
          : tier === 'green' ? 0x66ff66
          : tier === 'yellow' ? 0xffe066
          : tier === 'red' ? 0xff6666
          : 0xb266ff; // purple
        // Base scale x2
        const baseScale = tier === 'blue' ? 0.6 : tier === 'green' ? 0.7 : tier === 'yellow' ? 0.8 : tier === 'red' ? 0.9 : 1.0;
        const scaled = baseScale * 2;
        const bobAmp = Math.max(0.05, 0.04 * scaled); // visible bobbing relative to size
        const bobSpeed = 2.0; // rad/s

        if (gemTexture) {
          // Use plane + alphaMap so color fully controls tint (crystal.png provides shape alpha)
          const mat = new THREE.MeshBasicMaterial({
            color: tierColor,
            alphaMap: gemTexture,
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending,
            side: THREE.DoubleSide,
          });
          (mat as any).toneMapped = false; // vivid tint
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
          plane.position.copy(gem.position);
          plane.userData.isGem = true;
          plane.userData.tier = tier;
          plane.userData.baseY = gem.position.y;
          plane.userData.startTime = performance.now();
          plane.userData.bobAmp = bobAmp;
          plane.userData.bobSpeed = bobSpeed;
          plane.userData.baseScale = scaled;
          plane.scale.set(scaled, scaled, 1);
          scene.add(plane);
          mesh = plane;
          meshMap.set(gem.id, mesh);
        } else {
          // Fallback simple octahedron
          const geometry = new THREE.OctahedronGeometry(0.3, 0);
          const material = new THREE.MeshStandardMaterial({
            color: tierColor,
            emissive: tierColor,
            emissiveIntensity: 0.6,
          });
          const m = new THREE.Mesh(geometry, material);
          m.position.copy(gem.position);
          m.userData.isGem = true;
          m.userData.baseY = gem.position.y;
          m.userData.startTime = performance.now();
          m.userData.bobAmp = bobAmp;
          m.userData.bobSpeed = bobSpeed;
          m.userData.baseScale = scaled;
          m.scale.setScalar(scaled);
          scene.add(m);
          mesh = m;
          meshMap.set(gem.id, mesh);
        }
      } else {
        // Update bobbing animation and position
        const ud = (mesh as any).userData || {};
        const t = performance.now();
        const amp = ud.bobAmp ?? 0.07;
        const spd = ud.bobSpeed ?? 2.0;
        const baseY = ud.baseY ?? gem.position.y;
        const offsetY = Math.sin(((t - (ud.startTime || t)) / 1000) * spd) * amp;
        const pos = gem.position.clone();
        pos.y = baseY + offsetY;
        mesh.position.copy(pos);
        if (ud.baseScale) {
          const pulse = 1 + Math.sin(((t - (ud.startTime || t)) / 1000) * 2.2) * 0.05;
          const s = ud.baseScale * pulse;
          (mesh as any).scale.set(s, s, 1);
        }
      }
    });
  }, [gems]);

  return <canvas ref={canvasRef} className="fixed inset-0 w-full h-full" />;
}

// Helper function to create player mesh
function createPlayerMesh(): THREE.Group {
  const group = new THREE.Group();

  // Body
  const bodyGeometry = new THREE.BoxGeometry(0.6, 1, 0.4);
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
  const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
  body.position.y = 0.5;
  body.castShadow = true;
  group.add(body);

  // Head
  const headGeometry = new THREE.SphereGeometry(0.3, 8, 8);
  const headMaterial = new THREE.MeshStandardMaterial({ color: 0xffdbac });
  const head = new THREE.Mesh(headGeometry, headMaterial);
  head.position.y = 1.3;
  head.castShadow = true;
  group.add(head);

  // Hat
  const hatBrimGeometry = new THREE.CylinderGeometry(0.45, 0.45, 0.1, 8);
  const hatMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
  const hatBrim = new THREE.Mesh(hatBrimGeometry, hatMaterial);
  hatBrim.position.y = 1.6;
  group.add(hatBrim);

  const hatTopGeometry = new THREE.CylinderGeometry(0.25, 0.3, 0.5, 8);
  const hatTop = new THREE.Mesh(hatTopGeometry, hatMaterial);
  hatTop.position.y = 1.95;
  hatTop.castShadow = true;
  group.add(hatTop);

  // Cross emblem
  const crossMaterial = new THREE.MeshStandardMaterial({
    color: 0xffaa00,
    emissive: 0xffaa00,
    emissiveIntensity: 0.3,
  });
  const crossVertical = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.3, 0.05),
    crossMaterial
  );
  crossVertical.position.set(0, 0.7, 0.21);
  group.add(crossVertical);

  const crossHorizontal = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.05, 0.05),
    crossMaterial
  );
  crossHorizontal.position.set(0, 0.75, 0.21);
  group.add(crossHorizontal);

  return group;
}

// Helper function to create enemy meshes
function createEnemyMesh(type: string): THREE.Group | THREE.Mesh {
  // Prefer GLTF models if available
  const base = enemyModelMap[type];
  if (base) {
    return SkeletonUtils.clone(base);
  }

  const group = new THREE.Group();

  if (type === 'GHOST') {
    // Ghost - floating sheet
    const geometry = new THREE.ConeGeometry(0.5, 1.2, 6);
    const material = new THREE.MeshStandardMaterial({
      color: 0xccccff,
      transparent: true,
      opacity: 0.7,
      emissive: 0x6666ff,
      emissiveIntensity: 0.3,
    });
    const cone = new THREE.Mesh(geometry, material);
    cone.position.y = 0.6;
    cone.castShadow = true;
    group.add(cone);

    // Eyes
    const eyeGeometry = new THREE.SphereGeometry(0.1, 6, 6);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    leftEye.position.set(-0.15, 0.8, 0.3);
    group.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    rightEye.position.set(0.15, 0.8, 0.3);
    group.add(rightEye);
  } else if (type === 'VAMPIRE') {
    // Vampire - humanoid with cape
    const bodyGeometry = new THREE.BoxGeometry(0.5, 0.8, 0.3);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x8b0000 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.4;
    body.castShadow = true;
    group.add(body);

    // Head
    const headGeometry = new THREE.SphereGeometry(0.25, 8, 8);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xcccccc });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1;
    head.castShadow = true;
    group.add(head);

    // Cape
    const capeGeometry = new THREE.ConeGeometry(0.6, 1, 6);
    const capeMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
    const cape = new THREE.Mesh(capeGeometry, capeMaterial);
    cape.position.set(0, 0.4, -0.2);
    cape.rotation.x = Math.PI / 6;
    group.add(cape);
  } else {
    // Default enemy
    const geometry = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const material = new THREE.MeshStandardMaterial({ color: 0xff6600 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.3;
    mesh.castShadow = true;
    group.add(mesh);
  }

  group.scale.setScalar(2);
  return group;
}

// Helper function to create spooky decorations
async function loadPropsTemplates() {
  const loader = new GLTFLoader();
  loader.setResourcePath('/model/props/');
  const entries: Array<[string, string, number]> = [
    ['PUMPKIN', '/model/props/pumpkin-carved.glb', 1.2],
    ['PINE', '/model/props/gravestone-bevel.glb', 1.2],
    ['ROCKS', '/model/props/rocks.glb', 1.0],
    ['COFFIN', '/model/props/coffin.glb', 1.1],
    ['CROSS', '/model/props/cross.glb', 1.2],
    ['PINE', '/model/props/pine.glb', 2.2],
  ];
  const loadOne = (key: string, path: string, scale: number) =>
    new Promise<void>((resolve) => {
      loader.load(
        path,
        (gltf) => {
          const scene = gltf.scene as THREE.Group;
          scene.traverse((o: any) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          const effScale = scale * (key !== 'PINE' ? 2 : 1);
          if (effScale !== 1) scene.scale.setScalar(effScale);
          propsModelMap[key] = scene;
          resolve();
        },
        undefined,
        () => resolve()
      );
    });
  await Promise.all(entries.map(([k, p, s]) => loadOne(k, p, s)));
}

function createSpookyDecorations(scene: THREE.Scene, groundSize: number) {
  const clone = (key: string, fallback?: () => THREE.Object3D) => {
    const base = propsModelMap[key];
    if (base) return SkeletonUtils.clone(base);
    return fallback ? fallback() : new THREE.Group();
  };

  const half = groundSize / 2;
  const margin = 1;
  const perSide = Math.max(40, Math.floor(groundSize / 3));

  // Replace border gravestones with official model
  for (let i = 0; i < perSide; i++) {
    const x = -half + margin + ((i + Math.random()) / perSide) * (groundSize - 2 * margin);
    const z = half - margin;
    const stone = clone('PINE', () => {
      const geom = new THREE.BoxGeometry(0.6, 1.2, 0.2);
      const mat = new THREE.MeshStandardMaterial({ color: 0x444444 });
      const m = new THREE.Mesh(geom, mat); m.castShadow = true; return m;
    });
    stone.position.set(x, 0, z);
    (stone as any).rotation.y = Math.random() * Math.PI * 2;
    scene.add(stone);
  }
  for (let i = 0; i < perSide; i++) {
    const x = -half + margin + ((i + Math.random()) / perSide) * (groundSize - 2 * margin);
    const z = -half + margin;
    const stone = clone('PINE');
    stone.position.set(x, 0, z);
    (stone as any).rotation.y = Math.random() * Math.PI * 2;
    scene.add(stone);
  }
  for (let i = 0; i < perSide; i++) {
    const z = -half + margin + ((i + Math.random()) / perSide) * (groundSize - 2 * margin);
    const x = -half + margin;
    const stone = clone('PINE');
    stone.position.set(x, 0, z);
    (stone as any).rotation.y = Math.random() * Math.PI * 2;
    scene.add(stone);
  }
  for (let i = 0; i < perSide; i++) {
    const z = -half + margin + ((i + Math.random()) / perSide) * (groundSize - 2 * margin);
    const x = half - margin;
    const stone = clone('PINE');
    stone.position.set(x, 0, z);
    (stone as any).rotation.y = Math.random() * Math.PI * 2;
    scene.add(stone);
  }

  // Pumpkins ring (replace placeholder)
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const radius = 18 + Math.random() * 6;
    const m = clone('PUMPKIN');
    m.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    (m as any).rotation.y = Math.random() * Math.PI * 2;
    scene.add(m);
  }

  // Scatter additional props inside the field
  const scatter = (
    key: string,
    count: number,
    radiusMin: number,
    radiusMax: number
  ) => {
    for (let i = 0; i < count; i++) {
      const rx = -half + Math.random() * groundSize;
      const rz = -half + Math.random() * groundSize;
      // Keep a margin from extreme edges
      if (Math.abs(rx) > half - 2 || Math.abs(rz) > half - 2) continue;
      const m = clone(key);
      m.position.set(rx, 0, rz);
      (m as any).rotation.y = Math.random() * Math.PI * 2;
      scene.add(m);
    }
  };

  scatter('ROCKS', 30, 0, half - 4);
  scatter('COFFIN', 6, 0, half - 6);
  scatter('CROSS', 12, 0, half - 6);
  scatter('PINE', 14, 0, half - 8);
}
