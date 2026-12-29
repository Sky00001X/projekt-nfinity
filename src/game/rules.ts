import {
  PLAYER_SPAWN,
  RADIO_STATION_POS,
  WATER_ZONES,
  WORLD_HALF_SIZE,
  groundHeightAt,
} from './worldData';
import { CHAPTER_TITLES } from './story';
import type {
  AABB,
  CreatureEntity,
  DistractionEvent,
  GameSettings,
  GraphicsQuality,
  InputState,
  PickupEntity,
  PlayerState,
  SavedGameState,
  WeaponMode,
} from './types';

export const PLAYER_EYE_STANDING = 1.68;
export const PLAYER_EYE_CROUCHING = 1.06;
export const MAX_ATTACK_TOKENS = 2;

export function createInitialPlayer(): PlayerState {
  const groundY = groundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  return {
    x: PLAYER_SPAWN.x,
    y: groundY,
    z: PLAYER_SPAWN.z,
    yaw: PLAYER_SPAWN.yaw,
    pitch: -0.04,
    vx: 0,
    vz: 0,
    vy: 0,
    radius: 0.42,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    crouching: false,
    sprinting: false,
    grounded: true,
    inWater: false,
    waterDepth: 0,
    flashlightOn: true,
    weapon: 'knife',
    ammo: 6,
    maxAmmo: 6,
    reserveAmmo: 12,
    bandages: 1,
    bottles: 2,
    batteries: 0,
    batteriesRequired: 3,
    notesFound: [],
    radioActivated: false,
    evacTimer: 30,
    evacDuration: 30,
    attackTimer: 0,
    attackPhase: 'idle',
    attackHitApplied: false,
    healTimer: 0,
    noiseLevel: 0,
    walkDistance: 0,
    damageFlash: 0,
    hurtCooldown: 0,
    stepTimer: 0,
  };
}

export function getWaterDepthAt(x: number, z: number): number {
  for (const w of WATER_ZONES) {
    if (x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ) {
      const gh = groundHeightAt(x, z);
      const d = w.surfaceY - gh;
      if (d > 0.01) return d;
    }
  }
  return 0;
}

export function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[]
): { x: number; z: number } {
  let rx = Math.max(-WORLD_HALF_SIZE + radius, Math.min(WORLD_HALF_SIZE - radius, x));
  let rz = Math.max(-WORLD_HALF_SIZE + radius, Math.min(WORLD_HALF_SIZE - radius, z));

  for (let pass = 0; pass < 2; pass++) {
    for (const box of colliders) {
      const cx = Math.max(box.minX, Math.min(rx, box.maxX));
      const cz = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside box: push along smallest penetration axis
          const dl = Math.abs(rx - box.minX);
          const dr = Math.abs(box.maxX - rx);
          const dt = Math.abs(rz - box.minZ);
          const db = Math.abs(box.maxZ - rz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) rx = box.minX - radius;
          else if (m === dr) rx = box.maxX + radius;
          else if (m === dt) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }
  }

  return { x: rx, z: rz };
}

export function computeNoiseLevel(
  speed: number,
  crouching: boolean,
  sprinting: boolean,
  inWater: boolean,
  justFiredGun: boolean
): number {
  if (justFiredGun) return 1.0;
  if (speed < 0.15) return 0.04;
  let base = crouching ? 0.16 : sprinting ? 0.85 : 0.42;
  if (inWater) base += 0.24;
  return Math.min(1, base);
}

export function getChapterForState(player: PlayerState): {
  chapter: number;
  title: string;
  objectiveText: string;
} {
  if (player.radioActivated) {
    return {
      chapter: 4,
      title: CHAPTER_TITLES[4],
      objectiveText: `Überlebe bis zur Signalbestätigung (${Math.ceil(player.evacTimer)}s)`,
    };
  }
  if (player.batteries >= player.batteriesRequired) {
    return {
      chapter: 4,
      title: CHAPTER_TITLES[4],
      objectiveText: 'Aktiviere den Notfall-Funksender hinter der Brücke',
    };
  }
  if (player.batteries === 0) {
    return {
      chapter: 1,
      title: CHAPTER_TITLES[1],
      objectiveText: 'Suche die erste Energiezelle am Kontrollpunkt Ost',
    };
  }
  if (player.batteries === 1) {
    return {
      chapter: 2,
      title: CHAPTER_TITLES[2],
      objectiveText: 'Durchquere das Wasser und hole die zweite Energiezelle',
    };
  }
  return {
    chapter: 3,
    title: CHAPTER_TITLES[3],
    objectiveText: 'Hol die dritte Energiezelle im westlichen Backsteinhof',
  };
}

