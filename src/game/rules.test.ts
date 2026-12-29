import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ATTACK_TOKENS,
  applyDamageToCreature,
  checkVictoryOrDefeat,
  clampGameSettings,
  clampWaypointToViewport,
  computeNoiseLevel,
  createInitialPlayer,
  findNearbyPickup,
  getChapterForState,
  getWaterDepthAt,
  isZteBladeA73UserAgent,
  parseGameSave,
  resolveCircleAABB,
  serializeGameSave,
  stepCreatures,
  stepPlayer,
} from './rules';
import { buildWorldColliders, createInitialCreatures, createInitialPickups } from './worldData';
import type { InputState } from './types';

const idleInput: InputState = {
  forward: 0,
  right: 0,
  sprint: false,
  crouchToggleJustPressed: false,
  flashlightJustPressed: false,
  attackJustPressed: false,
  interactJustPressed: false,
  throwJustPressed: false,
  reloadJustPressed: false,
  weaponSwitch: null,
};

test('noise scales accurately with stealth, sprint, water, and gunfire', () => {
  const crouchQuiet = computeNoiseLevel(2.0, true, false, false, false);
  const walkDry = computeNoiseLevel(3.5, false, false, false, false);
  const walkWater = computeNoiseLevel(3.5, false, false, true, false);
  const sprintWater = computeNoiseLevel(6.0, false, true, true, false);
  const gunshot = computeNoiseLevel(0, true, false, false, true);

  assert.ok(crouchQuiet < walkDry);
  assert.ok(walkDry < walkWater);
  assert.ok(walkWater < sprintWater);
  assert.equal(gunshot, 1.0);
});

test('water depth detects flooded plaza accurately', () => {
  assert.equal(getWaterDepthAt(0, 32), 0); // spawn avenue is dry
  assert.ok(getWaterDepthAt(0, 0) > 0.1); // center plaza is flooded
});

test('circle-AABB collision slides player out of buildings', () => {
  const colliders = buildWorldColliders();
  const b = colliders[0]; // b_sw_1 building
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const pushed = resolveCircleAABB(b.maxX - 0.1, cz, 0.42, colliders);
  assert.ok(pushed.x >= b.maxX + 0.41, `Expected push outside maxX=${b.maxX}, got ${pushed.x}`);
  assert.ok(Number.isFinite(cx));
});

test('chapter progression updates cleanly as batteries are collected and radio activates', () => {
  const p = createInitialPlayer();
  assert.equal(getChapterForState(p).chapter, 1);
  p.batteries = 1;
  assert.equal(getChapterForState(p).chapter, 2);
  p.batteries = 2;
  assert.equal(getChapterForState(p).chapter, 3);
  p.batteries = 3;
  assert.equal(getChapterForState(p).chapter, 4);
  p.radioActivated = true;
  assert.equal(getChapterForState(p).chapter, 4);
  assert.ok(getChapterForState(p).objectiveText.includes('30'));
});

test('enemy attack token pool caps concurrent attackers', () => {
  const p = createInitialPlayer();
  p.x = 0;
  p.z = 0;
  const creatures = createInitialCreatures().slice(0, 4);
  for (const c of creatures) {
    c.x = 1.0;
    c.z = 0.5;
    c.alertLevel = 1.0;
    c.attackCooldown = 0;
  }
  stepCreatures(creatures, p, [], [], 0.05);
  const tokensHeld = creatures.filter((c) => c.hasToken).length;
  assert.ok(tokensHeld <= MAX_ATTACK_TOKENS, `Expected <= ${MAX_ATTACK_TOKENS} tokens, got ${tokensHeld}`);
});

test('distraction bottle lures clicker toward thrown sound position', () => {
  const p = createInitialPlayer();
  p.x = 0;
  p.z = 30;
  const creatures = createInitialCreatures();
  const clicker = creatures.find((c) => c.kind === 'clicker')!;
  const bottleX = clicker.x + 8;
  const distractions = [{ x: bottleX, z: clicker.z, radius: 22, timer: 4 }];
  stepCreatures([clicker], p, [], distractions, 0.05);
  assert.equal(clicker.state, 'investigate');
  assert.equal(clicker.targetX, bottleX);
});

