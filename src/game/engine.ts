import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudioEngine } from './audio';
import { buildOvergrownCity } from './cityBuilder';
import { createCreaturesManager } from './creatures';
import { createPhoneMap } from './phoneMap';
import { createPlayerHands } from './playerHands';
import {
  DEFAULT_GAME_SETTINGS,
  PLAYER_EYE_CROUCHING,
  PLAYER_EYE_STANDING,
  applyDamageToCreature,
  checkVictoryOrDefeat,
  clampGameSettings,
  clampWaypointToViewport,
  createInitialPlayer,
  findNearbyPickup,
  findPrimaryObjectivePos,
  getChapterForState,
  isZteBladeA73UserAgent,
  parseGameSave,
  serializeGameSave,
  stepCreatures,
  stepPlayer,
} from './rules';
import { createSkyAndWater } from './skyAndWater';
import { RADIO_OPENING_LINES, STORY_EVENT_LINES, STORY_NOTES, type BilingualLine } from './story';
import { createTextureSet } from './textures';
import type {
  CreatureEntity,
  DistractionEvent,
  GameOutcome,
  GamePhase,
  GameSettings,
  InputState,
  PersistedProgress,
  PickupEntity,
  PlayerState,
  StoryNote,
  SubtitleLine,
  WaypointMarker,
  WeaponMode,
  WorldSnapshot,
} from './types';
import {
  buildWorldColliders,
  createInitialCreatures,
  createInitialPickups,
  groundHeightAt,
} from './worldData';

const STORAGE_KEY = 'die_stille_progress_v1';
const AUTOSAVE_KEY = 'die_stille_autosave_v1';
const AUTOSAVE_INTERVAL_SECONDS = 10;

// Pre-allocated scratch vectors (zero GC in render loop)
const _vecForward = new THREE.Vector3();
const _vecToTarget = new THREE.Vector3();
const _vecObjective = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface AndroidNativeBridge {
  isZteBladeA73?: () => boolean;
  saveAutoSave?: (json: string) => boolean;
  loadAutoSave?: () => string;
  clearAutoSave?: () => void;
}

function getAndroidBridge(): AndroidNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const b = (window as unknown as { AndroidNative?: AndroidNativeBridge }).AndroidNative;
  return b ?? null;
}

function detectBladeA73(): boolean {
  try {
    if (getAndroidBridge()?.isZteBladeA73?.()) return true;
  } catch {
    // ignore bridge error
  }
  return typeof navigator !== 'undefined' && isZteBladeA73UserAgent(navigator.userAgent);
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function loadProgress(): PersistedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestTimeSeconds: null, bestNotes: 0, muted: false, settings: DEFAULT_GAME_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    return {
      bestTimeSeconds: typeof parsed.bestTimeSeconds === 'number' ? parsed.bestTimeSeconds : null,
      bestNotes: typeof parsed.bestNotes === 'number' ? parsed.bestNotes : 0,
      muted: Boolean(parsed.muted),
      settings: clampGameSettings(parsed.settings),
    };
  } catch {
    return { bestTimeSeconds: null, bestNotes: 0, muted: false, settings: DEFAULT_GAME_SETTINGS };
  }
}

