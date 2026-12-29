export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';

export type WeaponMode = 'knife' | 'pistol' | 'bandage';

export type CreatureKind = 'stalker' | 'clicker' | 'brute';

export type CreatureState =
  | 'idle'
  | 'patrol'
  | 'investigate'
  | 'stalk'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'dead';

export interface Vec2 {
  x: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  blocksSight: boolean;
  kind: 'building' | 'car' | 'barrier' | 'pillar' | 'tree' | 'crate';
}

export interface WaterZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  surfaceY: number;
  depth: number;
}

export type PickupKind = 'battery' | 'ammo' | 'bandage' | 'bottle' | 'note' | 'radio';

export interface PickupEntity {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  label: string;
  noteId?: string;
}

export interface CreatureEntity {
  id: string;
  kind: CreatureKind;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  yaw: number;
  hp: number;
  maxHp: number;
  radius: number;
  state: CreatureState;
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  alertLevel: number; // 0..1
  targetX: number;
  targetZ: number;
  patrolAngle: number;
  walkPhase: number;
  staggerTimer: number;
  hasToken: boolean;
  deathProgress: number; // 0..1
  soundTimer: number;
  hitAppliedInAttack: boolean;
}

export interface DistractionEvent {
  x: number;
  z: number;
  radius: number;
  timer: number;
}

export interface StoryNote {
  id: string;
  title: string;
  author: string;
  date: string;
  body: string;
}

export interface SubtitleLine {
  speaker: string;
  text: string; // German subtitle
  enText?: string; // English spoken audio line
  timer: number;
}

export interface WaypointMarker {
  x: number; // viewport % 0..100
  y: number; // viewport % 0..100
  dist: number;
  inView: boolean;
  angleDeg: number;
}

export type GraphicsQuality = 'auto' | 'low' | 'high';

export interface GameSettings {
  uiClickVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
  voiceVolume: number; // 0..1
  lookSensitivity: number; // 0.5..2.0
  subtitlesEnabled: boolean;
  graphicsQuality: GraphicsQuality;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  crouching: boolean;
  sprinting: boolean;
  grounded: boolean;
  inWater: boolean;
  waterDepth: number;
  flashlightOn: boolean;
  weapon: WeaponMode;
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  bandages: number;
  bottles: number;
  batteries: number;
  batteriesRequired: number;
  notesFound: string[];
  radioActivated: boolean;
  evacTimer: number;
  evacDuration: number;
  attackTimer: number;
  attackPhase: 'idle' | 'windup' | 'active' | 'recovery';
  attackHitApplied: boolean;
  healTimer: number;
  noiseLevel: number; // 0..1
  walkDistance: number;
  damageFlash: number;
  hurtCooldown: number;
  stepTimer: number;
}

export interface WorldSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  chapter: number;
  chapterTitle: string;
  objectiveText: string;
  objectiveDist: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  crouching: boolean;
  sprinting: boolean;
  inWater: boolean;
  flashlightOn: boolean;
  weapon: WeaponMode;
  ammo: number;
  reserveAmmo: number;
  bandages: number;
  bottles: number;
  batteries: number;
  batteriesRequired: number;
  notesFoundCount: number;
  totalNotes: number;
  noiseLevel: number;
  radioActivated: boolean;
  evacTimer: number;
  kills: number;
  damageTaken: number;
  elapsedSeconds: number;
  nearbyPrompt: string | null;
  activeSubtitle: SubtitleLine | null;
  activeNote: StoryNote | null;
  bestTimeSeconds: number | null;
  bestNotes: number;
  muted: boolean;
  pointerLocked: boolean;
  threatLevel: number; // 0..1
  hitMarker: number; // 0..1
  hasSavedGame: boolean;
  phoneOpen: boolean;
  reloading: boolean;
  waypoint: WaypointMarker;
  settings: GameSettings;
}

export interface InputState {
  forward: number; // -1..1
  right: number; // -1..1
  sprint: boolean;
  crouchToggleJustPressed: boolean;
  flashlightJustPressed: boolean;
  attackJustPressed: boolean;
  interactJustPressed: boolean;
  throwJustPressed: boolean;
  reloadJustPressed: boolean;
  weaponSwitch: WeaponMode | null;
}

export interface PersistedProgress {
  bestTimeSeconds: number | null;
  bestNotes: number;
  muted: boolean;
  settings?: Partial<GameSettings>;
}

export interface SavedCreatureState {
  id: string;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  state: CreatureState;
  alertLevel: number;
  deathProgress: number;
}

export interface SavedGameState {
  version: 1;
  savedAt: number;
  elapsedSeconds: number;
  kills: number;
  damageTaken: number;
  player: Pick<
    PlayerState,
    | 'x'
    | 'y'
    | 'z'
    | 'yaw'
    | 'pitch'
    | 'hp'
    | 'stamina'
    | 'crouching'
    | 'flashlightOn'
    | 'weapon'
    | 'ammo'
    | 'reserveAmmo'
    | 'bandages'
    | 'bottles'
    | 'batteries'
    | 'notesFound'
    | 'radioActivated'
    | 'evacTimer'
  >;
  collectedPickupIds: string[];
  creatures: SavedCreatureState[];
}
