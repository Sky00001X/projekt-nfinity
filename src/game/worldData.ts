import type { AABB, CreatureEntity, PickupEntity, WaterZone } from './types';

export const WORLD_HALF_SIZE = 46;

// Player spawns on an open, scenic avenue looking North (-Z) toward the flooded plaza,
// ruined overpass bridge, and distant signal tower landmark.
export const PLAYER_SPAWN = {
  x: 0,
  z: 32,
  yaw: 0, // facing -Z
};

export const WATER_ZONES: WaterZone[] = [
  {
    id: 'plaza_flood',
    minX: -20,
    maxX: 20,
    minZ: -12,
    maxZ: 14,
    surfaceY: 0.08,
    depth: 0.24,
  },
  {
    id: 'east_puddle',
    minX: 12,
    maxX: 26,
    minZ: 14,
    maxZ: 28,
    surfaceY: 0.05,
    depth: 0.14,
  },
  {
    id: 'north_canal',
    minX: -44,
    maxX: 44,
    minZ: -38,
    maxZ: -25,
    surfaceY: 0.08,
    depth: 0.35,
  },
];

// Ground height function so props/creatures/player always sit flush with the terrain
export function groundHeightAt(x: number, z: number): number {
  // Subtle elevation on outer slopes beyond city avenues
  const edgeDist = Math.max(Math.abs(x) - 34, Math.abs(z) - 34, 0);
  if (edgeDist > 0) {
    const t = Math.min(edgeDist / 16, 1);
    return t * t * 3.8 + Math.sin(x * 0.18) * Math.cos(z * 0.16) * 0.35 * t;
  }
  // Slightly sunken flooded plaza basin
  if (x > -19 && x < 19 && z > -11 && z < 13) {
    const dx = Math.min(x + 19, 19 - x);
    const dz = Math.min(z + 11, 13 - z);
    const edge = Math.min(dx, dz, 3) / 3;
    return -0.14 * edge;
  }
  // North sunken canal basin
  if (z > -37 && z < -26) {
    const dz = Math.min(z + 37, -26 - z, 2.5) / 2.5;
    return -0.18 * dz;
  }
  // Raised radio terrace behind overpass
  if (z < -15 && z > -26 && Math.abs(x) < 12) {
    return 0.12;
  }
  return 0;
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  style: 'concrete' | 'brick';
  windows: boolean;
  rooftopBeacon?: boolean;
  collapsed?: boolean;
}

export const BUILDING_DEFS: BuildingDef[] = [
  // Left avenue canyon framing spawn vista
  { id: 'b_sw_1', x: -21, z: 26, w: 12, d: 14, h: 16, style: 'concrete', windows: true },
  { id: 'b_sw_2', x: -34, z: 16, w: 12, d: 18, h: 22, style: 'brick', windows: true },
  // Right avenue canyon framing spawn vista
  { id: 'b_se_1', x: 22, z: 28, w: 12, d: 14, h: 14, style: 'brick', windows: true },
  { id: 'b_se_2', x: 35, z: 18, w: 11, d: 16, h: 20, style: 'concrete', windows: true },
  // Mid-west courtyard ruins (holds Battery 3)
  { id: 'b_mw_1', x: -31, z: -2, w: 10, d: 16, h: 19, style: 'brick', windows: true, collapsed: true },
  { id: 'b_mw_2', x: -24, z: -18, w: 12, d: 10, h: 12, style: 'brick', windows: true },
  // Mid-east ruins
  { id: 'b_me_1', x: 31, z: -2, w: 12, d: 18, h: 17, style: 'concrete', windows: true },
  { id: 'b_me_2', x: 26, z: -19, w: 11, d: 10, h: 24, style: 'concrete', windows: true, rooftopBeacon: true },
  // Distant northern skyline monoliths (framing horizon behind canal)
  { id: 'b_n_tower', x: -12, z: -46, w: 14, d: 12, h: 36, style: 'concrete', windows: true, rooftopBeacon: true },
  { id: 'b_n_ruin', x: 14, z: -47, w: 15, d: 11, h: 29, style: 'brick', windows: true, collapsed: true },
];

export interface CarDef {
  id: string;
  x: number;
  z: number;
  yaw: number;
  color: number;
  type: 'sedan' | 'ambulance' | 'suv';
}

export const CAR_DEFS: CarDef[] = [
  { id: 'car_spawn_left', x: -6.8, z: 24, yaw: 0.28, color: 0x4b5856, type: 'sedan' },
  { id: 'car_spawn_right', x: 7.4, z: 18.5, yaw: -0.45, color: 0x5c463d, type: 'suv' },
  { id: 'car_ambulance', x: 8.8, z: 2.2, yaw: -1.15, color: 0xc5c1b8, type: 'ambulance' },
  { id: 'car_plaza_west', x: -9.5, z: -3.5, yaw: 0.72, color: 0x3b444f, type: 'sedan' },
  { id: 'car_courtyard', x: -18.5, z: 6.5, yaw: 1.48, color: 0x5a5244, type: 'sedan' },
];