export function findPrimaryObjectivePos(
  player: PlayerState,
  pickups: PickupEntity[]
): { x: number; z: number } {
  if (player.batteries >= player.batteriesRequired) {
    return { x: RADIO_STATION_POS.x, z: RADIO_STATION_POS.z };
  }
  const remaining = pickups.filter((p) => p.kind === 'battery' && !p.collected);
  if (remaining.length === 0) return { x: RADIO_STATION_POS.x, z: RADIO_STATION_POS.z };
  let best = remaining[0];
  let bestDist = Infinity;
  for (const p of remaining) {
    const d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { x: best.x, z: best.z };
}

export function findNearbyPickup(
  player: PlayerState,
  pickups: PickupEntity[],
  maxDist = 2.85
): PickupEntity | null {
  let best: PickupEntity | null = null;
  let bestDist = maxDist;
  for (const p of pickups) {
    if (p.collected && p.kind !== 'radio') continue;
    if (p.kind === 'radio' && player.radioActivated) continue;
    const d = Math.hypot(p.x - player.x, p.z - player.z);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export interface StepEvents {
  stepped: boolean;
  waterSplash: boolean;
  firedGun: boolean;
  meleeSwing: boolean;
  threwBottle: boolean;
  flashlightToggled: boolean;
  healed: boolean;
  damaged: boolean;
  pickupCollected: PickupEntity | null;
  radioStarted: boolean;
  creatureSounds: Array<{ id: string; kind: CreatureEntity['kind']; event: 'click' | 'alert' | 'windup' | 'hurt' | 'die' }>;
  hitConfirmed: boolean;
  playerDied: boolean;
  victory: boolean;
}

export function stepPlayer(
  player: PlayerState,
  input: InputState,
  colliders: AABB[],
  dt: number
): { stepped: boolean; waterSplash: boolean; flashlightToggled: boolean; healed: boolean } {
  let flashlightToggled = false;
  let healed = false;

  if (input.crouchToggleJustPressed) {
    player.crouching = !player.crouching;
  }
  if (input.flashlightJustPressed) {
    player.flashlightOn = !player.flashlightOn;
    flashlightToggled = true;
  }
  if (input.weaponSwitch) {
    player.weapon = input.weaponSwitch;
  }
  if (input.reloadJustPressed && player.ammo < player.maxAmmo && player.reserveAmmo > 0) {
    const need = player.maxAmmo - player.ammo;
    const take = Math.min(need, player.reserveAmmo);
    player.ammo += take;
    player.reserveAmmo -= take;
  }

  // Movement vector relative to player yaw (0 faces -Z)
  const sinY = Math.sin(player.yaw);
  const cosY = Math.cos(player.yaw);
  const moveMag = Math.hypot(input.forward, input.right);
  const fwd = moveMag > 1 ? input.forward / moveMag : input.forward;
  const rgt = moveMag > 1 ? input.right / moveMag : input.right;

  const canSprint = input.sprint && !player.crouching && fwd > 0.2 && player.stamina > 8;
  player.sprinting = canSprint && moveMag > 0.1;

  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - 22 * dt);
  } else {
    player.stamina = Math.min(player.maxStamina, player.stamina + 14 * dt);
  }

  const speedBase = player.crouching ? 2.1 : player.sprinting ? 6.2 : 3.9;
  const waterPenalty = player.inWater ? 0.8 : 1.0;
  const targetSpeed = speedBase * waterPenalty;

  const worldDirX = -sinY * fwd + cosY * rgt;
  const worldDirZ = -cosY * fwd - sinY * rgt;

  const targetVx = worldDirX * targetSpeed;
  const targetVz = worldDirZ * targetSpeed;
  const accel = 1 - Math.exp(-12 * dt);
  player.vx += (targetVx - player.vx) * accel;
  player.vz += (targetVz - player.vz) * accel;

  const nextPos = resolveCircleAABB(
    player.x + player.vx * dt,
    player.z + player.vz * dt,
    player.radius,
    colliders
  );
  const dx = nextPos.x - player.x;
  const dz = nextPos.z - player.z;
  player.x = nextPos.x;
  player.z = nextPos.z;
  player.y = groundHeightAt(player.x, player.z);

  player.waterDepth = getWaterDepthAt(player.x, player.z);
  player.inWater = player.waterDepth > 0.02;

  const movedDist = Math.hypot(dx, dz);
  player.walkDistance += movedDist;

  let stepped = false;
  let waterSplash = false;
  if (movedDist > 0.005) {
    const stride = player.crouching ? 1.55 : player.sprinting ? 2.2 : 1.85;
    player.stepTimer += movedDist;
    if (player.stepTimer >= stride) {
      player.stepTimer -= stride;
      stepped = true;
      if (player.inWater) waterSplash = true;
    }
  }

  // Bandage healing timer
  if (player.healTimer > 0) {
    player.healTimer -= dt;
    if (player.healTimer <= 0) {
      player.healTimer = 0;
      if (player.bandages > 0 && player.hp < player.maxHp) {
        player.bandages -= 1;
        player.hp = Math.min(player.maxHp, player.hp + 42);
        healed = true;
      }
    }
  }

  // Decay feedback timers
  player.damageFlash = Math.max(0, player.damageFlash - dt * 2.4);
  player.hurtCooldown = Math.max(0, player.hurtCooldown - dt);

  const curSpeed = Math.hypot(player.vx, player.vz);
  const targetNoise = computeNoiseLevel(curSpeed, player.crouching, player.sprinting, player.inWater, false);
  const noiseRate = targetNoise > player.noiseLevel ? 10 : 2.8;
  player.noiseLevel += (targetNoise - player.noiseLevel) * (1 - Math.exp(-noiseRate * dt));

  return { stepped, waterSplash, flashlightToggled, healed };
}

export function applyDamageToCreature(
  c: CreatureEntity,
  damage: number,
  fromX: number,
  fromZ: number
): boolean {
  if (c.state === 'dead') return false;
  c.hp = Math.max(0, c.hp - damage);
  c.hitFlash = 1.0;
  c.alertLevel = 1.0;
  c.targetX = fromX;
  c.targetZ = fromZ;

  // Knockback away from attacker
  const dx = c.x - fromX;
  const dz = c.z - fromZ;
  const d = Math.hypot(dx, dz) || 1;
  c.x += (dx / d) * (c.kind === 'brute' ? 0.2 : 0.45);
  c.z += (dz / d) * (c.kind === 'brute' ? 0.2 : 0.45);

  if (c.hp <= 0) {
    c.state = 'dead';
    c.hasToken = false;
    c.deathProgress = 0;
    return true;
  }
  c.state = 'stagger';
  c.staggerTimer = c.kind === 'brute' ? 0.28 : 0.42;
  c.hasToken = false;
  return false;
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colliders: AABB[]
): boolean {
  const steps = 10;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    for (const box of colliders) {
      if (!box.blocksSight) continue;
      if (px >= box.minX && px <= box.maxX && pz >= box.minZ && pz <= box.maxZ) {
        return false;
      }
    }
  }
  return true;
}

