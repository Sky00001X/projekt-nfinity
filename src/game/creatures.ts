import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { CreatureEntity } from './types';
import { groundHeightAt } from './worldData';

export interface CreatureVisualRig {
  id: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  calfL: THREE.Group;
  calfR: THREE.Group;
  jawPivot: THREE.Group | null;
  glowMeshes: THREE.Mesh[];
  hitMats: THREE.MeshStandardMaterial[];
  baseEmissives: number[];
}

export interface CreaturesManager {
  group: THREE.Group;
  rigs: Map<string, CreatureVisualRig>;
  update: (creatures: CreatureEntity[], time: number) => void;
  dispose: () => void;
}

export function createCreaturesManager(
  creatures: CreatureEntity[],
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): CreaturesManager {
  const group = new THREE.Group();
  const rigs = new Map<string, CreatureVisualRig>();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );

  // Scalloped organic Cordyceps coral petal shape (beveled shelf fungus!)
  const makeFungusPetalShape = (w: number, len: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(-w * 0.72, len * 0.35, -w * 0.56, len * 0.78);
    s.quadraticCurveTo(-w * 0.25, len * 1.05, 0, len * 0.94);
    s.quadraticCurveTo(w * 0.25, len * 1.05, w * 0.56, len * 0.78);
    s.quadraticCurveTo(w * 0.72, len * 0.35, 0, 0);
    return s;
  };

  const sharedPetalGeo = track(
    new THREE.ExtrudeGeometry(makeFungusPetalShape(0.18, 0.22), {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 8,
    })
  );

  // Anatomical torso lathe profile (emaciated waist -> flaring ribcage -> hunched collar)
  const makeTorsoProfile = (bulk: number) => [
    new THREE.Vector2(0.01, -0.02),
    new THREE.Vector2(0.16 * bulk, 0.0),
    new THREE.Vector2(0.145 * bulk, 0.14),
    new THREE.Vector2(0.195 * bulk, 0.32),
    new THREE.Vector2(0.245 * bulk, 0.5),
    new THREE.Vector2(0.215 * bulk, 0.62),
    new THREE.Vector2(0.09 * bulk, 0.68),
    new THREE.Vector2(0.01, 0.69),
  ];

  const toothMat = track(
    new THREE.MeshStandardMaterial({ color: 0xbfb499, roughness: 0.36, metalness: 0.05 })
  );
  const mouthCavityMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1c0808, roughness: 0.28, metalness: 0.0 })
  );

  for (const c of creatures) {
    const isBrute = c.kind === 'brute';
    const isClicker = c.kind === 'clicker';
    const scale = isBrute ? 1.38 : isClicker ? 1.06 : 0.96;
    const bulk = isBrute ? 1.35 : isClicker ? 0.96 : 0.88;

    const root = new THREE.Group();
    root.position.set(c.x, groundHeightAt(c.x, c.z), c.z);

    // Real photographic necrotic veined fungal flesh + strong bump depth!
    const fleshMat = track(
      new THREE.MeshStandardMaterial({
        color: isBrute ? 0x8f8377 : isClicker ? 0xc2b5a8 : 0xa1a69e,
        map: textures.infectedFleshMap,
        bumpMap: textures.infectedFleshMap,
        bumpScale: 0.075,
        roughness: 0.58,
        metalness: 0.06,
      })
    );

    const clothMat = track(
      new THREE.MeshStandardMaterial({
        color: isBrute ? 0x2a2f26 : isClicker ? 0x3b332d : 0x2c3538,
        map: textures.jacketMap,
        bumpMap: textures.jacketBump,
        bumpScale: 0.04,
        roughness: 0.94,
        metalness: 0.0,
      })
    );

    // Glossy wet Cordyceps coral fruiting bodies
    const fungusMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.fungusMap,
        bumpMap: textures.fungusBump,
        bumpScale: 0.095,
        roughness: 0.34,
        metalness: 0.1,
      })
    );

    const sporeGlowMat = track(
      new THREE.MeshStandardMaterial({
        color: isClicker ? 0xc86432 : isBrute ? 0xe08f34 : 0x8f9c42,
        emissive: isClicker ? 0x4f1808 : isBrute ? 0x5c2b08 : 0x2a360c,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );

    const hitMats = [fleshMat, clothMat, fungusMat, sporeGlowMat];
    const baseEmissives = hitMats.map((m) => m.emissiveIntensity);
    const glowMeshes: THREE.Mesh[] = [];

    // Grounded contact shadow disc
    const sh = new THREE.Mesh(
      track(new THREE.CircleGeometry(isBrute ? 1.15 : 0.78, 16)),
      shadowMat
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    root.add(sh);

    const bodyPivot = new THREE.Group();
    bodyPivot.scale.setScalar(scale);
    root.add(bodyPivot);

    // --- KNEE-JOINTED LEGS (thigh -> kneecap -> gaunt calf -> foot) ---
    const buildLeg = (side: number) => {
      const hip = new THREE.Group();
      hip.position.set(side * (isBrute ? 0.22 : 0.16), 0.86, 0);

      const thigh = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.115 * bulk, 0.088 * bulk, 0.44, 10)),
        clothMat
      );
      thigh.position.y = -0.22;
      thigh.castShadow = !isSoftwareGl;
      hip.add(thigh);

      const calfPivot = new THREE.Group();
      calfPivot.position.set(0, -0.44, 0);
      hip.add(calfPivot);

      const knee = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.086 * bulk, 8, 8)),
        fleshMat
      );
      calfPivot.add(knee);

      const shin = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.078 * bulk, 0.056 * bulk, 0.42, 10)),
        fleshMat
      );
      shin.position.y = -0.21;
      shin.castShadow = !isSoftwareGl;
      calfPivot.add(shin);

      // Elongated gaunt barefoot
      const foot = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.1 * bulk, 0.065, 0.24)),
        fleshMat
      );
      foot.position.set(0, -0.41, -0.05);
      calfPivot.add(foot);

      return { hip, calfPivot };
    };

    const legLObj = buildLeg(-1);
    const legRObj = buildLeg(1);
    bodyPivot.add(legLObj.hip);
    bodyPivot.add(legRObj.hip);

    // --- SCULPTED PELVIS, HUNCHED RIBCAGE TORSO & TORN CLOTH SHREDS ---
    const pelvis = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.22 * bulk, 12, 10)),
      clothMat
    );
    pelvis.scale.set(1.12, 0.72, 0.82);
    pelvis.position.set(0, 0.88, 0);
    bodyPivot.add(pelvis);

    // Hanging tattered rag strips around waist
    for (let t = 0; t < 6; t++) {
      const ang = (t / 6) * Math.PI * 2;
      const rag = new THREE.Mesh(
        track(new THREE.ConeGeometry(0.11 * bulk, 0.34, 4)),
        clothMat
      );
      rag.position.set(Math.cos(ang) * 0.19 * bulk, 0.74, Math.sin(ang) * 0.14 * bulk);
      rag.rotation.x = Math.PI + (t % 2 === 0 ? 0.12 : -0.1);
      rag.rotation.z = Math.cos(ang) * 0.18;
      bodyPivot.add(rag);
    }

    const torsoGeo = track(new THREE.LatheGeometry(makeTorsoProfile(bulk), 14));
    torsoGeo.scale(1.06, 1.0, 0.78);
    const torso = new THREE.Mesh(torsoGeo, isClicker ? fleshMat : fleshMat);
    torso.position.set(0, 0.9, -0.02);
    torso.rotation.x = isBrute ? 0.28 : 0.42;
    torso.castShadow = !isSoftwareGl;
    bodyPivot.add(torso);

    // Torn vest shred draped over one shoulder (adds huge human-horror silhouette realism!)
    const vestShred = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.225 * bulk, 0.165 * bulk, 0.38, 10, 1, true, -0.8, 3.2)),
      clothMat
    );
    vestShred.position.set(0, 1.15, -0.04);
    vestShred.rotation.x = isBrute ? 0.28 : 0.42;
    bodyPivot.add(vestShred);

    // Protruding anatomical ribcage arcs across emaciated chest
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.165 * bulk - r * 0.012, 0.015, 6, 12, Math.PI * 0.85)),
        fleshMat
      );
      rib.position.set(0, 1.24 - r * 0.068, -0.14 - r * 0.01);
      rib.rotation.set(Math.PI / 2 + 0.38, 0, Math.PI * 0.075);
      bodyPivot.add(rib);
    }

    // Protruding dorsal spine vertebrae & pulsing Cordyceps spore sacs along hunched back
    for (let s = 0; s < (isBrute ? 6 : 5); s++) {
      const vert = new THREE.Mesh(
        track(new THREE.ConeGeometry(isBrute ? 0.065 : 0.036, isBrute ? 0.18 : 0.1, 6)),
        fungusMat
      );
      vert.position.set(0, 1.05 + s * 0.095, 0.14 + Math.sin(s * 0.6) * 0.05);
      vert.rotation.x = 1.25;
      bodyPivot.add(vert);

      if (s % 2 === 0 || isBrute) {
        const sac = new THREE.Mesh(
          track(new THREE.SphereGeometry(isBrute ? 0.115 : 0.055, 8, 8)),
          sporeGlowMat
        );
        sac.position.set(
          (s % 2 === 0 ? -1 : 1) * (isBrute ? 0.18 : 0.09),
          1.12 + s * 0.09,
          isBrute ? 0.2 : 0.11
        );
        bodyPivot.add(sac);
        glowMeshes.push(sac);
      }
    }

    // Thick layered armored fungal shoulder plates on Brute
    if (isBrute) {
      for (const sx of [-0.36, 0.36]) {
        const shoulderArmor = new THREE.Mesh(
          track(new THREE.DodecahedronGeometry(0.26, 1)),
          fungusMat
        );
        shoulderArmor.scale.set(1.25, 0.82, 1.12);
        shoulderArmor.position.set(sx, 1.5, -0.02);
        bodyPivot.add(shoulderArmor);
      }
    }

    // --- ELBOW-JOINTED ARMS WITH GNARLED 5-CLAW HANDS ---
    const upperLen = isBrute ? 0.44 : 0.38;
    const foreLen = isBrute ? 0.46 : 0.4;
    const clawGeo = track(new THREE.ConeGeometry(0.014, 0.13, 5));
    clawGeo.rotateX(-Math.PI / 2);

    const buildArm = (side: number) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * (isBrute ? 0.38 : 0.28), 1.46, -0.1);

      const deltoid = new THREE.Mesh(
        track(new THREE.SphereGeometry(isBrute ? 0.145 : 0.095, 10, 8)),
        fleshMat
      );
      shoulder.add(deltoid);

      const upperArm = new THREE.Mesh(
        track(new THREE.CylinderGeometry(isBrute ? 0.11 : 0.072, isBrute ? 0.092 : 0.056, upperLen, 10)),
        fleshMat
      );
      upperArm.position.y = -upperLen / 2;
      upperArm.castShadow = !isSoftwareGl;
      shoulder.add(upperArm);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.set(0, -upperLen, 0);
      shoulder.add(forearmPivot);

      const elbow = new THREE.Mesh(
        track(new THREE.SphereGeometry(isBrute ? 0.09 : 0.058, 8, 8)),
        fleshMat
      );
      forearmPivot.add(elbow);

      const foreArm = new THREE.Mesh(
        track(new THREE.CylinderGeometry(isBrute ? 0.088 : 0.054, isBrute ? 0.068 : 0.04, foreLen, 10)),
        fleshMat
      );
      foreArm.position.y = -foreLen / 2;
      foreArm.castShadow = !isSoftwareGl;
      forearmPivot.add(foreArm);

      // Gnarled elongated hand with 4 curved claws + thumb claw
      const palm = new THREE.Mesh(
        track(new THREE.SphereGeometry(isBrute ? 0.085 : 0.058, 8, 8)),
        fleshMat
      );
      palm.scale.set(0.95, 1.25, 0.58);
      palm.position.set(0, -foreLen - 0.05, 0);
      forearmPivot.add(palm);

      for (let f = 0; f < 4; f++) {
        const cl = new THREE.Mesh(clawGeo, toothMat);
        cl.position.set((f - 1.5) * (isBrute ? 0.036 : 0.024), -foreLen - 0.11, -0.045);
        cl.rotation.x = 0.35 + f * 0.05;
        forearmPivot.add(cl);
      }

      return { shoulder, forearmPivot };
    };

    const armLObj = buildArm(-1);
    const armRObj = buildArm(1);
    bodyPivot.add(armLObj.shoulder);
    bodyPivot.add(armRObj.shoulder);

    // --- HEAD PIVOT: Organic Skull, Neck Tendons, Jaw/Teeth & Cordyceps Bloom ---
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.62, -0.22);
    bodyPivot.add(headPivot);

    // Gaunt sinewy neck connecting torso to head
    const neck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.082 * bulk, 0.1 * bulk, 0.18, 10)),
      fleshMat
    );
    neck.position.set(0, -0.1, 0.06);
    neck.rotation.x = 0.32;
    headPivot.add(neck);

    const skull = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.165, 14, 12)),
      fleshMat
    );
    skull.scale.set(0.88, 1.12, 1.05);
    headPivot.add(skull);

    // Prominent gaunt cheekbones & brow ridge
    const brow = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.24, 0.055, 0.1)),
      fleshMat
    );
    brow.position.set(0, 0.065, -0.13);
    headPivot.add(brow);

    let jawPivot: THREE.Group | null = null;

    if (isClicker) {
      // Iconic terrified multi-layered blooming Cordyceps shelf-coral head!
      for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 7 : 5;
        for (let p = 0; p < count; p++) {
          const ang = (p / count) * Math.PI * 2 + layer * 0.45;
          const petal = new THREE.Mesh(sharedPetalGeo, fungusMat);
          const rad = layer === 0 ? 0.05 : 0.03;
          petal.position.set(
            Math.cos(ang) * rad,
            Math.sin(ang) * rad + 0.04,
            layer === 0 ? -0.1 : -0.14
          );
          petal.rotation.set(
            -0.35 + layer * 0.25,
            (p % 2 === 0 ? 0.22 : -0.22),
            ang - Math.PI / 2
          );
          const pScale = layer === 0 ? 0.95 + (p % 3) * 0.18 : 0.68 + (p % 2) * 0.18;
          petal.scale.set(pScale, pScale, pScale);
          headPivot.add(petal);
        }
      }
      // Split glowing amber spore throat cavity inside petals
      const maw = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.088, 10, 8)),
        sporeGlowMat
      );
      maw.position.set(0, 0.02, -0.155);
      maw.scale.set(0.75, 1.15, 0.55);
      headPivot.add(maw);
      glowMeshes.push(maw);

      // Lower screaming jaw with ragged jagged teeth emerging below fungus
      jawPivot = new THREE.Group();
      jawPivot.position.set(0, -0.09, -0.04);
      const jawMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.14, 0.08, 0.14)),
        fleshMat
      );
      jawMesh.position.set(0, -0.04, -0.08);
      jawPivot.add(jawMesh);
      const throatDark = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.11, 0.07, 0.04)),
        mouthCavityMat
      );
      throatDark.position.set(0, -0.01, -0.13);
      jawPivot.add(throatDark);
      for (let ti = -2; ti <= 2; ti++) {
        const tooth = new THREE.Mesh(track(new THREE.ConeGeometry(0.01, 0.032, 4)), toothMat);
        tooth.position.set(ti * 0.022, 0.01, -0.14);
        jawPivot.add(tooth);
      }
      headPivot.add(jawPivot);
    } else {
      // Stalker / Brute: Deep sunken dark eye sockets + wet eerie glowing catchlights + gaping jaw!
      const socketMat = mouthCavityMat;
      const eyeMat = track(
        new THREE.MeshBasicMaterial({ color: isBrute ? 0xffa438 : 0xdde89f })
      );
      for (const ex of [-0.06, 0.06]) {
        const socket = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 8, 8)), socketMat);
        socket.position.set(ex, 0.025, -0.148);
        headPivot.add(socket);

        const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 8, 8)), eyeMat);
        eye.position.set(ex, 0.025, -0.172);
        headPivot.add(eye);
        glowMeshes.push(eye);
      }

      // Articulated gaping screaming lower jaw + teeth
      jawPivot = new THREE.Group();
      jawPivot.position.set(0, -0.08, -0.04);
      const jawMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.15, 0.085, 0.14)),
        fleshMat
      );
      jawMesh.position.set(0, -0.035, -0.08);
      jawPivot.add(jawMesh);
      const innerMouth = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.12, 0.08, 0.05)),
        mouthCavityMat
      );
      innerMouth.position.set(0, 0.015, -0.13);
      jawPivot.add(innerMouth);
      for (let ti = -2; ti <= 2; ti++) {
        const tooth = new THREE.Mesh(track(new THREE.ConeGeometry(0.011, 0.034, 4)), toothMat);
        tooth.position.set(ti * 0.022, 0.02, -0.145);
        jawPivot.add(tooth);
      }
      headPivot.add(jawPivot);

      if (isBrute) {
        for (let bp = 0; bp < 4; bp++) {
          const ridge = new THREE.Mesh(sharedPetalGeo, fungusMat);
          ridge.position.set((bp - 1.5) * 0.08, 0.13, -0.04 - (bp % 2) * 0.04);
          ridge.rotation.set(0.55, (bp - 1.5) * 0.4, (bp - 1.5) * 0.25);
          ridge.scale.setScalar(0.95);
          headPivot.add(ridge);
        }
      }
    }

    rigs.set(c.id, {
      id: c.id,
      root,
      bodyPivot,
      headPivot,
      armL: armLObj.shoulder,
      armR: armRObj.shoulder,
      forearmL: armLObj.forearmPivot,
      forearmR: armRObj.forearmPivot,
      legL: legLObj.hip,
      legR: legRObj.hip,
      calfL: legLObj.calfPivot,
      calfR: legRObj.calfPivot,
      jawPivot,
      glowMeshes,
      hitMats,
      baseEmissives,
    });
    group.add(root);
  }

  return {
    group,
    rigs,
    update: (list, time) => {
      for (const c of list) {
        const rig = rigs.get(c.id);
        if (!rig) continue;

        const gy = groundHeightAt(c.x, c.z);
        rig.root.position.set(c.x, gy, c.z);
        rig.root.rotation.y = c.yaw;

        // Hit emissive flash feedback
        rig.hitMats.forEach((m, i) => {
          if (c.hitFlash > 0.02) {
            m.emissive.setHex(0xffffff);
            m.emissiveIntensity = rig.baseEmissives[i] + c.hitFlash * 2.2;
          } else if (c.state === 'windup') {
            m.emissive.setHex(0xff5226);
            m.emissiveIntensity = rig.baseEmissives[i] + (Math.sin(time * 24) * 0.5 + 0.5) * 0.85;
          } else {
            m.emissive.setHex(0x4a1d0b);
            m.emissiveIntensity = rig.baseEmissives[i];
          }
        });

        // Death KO topple animation
        if (c.state === 'dead') {
          rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI / 2.05, c.deathProgress);
          rig.bodyPivot.position.y = -0.18 * c.deathProgress;
          continue;
        }

        // Articulated hip + knee gait synced to walkPhase
        const amp = c.state === 'patrol' ? 0.34 : 0.62;
        const swing = Math.sin(c.walkPhase) * amp;
        rig.legL.rotation.x = swing;
        rig.legR.rotation.x = -swing;
        rig.calfL.rotation.x = Math.max(0, -swing * 0.85 + 0.14);
        rig.calfR.rotation.x = Math.max(0, swing * 0.85 + 0.14);

        // Distinct horror poses with bent menacing elbows
        if (c.state === 'windup') {
          rig.bodyPivot.rotation.x = 0.24;
          rig.armL.rotation.x = -1.68;
          rig.armR.rotation.x = -1.78;
          rig.forearmL.rotation.x = -0.58;
          rig.forearmR.rotation.x = -0.62;
          rig.headPivot.rotation.x = -0.24;
          if (rig.jawPivot) rig.jawPivot.rotation.x = 0.45;
        } else if (c.state === 'attack') {
          rig.bodyPivot.rotation.x = 0.42;
          rig.armL.rotation.x = -0.45;
          rig.armR.rotation.x = -0.34;
          rig.forearmL.rotation.x = -0.35;
          rig.forearmR.rotation.x = -0.3;
          if (rig.jawPivot) rig.jawPivot.rotation.x = 0.52;
        } else if (c.state === 'stagger') {
          rig.bodyPivot.rotation.x = -0.26;
          rig.armL.rotation.z = -0.52;
          rig.armR.rotation.z = 0.52;
          rig.forearmL.rotation.x = -0.8;
          rig.forearmR.rotation.x = -0.8;
          if (rig.jawPivot) rig.jawPivot.rotation.x = 0.25;
        } else {
          rig.bodyPivot.rotation.x = 0;
          const reach = c.kind === 'clicker' ? -1.02 : -0.64;
          rig.armL.rotation.x = reach - swing * 0.42;
          rig.armR.rotation.x = reach + swing * 0.42;
          rig.forearmL.rotation.x = -0.52 - Math.abs(swing) * 0.25;
          rig.forearmR.rotation.x = -0.58 - Math.abs(swing) * 0.25;
          rig.armL.rotation.z = -0.1;
          rig.armR.rotation.z = 0.1;
          if (rig.jawPivot) {
            rig.jawPivot.rotation.x = 0.14 + Math.sin(time * 2.8 + c.x) * 0.08;
          }
        }

        // Iconic eerie Clicker head twitch
        if (c.kind === 'clicker') {
          const twitch = Math.sin(time * 9.5 + c.x) * Math.sin(time * 3.1) > 0.65 ? 0.32 : 0;
          rig.headPivot.rotation.z = Math.sin(time * 1.8) * 0.14 + twitch;
          rig.headPivot.rotation.y = Math.cos(time * 2.3) * 0.22 - twitch * 0.5;
        } else {
          rig.headPivot.rotation.y = Math.sin(time * 1.2 + c.z) * 0.14;
          rig.headPivot.rotation.z = Math.sin(time * 0.9) * 0.06;
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