export interface BarrierDef {
  id: string;
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  h: number;
}

export const BARRIER_DEFS: BarrierDef[] = [
  { id: 'bar_1', x: -3.5, z: 15.8, yaw: 0.14, w: 2.8, d: 0.65, h: 1.05 },
  { id: 'bar_2', x: 3.6, z: 15.2, yaw: -0.18, w: 2.8, d: 0.65, h: 1.05 },
  { id: 'bar_3', x: -11.2, z: 12.2, yaw: 0.6, w: 2.8, d: 0.65, h: 1.05 },
  { id: 'bar_4', x: 14.5, z: -10.5, yaw: -0.32, w: 3.2, d: 0.7, h: 1.1 },
  { id: 'bar_5', x: -16.5, z: -11.0, yaw: 0.25, w: 3.2, d: 0.7, h: 1.1 },
  // Overpass concrete bridge piers
  { id: 'pier_l', x: -8.5, z: -15.5, yaw: 0, w: 2.6, d: 2.6, h: 6.4 },
  { id: 'pier_r', x: 8.5, z: -15.5, yaw: 0, w: 2.6, d: 2.6, h: 6.4 },
];

export const RADIO_STATION_POS = { x: 0, z: -20.5 };

export function buildWorldColliders(): AABB[] {
  const colliders: AABB[] = [];

  for (const b of BUILDING_DEFS) {
    colliders.push({
      id: b.id,
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      height: b.h,
      blocksSight: true,
      kind: 'building',
    });
  }

  for (const c of CAR_DEFS) {
    const isAmb = c.type === 'ambulance';
    const hw = isAmb ? 1.45 : 1.15;
    const hd = isAmb ? 2.5 : 2.15;
    // Conservative axis-aligned envelope scaled softly for smooth sliding
    const cos = Math.abs(Math.cos(c.yaw));
    const sin = Math.abs(Math.sin(c.yaw));
    const rx = hw * cos + hd * sin;
    const rz = hw * sin + hd * cos;
    colliders.push({
      id: c.id,
      minX: c.x - rx * 0.9,
      maxX: c.x + rx * 0.9,
      minZ: c.z - rz * 0.9,
      maxZ: c.z + rz * 0.9,
      height: isAmb ? 2.2 : 1.4,
      blocksSight: true,
      kind: 'car',
    });
  }

  for (const bar of BARRIER_DEFS) {
    const cos = Math.abs(Math.cos(bar.yaw));
    const sin = Math.abs(Math.sin(bar.yaw));
    const rx = (bar.w / 2) * cos + (bar.d / 2) * sin;
    const rz = (bar.w / 2) * sin + (bar.d / 2) * cos;
    colliders.push({
      id: bar.id,
      minX: bar.x - rx,
      maxX: bar.x + rx,
      minZ: bar.z - rz,
      maxZ: bar.z + rz,
      height: bar.h,
      blocksSight: bar.h > 2,
      kind: bar.h > 2 ? 'pillar' : 'barrier',
    });
  }

  return colliders;
}

