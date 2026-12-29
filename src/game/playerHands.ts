import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { WeaponMode } from './types';

interface FingerJoints {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
}

export interface PlayerHandsRig {
  root: THREE.Group;
  flashlightLight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  update: (params: {
    dt: number;
    time: number;
    walkDistance: number;
    speed: number;
    crouching: boolean;
    sprinting: boolean;
    flashlightOn: boolean;
    weapon: WeaponMode;
    attackPhase: 'idle' | 'windup' | 'active' | 'recovery';
    attackProgress: number;
    healProgress: number;
    reloadProgress: number; // 0 = idle, 0..1 active reload
    phoneOpen: boolean;
    threatLevel: number;
    recoilPulse: number;
    lookDeltaX: number;
    lookDeltaY: number;
    flashlightTogglePulse: number;
  }) => void;
  dispose: () => void;
}

/**
 * First-person viewmodel rig rendered inside a dedicated depth-cleared viewmodelScene
 * so hands and weapons NEVER clip through floors, cars, or walls when looking down.
 *
 * Shows ONE realistic bare right arm & hand by default (warm photographic skin texture,
 * pores, faint veins, sculpted dorsal tendons, curled fingers) matching survival-horror
 * minimalism. The bare left hand slides smoothly into frame ONLY when raising the
 * live GTA-5-style 3D smartphone GPS map or slapping a fresh pistol magazine in.
 */