export function stepCreatures(
  creatures: CreatureEntity[],
  player: PlayerState,
  colliders: AABB[],
  distractions: DistractionEvent[],
  dt: number
): {
  playerDamaged: number;
  maxThreat: number;
  sounds: StepEvents['creatureSounds'];
} {
  const sounds: StepEvents['creatureSounds'] = [];
  let activeTokens = creatures.filter((c) => c.hasToken && c.state !== 'dead').length;
  let playerDamaged = 0;
  let maxThreat = 0;

  // Tick distractions
  for (let i = distractions.length - 1; i >= 0; i--) {
    distractions[i].timer -= dt;
    if (distractions[i].timer <= 0) distractions.splice(i, 1);
  }

  for (const c of creatures) {
    c.hitFlash = Math.max(0, c.hitFlash - dt * 5.2);
    c.attackCooldown = Math.max(0, c.attackCooldown - dt);

    if (c.state === 'dead') {
      c.deathProgress = Math.min(1, c.deathProgress + dt * 1.6);
      continue;
    }

    const dxP = player.x - c.x;
    const dzP = player.z - c.z;
    const distP = Math.hypot(dxP, dzP);
    const threatContribution = Math.max(0, 1 - distP / 20) * (0.45 + c.alertLevel * 0.55);
    if (threatContribution > maxThreat) maxThreat = threatContribution;

    // Ambient sound timer (e.g., Clicker echolocation clicks)
    c.soundTimer -= dt;
    if (c.soundTimer <= 0 && distP < 26) {
      c.soundTimer = c.kind === 'clicker' ? 1.8 + Math.random() * 2.2 : 3.2 + Math.random() * 3.0;
      sounds.push({ id: c.id, kind: c.kind, event: 'click' });
    }

    // Stagger state
    if (c.state === 'stagger') {
      c.staggerTimer -= dt;
      if (c.staggerTimer <= 0) {
        c.state = c.kind === 'stalker' ? 'stalk' : 'investigate';
      }
      continue;
    }

    // Check distraction bottles first (especially irresistible to Clickers)
    let distracted = false;
    for (const d of distractions) {
      const dd = Math.hypot(d.x - c.x, d.z - c.z);
      if (dd < d.radius * (c.kind === 'clicker' ? 1.35 : 0.9)) {
        c.targetX = d.x;
        c.targetZ = d.z;
        c.state = 'investigate';
        c.alertLevel = Math.max(c.alertLevel, 0.7);
        c.stateTimer = 4.5;
        distracted = true;
      }
    }

    // Distinct detection policy per archetype
    const hearingRadius =
      c.kind === 'clicker'
        ? 6 + player.noiseLevel * 20
        : c.kind === 'brute'
          ? 5 + player.noiseLevel * 14
          : 4 + player.noiseLevel * 12;

    const sightRadius =
      c.kind === 'clicker'
        ? 4.2 // Nearly blind!
        : c.kind === 'stalker'
          ? player.flashlightOn ? 18 : 12
          : player.flashlightOn ? 16 : 11;

    const canHear = distP < hearingRadius && player.noiseLevel > (c.kind === 'clicker' ? 0.2 : 0.35);
    const los = distP < sightRadius && hasLineOfSight(c.x, c.z, player.x, player.z, colliders);
    const angleToPlayer = Math.atan2(-dxP, -dzP);
    let angleDiff = Math.abs(Math.atan2(Math.sin(angleToPlayer - c.yaw), Math.cos(angleToPlayer - c.yaw)));
    const inCone = angleDiff < (c.kind === 'stalker' ? 1.45 : 1.15) || distP < 3.5;
    const canSee = los && inCone && (!player.crouching || distP < sightRadius * 0.65 || player.flashlightOn);

    if (!distracted && (canSee || canHear || player.radioActivated)) {
      const prevAlert = c.alertLevel;
      c.alertLevel = Math.min(1, c.alertLevel + dt * (canSee ? 1.4 : canHear ? 0.95 : 0.55));
      c.targetX = player.x;
      c.targetZ = player.z;
      if (prevAlert < 0.55 && c.alertLevel >= 0.55) {
        sounds.push({ id: c.id, kind: c.kind, event: 'alert' });
      }
      if (c.alertLevel >= 0.5 && c.state !== 'windup' && c.state !== 'attack' && c.state !== 'recover') {
        c.state = c.kind === 'stalker' ? 'stalk' : 'investigate';
      }
    } else if (!distracted) {
      c.alertLevel = Math.max(0, c.alertLevel - dt * 0.12);
    }

    // Movement speed & attack parameters per archetype
    const attackRange = c.kind === 'brute' ? 2.55 : c.kind === 'clicker' ? 1.9 : 2.05;
    const damage = c.kind === 'brute' ? 34 : c.kind === 'clicker' ? 26 : 18;
    const speedPatrol = c.kind === 'brute' ? 0.9 : c.kind === 'clicker' ? 1.15 : 1.45;
    const speedChase = c.kind === 'brute' ? 2.35 : c.kind === 'clicker' ? 3.55 : 3.25;
    const windupTime = c.kind === 'brute' ? 0.65 : 0.42;

    if (c.state === 'windup') {
      c.stateTimer -= dt;
      c.yaw = lerpAngle(c.yaw, angleToPlayer, 1 - Math.exp(-9 * dt));
      if (c.stateTimer <= 0) {
        c.state = 'attack';
        c.stateTimer = 0.22;
        c.hitAppliedInAttack = false;
      }
      continue;
    }

    if (c.state === 'attack') {
      c.stateTimer -= dt;
      if (!c.hitAppliedInAttack && distP < attackRange + 0.35 && player.hurtCooldown <= 0) {
        c.hitAppliedInAttack = true;
        player.hp = Math.max(0, player.hp - damage);
        player.damageFlash = 1.0;
        player.hurtCooldown = 0.75;
        playerDamaged += damage;
      }
      if (c.stateTimer <= 0) {
        c.state = 'recover';
        c.stateTimer = c.kind === 'brute' ? 0.85 : 0.55;
        c.attackCooldown = c.kind === 'brute' ? 1.8 : 1.2;
        c.hasToken = false;
        activeTokens = Math.max(0, activeTokens - 1);
      }
      continue;
    }

    if (c.state === 'recover') {
      c.stateTimer -= dt;
      if (c.stateTimer <= 0) {
        c.state = c.kind === 'stalker' ? 'stalk' : 'investigate';
      }
      continue;
    }

    // Check attack initiation with token pool
    if (distP < attackRange && c.attackCooldown <= 0 && c.alertLevel >= 0.45) {
      if (c.hasToken || activeTokens < MAX_ATTACK_TOKENS) {
        if (!c.hasToken) {
          c.hasToken = true;
          activeTokens += 1;
        }
        c.state = 'windup';
        c.stateTimer = windupTime;
        sounds.push({ id: c.id, kind: c.kind, event: 'windup' });
        continue;
      }
    }

    // Distinct Movement Policies
    let moveX = 0;
    let moveZ = 0;
    let moveSpeed = speedPatrol;

    if (c.state === 'stalk') {
      // Stalker flanks diagonally instead of running straight in!
      const dirX = (c.targetX - c.x) / (Math.hypot(c.targetX - c.x, c.targetZ - c.z) || 1);
      const dirZ = (c.targetZ - c.z) / (Math.hypot(c.targetX - c.x, c.targetZ - c.z) || 1);
      const perpX = -dirZ * (c.id.endsWith('1') ? 1 : -1);
      const perpZ = dirX * (c.id.endsWith('1') ? 1 : -1);
      const flankWeight = distP > 5.5 ? 0.65 : 0.15;
      moveX = dirX + perpX * flankWeight;
      moveZ = dirZ + perpZ * flankWeight;
      moveSpeed = speedChase;
    } else if (c.state === 'investigate') {
      const td = Math.hypot(c.targetX - c.x, c.targetZ - c.z);
      if (td > 0.8) {
        moveX = (c.targetX - c.x) / td;
        moveZ = (c.targetZ - c.z) / td;
        moveSpeed = c.alertLevel >= 0.6 ? speedChase : speedPatrol * 1.6;
      } else {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0 && c.alertLevel < 0.3) {
          c.state = 'patrol';
        }
      }
    } else {
      // Patrol gently around home point
      c.patrolAngle += dt * (c.kind === 'clicker' ? 0.3 : 0.22);
      const patrolR = c.kind === 'brute' ? 4.2 : 5.5;
      const goalX = c.homeX + Math.cos(c.patrolAngle) * patrolR;
      const goalZ = c.homeZ + Math.sin(c.patrolAngle * 0.85) * patrolR;
      const gd = Math.hypot(goalX - c.x, goalZ - c.z);
      if (gd > 0.3) {
        moveX = (goalX - c.x) / gd;
        moveZ = (goalZ - c.z) / gd;
      }
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 0.01) {
      moveX /= mLen;
      moveZ /= mLen;
      const next = resolveCircleAABB(
        c.x + moveX * moveSpeed * dt,
        c.z + moveZ * moveSpeed * dt,
        c.radius,
        colliders
      );
      const steppedDist = Math.hypot(next.x - c.x, next.z - c.z);
      c.x = next.x;
      c.z = next.z;
      c.walkPhase += steppedDist * (c.kind === 'brute' ? 2.2 : 3.4);
      const targetYaw = Math.atan2(-moveX, -moveZ);
      c.yaw = lerpAngle(c.yaw, targetYaw, 1 - Math.exp(-6.5 * dt));
    }
  }

  return { playerDamaged, maxThreat, sounds };
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