export function createInitialPickups(): PickupEntity[] {
  return [
    // Chapter 1: Battery near Checkpoint East right ahead of spawn
    {
      id: 'bat_1',
      kind: 'battery',
      x: 3.4,
      y: groundHeightAt(3.4, 17.6),
      z: 17.6,
      collected: false,
      label: 'Energiezelle (1/3)',
    },
    // Chapter 2: Battery near overturned ambulance in flooded plaza
    {
      id: 'bat_2',
      kind: 'battery',
      x: 6.2,
      y: groundHeightAt(6.2, 0.8),
      z: 0.8,
      collected: false,
      label: 'Energiezelle (2/3)',
    },
    // Chapter 3: Battery in western ruined brick courtyard
    {
      id: 'bat_3',
      kind: 'battery',
      x: -18.5,
      y: groundHeightAt(-18.5, -5.5),
      z: -5.5,
      collected: false,
      label: 'Energiezelle (3/3)',
    },
    // Radio terminal behind overpass
    {
      id: 'radio_main',
      kind: 'radio',
      x: RADIO_STATION_POS.x,
      y: groundHeightAt(RADIO_STATION_POS.x, RADIO_STATION_POS.z),
      z: RADIO_STATION_POS.z,
      collected: false,
      label: 'Notfall-Funksender',
    },
    // Supplies scattered naturally along the route
    {
      id: 'ammo_1',
      kind: 'ammo',
      x: -4.2,
      y: groundHeightAt(-4.2, 23.0),
      z: 23.0,
      collected: false,
      label: '9mm Munition (+6)',
    },
    {
      id: 'ammo_2',
      kind: 'ammo',
      x: 11.4,
      y: groundHeightAt(11.4, 5.2),
      z: 5.2,
      collected: false,
      label: '9mm Munition (+6)',
    },
    {
      id: 'ammo_3',
      kind: 'ammo',
      x: -14.2,
      y: groundHeightAt(-14.2, -13.0),
      z: -13.0,
      collected: false,
      label: '9mm Munition (+6)',
    },
    {
      id: 'band_1',
      kind: 'bandage',
      x: -2.2,
      y: groundHeightAt(-2.2, 20.5),
      z: 20.5,
      collected: false,
      label: 'Verband',
    },
    {
      id: 'band_2',
      kind: 'bandage',
      x: -15.8,
      y: groundHeightAt(-15.8, 1.8),
      z: 1.8,
      collected: false,
      label: 'Verband',
    },
    {
      id: 'band_3',
      kind: 'bandage',
      x: 5.2,
      y: groundHeightAt(5.2, -18.2),
      z: -18.2,
      collected: false,
      label: 'Verband',
    },
    {
      id: 'bottle_1',
      kind: 'bottle',
      x: 1.2,
      y: groundHeightAt(1.2, 24.5),
      z: 24.5,
      collected: false,
      label: 'Flasche (Ablenkung)',
    },
    {
      id: 'bottle_2',
      kind: 'bottle',
      x: -7.5,
      y: groundHeightAt(-7.5, 4.0),
      z: 4.0,
      collected: false,
      label: 'Flasche (Ablenkung)',
    },
    // Story notes
    {
      id: 'note_1',
      kind: 'note',
      x: -3.2,
      y: groundHeightAt(-3.2, 16.9),
      z: 16.9,
      collected: false,
      label: 'Notiz lesen: Evakuierung Ost',
      noteId: 'note_checkpoint',
    },
    {
      id: 'note_2',
      kind: 'note',
      x: 11.2,
      y: groundHeightAt(11.2, 0.5),
      z: 0.5,
      collected: false,
      label: 'Notiz lesen: Elenas Tagebuch',
      noteId: 'note_elena',
    },
    {
      id: 'note_3',
      kind: 'note',
      x: -10.8,
      y: groundHeightAt(-10.8, 9.8),
      z: 9.8,
      collected: false,
      label: 'Notiz lesen: Warnung',
      noteId: 'note_water',
    },
    {
      id: 'note_4',
      kind: 'note',
      x: -20.5,
      y: groundHeightAt(-20.5, -2.5),
      z: -2.5,
      collected: false,
      label: 'Notiz lesen: Labornotiz #4',
      noteId: 'note_vogel',
    },
    {
      id: 'note_5',
      kind: 'note',
      x: -4.2,
      y: groundHeightAt(-4.2, -19.2),
      z: -19.2,
      collected: false,
      label: 'Notiz lesen: Abschiedsbrief',
      noteId: 'note_last',
    },
  ];
}

export function createInitialCreatures(): CreatureEntity[] {
  const make = (
    id: string,
    kind: CreatureEntity['kind'],
    x: number,
    z: number,
    yaw = 0
  ): CreatureEntity => {
    const maxHp = kind === 'brute' ? 160 : kind === 'clicker' ? 85 : 55;
    const radius = kind === 'brute' ? 0.72 : 0.48;
    return {
      id,
      kind,
      x,
      z,
      homeX: x,
      homeZ: z,
      yaw,
      hp: maxHp,
      maxHp,
      radius,
      state: 'patrol',
      stateTimer: 1.5,
      attackCooldown: 0,
      hitFlash: 0,
      alertLevel: 0,
      targetX: x,
      targetZ: z,
      patrolAngle: Math.random() * Math.PI * 2,
      walkPhase: Math.random() * Math.PI * 2,
      staggerTimer: 0,
      hasToken: false,
      deathProgress: 0,
      soundTimer: 1 + Math.random() * 2.5,
      hitAppliedInAttack: false,
    };
  };

  return [
    // Far enough away from spawn that the first 10 seconds feel atmospheric and safe
    make('c_clicker_1', 'clicker', -4.5, 4.5, 1.2),
    make('c_stalker_1', 'stalker', 14.5, 6.5, -2.0),
    make('c_clicker_2', 'clicker', -16.0, -3.0, 0.4),
    make('c_stalker_2', 'stalker', 10.5, -8.5, -1.3),
    make('c_brute_1', 'brute', -2.5, -8.8, 0.1),
    make('c_clicker_3', 'clicker', 15.0, -14.0, -0.8),
  ];
}