test('damage, kill, healing, victory, and defeat conditions work cleanly', () => {
  const p = createInitialPlayer();
  p.hp = 50;
  p.bandages = 1;
  p.healTimer = 0.02;
  stepPlayer(p, idleInput, [], 0.05);
  assert.equal(p.hp, 92);
  assert.equal(p.bandages, 0);

  const c = createInitialCreatures()[0];
  const died = applyDamageToCreature(c, 500, p.x, p.z);
  assert.equal(died, true);
  assert.equal(c.state, 'dead');

  p.hp = 0;
  assert.equal(checkVictoryOrDefeat(p), 'defeat');

  p.hp = 100;
  p.radioActivated = true;
  p.evacTimer = 0;
  assert.equal(checkVictoryOrDefeat(p), 'victory');
});

test('findNearbyPickup locates battery right ahead on route', () => {
  const p = createInitialPlayer();
  const pickups = createInitialPickups();
  const bat1 = pickups.find((i) => i.id === 'bat_1')!;
  p.x = bat1.x + 1.0;
  p.z = bat1.z;
  const found = findNearbyPickup(p, pickups);
  assert.equal(found?.id, 'bat_1');
});

test('ZTE Blade A73 device detection matches expected variants only', () => {
  assert.equal(isZteBladeA73UserAgent('Mozilla/5.0 (Linux; Android 13; ZTE Blade A73)'), true);
  assert.equal(isZteBladeA73UserAgent('Mozilla/5.0 (Linux; Android 13; ZTE A73 5G)'), true);
  assert.equal(isZteBladeA73UserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false);
  assert.equal(isZteBladeA73UserAgent(''), false);
});

test('auto-save serializes and restores state safely while rejecting invalid data', () => {
  const p = createInitialPlayer();
  p.x = 5.5;
  p.z = -3.2;
  p.hp = 68;
  p.batteries = 2;
  p.notesFound = ['note_1'];
  const pickups = createInitialPickups();
  pickups[0].collected = true;
  const creatures = createInitialCreatures();
  creatures[0].hp = 12;

  const saved = serializeGameSave({
    player: p,
    pickups,
    creatures,
    elapsedSeconds: 84.3,
    kills: 2,
    damageTaken: 32,
    nowMs: 123456,
  });
  const parsed = parseGameSave(JSON.stringify(saved));
  assert.ok(parsed);
  assert.equal(parsed.player.x, 5.5);
  assert.equal(parsed.player.hp, 68);
  assert.equal(parsed.player.batteries, 2);
  assert.deepEqual(parsed.player.notesFound, ['note_1']);
  assert.ok(parsed.collectedPickupIds.includes(pickups[0].id));
  assert.equal(parsed.creatures[0].hp, 12);

  // Reject corrupted, dead-player, or wrong-version saves
  assert.equal(parseGameSave('{invalid'), null);
  assert.equal(parseGameSave(JSON.stringify({ ...saved, version: 2 })), null);
  assert.equal(parseGameSave(JSON.stringify({ ...saved, player: { ...saved.player, hp: 0 } })), null);
});

test('clampGameSettings clamps audio volumes, sensitivity, and graphics quality safely', () => {
  const s = clampGameSettings({
    uiClickVolume: 1.8,
    sfxVolume: -0.4,
    ambientVolume: 0.5,
    voiceVolume: Number.NaN,
    lookSensitivity: 5,
    subtitlesEnabled: false,
    graphicsQuality: 'low',
  });
  assert.equal(s.uiClickVolume, 1);
  assert.equal(s.sfxVolume, 0);
  assert.equal(s.ambientVolume, 0.5);
  assert.equal(s.voiceVolume, 0.9);
  assert.equal(s.lookSensitivity, 2.0);
  assert.equal(s.subtitlesEnabled, false);
  assert.equal(s.graphicsQuality, 'low');
});

test('clampWaypointToViewport maps front targets inside view and flips behind-camera targets to edge', () => {
  const front = clampWaypointToViewport(0, 0.2, 0.5, 18.4);
  assert.equal(front.inView, true);
  assert.equal(front.dist, 18);
  assert.ok(front.x > 49 && front.x < 51);
  assert.ok(front.y < 42 && front.y > 38);

  const behind = clampWaypointToViewport(0.2, 0.1, 1.2, 22);
  assert.equal(behind.inView, false);
  assert.ok(behind.x <= 6 || behind.x >= 94 || behind.y <= 12 || behind.y >= 86);
});