export function createPlayerHands(
  worldCamera: THREE.PerspectiveCamera,
  viewmodelScene: THREE.Scene,
  textures: ProceduralTextureSet,
  phoneMapTexture: THREE.CanvasTexture,
  isSoftwareGl: boolean
): PlayerHandsRig {
  const root = new THREE.Group();
  viewmodelScene.add(root);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Photographic realistic human skin calibrated for moody overcast survival lighting
  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc99c82,
      map: textures.realSkinMap,
      bumpMap: textures.skinBump,
      bumpScale: 0.009,
      roughnessMap: textures.skinRoughness,
      roughness: 0.72,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.8,
      envMapIntensity: 0.25,
    })
  );

  // Subtle darker tone for inter-knuckle creases & dorsal tendon shadow definition
  const tendonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb6886e,
      map: textures.realSkinMap,
      bumpMap: textures.skinBump,
      bumpScale: 0.007,
      roughness: 0.7,
      metalness: 0.0,
      envMapIntensity: 0.22,
    })
  );

  // Subtle natural flush keratin fingernails (no glowing white sticker rectangles!)
  const nailMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb98b78,
      map: textures.nailMap,
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.32,
    })
  );

  const metalDarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2124,
      bumpMap: textures.knurledMetalBump,
      bumpScale: 0.018,
      roughness: 0.34,
      metalness: 0.9,
    })
  );

  const polymerGripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x191b1a,
      bumpMap: textures.knurledMetalBump,
      bumpScale: 0.022,
      roughness: 0.84,
      metalness: 0.08,
    })
  );

  const steelBladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2c8cc,
      roughness: 0.18,
      metalness: 0.94,
    })
  );

  const leatherMat = track(
    new THREE.MeshStandardMaterial({ color: 0x40291b, roughness: 0.78, metalness: 0.04 })
  );

  function buildFinger(lengthScale: number, thickness: number, isThumb = false): FingerJoints {
    const base = new THREE.Group();
    const l1 = 0.042 * lengthScale;
    const l2 = 0.032 * lengthScale;
    const l3 = 0.026 * lengthScale;

    // Prominent knuckle joint (slightly warmer/larger)
    const knuckle = new THREE.Mesh(
      track(new THREE.SphereGeometry(thickness * 1.12, 10, 8)),
      tendonMat
    );
    knuckle.scale.set(1.06, 0.95, 1.0);
    base.add(knuckle);

    const p1 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(thickness * 0.91, thickness * 1.04, l1, 10)),
      skinMat
    );
    p1.position.y = l1 / 2;
    base.add(p1);

    const mid = new THREE.Group();
    mid.position.y = l1;
    base.add(mid);

    const j2 = new THREE.Mesh(
      track(new THREE.SphereGeometry(thickness * 0.92, 9, 8)),
      tendonMat
    );
    mid.add(j2);

    const p2 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(thickness * 0.8, thickness * 0.92, l2, 10)),
      skinMat
    );
    p2.position.y = l2 / 2;
    mid.add(p2);

    const tip = new THREE.Group();
    tip.position.y = l2;
    mid.add(tip);

    tip.add(new THREE.Mesh(track(new THREE.SphereGeometry(thickness * 0.8, 9, 8)), skinMat));

    const p3 = new THREE.Mesh(
      track(new THREE.CylinderGeometry(thickness * 0.66, thickness * 0.82, l3, 10)),
      skinMat
    );
    p3.position.y = l3 / 2;
    tip.add(p3);

    const pulp = new THREE.Mesh(track(new THREE.SphereGeometry(thickness * 0.68, 9, 8)), skinMat);
    pulp.position.y = l3;
    pulp.scale.set(0.96, 1.06, 0.92);
    tip.add(pulp);

    const nail = new THREE.Mesh(
      track(new THREE.CylinderGeometry(thickness * 0.62, thickness * 0.68, l3 * 0.62, 8)),
      nailMat
    );
    nail.scale.set(1.0, 1.0, 0.28);
    nail.position.set(0, l3 * 0.72, isThumb ? -thickness * 0.56 : -thickness * 0.52);
    tip.add(nail);

    return { base, mid, tip };
  }

  function buildBareRealisticHand(side: 'left' | 'right') {
    const sign = side === 'left' ? -1 : 1;
    const handPivot = new THREE.Group();

    // Smooth organic bare forearm tapering seamlessly into wrist (zero hard step seam!)
    const forearm = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.039, 0.056, 0.44, 16)),
      skinMat
    );
    forearm.scale.set(1.16, 1.0, 0.72);
    forearm.position.set(0, -0.22, 0.006);
    handPivot.add(forearm);

    // Seamless wrist collar matching forearm top diameter exactly
    const wrist = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.04, 0.039, 0.068, 16)),
      skinMat
    );
    wrist.scale.set(1.16, 1.0, 0.72);
    wrist.position.set(0, -0.006, 0.006);
    handPivot.add(wrist);

    const ulnarBump = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.015, 8, 8)),
      tendonMat
    );
    ulnarBump.position.set(sign * 0.036, -0.006, 0.002);
    handPivot.add(ulnarBump);

    // Palm socket — child objects attached here stay anatomically seated inside the palm
    const palmSocket = new THREE.Group();
    palmSocket.position.set(0, 0.062, 0.026);
    handPivot.add(palmSocket);

    // Sculpted palm volume
    const palm = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 14, 12)), skinMat);
    palm.scale.set(0.92, 1.08, 0.36);
    palm.position.set(0, 0.058, 0.009);
    handPivot.add(palm);

    // Dorsal metacarpal bridge
    const backHand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.043, 0.045, 0.076, 12)),
      skinMat
    );
    backHand.scale.set(1.06, 1.0, 0.37);
    backHand.position.set(0, 0.056, 0.001);
    handPivot.add(backHand);

    // 4 visible dorsal tendons running toward the knuckles (just like the reference photo!)
    const knuckleXs = [-sign * 0.033, -sign * 0.011, sign * 0.013, sign * 0.034];
    for (let t = 0; t < 4; t++) {
      const tendonGeo = track(new THREE.CylinderGeometry(0.0042, 0.0052, 0.088, 6));
      const tendon = new THREE.Mesh(tendonGeo, tendonMat);
      tendon.position.set(knuckleXs[t] * 0.85, 0.058, -0.013);
      tendon.rotation.z = -knuckleXs[t] * 1.4;
      handPivot.add(tendon);
    }

    // Subtle dorsal blue vein ridge
    const veinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-sign * 0.014, 0.005, -0.015),
      new THREE.Vector3(-sign * 0.004, 0.038, -0.0165),
      new THREE.Vector3(sign * 0.012, 0.078, -0.014),
    ]);
    const veinGeo = track(new THREE.TubeGeometry(veinCurve, 8, 0.0028, 6, false));
    const veinMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x768582,
        roughness: 0.72,
        transparent: true,
        opacity: 0.42,
      })
    );
    handPivot.add(new THREE.Mesh(veinGeo, veinMat));

    // Thenar eminence (fleshy thumb muscle pad)
    const thumbPad = new THREE.Mesh(track(new THREE.SphereGeometry(0.026, 10, 8)), skinMat);
    thumbPad.scale.set(1.12, 1.42, 0.88);
    thumbPad.position.set(-sign * 0.04, 0.042, 0.022);
    handPivot.add(thumbPad);

    // 5 Articulated Fingers wrapping forward (+Z = palm front face)
    const thumb = buildFinger(0.84, 0.0124, true);
    thumb.base.position.set(-sign * 0.046, 0.045, 0.022);
    thumb.base.rotation.z = sign * 0.72;
    thumb.base.rotation.x = 0.25;
    handPivot.add(thumb.base);

    const index = buildFinger(1.03, 0.0102);
    index.base.position.set(-sign * 0.034, 0.107, 0.008);
    handPivot.add(index.base);

    const middle = buildFinger(1.12, 0.0106);
    middle.base.position.set(-sign * 0.011, 0.112, 0.006);
    handPivot.add(middle.base);

    const ring = buildFinger(1.01, 0.0098);
    ring.base.position.set(sign * 0.013, 0.108, 0.008);
    handPivot.add(ring.base);

    const pinky = buildFinger(0.79, 0.0086);
    pinky.base.position.set(sign * 0.035, 0.099, 0.01);
    handPivot.add(pinky.base);

    return {
      group: handPivot,
      palmSocket,
      fingers: { thumb, index, middle, ring, pinky },
    };
  }

  // --- LEFT BARE HAND: Hidden by default! Only rises for GTA-5 Smartphone GPS Map or Pistol Reload ---
  const leftHand = buildBareRealisticHand('left');
  leftHand.group.position.set(-0.22, -0.58, -0.34);
  leftHand.group.visible = false;
  root.add(leftHand.group);

  // Rugged GTA-5-Style 3D Smartphone seated directly in front of left palmSocket!
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(0.0, 0.068, 0.038);
  phoneGroup.rotation.set(0, 0, 0);
  const phoneBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.104, 0.184, 0.012)),
    metalDarkMat
  );
  phoneGroup.add(phoneBody);
  const phoneRim = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.11, 0.19, 0.008)),
    polymerGripMat
  );
  phoneRim.position.z = -0.002;
  phoneGroup.add(phoneRim);
  const screenMat = track(
    new THREE.MeshBasicMaterial({
      map: phoneMapTexture,
    })
  );
  const phoneScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.095, 0.166)),
    screenMat
  );
  phoneScreen.position.z = 0.007;
  phoneGroup.add(phoneScreen);
  const notch = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.028, 0.006, 0.002)),
    polymerGripMat
  );
  notch.position.set(0, 0.079, 0.008);
  phoneGroup.add(notch);
  // Subtle screen bounce glow lighting player's bare left hand
  const phoneLight = new THREE.PointLight(0x9be2c2, 0, 1.4, 2);
  phoneLight.position.set(0, 0.01, 0.16);
  phoneGroup.add(phoneLight);
  phoneGroup.visible = false;
  leftHand.palmSocket.add(phoneGroup);

  // Chest-mounted tactical flashlight SpotLight stays attached to WORLD camera (illuminates world!)
  const flashlightLight = new THREE.SpotLight(0xffe7b8, 3.6, 36, Math.PI / 5.4, 0.55, 1.5);
  flashlightLight.position.set(0.12, -0.14, -0.25);
  flashlightLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    flashlightLight.shadow.mapSize.set(512, 512);
    flashlightLight.shadow.bias = -0.0004;
  }
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, -0.08, -12);
  worldCamera.add(flashlightLight);
  worldCamera.add(flashlightTarget);
  flashlightLight.target = flashlightTarget;

  // --- RIGHT BARE HAND (Single natural hand reaching forward from bottom-right like reference photo!) ---
  const rightHand = buildBareRealisticHand('right');
  rightHand.group.position.set(0.24, -0.22, -0.4);
  rightHand.group.rotation.set(-1.08, 0.24, 0.34);
  root.add(rightHand.group);

  // Dedicated WeaponSocket aligned directly inside the palm pocket
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(-0.006, 0.008, 0.018);
  rightHand.palmSocket.add(weaponSocket);

  // 1) Survival Knife seated cleanly on top of palm with zero finger poke-through
  const knifeMesh = new THREE.Group();
  knifeMesh.position.set(-0.004, 0.014, 0.025);
  knifeMesh.rotation.set(0.14, -0.28, -0.14);
  const kGrip = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.016, 0.018, 0.135, 12)),
    leatherMat
  );
  knifeMesh.add(kGrip);
  const kPommel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.02, 0.019, 0.018, 10)),
    metalDarkMat
  );
  kPommel.position.y = -0.072;
  knifeMesh.add(kPommel);
  const kGuard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.068, 0.016, 0.022)),
    metalDarkMat
  );
  kGuard.position.y = 0.072;
  knifeMesh.add(kGuard);
  const kBlade = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, 0.2, 0.006)),
    steelBladeMat
  );
  kBlade.position.y = 0.178;
  knifeMesh.add(kBlade);
  const kSpine = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.009, 0.2, 0.008)),
    metalDarkMat
  );
  kSpine.position.set(-0.012, 0.178, 0);
  knifeMesh.add(kSpine);
  const kTip = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.017, 0.06, 4)),
    steelBladeMat
  );
  kTip.position.y = 0.305;
  kTip.rotation.y = Math.PI / 4;
  kTip.scale.z = 0.2;
  knifeMesh.add(kTip);
  weaponSocket.add(knifeMesh);

  // 2) Semi-Auto 9mm Pistol seated flush inside palm webbing (+ blowback slide + detachable magazine)
  const pistolMesh = new THREE.Group();
  pistolMesh.position.set(0.0, 0.026, 0.014);
  pistolMesh.rotation.set(Math.PI / 2, Math.PI, 0);

  const pGrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.034, 0.118, 0.052)),
    polymerGripMat
  );
  pGrip.rotation.x = 0.16;
  pistolMesh.add(pGrip);

  const pMag = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.026, 0.11, 0.042)),
    metalDarkMat
  );
  pMag.position.set(0, -0.012, -0.002);
  pMag.rotation.x = 0.16;
  pistolMesh.add(pMag);

  const pGuardBot = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.016, 0.008, 0.052)),
    metalDarkMat
  );
  pGuardBot.position.set(0, 0.022, 0.052);
  pistolMesh.add(pGuardBot);
  const pGuardFront = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.016, 0.038, 0.008)),
    metalDarkMat
  );
  pGuardFront.position.set(0, 0.04, 0.076);
  pistolMesh.add(pGuardFront);
  const pTrigger = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.01, 0.028, 0.008)),
    steelBladeMat
  );
  pTrigger.position.set(0, 0.042, 0.046);
  pTrigger.rotation.x = -0.25;
  pistolMesh.add(pTrigger);

  const pFrame = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.036, 0.03, 0.215)),
    polymerGripMat
  );
  pFrame.position.set(0, 0.068, 0.068);
  pistolMesh.add(pFrame);

  const pSlide = new THREE.Group();
  pSlide.position.set(0, 0.095, 0.068);
  const slideBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.038, 0.038, 0.222)),
    metalDarkMat
  );
  pSlide.add(slideBody);
  const rearSight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.032, 0.01, 0.014)),
    metalDarkMat
  );
  rearSight.position.set(0, 0.023, -0.095);
  pSlide.add(rearSight);
  const sightDotMat = track(new THREE.MeshBasicMaterial({ color: 0xaef2c2 }));
  const dotL = new THREE.Mesh(track(new THREE.CircleGeometry(0.003, 6)), sightDotMat);
  dotL.position.set(-0.009, 0.024, -0.103);
  dotL.rotation.y = Math.PI;
  pSlide.add(dotL);
  const dotR = new THREE.Mesh(track(new THREE.CircleGeometry(0.003, 6)), sightDotMat);
  dotR.position.set(0.009, 0.024, -0.103);
  dotR.rotation.y = Math.PI;
  pSlide.add(dotR);
  const frontSight = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.008, 0.012, 0.012)),
    sightDotMat
  );
  frontSight.position.set(0, 0.024, 0.1);
  pSlide.add(frontSight);
  pistolMesh.add(pSlide);

  const pMuzzleCone = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.06, 0.18, 8)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd07a, transparent: true, opacity: 0.9 }))
  );
  pMuzzleCone.rotation.x = Math.PI / 2;
  pMuzzleCone.position.set(0, 0.095, 0.25);
  pMuzzleCone.visible = false;
  pistolMesh.add(pMuzzleCone);
  const pMuzzleFlash = new THREE.PointLight(0xffb454, 0, 6, 2);
  pMuzzleFlash.position.set(0, 0.095, 0.28);
  pistolMesh.add(pMuzzleFlash);
  pistolMesh.visible = false;
  weaponSocket.add(pistolMesh);

  // 3) Sterile Bandage Roll
  const bandageMesh = new THREE.Group();
  bandageMesh.position.set(0, 0.012, 0.025);
  const bRoll = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.038, 0.038, 0.076, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xe3dfd4, roughness: 0.92 }))
  );
  bRoll.rotation.z = Math.PI / 2;
  bandageMesh.add(bRoll);
  bandageMesh.visible = false;
  weaponSocket.add(bandageMesh);

  function poseFinger(f: FingerJoints, c1: number, c2: number, c3: number, spread = 0) {
    f.base.rotation.x = c1;
    f.base.rotation.z = spread;
    f.mid.rotation.x = c2;
    f.tip.rotation.x = c3;
  }

  let swayX = 0;
  let swayY = 0;
  let leftRaiseBlend = 0; // 0 = hidden cleanly off-screen, 1 = raised (phone or reload)
  let phoneBlend = 0;

  return {
    root,
    flashlightLight,
    flashlightTarget,
    update: ({
      dt,
      time,
      walkDistance,
      speed,
      crouching,
      sprinting,
      flashlightOn,
      weapon,
      attackPhase,
      attackProgress,
      healProgress,
      reloadProgress,
      phoneOpen,
      threatLevel,
      recoilPulse,
      lookDeltaX,
      lookDeltaY,
    }) => {
      const damp = 1 - Math.exp(-9 * dt);
      swayX += (THREE.MathUtils.clamp(-lookDeltaX * 0.0022, -0.045, 0.045) - swayX) * damp;
      swayY += (THREE.MathUtils.clamp(lookDeltaY * 0.002, -0.04, 0.04) - swayY) * damp;

      // Left hand ONLY appears during live smartphone GPS map or pistol reload!
      const isReloadingPistol = reloadProgress > 0 && weapon === 'pistol' && !phoneOpen;
      const wantLeftHand = phoneOpen || isReloadingPistol;
      // Snappy response even under software WebGL frame cadence
      const raiseRate = wantLeftHand ? 24 : 18;
      leftRaiseBlend += ((wantLeftHand ? 1 : 0) - leftRaiseBlend) * Math.min(1, 1 - Math.exp(-raiseRate * dt));
      if (phoneOpen && leftRaiseBlend < 0.35) leftRaiseBlend = 0.35;
      phoneBlend += ((phoneOpen ? 1 : 0) - phoneBlend) * Math.min(1, 1 - Math.exp(-22 * dt));
      if (phoneOpen && phoneBlend < 0.5) phoneBlend = 0.5;

      const bobAmp = Math.min(speed / 5, 1) * (sprinting ? 0.028 : crouching ? 0.008 : 0.014);
      const bobX = Math.cos(walkDistance * 1.45) * bobAmp;
      const bobY = Math.abs(Math.sin(walkDistance * 1.45)) * bobAmp * 1.1;
      const breathY = Math.sin(time * 1.9) * 0.005;

      root.position.set(swayX + bobX, swayY - bobY + breathY + (crouching ? 0.032 : 0), 0);

      // Flashlight beam mounted on player shoulder/chest keeps working naturally!
      flashlightLight.intensity = flashlightOn
        ? 3.6 + Math.sin(time * 11) * 0.08 * (1 + threatLevel)
        : 0;

      const tension = threatLevel * 0.14;
      const breathCurl = Math.sin(time * 2.1) * 0.032;

      // --- LEFT BARE HAND (ONLY visible when raised for Phone GPS or Reload!) ---
      leftHand.group.visible = leftRaiseBlend > 0.02;
      const showPhone = phoneBlend > 0.15;
      phoneGroup.visible = showPhone;
      phoneLight.intensity = showPhone ? phoneBlend * 0.85 : 0;

      if (leftHand.group.visible) {
        if (phoneOpen || phoneBlend >= 0.05) {
          const phoneX = -0.175;
          const phoneY = -0.095 + Math.sin(time * 2.4) * 0.004;
          const phoneZ = -0.39;
          leftHand.group.position.set(
            THREE.MathUtils.lerp(-0.24, phoneX, leftRaiseBlend),
            THREE.MathUtils.lerp(-0.56, phoneY, leftRaiseBlend),
            THREE.MathUtils.lerp(-0.34, phoneZ, leftRaiseBlend)
          );
          leftHand.group.rotation.set(
            THREE.MathUtils.lerp(0.65, 0.06, leftRaiseBlend),
            THREE.MathUtils.lerp(0.18, 0.22, leftRaiseBlend),
            THREE.MathUtils.lerp(-0.18, -0.04, leftRaiseBlend)
          );
          const thumbTap = Math.sin(time * 1.4) * 0.035;
          poseFinger(leftHand.fingers.thumb, 0.42 + thumbTap, 0.58, 0.28, -0.35);
          poseFinger(leftHand.fingers.index, -0.06, 0.25, 0.2, -0.08);
          poseFinger(leftHand.fingers.middle, -0.08, 0.28, 0.2, -0.02);
          poseFinger(leftHand.fingers.ring, -0.1, 0.28, 0.22, 0.02);
          poseFinger(leftHand.fingers.pinky, -0.12, 0.3, 0.22, 0.06);
        } else {
          // Reload magazine slap under pistol grip
          const ins = Math.sin(reloadProgress * Math.PI);
          leftHand.group.position.set(0.06, -0.4 + ins * 0.16, -0.4);
          leftHand.group.rotation.set(0.95, -0.38, 0.25);
          poseFinger(leftHand.fingers.thumb, 0.55, 0.5, 0.28, -0.5);
          poseFinger(leftHand.fingers.index, 1.05, 1.1, 0.85, -0.06);
          poseFinger(leftHand.fingers.middle, 1.12, 1.18, 0.9, 0);
          poseFinger(leftHand.fingers.ring, 1.16, 1.2, 0.92, 0.04);
          poseFinger(leftHand.fingers.pinky, 1.18, 1.22, 0.94, 0.08);
        }
      }

      // --- SINGLE RIGHT BARE HAND & WEAPON SOCKETS ---
      knifeMesh.visible = weapon === 'knife';
      pistolMesh.visible = weapon === 'pistol';
      bandageMesh.visible = weapon === 'bandage';

      let rx = 0.25;
      let ry = -0.23;
      let rz = -0.4;
      let rRotX = -1.1;
      let rRotY = 0.2;
      let rRotZ = 0.3;

      if (weapon === 'pistol') {
        rx = phoneOpen ? 0.29 : 0.21;
        ry = (phoneOpen ? -0.22 : -0.19) + recoilPulse * 0.055;
        rz = -0.4 + recoilPulse * 0.075;
        rRotX = -Math.PI / 2 + 0.08 + recoilPulse * 0.26;
        rRotY = phoneOpen ? 0.12 : 0.04;
        rRotZ = phoneOpen ? 0.16 : 0.05;

        if (reloadProgress > 0) {
          const tilt = Math.sin(reloadProgress * Math.PI);
          rx += tilt * 0.04;
          ry -= tilt * 0.05;
          rRotZ -= tilt * 0.6;
          rRotX += tilt * 0.2;
          const magDrop =
            reloadProgress < 0.45
              ? reloadProgress / 0.45
              : reloadProgress < 0.78
                ? 1 - (reloadProgress - 0.45) / 0.33
                : 0;
          pMag.position.y = -0.012 - magDrop * 0.14;
          pSlide.position.z =
            reloadProgress > 0.78
              ? 0.068 - Math.sin(((reloadProgress - 0.78) / 0.22) * Math.PI) * 0.048
              : 0.068;
        } else {
          pMag.position.y = -0.012;
          pSlide.position.z = 0.068 - recoilPulse * 0.048;
        }

        const firing = recoilPulse > 0.65;
        pMuzzleFlash.intensity = firing ? 8.5 * (recoilPulse - 0.55) : 0;
        pMuzzleCone.visible = firing;
        pMuzzleCone.rotation.z = time * 42;
        pTrigger.rotation.x = -0.25 + recoilPulse * 0.45;

        const trig = recoilPulse * 0.42;
        poseFinger(rightHand.fingers.thumb, 0.62, 0.56, 0.35, 0.38);
        poseFinger(rightHand.fingers.index, 0.72 + trig, 0.85 + trig * 0.5, 0.55, -0.02);
        poseFinger(rightHand.fingers.middle, 1.52 + tension, 1.5, 1.18, 0);
        poseFinger(rightHand.fingers.ring, 1.56 + tension, 1.52, 1.22, -0.02);
        poseFinger(rightHand.fingers.pinky, 1.58 + tension, 1.54, 1.25, -0.04);
      } else if (weapon === 'knife') {
        // Natural bare-arm diagonal reaching angle matching the reference hand photo!
        rx = phoneOpen ? 0.3 : 0.24;
        ry = phoneOpen ? -0.25 : -0.22;
        rz = -0.38;
        rRotX = -1.08;
        rRotY = -0.24;
        rRotZ = 0.28;

        if (attackPhase === 'windup') {
          rx += attackProgress * 0.14;
          ry += attackProgress * 0.16;
          rRotZ -= attackProgress * 0.66;
          rRotX -= attackProgress * 0.3;
        } else if (attackPhase === 'active') {
          rx -= attackProgress * 0.38;
          ry -= attackProgress * 0.08;
          rz -= Math.sin(attackProgress * Math.PI) * 0.18;
          rRotZ += attackProgress * 1.22;
          rRotX += attackProgress * 0.44;
        } else if (attackPhase === 'recovery') {
          const back = 1 - attackProgress;
          rx -= back * 0.24;
          rRotZ += back * 0.52;
        }
        // Tight realistic grip curl around knife handle with thumb bracing guard
        poseFinger(rightHand.fingers.thumb, 0.58, 0.38, 0.2, 0.52);
        poseFinger(rightHand.fingers.index, 1.28 + tension + breathCurl, 1.32, 0.98, 0.06);
        poseFinger(rightHand.fingers.middle, 1.34 + tension, 1.36, 1.02, 0);
        poseFinger(rightHand.fingers.ring, 1.36 + tension, 1.38, 1.04, -0.04);
        poseFinger(rightHand.fingers.pinky, 1.38 + tension, 1.4, 1.06, -0.08);
      } else {
        const wrapWave = Math.sin(healProgress * Math.PI * 3);
        rx = 0.22 - healProgress * 0.26 + wrapWave * 0.04;
        ry = -0.24 + healProgress * 0.1;
        rz = -0.42;
        poseFinger(rightHand.fingers.thumb, 0.42, 0.35, 0.2, 0.58);
        poseFinger(rightHand.fingers.index, 0.92, 0.88, 0.6, 0.08);
        poseFinger(rightHand.fingers.middle, 0.96, 0.92, 0.64, 0);
        poseFinger(rightHand.fingers.ring, 0.98, 0.94, 0.66, -0.05);
        poseFinger(rightHand.fingers.pinky, 1.02, 0.96, 0.7, -0.1);
      }

      rightHand.group.position.set(rx, ry, rz);
      rightHand.group.rotation.set(rRotX, rRotY, rRotZ);
    },
    dispose: () => {
      viewmodelScene.remove(root);
      worldCamera.remove(flashlightLight);
      worldCamera.remove(flashlightTarget);
      disposables.forEach((d) => d.dispose());
    },
  };
}