function saveProgress(p: PersistedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: WorldSnapshot) => void;
  private isSoftwareGl: boolean;
  private isLowPerfDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private viewmodelScene: THREE.Scene;
  private viewmodelCamera: THREE.PerspectiveCamera;
  private textures: ReturnType<typeof createTextureSet>;
  private skyAndWater: ReturnType<typeof createSkyAndWater>;
  private city: ReturnType<typeof buildOvergrownCity>;
  private phoneMap: ReturnType<typeof createPhoneMap>;
  private hands: ReturnType<typeof createPlayerHands>;
  private creaturesManager: ReturnType<typeof createCreaturesManager>;
  private audio: HorrorAudioEngine;

  // Game state
  private phase: GamePhase = 'title';
  private outcome: GameOutcome = 'none';
  private progress: PersistedProgress;
  private settings: GameSettings;
  private colliders = buildWorldColliders();
  private player: PlayerState = createInitialPlayer();
  private pickups: PickupEntity[] = createInitialPickups();
  private creatures: CreatureEntity[] = createInitialCreatures();
  private distractions: DistractionEvent[] = [];
  private activeSubtitle: SubtitleLine | null = null;
  private subtitleQueue: BilingualLine[] = [];
  private activeNote: StoryNote | null = null;

  private elapsedSeconds = 0;
  private kills = 0;
  private damageTaken = 0;
  private hitstop = 0;
  private trauma = 0;
  private hitMarker = 0;
  private recoilPulse = 0;
  private reloadTimer = 0;
  private readonly reloadDuration = 1.15;
  private phoneOpen = false;
  private evac10Spoken = false;
  private lastMapDrawTime = 0;
  private currentWaypoint: WaypointMarker = { x: 50, y: 40, dist: 15, inView: true, angleDeg: 0 };
  private flashlightTogglePulse = 0;
  private ripplePulse = 0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private eyeHeightCurrent = PLAYER_EYE_STANDING;
  private threatLevel = 0;
  private pointerLocked = false;
  private simTime = 0;
  private lastEmitTime = 0;
  private lastAutoSaveElapsed = 0;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private disposed = false;

  // Input buffers
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;
  private pending = {
    crouch: false,
    flashlight: false,
    attack: false,
    interact: false,
    throwBottle: false,
    reload: false,
    weapon: null as WeaponMode | null,
  };

  // Thrown bottle visual
  private bottleMesh: THREE.Mesh;
  private bottleActive = false;
  private bottlePos = new THREE.Vector3();
  private bottleVel = new THREE.Vector3();

  // Impact particle pool (zero GC!)
  private sparkCount = 24;
  private sparkPositions: Float32Array;
  private sparkVelocities: Float32Array;
  private sparkLifes: Float32Array;
  private sparkGeo: THREE.BufferGeometry;
  private sparkPoints: THREE.Points;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundVisibility: () => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundPointerLockChange: () => void;
  private boundResize: () => void;
  private boundContextLost: (e: Event) => void;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, onSnapshot: (snap: WorldSnapshot) => void, autostart = false) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.progress = loadProgress();
    this.settings = clampGameSettings(this.progress.settings);
    this.isSoftwareGl = detectSoftwareGl();
    const isBladeA73 = detectBladeA73();
    this.isLowPerfDevice =
      this.isSoftwareGl ||
      this.settings.graphicsQuality === 'low' ||
      (this.settings.graphicsQuality === 'auto' && isBladeA73);
    this.audio = new HorrorAudioEngine(this.progress.muted);
    this.audio.applySettings(this.settings);

    // Renderer configured for photorealistic ACES Filmic lighting & smooth ZTE Blade A73 / software-WebGL safety
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isLowPerfDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isLowPerfDevice ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isLowPerfDevice;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.dataset.testid = 'game-canvas';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    // Scene & Horizon-matched Atmospheric Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#69746f');
    this.scene.fog = new THREE.FogExp2('#69746f', 0.0155);

    // Studio IBL environment map via RoomEnvironment (gives metals, lenses, wet skin realistic sheen)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    // Camera (world pass)
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.08, 480);
    this.scene.add(this.camera);

    // Dedicated FPS Viewmodel pass (two-pass depth clear = ZERO clipping through floors/walls!)
    this.renderer.autoClear = false;
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelScene.environment = envTex;
    this.viewmodelCamera = new THREE.PerspectiveCamera(62, aspect, 0.01, 10);
    this.viewmodelScene.add(this.viewmodelCamera);

    // Soft moody overcast key + fill + subtle rim matching natural bare skin tones
    const vmKey = new THREE.DirectionalLight(0xffdfc2, 1.15);
    vmKey.position.set(1.2, 2.4, 1.4);
    this.viewmodelScene.add(vmKey);
    const vmHemi = new THREE.HemisphereLight(0x8a9996, 0x2e2820, 0.62);
    this.viewmodelScene.add(vmHemi);
    const vmRim = new THREE.DirectionalLight(0x7c97a0, 0.45);
    vmRim.position.set(-1.8, 0.9, -1.2);
    this.viewmodelScene.add(vmRim);

    // Build Textures, Sky, Water, Overgrown City, Animated Hands, Creatures
    this.textures = createTextureSet(this.renderer);
    this.skyAndWater = createSkyAndWater(this.scene);

    // Balanced warm/cool outdoor 3-point lighting rig (1 shadow-casting sun key)
    const sunKey = new THREE.DirectionalLight(0xffe0b2, 2.2);
    sunKey.position.copy(this.skyAndWater.sunDirection).multiplyScalar(70);
    sunKey.castShadow = !this.isLowPerfDevice;
    if (!this.isLowPerfDevice) {
      sunKey.shadow.mapSize.set(1024, 1024);
      sunKey.shadow.camera.near = 10;
      sunKey.shadow.camera.far = 150;
      sunKey.shadow.camera.left = -46;
      sunKey.shadow.camera.right = 46;
      sunKey.shadow.camera.top = 46;
      sunKey.shadow.camera.bottom = -46;
      sunKey.shadow.bias = -0.0005;
      sunKey.shadow.normalBias = 0.025;
    }
    this.scene.add(sunKey);

    const hemiFill = new THREE.HemisphereLight(0x8ba2a1, 0x3b402c, 0.95);
    this.scene.add(hemiFill);

    const rimBack = new THREE.DirectionalLight(0x7c959c, 0.55);
    rimBack.position.set(22, 18, 42);
    this.scene.add(rimBack);

    this.city = buildOvergrownCity(this.textures, this.pickups, this.isLowPerfDevice);
    this.scene.add(this.city.group);

    this.phoneMap = createPhoneMap();
    this.hands = createPlayerHands(
      this.camera,
      this.viewmodelScene,
      this.textures,
      this.phoneMap.texture,
      this.isLowPerfDevice
    );
    this.creaturesManager = createCreaturesManager(this.creatures, this.textures, this.isLowPerfDevice);
    this.scene.add(this.creaturesManager.group);

    // Thrown distraction bottle
    this.bottleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.3, 10),
      new THREE.MeshStandardMaterial({ color: 0x6ea378, roughness: 0.2, metalness: 0.1 })
    );
    this.bottleMesh.visible = false;
    this.scene.add(this.bottleMesh);

    // Pooled particle sparks (zero GC)
    this.sparkPositions = new Float32Array(this.sparkCount * 3);
    this.sparkVelocities = new Float32Array(this.sparkCount * 3);
    this.sparkLifes = new Float32Array(this.sparkCount);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    const sparkMat = new THREE.PointsMaterial({
      color: 0xffd280,
      size: 0.24,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.clearHeldInputs.bind(this);
    this.boundVisibility = () => {
      if (document.hidden) {
        this.clearHeldInputs();
        if (this.phase === 'playing') this.persistAutoSave();
      }
    };
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.emitSnapshot(true);
    };
    this.boundResize = this.handleResize.bind(this);
    this.boundContextLost = (e: Event) => e.preventDefault();

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundVisibility);
    document.addEventListener('mousemove', this.boundMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.boundMouseDown);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);

    this.resizeObserver = new ResizeObserver(this.boundResize);
    this.resizeObserver.observe(container);

    if (autostart) {
      this.startGame(false);
    } else {
      document.body.dataset.state = 'title';
      this.hands.root.visible = false;
      this.emitSnapshot(true);
    }

    this.tick();
  }

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = w / h;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearHeldInputs(): void {
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchSprint = false;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame(true);
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.activeNote && (code === 'Escape' || code === 'KeyE' || code === 'Enter' || code === 'Space')) {
      this.closeNote();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (this.phase !== 'playing') return;

    if (!this.keys.has(code)) {
      if (code === 'Tab' || code === 'KeyN' || code === 'KeyK') {
        this.togglePhone();
      }
      if (code === 'KeyC') this.pending.crouch = true;
      if (code === 'KeyF') this.pending.flashlight = true;
      if (code === 'KeyE') this.pending.interact = true;
      if (code === 'KeyG') this.pending.throwBottle = true;
      if (code === 'KeyR') this.triggerReload();
      if (code === 'Digit1') this.pending.weapon = 'knife';
      if (code === 'Digit2') this.pending.weapon = 'pistol';
      if (code === 'Digit3') this.pending.weapon = 'bandage';
      if (code === 'KeyQ') {
        this.pending.weapon = 'bandage';
        this.startHeal();
      }
      if (code === 'Space') this.pending.attack = true;
    }
    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.activeNote) return;
    if (!this.pointerLocked && e.buttons === 0) return;
    this.lookBy(e.movementX, e.movementY);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.activeNote) return;
    this.audio.unlock();
    if (e.button === 0) {
      this.pending.attack = true;
      if (!this.isSoftwareGl && !this.pointerLocked) {
        try {
          this.renderer.domElement.requestPointerLock?.();
        } catch {
          // Pointer lock optional
        }
      }
    }
  }

  public lookBy(dx: number, dy: number): void {
    if (this.phase !== 'playing' || this.activeNote) return;
    const sens = 0.0024 * this.settings.lookSensitivity;
    this.player.yaw -= dx * sens;
    this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sens, -1.05, 1.05);
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchSprint(active: boolean): void {
    this.touchSprint = active;
  }

  public togglePhone(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.phoneOpen = !this.phoneOpen;
    this.audio.playPhoneToggle(this.phoneOpen);
    if (this.phoneOpen) {
      this.phoneMap.update({
        player: this.player,
        pickups: this.pickups,
        creatures: this.creatures,
        objectivePos: findPrimaryObjectivePos(this.player, this.pickups),
        elapsedSeconds: this.elapsedSeconds,
      });
    }
    this.emitSnapshot(true);
  }

  public triggerReload(): void {
    if (
      this.player.weapon === 'pistol' &&
      this.reloadTimer <= 0 &&
      this.player.ammo < this.player.maxAmmo &&
      this.player.reserveAmmo > 0
    ) {
      this.reloadTimer = this.reloadDuration;
      this.audio.playFlashlightClick();
      this.emitSnapshot(true);
    }
  }

  public playUiClick(): void {
    this.audio.playUiClick();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = clampGameSettings({ ...this.settings, ...partial });
    this.progress.settings = this.settings;
    this.audio.applySettings(this.settings);
    saveProgress(this.progress);
    const isBladeA73 = detectBladeA73();
    const wantLow =
      this.isSoftwareGl ||
      this.settings.graphicsQuality === 'low' ||
      (this.settings.graphicsQuality === 'auto' && isBladeA73);
    if (wantLow !== this.isLowPerfDevice) {
      this.isLowPerfDevice = wantLow;
      this.renderer.setPixelRatio(wantLow ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = !wantLow;
    }
    this.emitSnapshot(true);
  }

  public triggerAction(
    action: 'attack' | 'interact' | 'crouch' | 'flashlight' | 'throw' | 'reload' | 'cycleWeapon' | 'heal' | 'phone'
  ): void {
    this.audio.unlock();
    if (this.phase !== 'playing') return;
    if (action === 'attack') this.pending.attack = true;
    if (action === 'interact') this.pending.interact = true;
    if (action === 'crouch') this.pending.crouch = true;
    if (action === 'flashlight') this.pending.flashlight = true;
    if (action === 'throw') this.pending.throwBottle = true;
    if (action === 'reload') this.triggerReload();
    if (action === 'phone') this.togglePhone();
    if (action === 'heal') {
      this.pending.weapon = 'bandage';
      this.startHeal();
    }
    if (action === 'cycleWeapon') {
      const order: WeaponMode[] = ['knife', 'pistol', 'bandage'];
      const idx = order.indexOf(this.player.weapon);
      this.pending.weapon = order[(idx + 1) % order.length];
    }
  }

  public selectWeapon(mode: WeaponMode): void {
    this.audio.playUiClick();
    this.pending.weapon = mode;
    if (mode === 'bandage' && this.player.bandages > 0 && this.player.hp < this.player.maxHp) {
      this.startHeal();
    }
  }

  private startHeal(): void {
    if (this.player.bandages > 0 && this.player.hp < this.player.maxHp && this.player.healTimer <= 0) {
      this.player.healTimer = 1.45;
      this.enqueueBilingual(STORY_EVENT_LINES.heal_start);
    }
  }

  public startGame(requestLock = true): void {
    if (requestLock) this.audio.unlock();
    this.clearHeldInputs();
    this.player = createInitialPlayer();
    this.pickups = createInitialPickups();
    this.creatures = createInitialCreatures();
    this.distractions = [];
    this.elapsedSeconds = 0;
    this.lastAutoSaveElapsed = 0;
    this.kills = 0;
    this.damageTaken = 0;
    this.hitstop = 0;
    this.trauma = 0;
    this.hitMarker = 0;
    this.recoilPulse = 0;
    this.reloadTimer = 0;
    this.phoneOpen = false;
    this.evac10Spoken = false;
    this.outcome = 'none';
    this.activeNote = null;
    this.bottleActive = false;
    this.bottleMesh.visible = false;
    this.eyeHeightCurrent = PLAYER_EYE_STANDING;
    this.clearAutoSave();

    // Rebuild creature meshes and city pickups linkage
    this.scene.remove(this.creaturesManager.group);
    this.creaturesManager.dispose();
    this.creaturesManager = createCreaturesManager(this.creatures, this.textures, this.isLowPerfDevice);
    this.scene.add(this.creaturesManager.group);

    this.scene.remove(this.city.group);
    this.city.dispose();
    this.city = buildOvergrownCity(this.textures, this.pickups, this.isLowPerfDevice);
    this.scene.add(this.city.group);

    this.hands.root.visible = true;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';

    this.subtitleQueue = [...RADIO_OPENING_LINES];
    this.activeSubtitle = null;
    this.popSubtitle();

    if (requestLock && !this.isSoftwareGl) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Optional pointer lock
      }
    }

    this.emitSnapshot(true);
  }

  public hasSavedGame(): boolean {
    try {
      const nativeRaw = getAndroidBridge()?.loadAutoSave?.();
      if (nativeRaw && parseGameSave(nativeRaw) !== null) return true;
      return parseGameSave(localStorage.getItem(AUTOSAVE_KEY)) !== null;
    } catch {
      return false;
    }
  }

  private persistAutoSave(): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    if (this.player.hp <= 0) return;
    try {
      const payload = serializeGameSave({
        player: this.player,
        pickups: this.pickups,
        creatures: this.creatures,
        elapsedSeconds: this.elapsedSeconds,
        kills: this.kills,
        damageTaken: this.damageTaken,
      });
      const json = JSON.stringify(payload);
      localStorage.setItem(AUTOSAVE_KEY, json);
      getAndroidBridge()?.saveAutoSave?.(json);
      this.lastAutoSaveElapsed = this.elapsedSeconds;
    } catch {
      // ignore storage quota errors
    }
  }

  private clearAutoSave(): void {
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
      getAndroidBridge()?.clearAutoSave?.();
    } catch {
      // ignore storage errors
    }
  }

  public continueSavedGame(requestLock = true): boolean {
    let raw: string | null = null;
    try {
      const nativeRaw = getAndroidBridge()?.loadAutoSave?.();
      raw = nativeRaw && nativeRaw.length > 0 ? nativeRaw : localStorage.getItem(AUTOSAVE_KEY);
    } catch {
      return false;
    }
    const saved = parseGameSave(raw);
    if (!saved) return false;

    if (requestLock) this.audio.unlock();
    this.clearHeldInputs();

    this.player = createInitialPlayer();
    Object.assign(this.player, saved.player, {
      notesFound: [...saved.player.notesFound],
      vx: 0,
      vz: 0,
      vy: 0,
      attackPhase: 'idle' as const,
      attackTimer: 0,
      healTimer: 0,
      damageFlash: 0,
      hurtCooldown: 0,
    });

    this.pickups = createInitialPickups();
    const collectedSet = new Set(saved.collectedPickupIds);
    for (const item of this.pickups) {
      if (collectedSet.has(item.id)) item.collected = true;
    }

    this.creatures = createInitialCreatures();
    const savedCreatureMap = new Map(saved.creatures.map((c) => [c.id, c]));
    for (const c of this.creatures) {
      const sc = savedCreatureMap.get(c.id);
      if (sc) {
        c.x = sc.x;
        c.z = sc.z;
        c.yaw = sc.yaw;
        c.hp = sc.hp;
        c.state = sc.state;
        c.alertLevel = sc.alertLevel;
        c.deathProgress = sc.deathProgress;
      }
    }

    this.distractions = [];
    this.elapsedSeconds = saved.elapsedSeconds;
    this.lastAutoSaveElapsed = saved.elapsedSeconds;
    this.kills = saved.kills;
    this.damageTaken = saved.damageTaken;
    this.hitstop = 0;
    this.trauma = 0;
    this.hitMarker = 0;
    this.recoilPulse = 0;
    this.outcome = 'none';
    this.activeNote = null;
    this.bottleActive = false;
    this.bottleMesh.visible = false;
    this.eyeHeightCurrent = this.player.crouching ? PLAYER_EYE_CROUCHING : PLAYER_EYE_STANDING;

    this.scene.remove(this.creaturesManager.group);
    this.creaturesManager.dispose();
    this.creaturesManager = createCreaturesManager(this.creatures, this.textures, this.isLowPerfDevice);
    this.scene.add(this.creaturesManager.group);

    this.scene.remove(this.city.group);
    this.city.dispose();
    this.city = buildOvergrownCity(this.textures, this.pickups, this.isLowPerfDevice);
    this.scene.add(this.city.group);

    this.hands.root.visible = true;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';

    this.subtitleQueue = [];
    this.activeSubtitle = { speaker: 'System', text: 'Spielstand automatisch geladen.', timer: 3.2 };

    if (requestLock && !this.isSoftwareGl) {
      try {
        this.renderer.domElement.requestPointerLock?.();
      } catch {
        // Optional pointer lock
      }
    }

    this.emitSnapshot(true);
    return true;
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.persistAutoSave();
    this.phase = 'paused';
    document.body.dataset.state = 'paused';
    this.clearHeldInputs();
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    this.emitSnapshot(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearHeldInputs();
    this.emitSnapshot(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.outcome = 'none';
    this.activeNote = null;
    document.body.dataset.state = 'title';
    this.hands.root.visible = false;
    this.clearHeldInputs();
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    this.emitSnapshot(true);
  }

  public closeNote(): void {
    this.activeNote = null;
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    this.progress.muted = !this.progress.muted;
    this.audio.setMuted(this.progress.muted);
    saveProgress(this.progress);
    this.emitSnapshot(true);
  }

  private enqueueBilingual(line: BilingualLine): void {
    this.subtitleQueue.push(line);
    if (!this.activeSubtitle) this.popSubtitle();
  }

  private popSubtitle(): void {
    const next = this.subtitleQueue.shift();
    if (next) {
      this.activeSubtitle = { speaker: next.speaker, text: next.de, enText: next.en, timer: 5.4 };
      this.audio.speakEnglish(next.en);
    } else {
      this.activeSubtitle = null;
    }
  }

  private spawnSparks(x: number, y: number, z: number, count = 12): void {
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(Math.random() * this.sparkCount);
      this.sparkPositions[idx * 3] = x;
      this.sparkPositions[idx * 3 + 1] = y;
      this.sparkPositions[idx * 3 + 2] = z;
      this.sparkVelocities[idx * 3] = (Math.random() - 0.5) * 4.5;
      this.sparkVelocities[idx * 3 + 1] = 1.5 + Math.random() * 3.5;
      this.sparkVelocities[idx * 3 + 2] = (Math.random() - 0.5) * 4.5;
      this.sparkLifes[idx] = 0.35 + Math.random() * 0.25;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  private updateParticles(dt: number): void {
    let any = false;
    for (let i = 0; i < this.sparkCount; i++) {
      if (this.sparkLifes[i] > 0) {
        any = true;
        this.sparkLifes[i] -= dt;
        this.sparkPositions[i * 3] += this.sparkVelocities[i * 3] * dt;
        this.sparkPositions[i * 3 + 1] += this.sparkVelocities[i * 3 + 1] * dt;
        this.sparkPositions[i * 3 + 2] += this.sparkVelocities[i * 3 + 2] * dt;
        this.sparkVelocities[i * 3 + 1] -= 9.5 * dt;
        if (this.sparkLifes[i] <= 0) {
          this.sparkPositions[i * 3 + 1] = -99;
        }
      }
    }
    if (any) this.sparkGeo.attributes.position.needsUpdate = true;
  }

  private performAttack(): void {
    const p = this.player;
    if (p.weapon === 'bandage') {
      this.startHeal();
      return;
    }
    if (p.attackPhase !== 'idle') return;

    if (p.weapon === 'pistol') {
      if (this.reloadTimer > 0) return;
      if (p.ammo <= 0) {
        if (p.reserveAmmo > 0) {
          this.triggerReload();
        } else {
          this.enqueueBilingual(STORY_EVENT_LINES.ammo_empty);
        }
        return;
      }
      p.ammo -= 1;
      p.noiseLevel = 1.0;
      p.attackPhase = 'recovery';
      p.attackTimer = 0.26;
      this.recoilPulse = 1.0;
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.audio.playGunshot();

      // Ray-cylinder hit test against creatures
      _vecForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      let bestHit: CreatureEntity | null = null;
      let bestDist = 42;
      for (const c of this.creatures) {
        if (c.state === 'dead') continue;
        const gy = groundHeightAt(c.x, c.z) + (c.kind === 'brute' ? 1.45 : 1.15);
        _vecToTarget.set(c.x - this.camera.position.x, gy - this.camera.position.y, c.z - this.camera.position.z);
        const dist = _vecToTarget.length();
        if (dist > bestDist) continue;
        _vecToTarget.normalize();
        const dot = _vecForward.dot(_vecToTarget);
        const hitThreshold = Math.cos(Math.atan2(c.radius * 1.15, Math.max(1, dist)));
        if (dot >= hitThreshold) {
          bestDist = dist;
          bestHit = c;
        }
      }
      if (bestHit) {
        const died = applyDamageToCreature(bestHit, 48, p.x, p.z);
        this.hitMarker = 1.0;
        this.hitstop = 0.04;
        this.spawnSparks(bestHit.x, groundHeightAt(bestHit.x, bestHit.z) + 1.25, bestHit.z, 14);
        this.audio.playCreatureSound(bestHit.kind, died ? 'die' : 'hurt');
        if (died) this.kills += 1;
      }
      return;
    }

    // Knife melee swing with distinct windup -> active -> recovery
    p.attackPhase = 'windup';
    p.attackTimer = 0.14;
    p.attackHitApplied = false;
    this.audio.playKnifeSwing();
  }

  private performInteract(): void {
    const near = findNearbyPickup(this.player, this.pickups);
    if (!near) return;

    if (near.kind === 'radio') {
      if (this.player.batteries < this.player.batteriesRequired) {
        const missing = this.player.batteriesRequired - this.player.batteries;
        this.enqueueBilingual({
          speaker: 'Funk · Coastal Bunker',
          en: `We need ${missing} more power ${missing === 1 ? 'cell' : 'cells'} to bring the transmitter online.`,
          de: `Es fehlen noch ${missing} Energiezellen, um den Funksender zu starten.`,
        });
        return;
      }
      this.player.radioActivated = true;
      this.player.evacTimer = this.player.evacDuration;
      this.audio.playPickup();
      this.enqueueBilingual(STORY_EVENT_LINES.radio_on);
      // Alert nearby creatures for tense finale
      for (const c of this.creatures) {
        if (c.state !== 'dead') {
          c.alertLevel = 1.0;
          c.targetX = this.player.x;
          c.targetZ = this.player.z;
          c.state = c.kind === 'stalker' ? 'stalk' : 'investigate';
        }
      }
      this.persistAutoSave();
      this.emitSnapshot(true);
      return;
    }

    near.collected = true;
    this.audio.playPickup();
    if (near.kind === 'battery') {
      this.player.batteries += 1;
      const lineKey =
        this.player.batteries >= this.player.batteriesRequired
          ? 'battery_3'
          : this.player.batteries === 2
            ? 'battery_2'
            : 'battery_1';
      this.enqueueBilingual(STORY_EVENT_LINES[lineKey]);
    } else if (near.kind === 'ammo') {
      this.player.reserveAmmo += 6;
      this.enqueueBilingual({
        speaker: 'Du',
        en: 'Found six rounds.',
        de: 'Munition aufgenommen (+6 Schuss).',
      });
    } else if (near.kind === 'bandage') {
      this.player.bandages += 1;
      this.enqueueBilingual({
        speaker: 'Du',
        en: 'Grabbed a bandage.',
        de: 'Verband eingesteckt.',
      });
    } else if (near.kind === 'bottle') {
      this.player.bottles += 1;
      this.enqueueBilingual({
        speaker: 'Du',
        en: 'Empty bottle. Good for distraction.',
        de: 'Leere Flasche aufgenommen [G zum Werfen].',
      });
    } else if (near.kind === 'note' && near.noteId) {
      if (!this.player.notesFound.includes(near.noteId)) {
        this.player.notesFound.push(near.noteId);
      }
      const foundNote = STORY_NOTES.find((n) => n.id === near.noteId) || null;
      this.activeNote = foundNote;
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    this.persistAutoSave();
    this.emitSnapshot(true);
  }

  private performThrowBottle(): void {
    if (this.player.bottles <= 0 || this.bottleActive) return;
    this.player.bottles -= 1;
    this.bottleActive = true;
    this.bottleMesh.visible = true;
    _vecForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.bottlePos.copy(this.camera.position).addScaledVector(_vecForward, 0.8);
    this.bottleVel.copy(_vecForward).multiplyScalar(14);
    this.bottleVel.y += 3.8;
    this.enqueueBilingual(STORY_EVENT_LINES.bottle_throw);
  }

  private stepSimulation(dt: number): void {
    this.elapsedSeconds += dt;

    // Subtitle rotation
    if (this.activeSubtitle) {
      this.activeSubtitle.timer -= dt;
      if (this.activeSubtitle.timer <= 0) this.popSubtitle();
    }

    // Consume buffered inputs
    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      this.touchMove.y;
    const rgt =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touchMove.x;

    const input: InputState = {
      forward: THREE.MathUtils.clamp(fwd, -1, 1),
      right: THREE.MathUtils.clamp(rgt, -1, 1),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint,
      crouchToggleJustPressed: this.pending.crouch,
      flashlightJustPressed: this.pending.flashlight,
      attackJustPressed: this.pending.attack,
      interactJustPressed: this.pending.interact,
      throwJustPressed: this.pending.throwBottle,
      reloadJustPressed: this.pending.reload,
      weaponSwitch: this.pending.weapon,
    };
    this.pending.crouch = false;
    this.pending.flashlight = false;
    this.pending.attack = false;
    this.pending.interact = false;
    this.pending.throwBottle = false;
    this.pending.reload = false;
    this.pending.weapon = null;

    if (input.attackJustPressed) this.performAttack();
    if (input.interactJustPressed) this.performInteract();
    if (input.throwJustPressed) this.performThrowBottle();

    const pRes = stepPlayer(this.player, input, this.colliders, dt);
    if (pRes.flashlightToggled) {
      this.flashlightTogglePulse = 1.0;
      this.audio.playFlashlightClick();
    }
    if (pRes.stepped) {
      this.audio.playFootstep(this.player.inWater, this.player.sprinting, this.player.crouching);
      if (pRes.waterSplash) this.ripplePulse = 1.0;
    }
    if (pRes.healed) {
      this.audio.playPickup();
      this.enqueueBilingual(STORY_EVENT_LINES.heal_done);
    }

    // Advance animated pistol reload timer
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        const need = this.player.maxAmmo - this.player.ammo;
        const take = Math.min(need, this.player.reserveAmmo);
        this.player.ammo += take;
        this.player.reserveAmmo -= take;
      }
    }

    // Advance melee attack curve
    if (this.player.attackPhase !== 'idle') {
      this.player.attackTimer -= dt;
      if (this.player.attackPhase === 'windup' && this.player.attackTimer <= 0) {
        this.player.attackPhase = 'active';
        this.player.attackTimer = 0.16;
      } else if (this.player.attackPhase === 'active') {
        if (!this.player.attackHitApplied) {
          _vecForward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
          for (const c of this.creatures) {
            if (c.state === 'dead') continue;
            const dx = c.x - this.player.x;
            const dz = c.z - this.player.z;
            const d = Math.hypot(dx, dz);
            if (d < 2.8) {
              const dot = (dx * _vecForward.x + dz * _vecForward.z) / Math.max(0.1, d);
              if (dot > 0.32) {
                const died = applyDamageToCreature(c, 34, this.player.x, this.player.z);
                this.player.attackHitApplied = true;
                this.hitMarker = 1.0;
                this.hitstop = 0.05;
                this.trauma = Math.min(1, this.trauma + 0.22);
                this.spawnSparks(c.x, groundHeightAt(c.x, c.z) + 1.2, c.z, 10);
                this.audio.playCreatureSound(c.kind, died ? 'die' : 'hurt');
                if (died) this.kills += 1;
                break;
              }
            }
          }
        }
        if (this.player.attackTimer <= 0) {
          this.player.attackPhase = 'recovery';
          this.player.attackTimer = 0.24;
        }
      } else if (this.player.attackPhase === 'recovery' && this.player.attackTimer <= 0) {
        this.player.attackPhase = 'idle';
      }
    }

    // Update thrown bottle arc
    if (this.bottleActive) {
      this.bottleVel.y -= 14 * dt;
      this.bottlePos.addScaledVector(this.bottleVel, dt);
      this.bottleMesh.position.copy(this.bottlePos);
      this.bottleMesh.rotation.x += dt * 10;
      const gy = groundHeightAt(this.bottlePos.x, this.bottlePos.z);
      if (this.bottlePos.y <= gy + 0.1) {
        this.bottleActive = false;
        this.bottleMesh.visible = false;
        this.audio.playBottleShatter();
        this.spawnSparks(this.bottlePos.x, gy + 0.2, this.bottlePos.z, 16);
        this.distractions.push({ x: this.bottlePos.x, z: this.bottlePos.z, radius: 22, timer: 4.5 });
      }
    }

    // Step enemy AI
    const cRes = stepCreatures(this.creatures, this.player, this.colliders, this.distractions, dt);
    this.threatLevel = cRes.maxThreat;
    if (cRes.playerDamaged > 0) {
      this.damageTaken += cRes.playerDamaged;
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.hitstop = 0.055;
      this.audio.playPlayerHurt();
    }
    for (const s of cRes.sounds) {
      this.audio.playCreatureSound(s.kind, s.event);
    }

    // Radio evacuation countdown
    if (this.player.radioActivated) {
      this.player.evacTimer = Math.max(0, this.player.evacTimer - dt);
      if (!this.evac10Spoken && this.player.evacTimer <= 10 && this.player.evacTimer > 0) {
        this.evac10Spoken = true;
        this.enqueueBilingual(STORY_EVENT_LINES.evac_10);
      }
    }

    if (this.elapsedSeconds - this.lastAutoSaveElapsed >= AUTOSAVE_INTERVAL_SECONDS) {
      this.persistAutoSave();
    }

    const result = checkVictoryOrDefeat(this.player);
    if (result !== 'none') {
      this.outcome = result;
      this.phase = 'gameover';
      document.body.dataset.state = 'gameover';
      this.clearAutoSave();
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
      if (result === 'victory') {
        if (this.progress.bestTimeSeconds === null || this.elapsedSeconds < this.progress.bestTimeSeconds) {
          this.progress.bestTimeSeconds = Math.round(this.elapsedSeconds);
        }
      }
      if (this.player.notesFound.length > this.progress.bestNotes) {
        this.progress.bestNotes = this.player.notesFound.length;
      }
      saveProgress(this.progress);
      this.emitSnapshot(true);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.simTime += dt;

    // Decay visual feedback pulses in real dt
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.recoilPulse = Math.max(0, this.recoilPulse - dt * 5.2);
    this.flashlightTogglePulse = Math.max(0, this.flashlightTogglePulse - dt * 6.5);
    this.ripplePulse = Math.max(0, this.ripplePulse - dt * 1.4);

    if (this.phase === 'title') {
      // Smooth atmospheric flyover showcasing flooded overgrown avenue, collapsed overpass, clouds & drifting spores
      const angle = this.simTime * 0.09;
      this.camera.position.set(
        Math.sin(angle) * 10.5,
        5.2 + Math.sin(this.simTime * 0.25) * 0.65,
        29.5 + Math.cos(angle * 0.6) * 2.2
      );
      this.camera.lookAt(0, 2.2, -14);
      this.skyAndWater.update(this.simTime, 0, 12, 0.3, 0.15);
      this.city.update(this.simTime, false);
      this.creaturesManager.update(this.creatures, this.simTime);
    } else {
      if (this.phase === 'playing' && !this.activeNote) {
        if (this.hitstop > 0) {
          this.hitstop -= dt;
        } else {
          this.stepSimulation(dt);
        }
      }

      this.audio.updateAmbience(
        dt,
        this.threatLevel,
        this.player.hp / this.player.maxHp,
        this.phase !== 'playing'
      );

      // Camera rig with smooth crouch eye-height damping & trauma shake
      const targetEye = this.player.crouching ? PLAYER_EYE_CROUCHING : PLAYER_EYE_STANDING;
      this.eyeHeightCurrent += (targetEye - this.eyeHeightCurrent) * (1 - Math.exp(-10 * dt));
      const speed = Math.hypot(this.player.vx, this.player.vz);
      const bobY = Math.sin(this.player.walkDistance * 2.9) * Math.min(speed / 5, 1) * (this.player.crouching ? 0.025 : 0.045);

      const shake = this.trauma * this.trauma;
      const shakePitch = (Math.sin(this.simTime * 47) * 0.028) * shake;
      const shakeYaw = (Math.cos(this.simTime * 53) * 0.028) * shake;

      this.camera.position.set(
        this.player.x,
        this.player.y + this.eyeHeightCurrent + bobY,
        this.player.z
      );
      _euler.set(this.player.pitch + shakePitch, this.player.yaw + shakeYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);

      const targetFov = this.player.sprinting ? 74 : 68;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-7 * dt));
        this.camera.updateProjectionMatrix();
      }

      // Update animated hands, articulated fingers, reload & GTA-5 in-hand smartphone map
      const attackDur = this.player.attackPhase === 'windup' ? 0.14 : this.player.attackPhase === 'active' ? 0.16 : 0.24;
      const attackProgress = Math.max(0, Math.min(1, 1 - this.player.attackTimer / attackDur));
      const healProgress = this.player.healTimer > 0 ? 1 - this.player.healTimer / 1.45 : 0;
      const reloadProgress = this.reloadTimer > 0 ? 1 - this.reloadTimer / this.reloadDuration : 0;

      if (this.phoneOpen && now - this.lastMapDrawTime > 120) {
        this.lastMapDrawTime = now;
        this.phoneMap.update({
          player: this.player,
          pickups: this.pickups,
          creatures: this.creatures,
          objectivePos: findPrimaryObjectivePos(this.player, this.pickups),
          elapsedSeconds: this.elapsedSeconds,
        });
      }

      // Compute screen-projected 3D waypoint dot for active objective
      const objPos = findPrimaryObjectivePos(this.player, this.pickups);
      const objDist = Math.hypot(objPos.x - this.player.x, objPos.z - this.player.z);
      _vecObjective.set(objPos.x, groundHeightAt(objPos.x, objPos.z) + 1.55, objPos.z);
      _vecObjective.project(this.camera);
      this.currentWaypoint = clampWaypointToViewport(
        _vecObjective.x,
        _vecObjective.y,
        _vecObjective.z,
        objDist
      );

      this.hands.update({
        dt,
        time: this.simTime,
        walkDistance: this.player.walkDistance,
        speed,
        crouching: this.player.crouching,
        sprinting: this.player.sprinting,
        flashlightOn: this.player.flashlightOn,
        weapon: this.player.weapon,
        attackPhase: this.player.attackPhase,
        attackProgress,
        healProgress,
        reloadProgress,
        phoneOpen: this.phoneOpen,
        threatLevel: this.threatLevel,
        recoilPulse: this.recoilPulse,
        lookDeltaX: this.lookDeltaX,
        lookDeltaY: this.lookDeltaY,
        flashlightTogglePulse: this.flashlightTogglePulse,
      });
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;

      this.skyAndWater.update(this.simTime, this.player.x, this.player.z, this.player.inWater ? speed : 0, this.ripplePulse);
      this.city.update(this.simTime, this.player.radioActivated);
      this.creaturesManager.update(this.creatures, this.simTime);
      this.updateParticles(dt);

      if (now - this.lastEmitTime > 100) {
        this.emitSnapshot(false);
        this.lastEmitTime = now;
      }
    }

    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.phase !== 'title') {
      this.renderer.clearDepth();
      this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitSnapshot(force: boolean): void {
    if (!force && this.disposed) return;
    const ch = getChapterForState(this.player);
    const objPos = findPrimaryObjectivePos(this.player, this.pickups);
    const objDist = Math.round(Math.hypot(objPos.x - this.player.x, objPos.z - this.player.z));
    const near = findNearbyPickup(this.player, this.pickups);
    let nearbyPrompt: string | null = null;
    if (near) {
      if (near.kind === 'radio') {
        nearbyPrompt =
          this.player.batteries >= this.player.batteriesRequired
            ? '[E] Notfall-Funksender aktivieren'
            : `Funksender (${this.player.batteries}/${this.player.batteriesRequired} Energiezellen)`;
      } else {
        nearbyPrompt = `[E] ${near.label}`;
      }
    }

    this.onSnapshot({
      phase: this.phase,
      outcome: this.outcome,
      chapter: ch.chapter,
      chapterTitle: ch.title,
      objectiveText: ch.objectiveText,
      objectiveDist: objDist,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      crouching: this.player.crouching,
      sprinting: this.player.sprinting,
      inWater: this.player.inWater,
      flashlightOn: this.player.flashlightOn,
      weapon: this.player.weapon,
      ammo: this.player.ammo,
      reserveAmmo: this.player.reserveAmmo,
      bandages: this.player.bandages,
      bottles: this.player.bottles,
      batteries: this.player.batteries,
      batteriesRequired: this.player.batteriesRequired,
      notesFoundCount: this.player.notesFound.length,
      totalNotes: STORY_NOTES.length,
      noiseLevel: this.player.noiseLevel,
      radioActivated: this.player.radioActivated,
      evacTimer: Math.ceil(this.player.evacTimer),
      kills: this.kills,
      damageTaken: Math.round(this.damageTaken),
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      nearbyPrompt,
      activeSubtitle: this.activeSubtitle ? { ...this.activeSubtitle } : null,
      activeNote: this.activeNote,
      bestTimeSeconds: this.progress.bestTimeSeconds,
      bestNotes: this.progress.bestNotes,
      muted: this.progress.muted,
      pointerLocked: this.pointerLocked,
      threatLevel: this.threatLevel,
      hitMarker: this.hitMarker,
      hasSavedGame: this.hasSavedGame(),
      phoneOpen: this.phoneOpen,
      reloading: this.reloadTimer > 0,
      waypoint: this.currentWaypoint,
      settings: { ...this.settings },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundVisibility);
    document.removeEventListener('mousemove', this.boundMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.boundMouseDown);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);

    this.hands.dispose();
    this.phoneMap.dispose();
    this.city.dispose();
    this.creaturesManager.dispose();
    this.skyAndWater.dispose();
    this.textures.dispose();
    this.sparkGeo.dispose();
    (this.sparkPoints.material as THREE.Material).dispose();
    this.bottleMesh.geometry.dispose();
    (this.bottleMesh.material as THREE.Material).dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