export function checkVictoryOrDefeat(player: PlayerState): 'none' | 'victory' | 'defeat' {
  if (player.hp <= 0) return 'defeat';
  if (player.radioActivated && player.evacTimer <= 0) return 'victory';
  return 'none';
}

export function isZteBladeA73UserAgent(userAgent: string): boolean {
  if (!userAgent) return false;
  return /blade[\s_-]*a73|zte[\s_-]*(?:blade[\s_-]*)?a73|\ba73\s*5g\b.*zte|zte.*\ba73\b/i.test(
    userAgent
  );
}

const VALID_WEAPONS: WeaponMode[] = ['knife', 'pistol', 'bandage'];

export function serializeGameSave(params: {
  player: PlayerState;
  pickups: PickupEntity[];
  creatures: CreatureEntity[];
  elapsedSeconds: number;
  kills: number;
  damageTaken: number;
  nowMs?: number;
}): SavedGameState {
  const { player, pickups, creatures, elapsedSeconds, kills, damageTaken } = params;
  return {
    version: 1,
    savedAt: params.nowMs ?? Date.now(),
    elapsedSeconds,
    kills,
    damageTaken,
    player: {
      x: player.x,
      y: player.y,
      z: player.z,
      yaw: player.yaw,
      pitch: player.pitch,
      hp: player.hp,
      stamina: player.stamina,
      crouching: player.crouching,
      flashlightOn: player.flashlightOn,
      weapon: player.weapon,
      ammo: player.ammo,
      reserveAmmo: player.reserveAmmo,
      bandages: player.bandages,
      bottles: player.bottles,
      batteries: player.batteries,
      notesFound: [...player.notesFound],
      radioActivated: player.radioActivated,
      evacTimer: player.evacTimer,
    },
    collectedPickupIds: pickups.filter((p) => p.collected).map((p) => p.id),
    creatures: creatures.map((c) => ({
      id: c.id,
      x: c.x,
      z: c.z,
      yaw: c.yaw,
      hp: c.hp,
      state: c.state,
      alertLevel: c.alertLevel,
      deathProgress: c.deathProgress,
    })),
  };
}

