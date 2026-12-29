import * as THREE from 'three';
import {
  BARRIER_DEFS,
  BUILDING_DEFS,
  CAR_DEFS,
  RADIO_STATION_POS,
  groundHeightAt,
} from './worldData';
import type { ProceduralTextureSet } from './textures';
import type { PickupEntity } from './types';

export interface CityBuildResult {
  group: THREE.Group;
  pickupMeshes: Map<string, THREE.Group>;
  update: (time: number, radioActive: boolean) => void;
  dispose: () => void;
}

function seededRand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildOvergrownCity(
  textures: ProceduralTextureSet,
  pickups: PickupEntity[],
  isSoftwareGl: boolean
): CityBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // Shared PBR Materials
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.92,
      metalness: 0.04,
    })
  );

  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.08,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const brickMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brickMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.09,
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const darkConcreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x454944,
      bumpMap: textures.concreteBump,
      bumpScale: 0.05,
      roughness: 0.94,
      metalness: 0.04,
    })
  );

  const windowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.windowFacadeMap,
      roughness: 0.22,
      metalness: 0.55,
    })
  );

  const rustedMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x463930,
      roughness: 0.78,
      metalness: 0.65,
    })
  );

  const barkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.barkMap,
      bumpMap: textures.barkBump,
      bumpScale: 0.08,
      roughness: 0.94,
      metalness: 0.0,
    })
  );

  const foliageMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.foliageCardMap,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );

  // 1. Extended Terrain (180x180m so there is never an abrupt void edge)
  const terrainGeo = track(new THREE.PlaneGeometry(180, 180, 64, 64));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, groundMat);
  terrain.receiveShadow = !isSoftwareGl;
  group.add(terrain);

  // Subtle faded road lane markings along the main avenue (offset Y >= 0.02 to prevent Z-fighting)
  const stripeGeo = track(new THREE.PlaneGeometry(0.24, 3.2));
  stripeGeo.rotateX(-Math.PI / 2);
  const stripeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6f6a55,
      transparent: true,
      opacity: 0.48,
      roughness: 0.98,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  for (let z = 16; z <= 36; z += 6.2) {
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, groundHeightAt(0, z) + 0.025, z);
    group.add(stripe);
  }

  // Raised sidewalks on either side of main spawn avenue
  const curbGeo = track(new THREE.BoxGeometry(4.2, 0.2, 24));
  for (const sx of [-11.8, 11.8]) {
    const curb = new THREE.Mesh(curbGeo, concreteMat);
    curb.position.set(sx, 0.06, 25);
    curb.receiveShadow = !isSoftwareGl;
    group.add(curb);
  }

  // 2. Abandoned Multi-Part Buildings with recessed windows, ledges, antennas, vines
  const beaconMeshes: THREE.Mesh[] = [];
  const winGeo = track(new THREE.PlaneGeometry(1.55, 2.2));
  const ledgeGeo = track(new THREE.BoxGeometry(1.85, 0.16, 0.34));
  const rand = seededRand(42);

  for (const b of BUILDING_DEFS) {
    const bGroup = new THREE.Group();
    const baseY = groundHeightAt(b.x, b.z) - 0.15;
    bGroup.position.set(b.x, baseY, b.z);

    const wallMat = b.style === 'brick' ? brickMat : concreteMat;
    const bodyGeo = track(new THREE.BoxGeometry(b.w, b.h, b.d));
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.y = b.h / 2;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = !isSoftwareGl;
    bGroup.add(body);

    // Cornice / rooftop parapet lip
    const roofGeo = track(new THREE.BoxGeometry(b.w + 0.5, 0.75, b.d + 0.5));
    const roof = new THREE.Mesh(roofGeo, darkConcreteMat);
    roof.position.y = b.h + 0.2;
    bGroup.add(roof);

    // Secondary horizontal structural bands for rich architectural silhouette
    const bandCount = Math.max(1, Math.floor(b.h / 6));
    for (let bi = 1; bi <= bandCount; bi++) {
      const bandGeo = track(new THREE.BoxGeometry(b.w + 0.26, 0.28, b.d + 0.26));
      const band = new THREE.Mesh(bandGeo, darkConcreteMat);
      band.position.y = bi * (b.h / (bandCount + 1));
      bGroup.add(band);
    }

    // Broken upper corner chunk on collapsed buildings
    if (b.collapsed) {
      const rubbleGeo = track(new THREE.BoxGeometry(b.w * 0.45, 2.2, b.d * 0.42));
      const rubble = new THREE.Mesh(rubbleGeo, wallMat);
      rubble.position.set(b.w * 0.22, b.h + 0.9, -b.d * 0.12);
      rubble.rotation.z = -0.18;
      rubble.rotation.x = 0.08;
      bGroup.add(rubble);
    }

    // Recessed windows on inward-facing facades
    if (b.windows) {
      const rows = Math.min(6, Math.floor((b.h - 2) / 3.4));
      const colsZ = Math.max(2, Math.floor((b.d - 2) / 3.2));
      const colsX = Math.max(2, Math.floor((b.w - 2) / 3.2));

      for (let r = 0; r < rows; r++) {
        const wy = 3.2 + r * 3.3;
        if (wy > b.h - 1.5) break;
        // Front/Back faces (+/- Z)
        const faceZ = b.z > 0 ? -1 : 1;
        for (let cx = 0; cx < colsX; cx++) {
          if (rand() < 0.15) continue; // boarded/collapsed window
          const wx = -b.w / 2 + 2.0 + cx * ((b.w - 4.0) / Math.max(1, colsX - 1));
          const wm = new THREE.Mesh(winGeo, windowMat);
          wm.position.set(wx, wy, faceZ * (b.d / 2 + 0.04));
          if (faceZ < 0) wm.rotation.y = Math.PI;
          bGroup.add(wm);

          const sill = new THREE.Mesh(ledgeGeo, darkConcreteMat);
          sill.position.set(wx, wy - 1.15, faceZ * (b.d / 2 + 0.14));
          bGroup.add(sill);
        }
        // Inner side face toward avenue
        const faceX = b.x < 0 ? 1 : -1;
        for (let cz = 0; cz < colsZ; cz++) {
          if (rand() < 0.18) continue;
          const wz = -b.d / 2 + 2.0 + cz * ((b.d - 4.0) / Math.max(1, colsZ - 1));
          const wm = new THREE.Mesh(winGeo, windowMat);
          wm.position.set(faceX * (b.w / 2 + 0.04), wy, wz);
          wm.rotation.y = faceX > 0 ? Math.PI / 2 : -Math.PI / 2;
          bGroup.add(wm);

          const sill = new THREE.Mesh(ledgeGeo, darkConcreteMat);
          sill.position.set(faceX * (b.w / 2 + 0.14), wy - 1.15, wz);
          sill.rotation.y = Math.PI / 2;
          bGroup.add(sill);
        }
      }
    }

    // Rooftop antenna & blinking red warning beacon on tall landmark towers
    if (b.rooftopBeacon) {
      const mastGeo = track(new THREE.CylinderGeometry(0.08, 0.22, 8.5, 8));
      const mast = new THREE.Mesh(mastGeo, rustedMetalMat);
      mast.position.set(0, b.h + 4.4, 0);
      bGroup.add(mast);

      const beaconGeo = track(new THREE.SphereGeometry(0.28, 10, 10));
      const beaconMat = track(
        new THREE.MeshBasicMaterial({ color: 0xff3b2f })
      );
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(0, b.h + 8.75, 0);
      bGroup.add(beacon);
      beaconMeshes.push(beacon);
    }

    group.add(bGroup);
  }

  // 3. Collapsed Mossy Highway Overpass Landmark (iconic silhouette straight ahead of spawn!)
  const overpassGroup = new THREE.Group();
  const deckGeoL = track(new THREE.BoxGeometry(20, 1.35, 5.4));
  const deckL = new THREE.Mesh(deckGeoL, concreteMat);
  deckL.position.set(-14.5, 6.2, -15.5);
  deckL.rotation.z = -0.05;
  overpassGroup.add(deckL);

  const deckGeoR = track(new THREE.BoxGeometry(19, 1.35, 5.4));
  const deckR = new THREE.Mesh(deckGeoR, concreteMat);
  deckR.position.set(14.5, 6.2, -15.5);
  deckR.rotation.z = 0.06;
  overpassGroup.add(deckR);

  // Fallen center slab angled down near water edge
  const deckMidGeo = track(new THREE.BoxGeometry(11.5, 1.2, 5.2));
  const deckMid = new THREE.Mesh(deckMidGeo, concreteMat);
  deckMid.position.set(-0.5, 3.8, -14.8);
  deckMid.rotation.z = -0.22;
  deckMid.rotation.x = 0.08;
  overpassGroup.add(deckMid);

  // Steel guardrail scraps along overpass deck
  const railGeo = track(new THREE.BoxGeometry(14, 0.2, 0.16));
  const railL = new THREE.Mesh(railGeo, rustedMetalMat);
  railL.position.set(-13.5, 7.1, -12.9);
  railL.rotation.z = -0.05;
  overpassGroup.add(railL);
  const railR = new THREE.Mesh(railGeo, rustedMetalMat);
  railR.position.set(13.5, 7.1, -12.9);
  railR.rotation.z = 0.06;
  overpassGroup.add(railR);

  group.add(overpassGroup);

  // 4. Concrete Barriers & Overpass Piers
  for (const bar of BARRIER_DEFS) {
    const g = track(new THREE.BoxGeometry(bar.w, bar.h, bar.d));
    const m = new THREE.Mesh(g, concreteMat);
    const by = groundHeightAt(bar.x, bar.z);
    m.position.set(bar.x, by + bar.h / 2 - 0.04, bar.z);
    m.rotation.y = bar.yaw;
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = !isSoftwareGl;
    group.add(m);
  }

  // 5. Abandoned Sculpted Vintage Cars (Beveled ExtrudeGeometry Sedan, SUV, Ambulance)
  const tireMat = track(
    new THREE.MeshStandardMaterial({ color: 0x171817, roughness: 0.94, metalness: 0.04 })
  );
  const chromeRustMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7b756c,
      map: textures.rustedCarMap,
      roughness: 0.46,
      metalness: 0.82,
    })
  );
  const grilleMat = track(
    new THREE.MeshStandardMaterial({ color: 0x151614, roughness: 0.85, metalness: 0.55 })
  );
  const tailLightMat = track(
    new THREE.MeshStandardMaterial({ color: 0x6f1a16, roughness: 0.25, metalness: 0.1 })
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4ccb3, roughness: 0.18, metalness: 0.25 })
  );
  const brokenLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0x262522, roughness: 0.72, metalness: 0.45 })
  );
  const glassCarMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1c2624,
      map: textures.windowFacadeMap,
      roughness: 0.14,
      metalness: 0.35,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
      transparent: true,
      opacity: 0.82,
    })
  );
  const interiorMat = track(
    new THREE.MeshStandardMaterial({ color: 0x141513, roughness: 0.96, metalness: 0.0 })
  );
  const mossCarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4d2a,
      roughness: 0.96,
      metalness: 0.0,
    })
  );

  // Reusable sculpted vintage car side-profile shapes (X = length rear→front, Y = height)
  const makeSedanShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-2.12, 0.34);
    s.lineTo(-2.12, 0.74);
    s.lineTo(-1.98, 0.86); // trunk lip
    s.lineTo(-1.32, 0.9); // trunk deck
    s.lineTo(-0.82, 1.38); // rear window slope
    s.lineTo(0.42, 1.39); // roofline
    s.lineTo(0.98, 0.92); // windshield slope
    s.lineTo(1.94, 0.82); // long classic hood
    s.lineTo(2.12, 0.68); // sloped front nose
    s.lineTo(2.12, 0.34);
    // Front wheel arch cutout
    s.lineTo(1.74, 0.34);
    s.absarc(1.36, 0.34, 0.39, 0, Math.PI, false);
    // Underbody rocker panel
    s.lineTo(-0.96, 0.34);
    // Rear wheel arch cutout
    s.absarc(-1.34, 0.34, 0.39, 0, Math.PI, false);
    s.closePath();
    return s;
  };

  const makeSuvShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-2.16, 0.38);
    s.lineTo(-2.18, 0.94);
    s.lineTo(-2.0, 1.56); // hatchback rear slope
    s.lineTo(0.55, 1.6); // long station-wagon/SUV roof
    s.lineTo(1.08, 1.02); // windshield rake
    s.lineTo(2.04, 0.94); // flat rugged hood
    s.lineTo(2.18, 0.76);
    s.lineTo(2.18, 0.38);
    s.lineTo(1.76, 0.38);
    s.absarc(1.36, 0.38, 0.41, 0, Math.PI, false);
    s.lineTo(-0.96, 0.38);
    s.absarc(-1.36, 0.38, 0.41, 0, Math.PI, false);
    s.closePath();
    return s;
  };

  const makeAmbShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-2.42, 0.4);
    s.lineTo(-2.42, 2.18); // tall rear box
    s.lineTo(0.45, 2.18);
    s.lineTo(0.52, 1.72); // cab step
    s.lineTo(1.04, 1.7);
    s.lineTo(1.48, 1.12); // van windshield
    s.lineTo(2.26, 0.98); // short nose
    s.lineTo(2.38, 0.74);
    s.lineTo(2.38, 0.4);
    s.lineTo(1.94, 0.4);
    s.absarc(1.52, 0.4, 0.42, 0, Math.PI, false);
    s.lineTo(-0.96, 0.4);
    s.absarc(-1.38, 0.4, 0.42, 0, Math.PI, false);
    s.closePath();
    return s;
  };

  const buildDetailedWheel = (parent: THREE.Group, x: number, y: number, z: number, radius: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);

    const tireGeo = track(new THREE.CylinderGeometry(radius, radius, 0.25, 16));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    wg.add(tire);

    const rimOutGeo = track(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.265, 14));
    rimOutGeo.rotateZ(Math.PI / 2);
    wg.add(new THREE.Mesh(rimOutGeo, chromeRustMat));

    const hubGeo = track(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, 0.285, 8));
    hubGeo.rotateZ(Math.PI / 2);
    wg.add(new THREE.Mesh(hubGeo, grilleMat));

    // 5 radial spokes
    const spokeGeo = track(new THREE.BoxGeometry(0.28, radius * 0.85, 0.045));
    for (let sp = 0; sp < 5; sp++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeRustMat);
      spoke.rotation.x = (sp / 5) * Math.PI;
      wg.add(spoke);
    }
    parent.add(wg);
  };

  for (const car of CAR_DEFS) {
    const cg = new THREE.Group();
    const gy = groundHeightAt(car.x, car.z);
    cg.position.set(car.x, gy, car.z);
    cg.rotation.y = car.yaw;

    const isAmb = car.type === 'ambulance';
    const isSuv = car.type === 'suv';
    if (isAmb) {
      cg.rotation.z = 0.16; // tilted into floodwater!
    } else if (rand() > 0.65) {
      cg.rotation.z = (rand() - 0.5) * 0.05; // slightly deflated flat tire lean
    }

    const bodyW = isAmb ? 2.12 : isSuv ? 1.88 : 1.78;
    const bodyL = isAmb ? 4.8 : isSuv ? 4.34 : 4.24;
    const wheelR = isAmb ? 0.4 : isSuv ? 0.39 : 0.35;

    // Rusted vintage paint blended with real photographic patina texture!
    const paintMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(car.color).multiplyScalar(1.75),
        map: textures.rustedCarMap,
        bumpMap: textures.rustedCarMap,
        bumpScale: 0.048,
        roughness: 0.74,
        metalness: 0.42,
      })
    );

    // Sculpted beveled ExtrudeGeometry body shell (+X profile rotated to +Z forward!)
    const shape = isAmb ? makeAmbShape() : isSuv ? makeSuvShape() : makeSedanShape();
    const extrudeDepth = bodyW - 0.12;
    const bodyGeo = track(
      new THREE.ExtrudeGeometry(shape, {
        depth: extrudeDepth,
        bevelEnabled: true,
        bevelThickness: 0.07,
        bevelSize: 0.055,
        bevelSegments: 2,
        curveSegments: 8,
      })
    );
    bodyGeo.translate(0, 0, -extrudeDepth / 2);
    bodyGeo.rotateY(-Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = !isSoftwareGl;
    bodyMesh.receiveShadow = !isSoftwareGl;
    cg.add(bodyMesh);

    // Dark recessed interior chassis cavity & wheel well liners
    const underGeo = track(new THREE.BoxGeometry(bodyW - 0.24, 0.36, bodyL - 0.4));
    const under = new THREE.Mesh(underGeo, interiorMat);
    under.position.set(0, 0.46, 0);
    cg.add(under);

    // Angled cracked reflective windshield & side/rear windows
    if (isAmb) {
      const ws = new THREE.Mesh(track(new THREE.PlaneGeometry(bodyW - 0.26, 0.68)), glassCarMat);
      ws.position.set(0, 1.4, 1.29);
      ws.rotation.x = -0.62;
      cg.add(ws);
      const redMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x8f241f,
          map: textures.rustedCarMap,
          roughness: 0.56,
        })
      );
      for (const sx of [-bodyW * 0.505, bodyW * 0.505]) {
        const crossH = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.28, 0.88)), redMat);
        crossH.position.set(sx, 1.56, -0.92);
        cg.add(crossH);
        const crossV = new THREE.Mesh(track(new THREE.BoxGeometry(0.05, 0.88, 0.28)), redMat);
        crossV.position.set(sx, 1.56, -0.92);
        cg.add(crossV);
      }
      const lightbar = new THREE.Mesh(track(new THREE.BoxGeometry(1.36, 0.16, 0.28)), redMat);
      lightbar.position.set(0, 2.27, 0.22);
      cg.add(lightbar);
      const lightClear = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.14, 0.29)), headlightMat);
      lightClear.position.set(0, 2.27, 0.22);
      cg.add(lightClear);
    } else {
      // Front windshield sloped flush over cowl
      const wsFront = new THREE.Mesh(
        track(new THREE.PlaneGeometry(bodyW - 0.28, isSuv ? 0.72 : 0.74)),
        glassCarMat
      );
      wsFront.position.set(0, isSuv ? 1.3 : 1.18, isSuv ? 0.86 : 0.74);
      wsFront.rotation.x = -0.78;
      cg.add(wsFront);

      // Rear window
      const wsRear = new THREE.Mesh(
        track(new THREE.PlaneGeometry(bodyW - 0.3, isSuv ? 0.62 : 0.68)),
        glassCarMat
      );
      wsRear.position.set(0, isSuv ? 1.28 : 1.16, isSuv ? -2.08 : -1.1);
      wsRear.rotation.y = Math.PI;
      wsRear.rotation.x = isSuv ? -0.32 : -0.74;
      cg.add(wsRear);

      // Recessed side cabin window glass bands cleanly inset inside roof pillars
      const sideGlassL = isSuv ? 2.2 : 1.18;
      const sideGlassH = isSuv ? 0.4 : 0.34;
      const sideGlassGeo = track(new THREE.BoxGeometry(bodyW - 0.06, sideGlassH, sideGlassL));
      const sideGlass = new THREE.Mesh(sideGlassGeo, glassCarMat);
      sideGlass.position.set(0, isSuv ? 1.28 : 1.15, isSuv ? -0.68 : -0.2);
      cg.add(sideGlass);

      // Roof rack bars on SUV
      if (isSuv) {
        for (const rz of [-1.4, -0.5, 0.2]) {
          const bar = new THREE.Mesh(track(new THREE.BoxGeometry(bodyW - 0.36, 0.05, 0.06)), chromeRustMat);
          bar.position.set(0, 1.66, rz);
          cg.add(bar);
        }
      }
    }

    // Curved front & rear rusted chrome bumpers
    const bumperGeo = track(new THREE.BoxGeometry(bodyW + 0.06, 0.17, 0.22));
    const fBumper = new THREE.Mesh(bumperGeo, chromeRustMat);
    fBumper.position.set(0, 0.42, bodyL / 2 + 0.02);
    cg.add(fBumper);
    const rBumper = new THREE.Mesh(bumperGeo, chromeRustMat);
    rBumper.position.set(0, 0.43, -bodyL / 2 - 0.02);
    cg.add(rBumper);

    // Front radiator grille & slats
    const grille = new THREE.Mesh(
      track(new THREE.BoxGeometry(bodyW * 0.48, 0.24, 0.08)),
      grilleMat
    );
    grille.position.set(0, 0.65, bodyL / 2 + 0.01);
    cg.add(grille);
    for (let sl = -2; sl <= 2; sl++) {
      const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.22, 0.095)), chromeRustMat);
      slat.position.set(sl * 0.15, 0.65, bodyL / 2 + 0.015);
      cg.add(slat);
    }

    // Round vintage headlights (one intact faded lens, some cracked/dark)
    const hlGeo = track(new THREE.CylinderGeometry(0.115, 0.115, 0.08, 12));
    hlGeo.rotateX(Math.PI / 2);
    for (let hi = 0; hi < 2; hi++) {
      const hx = (hi === 0 ? -1 : 1) * (bodyW * 0.34);
      const bezel = new THREE.Mesh(hlGeo, chromeRustMat);
      bezel.position.set(hx, 0.66, bodyL / 2 + 0.01);
      cg.add(bezel);
      const lens = new THREE.Mesh(
        track(new THREE.CircleGeometry(0.095, 12)),
        hi === 1 && rand() > 0.55 ? brokenLampMat : headlightMat
      );
      lens.position.set(hx, 0.66, bodyL / 2 + 0.055);
      cg.add(lens);
    }

    // Rear tail light lenses & license plate
    for (const tx of [-bodyW * 0.36, bodyW * 0.36]) {
      const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.14, 0.06)), tailLightMat);
      tl.position.set(tx, isAmb ? 0.85 : 0.66, -bodyL / 2 - 0.01);
      cg.add(tl);
    }
    const plate = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.46, 0.15, 0.03)),
      track(new THREE.MeshStandardMaterial({ color: 0xbcb7a4, map: textures.rustedCarMap, roughness: 0.78 }))
    );
    plate.position.set(0, 0.44, bodyL / 2 + 0.14);
    cg.add(plate);

    // Side wing mirrors
    for (const sx of [-1, 1]) {
      const mirror = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.1, 0.1)), paintMat);
      mirror.position.set(sx * (bodyW / 2 + 0.06), isAmb ? 1.15 : 0.94, isAmb ? 1.25 : 0.55);
      cg.add(mirror);
    }

    // 4 detailed multi-spoke wheels seated snugly inside the wheel arch cutouts
    const wx = bodyW / 2 - 0.1;
    const fz = isAmb ? 1.52 : 1.36;
    const rz = isAmb ? -1.38 : -1.35;
    buildDetailedWheel(cg, -wx, wheelR, fz, wheelR);
    buildDetailedWheel(cg, wx, wheelR, fz, wheelR);
    buildDetailedWheel(cg, -wx, wheelR, rz, wheelR);
    buildDetailedWheel(cg, wx, wheelR, rz, wheelR);

    // Overgrown moss tufts clinging to abandoned fenders/hood/roof
    const mossCount = isAmb ? 3 : 2;
    for (let mi = 0; mi < mossCount; mi++) {
      const mp = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.26, 0)), mossCarMat);
      mp.scale.set(1.6, 0.25, 1.3);
      mp.position.set(
        (rand() - 0.5) * (bodyW * 0.65),
        isAmb ? 2.2 : isSuv ? 1.62 : 0.93,
        isAmb ? -0.8 + mi * 0.8 : 1.15 - mi * 1.4
      );
      cg.add(mp);
    }

    // Soft grounding contact shadow
    const sh = new THREE.Mesh(track(new THREE.CircleGeometry(2.85, 16)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    cg.add(sh);

    group.add(cg);
  }

  // 6. Rusted Streetlamps framing the flooded boulevard
  const lampPoleGeo = track(new THREE.CylinderGeometry(0.07, 0.11, 5.8, 8));
  const lampArmGeo = track(new THREE.BoxGeometry(1.3, 0.08, 0.12));
  const lampHeadGeo = track(new THREE.BoxGeometry(0.55, 0.14, 0.3));
  const lampPositions: Array<[number, number, number]> = [
    [-9.2, 27, 0],
    [9.2, 21, Math.PI],
    [-9.2, 13, 0],
    [9.2, 9, Math.PI],
    [-9.8, -5, 0],
    [9.8, -9, Math.PI],
  ];
  for (const [lx, lz, rotY] of lampPositions) {
    const lg = new THREE.Group();
    lg.position.set(lx, groundHeightAt(lx, lz), lz);
    lg.rotation.y = rotY;
    const pole = new THREE.Mesh(lampPoleGeo, rustedMetalMat);
    pole.position.y = 2.9;
    if (rand() > 0.6) pole.rotation.z = 0.09; // weathered tilt
    lg.add(pole);
    const arm = new THREE.Mesh(lampArmGeo, rustedMetalMat);
    arm.position.set(0.6, 5.72, 0);
    lg.add(arm);
    const head = new THREE.Mesh(lampHeadGeo, darkConcreteMat);
    head.position.set(1.18, 5.65, 0);
    lg.add(head);
    group.add(lg);
  }

  // 7. Emergency Radio Station Terminal behind overpass
  const radioGroup = new THREE.Group();
  const ry = groundHeightAt(RADIO_STATION_POS.x, RADIO_STATION_POS.z);
  radioGroup.position.set(RADIO_STATION_POS.x, ry, RADIO_STATION_POS.z);
  const consoleBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 1.35, 1.2)), darkConcreteMat);
  consoleBase.position.y = 0.675;
  radioGroup.add(consoleBase);
  const radioPanel = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 0.72, 0.45)), rustedMetalMat);
  radioPanel.position.set(0, 1.68, 0);
  radioGroup.add(radioPanel);
  const antennaMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.14, 7.2, 8)), rustedMetalMat);
  antennaMast.position.set(0.85, 3.6, -0.35);
  radioGroup.add(antennaMast);
  const radioBeaconMat = track(new THREE.MeshBasicMaterial({ color: 0x3b8f64 }));
  const radioBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 12, 12)), radioBeaconMat);
  radioBeacon.position.set(0.85, 7.35, -0.35);
  radioGroup.add(radioBeacon);
  const radioLight = new THREE.PointLight(0xffb454, 1.8, 12, 2);
  radioLight.position.set(0, 2.5, 0.6);
  radioGroup.add(radioLight);
  group.add(radioGroup);

  // 8. Nature Reclamation: Instanced Trees (multi-part trunks + dense layered foliage crowns!)
  const treeCoords: Array<[number, number, number]> = [
    // Flanking spawn avenue for immediate lush TLOU atmosphere
    [-11.2, 29, 1.15],
    [11.5, 29.5, 1.0],
    [-12.2, 19.5, 1.3],
    [12.8, 14.8, 1.1],
    [-14.5, 10.5, 1.35],
    [14.2, 4.2, 1.25],
    // Inside flooded plaza edges & courtyard
    [-13.8, -1.5, 1.2],
    [-21.5, -10.5, 1.4],
    [17.2, -5.8, 1.18],
    [-5.8, -19.5, 1.2],
    [6.5, -19.0, 1.15],
    // Outer natural perimeter forest ring (zero empty void!)
  ];
  for (let i = 0; i < 48; i++) {
    const angle = (i / 48) * Math.PI * 2;
    const dist = 36 + rand() * 24;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    // Keep front-south slightly open
    if (tz > 42 && Math.abs(tx) < 10) continue;
    treeCoords.push([tx, tz, 0.95 + rand() * 0.65]);
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.34, 5.2, 8));
  trunkGeo.translate(0, 2.6, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCoords.length);
  trunkInst.castShadow = !isSoftwareGl;

  // Crossed foliage planes for lush organic tree canopy crowns
  const leafGeo = track(new THREE.PlaneGeometry(4.4, 4.2));
  const crownLayers = 5;
  const foliageInst = new THREE.InstancedMesh(leafGeo, foliageMat, treeCoords.length * crownLayers);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let fIdx = 0;
  treeCoords.forEach(([tx, tz, sc], i) => {
    const ty = groundHeightAt(tx, tz) - 0.1;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.25), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    for (let l = 0; l < crownLayers; l++) {
      const ang = (l / crownLayers) * Math.PI * 2 + rand() * 0.6;
      const rad = l === 0 ? 0 : 0.75 * sc;
      dummy.position.set(
        tx + Math.cos(ang) * rad,
        ty + (4.2 + (l === 0 ? 1.4 : rand() * 1.1)) * sc,
        tz + Math.sin(ang) * rad
      );
      dummy.rotation.set((rand() - 0.5) * 0.55, ang, (rand() - 0.5) * 0.4);
      dummy.scale.setScalar(sc * (0.85 + rand() * 0.35));
      dummy.updateMatrix();
      foliageInst.setMatrixAt(fIdx, dummy.matrix);
      // Warm autumn/olive reclaimed greens
      tint.setHSL(0.24 + (rand() - 0.5) * 0.09, 0.36 + rand() * 0.16, 0.36 + rand() * 0.14);
      foliageInst.setColorAt(fIdx, tint);
      fIdx++;
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  group.add(trunkInst);
  group.add(foliageInst);

  // Wild overgrown grass & fern tufts sprouting through cracked asphalt
  const fernCount = 120;
  const fernGeo = track(new THREE.PlaneGeometry(1.4, 1.05));
  fernGeo.translate(0, 0.5, 0);
  const fernInst = new THREE.InstancedMesh(fernGeo, foliageMat, fernCount);
  for (let i = 0; i < fernCount; i++) {
    const fx = (rand() - 0.5) * 62;
    const fz = (rand() - 0.5) * 68 + 2;
    // Leave clean spawn center path open
    if (Math.abs(fx) < 3.2 && fz > 20) continue;
    const fy = groundHeightAt(fx, fz);
    dummy.position.set(fx, fy - 0.04, fz);
    dummy.rotation.set(-0.2 + rand() * 0.35, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
    const fs = 0.65 + rand() * 0.9;
    dummy.scale.set(fs, fs, fs);
    dummy.updateMatrix();
    fernInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.23 + (rand() - 0.5) * 0.08, 0.38, 0.34 + rand() * 0.15);
    fernInst.setColorAt(i, tint);
  }
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  group.add(fernInst);

  // 9. Atmospheric Floating Spores / Golden Dust Motes
  const sporeCount = 180;
  const sporePos = new Float32Array(sporeCount * 3);
  for (let i = 0; i < sporeCount; i++) {
    sporePos[i * 3] = (rand() - 0.5) * 56;
    sporePos[i * 3 + 1] = 0.6 + rand() * 8.5;
    sporePos[i * 3 + 2] = (rand() - 0.5) * 62 + 2;
  }
  const sporeGeo = track(new THREE.BufferGeometry());
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
  const sporeMat = track(
    new THREE.PointsMaterial({
      map: textures.sporeSpriteMap,
      size: 0.28,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xf4e3b8,
    })
  );
  const spores = new THREE.Points(sporeGeo, sporeMat);
  group.add(spores);

  // 10. Interactive Story Pickups (Batteries, Ammo, Bandages, Bottles, Notes)
  const pickupMeshes = new Map<string, THREE.Group>();
  for (const p of pickups) {
    if (p.kind === 'radio') continue; // Built above as radio terminal
    const pg = new THREE.Group();
    pg.position.set(p.x, p.y, p.z);

    if (p.kind === 'battery') {
      const caseMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.42, 0.34, 0.28)),
        track(new THREE.MeshStandardMaterial({ color: 0xd9a132, roughness: 0.38, metalness: 0.45 }))
      );
      caseMesh.position.y = 0.28;
      pg.add(caseMesh);
      const glowRing = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.08, 0.32)),
        track(new THREE.MeshBasicMaterial({ color: 0xffcf59 }))
      );
      glowRing.position.y = 0.44;
      pg.add(glowRing);
      const pl = new THREE.PointLight(0xffb83c, 1.4, 8, 2);
      pl.position.y = 0.65;
      pg.add(pl);
    } else if (p.kind === 'ammo') {
      const box = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.2, 0.22)),
        track(new THREE.MeshStandardMaterial({ color: 0x3b4d37, roughness: 0.6, metalness: 0.4 }))
      );
      box.position.y = 0.16;
      pg.add(box);
    } else if (p.kind === 'bandage') {
      const kit = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.32, 0.16, 0.24)),
        track(new THREE.MeshStandardMaterial({ color: 0xdad5cc, roughness: 0.72 }))
      );
      kit.position.y = 0.15;
      pg.add(kit);
      const cross = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.14, 0.03, 0.06)),
        track(new THREE.MeshBasicMaterial({ color: 0xba3129 }))
      );
      cross.position.y = 0.24;
      pg.add(cross);
    } else if (p.kind === 'bottle') {
      const bottle = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.06, 0.08, 0.34, 10)),
        track(new THREE.MeshStandardMaterial({ color: 0x5d8267, roughness: 0.18, metalness: 0.12 }))
      );
      bottle.position.y = 0.17;
      pg.add(bottle);
    } else if (p.kind === 'note') {
      const crate = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.68, 0.52, 0.58)),
        track(new THREE.MeshStandardMaterial({ color: 0x524536, roughness: 0.92 }))
      );
      crate.position.y = 0.26;
      pg.add(crate);
      const page = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.34, 0.44)),
        track(new THREE.MeshStandardMaterial({ color: 0xe6dec9, roughness: 0.85, side: THREE.DoubleSide }))
      );
      page.rotation.x = -Math.PI / 2;
      page.rotation.z = 0.24;
      page.position.y = 0.54;
      pg.add(page);
    }

    const sh = new THREE.Mesh(track(new THREE.CircleGeometry(0.45, 12)), contactShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.025;
    pg.add(sh);

    pickupMeshes.set(p.id, pg);
    group.add(pg);
  }

  return {
    group,
    pickupMeshes,
    update: (time, radioActive) => {
      // Gentle spore drift
      spores.position.y = Math.sin(time * 0.35) * 0.45;
      spores.rotation.y = time * 0.015;

      // Aviation beacon & radio beacon flash
      const flashOn = Math.sin(time * 3.8) > 0.35;
      for (const bm of beaconMeshes) {
        (bm.material as THREE.MeshBasicMaterial).color.setHex(flashOn ? 0xff4033 : 0x591410);
      }
      if (radioActive) {
        radioBeaconMat.color.setHex(Math.sin(time * 8) > 0 ? 0xffcf59 : 0x45d68a);
        radioLight.intensity = 2.8 + Math.sin(time * 8) * 1.4;
      }

      // Subtle bob/glint for uncollected pickups
      for (const p of pickups) {
        const mesh = pickupMeshes.get(p.id);
        if (!mesh) continue;
        mesh.visible = !p.collected;
        if (!p.collected && p.kind === 'battery') {
          mesh.children[0].rotation.y = time * 0.8;
          mesh.children[0].position.y = 0.34 + Math.sin(time * 2.2) * 0.05;
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