export function parseGameSave(raw: string | null): SavedGameState | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<SavedGameState>;
    if (!data || data.version !== 1 || !data.player) return null;
    const p = data.player;
    if (
      typeof p.x !== 'number' ||
      !Number.isFinite(p.x) ||
      typeof p.z !== 'number' ||
      !Number.isFinite(p.z) ||
      typeof p.hp !== 'number' ||
      !Number.isFinite(p.hp) ||
      p.hp <= 0
    ) {
      return null;
    }
    const weapon: WeaponMode = VALID_WEAPONS.includes(p.weapon) ? p.weapon : 'knife';
    return {
      version: 1,
      savedAt: typeof data.savedAt === 'number' ? data.savedAt : Date.now(),
      elapsedSeconds: typeof data.elapsedSeconds === 'number' && data.elapsedSeconds >= 0 ? data.elapsedSeconds : 0,
      kills: typeof data.kills === 'number' && data.kills >= 0 ? Math.floor(data.kills) : 0,
      damageTaken: typeof data.damageTaken === 'number' && data.damageTaken >= 0 ? data.damageTaken : 0,
      player: {
        x: Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, p.x)),
        y: typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : groundHeightAt(p.x, p.z),
        z: Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, p.z)),
        yaw: typeof p.yaw === 'number' && Number.isFinite(p.yaw) ? p.yaw : 0,
        pitch: typeof p.pitch === 'number' && Number.isFinite(p.pitch) ? Math.max(-1.05, Math.min(1.05, p.pitch)) : 0,
        hp: Math.max(1, Math.min(100, p.hp)),
        stamina: typeof p.stamina === 'number' && Number.isFinite(p.stamina) ? Math.max(0, Math.min(100, p.stamina)) : 100,
        crouching: Boolean(p.crouching),
        flashlightOn: typeof p.flashlightOn === 'boolean' ? p.flashlightOn : true,
        weapon,
        ammo: typeof p.ammo === 'number' && Number.isFinite(p.ammo) ? Math.max(0, Math.min(6, Math.floor(p.ammo))) : 6,
        reserveAmmo: typeof p.reserveAmmo === 'number' && Number.isFinite(p.reserveAmmo) ? Math.max(0, Math.floor(p.reserveAmmo)) : 12,
        bandages: typeof p.bandages === 'number' && Number.isFinite(p.bandages) ? Math.max(0, Math.floor(p.bandages)) : 1,
        bottles: typeof p.bottles === 'number' && Number.isFinite(p.bottles) ? Math.max(0, Math.floor(p.bottles)) : 2,
        batteries: typeof p.batteries === 'number' && Number.isFinite(p.batteries) ? Math.max(0, Math.min(3, Math.floor(p.batteries))) : 0,
        notesFound: Array.isArray(p.notesFound) ? p.notesFound.filter((id): id is string => typeof id === 'string') : [],
        radioActivated: Boolean(p.radioActivated),
        evacTimer: typeof p.evacTimer === 'number' && Number.isFinite(p.evacTimer) ? Math.max(0, Math.min(30, p.evacTimer)) : 30,
      },
      collectedPickupIds: Array.isArray(data.collectedPickupIds)
        ? data.collectedPickupIds.filter((id): id is string => typeof id === 'string')
        : [],
      creatures: Array.isArray(data.creatures)
        ? data.creatures.filter(
            (c) =>
              c &&
              typeof c.id === 'string' &&
              typeof c.x === 'number' &&
              typeof c.z === 'number' &&
              typeof c.hp === 'number'
          )
        : [],
    };
  } catch {
    return null;
  }
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  uiClickVolume: 0.75,
  sfxVolume: 0.85,
  ambientVolume: 0.7,
  voiceVolume: 0.9,
  lookSensitivity: 1.0,
  subtitlesEnabled: true,
  graphicsQuality: 'auto',
};

const VALID_QUALITY: GraphicsQuality[] = ['auto', 'low', 'high'];

export function clampGameSettings(partial?: Partial<GameSettings>): GameSettings {
  const clamp01 = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
  const sens =
    typeof partial?.lookSensitivity === 'number' && Number.isFinite(partial.lookSensitivity)
      ? Math.max(0.5, Math.min(2.0, partial.lookSensitivity))
      : DEFAULT_GAME_SETTINGS.lookSensitivity;
  const graphicsQuality: GraphicsQuality =
    partial?.graphicsQuality && VALID_QUALITY.includes(partial.graphicsQuality)
      ? partial.graphicsQuality
      : DEFAULT_GAME_SETTINGS.graphicsQuality;

  return {
    uiClickVolume: clamp01(partial?.uiClickVolume, DEFAULT_GAME_SETTINGS.uiClickVolume),
    sfxVolume: clamp01(partial?.sfxVolume, DEFAULT_GAME_SETTINGS.sfxVolume),
    ambientVolume: clamp01(partial?.ambientVolume, DEFAULT_GAME_SETTINGS.ambientVolume),
    voiceVolume: clamp01(partial?.voiceVolume, DEFAULT_GAME_SETTINGS.voiceVolume),
    lookSensitivity: sens,
    subtitlesEnabled:
      typeof partial?.subtitlesEnabled === 'boolean'
        ? partial.subtitlesEnabled
        : DEFAULT_GAME_SETTINGS.subtitlesEnabled,
    graphicsQuality,
  };
}

/**
 * Converts normalized device coordinates (ndcX, ndcY, ndcZ) from Three.js Vector3.project()
 * into viewport percentages (0..100), cleanly flipping & clamping behind-camera targets to screen edge.
 */
export function clampWaypointToViewport(
  ndcX: number,
  ndcY: number,
  ndcZ: number,
  distMeters: number
): { x: number; y: number; dist: number; inView: boolean; angleDeg: number } {
  let sx = ndcX;
  let sy = ndcY;
  const behind = ndcZ > 1 || ndcZ < -1;
  if (behind) {
    sx = -sx;
    sy = -sy;
    // Push strongly toward edge when behind camera
    const mag = Math.hypot(sx, sy) || 1;
    sx = (sx / mag) * 1.4;
    sy = (sy / mag) * 1.4;
  }

  const inBounds = !behind && Math.abs(sx) <= 0.9 && Math.abs(sy) <= 0.85;
  const edgePad = 0.88;
  let clampedX = sx;
  let clampedY = sy;
  if (!inBounds) {
    const scale = Math.max(Math.abs(sx) / edgePad, Math.abs(sy) / 0.78, 1);
    clampedX = sx / scale;
    clampedY = sy / scale;
  }

  // Convert NDC (-1..1, +Y up) -> CSS viewport % (0..100, +Y down)
  const pctX = Math.max(6, Math.min(94, (clampedX * 0.5 + 0.5) * 100));
  const pctY = Math.max(12, Math.min(86, (-clampedY * 0.5 + 0.5) * 100));
  const angleDeg = (Math.atan2(-clampedY, clampedX) * 180) / Math.PI;

  return {
    x: pctX,
    y: pctY,
    dist: Math.max(0, Math.round(distMeters)),
    inView: inBounds,
    angleDeg,
  };
}
