import * as THREE from 'three';
import asphaltImgUrl from '../assets/images/tex_overgrown_asphalt_1798567340064.jpg';
import concreteImgUrl from '../assets/images/tex_mossy_concrete_1798567340601.jpg';
import brickImgUrl from '../assets/images/tex_weathered_brick_1798567341200.jpg';
import rustedCarImgUrl from '../assets/images/rusted_car_patina_1798568586655.jpg';
import infectedFleshImgUrl from '../assets/images/infected_flesh_horror_1798568586901.jpg';
import realSkinImgUrl from '../assets/images/realistic_human_skin_1798568587516.jpg';

export interface ProceduralTextureSet {
  asphaltMap: THREE.Texture;
  concreteMap: THREE.Texture;
  brickMap: THREE.Texture;
  rustedCarMap: THREE.Texture;
  infectedFleshMap: THREE.Texture;
  realSkinMap: THREE.Texture;
  asphaltRoughness: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  skinMap: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  skinRoughness: THREE.CanvasTexture;
  nailMap: THREE.CanvasTexture;
  jacketMap: THREE.CanvasTexture;
  jacketBump: THREE.CanvasTexture;
  knurledMetalBump: THREE.CanvasTexture;
  creatureSkinMap: THREE.CanvasTexture;
  fungusMap: THREE.CanvasTexture;
  fungusBump: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  foliageCardMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  sporeSpriteMap: THREE.CanvasTexture;
  windowFacadeMap: THREE.CanvasTexture;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(tex: THREE.Texture, repeatX: number, repeatY: number, isColor: boolean, maxAniso: number, markUpdate = false) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (markUpdate) tex.needsUpdate = true;
}

export function createTextureSet(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const loader = new THREE.TextureLoader();

  const asphaltMap = loader.load(asphaltImgUrl);
  configureTex(asphaltMap, 18, 18, true, maxAniso, false);

  const concreteMap = loader.load(concreteImgUrl);
  configureTex(concreteMap, 2, 2, true, maxAniso, false);

  const brickMap = loader.load(brickImgUrl);
  configureTex(brickMap, 2, 2, true, maxAniso, false);

  const rustedCarMap = loader.load(rustedCarImgUrl);
  configureTex(rustedCarMap, 1.0, 1.0, true, maxAniso, false);

  const infectedFleshMap = loader.load(infectedFleshImgUrl);
  configureTex(infectedFleshMap, 1.4, 1.4, true, maxAniso, false);

  const realSkinMap = loader.load(realSkinImgUrl);
  configureTex(realSkinMap, 1.0, 1.0, true, maxAniso, false);

  // Asphalt roughness (balanced damp puddles without blowing out white glare)
  const [arC, arCtx] = makeCanvas(256, 256);
  const randA = mulberry32(101);
  arCtx.fillStyle = '#d4d4d4';
  arCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 36; i++) {
    const x = randA() * 256;
    const y = randA() * 256;
    const r = 16 + randA() * 42;
    const g = arCtx.createRadialGradient(x, y, 2, x, y, r);
    const wet = randA() > 0.55;
    g.addColorStop(0, wet ? 'rgba(92,92,92,0.72)' : 'rgba(240,240,240,0.55)');
    g.addColorStop(1, 'rgba(200,200,200,0)');
    arCtx.fillStyle = g;
    arCtx.beginPath();
    arCtx.arc(x, y, r, 0, Math.PI * 2);
    arCtx.fill();
  }
  for (let i = 0; i < 1600; i++) {
    const v = Math.floor(140 + randA() * 105);
    arCtx.fillStyle = `rgba(${v},${v},${v},0.3)`;
    arCtx.fillRect(randA() * 256, randA() * 256, 2, 2);
  }
  const asphaltRoughness = new THREE.CanvasTexture(arC);
  configureTex(asphaltRoughness, 18, 18, false, maxAniso, true);

  // Concrete bump map with expansion joints & pitted grain
  const [cbC, cbCtx] = makeCanvas(256, 256);
  const randC = mulberry32(202);
  cbCtx.fillStyle = '#888';
  cbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = Math.floor(75 + randC() * 110);
    cbCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    cbCtx.fillRect(randC() * 256, randC() * 256, 2 + randC() * 3, 2 + randC() * 3);
  }
  cbCtx.strokeStyle = 'rgba(30,30,30,0.65)';
  cbCtx.lineWidth = 3;
  cbCtx.strokeRect(0, 0, 256, 128);
  cbCtx.strokeRect(0, 128, 256, 128);
  cbCtx.beginPath();
  cbCtx.moveTo(128, 0);
  cbCtx.lineTo(128, 256);
  cbCtx.stroke();
  const concreteBump = new THREE.CanvasTexture(cbC);
  configureTex(concreteBump, 2, 2, false, maxAniso);

  // Realistic human skin texture (subsurface warmth, subtle veins, knuckle creases, dirt grime)
  const [skC, skCtx] = makeCanvas(512, 512);
  const [sbC, sbCtx] = makeCanvas(512, 512);
  const [srC, srCtx] = makeCanvas(512, 512);
  const randS = mulberry32(303);

  const skinGrad = skCtx.createLinearGradient(0, 0, 512, 512);
  skinGrad.addColorStop(0, '#c79678');
  skinGrad.addColorStop(0.5, '#ba8769');
  skinGrad.addColorStop(1, '#a9775b');
  skCtx.fillStyle = skinGrad;
  skCtx.fillRect(0, 0, 512, 512);

  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 512, 512);
  srCtx.fillStyle = '#9e9e9e';
  srCtx.fillRect(0, 0, 512, 512);

  // Subtle reddish knuckle & mottled capillary warmth
  for (let i = 0; i < 65; i++) {
    const x = randS() * 512;
    const y = randS() * 512;
    const r = 16 + randS() * 42;
    const g = skCtx.createRadialGradient(x, y, 2, x, y, r);
    const warm = randS() > 0.4;
    g.addColorStop(0, warm ? 'rgba(175,92,74,0.16)' : 'rgba(218,175,148,0.12)');
    g.addColorStop(1, 'rgba(180,120,90,0)');
    skCtx.fillStyle = g;
    skCtx.beginPath();
    skCtx.arc(x, y, r, 0, Math.PI * 2);
    skCtx.fill();
  }

  // Faint blue-green veins beneath skin
  skCtx.strokeStyle = 'rgba(72, 102, 108, 0.22)';
  skCtx.lineWidth = 4;
  for (let v = 0; v < 5; v++) {
    skCtx.beginPath();
    let vx = 80 + v * 85;
    let vy = 0;
    skCtx.moveTo(vx, vy);
    for (let s = 0; s < 6; s++) {
      vx += (randS() - 0.5) * 44;
      vy += 88;
      skCtx.lineTo(vx, vy);
    }
    skCtx.stroke();
  }

  // Fine skin pores & micro-hairs
  for (let i = 0; i < 7500; i++) {
    const px = randS() * 512;
    const py = randS() * 512;
    const dark = randS() > 0.45;
    skCtx.fillStyle = dark ? 'rgba(92,58,42,0.11)' : 'rgba(240,208,184,0.09)';
    skCtx.fillRect(px, py, 1.5, 1.5);
    sbCtx.fillStyle = dark ? 'rgba(60,60,60,0.45)' : 'rgba(175,175,175,0.35)';
    sbCtx.fillRect(px, py, 2, 2);
    srCtx.fillStyle = dark ? 'rgba(190,190,190,0.22)' : 'rgba(95,95,95,0.22)';
    srCtx.fillRect(px, py, 2, 2);
  }

  // Horizontal skin knuckle wrinkles
  for (let y = 24; y < 512; y += 64) {
    for (let k = 0; k < 5; k++) {
      const yy = y + (randS() - 0.5) * 14;
      skCtx.strokeStyle = 'rgba(105,62,48,0.24)';
      skCtx.lineWidth = 1.4;
      skCtx.beginPath();
      skCtx.moveTo(0, yy);
      skCtx.bezierCurveTo(170, yy + (randS() - 0.5) * 8, 340, yy + (randS() - 0.5) * 8, 512, yy);
      skCtx.stroke();
      sbCtx.strokeStyle = 'rgba(35,35,35,0.55)';
      sbCtx.lineWidth = 1.6;
      sbCtx.beginPath();
      sbCtx.moveTo(0, yy);
      sbCtx.lineTo(512, yy);
      sbCtx.stroke();
    }
  }

  // Subtle grime & dust on survivor hands
  for (let i = 0; i < 38; i++) {
    const gx = randS() * 512;
    const gy = randS() * 512;
    const gr = 12 + randS() * 34;
    const g = skCtx.createRadialGradient(gx, gy, 1, gx, gy, gr);
    g.addColorStop(0, 'rgba(62,52,40,0.22)');
    g.addColorStop(1, 'rgba(62,52,40,0)');
    skCtx.fillStyle = g;
    skCtx.beginPath();
    skCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    skCtx.fill();
  }

  const skinMap = new THREE.CanvasTexture(skC);
  configureTex(skinMap, 1, 1, true, maxAniso);
  const skinBump = new THREE.CanvasTexture(sbC);
  configureTex(skinBump, 1, 1, false, maxAniso);
  const skinRoughness = new THREE.CanvasTexture(srC);
  configureTex(skinRoughness, 1, 1, false, maxAniso);

  // Realistic fingernail texture with lunula half-moon
  const [nC, nCtx] = makeCanvas(128, 128);
  const ng = nCtx.createLinearGradient(0, 0, 0, 128);
  ng.addColorStop(0, '#e3d8c9'); // nail tip
  ng.addColorStop(0.22, '#cf9d8d'); // nail bed
  ng.addColorStop(0.76, '#c48f7e');
  ng.addColorStop(1, '#dbc4b5'); // lunula
  nCtx.fillStyle = ng;
  nCtx.fillRect(0, 0, 128, 128);
  nCtx.fillStyle = 'rgba(245,235,224,0.45)';
  nCtx.beginPath();
  nCtx.arc(64, 126, 36, Math.PI, 0);
  nCtx.fill();
  const nailMap = new THREE.CanvasTexture(nC);
  configureTex(nailMap, 1, 1, true, maxAniso);

  // Worn olive canvas jacket weave
  const [jC, jCtx] = makeCanvas(256, 256);
  const [jbC, jbCtx] = makeCanvas(256, 256);
  jCtx.fillStyle = '#3f4739';
  jCtx.fillRect(0, 0, 256, 256);
  jbCtx.fillStyle = '#7f7f7f';
  jbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const check = ((x + y) / 4) % 2 === 0;
      jCtx.fillStyle = check ? 'rgba(84,92,72,0.4)' : 'rgba(42,48,38,0.45)';
      jCtx.fillRect(x, y, 3, 3);
      jbCtx.fillStyle = check ? '#a8a8a8' : '#585858';
      jbCtx.fillRect(x, y, 3, 3);
    }
  }
  const jacketMap = new THREE.CanvasTexture(jC);
  configureTex(jacketMap, 2, 2, true, maxAniso);
  const jacketBump = new THREE.CanvasTexture(jbC);
  configureTex(jacketBump, 2, 2, false, maxAniso);

  // Knurled metal bump for tactical flashlight grip
  const [kmC, kmCtx] = makeCanvas(128, 128);
  kmCtx.fillStyle = '#606060';
  kmCtx.fillRect(0, 0, 128, 128);
  kmCtx.strokeStyle = '#d8d8d8';
  kmCtx.lineWidth = 3;
  for (let i = -128; i < 256; i += 12) {
    kmCtx.beginPath();
    kmCtx.moveTo(i, 0);
    kmCtx.lineTo(i + 128, 128);
    kmCtx.stroke();
    kmCtx.beginPath();
    kmCtx.moveTo(i + 128, 0);
    kmCtx.lineTo(i, 128);
    kmCtx.stroke();
  }
  const knurledMetalBump = new THREE.CanvasTexture(kmC);
  configureTex(knurledMetalBump, 2, 2, false, maxAniso);

  // Infected pale-mottled creature flesh
  const [csC, csCtx] = makeCanvas(256, 256);
  const randCS = mulberry32(404);
  csCtx.fillStyle = '#736c63';
  csCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const x = randCS() * 256;
    const y = randCS() * 256;
    const r = 8 + randCS() * 28;
    const g = csCtx.createRadialGradient(x, y, 1, x, y, r);
    const tone = randCS();
    if (tone < 0.35) g.addColorStop(0, 'rgba(84,36,28,0.55)');
    else if (tone < 0.7) g.addColorStop(0, 'rgba(138,128,110,0.42)');
    else g.addColorStop(0, 'rgba(46,42,38,0.52)');
    g.addColorStop(1, 'rgba(90,82,74,0)');
    csCtx.fillStyle = g;
    csCtx.beginPath();
    csCtx.arc(x, y, r, 0, Math.PI * 2);
    csCtx.fill();
  }
  // Darkened fungal veins
  csCtx.strokeStyle = 'rgba(54,26,20,0.55)';
  csCtx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    csCtx.beginPath();
    let x = randCS() * 256;
    let y = randCS() * 256;
    csCtx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (randCS() - 0.5) * 40;
      y += (randCS() - 0.5) * 40;
      csCtx.lineTo(x, y);
    }
    csCtx.stroke();
  }
  const creatureSkinMap = new THREE.CanvasTexture(csC);
  configureTex(creatureSkinMap, 1, 1, true, maxAniso);

  // Cordyceps fungal crown plate texture
  const [fC, fCtx] = makeCanvas(256, 256);
  const [fbC, fbCtx] = makeCanvas(256, 256);
  const fg = fCtx.createRadialGradient(128, 128, 8, 128, 128, 140);
  fg.addColorStop(0, '#5a1e18');
  fg.addColorStop(0.45, '#b66939');
  fg.addColorStop(0.82, '#d8aa6e');
  fg.addColorStop(1, '#7c4e2e');
  fCtx.fillStyle = fg;
  fCtx.fillRect(0, 0, 256, 256);
  fbCtx.fillStyle = '#7c7c7c';
  fbCtx.fillRect(0, 0, 256, 256);
  // Radial gills
  for (let a = 0; a < 48; a++) {
    const ang = (a / 48) * Math.PI * 2;
    fCtx.strokeStyle = a % 2 === 0 ? 'rgba(65,24,18,0.45)' : 'rgba(240,210,160,0.35)';
    fCtx.lineWidth = 2.5;
    fCtx.beginPath();
    fCtx.moveTo(128, 128);
    fCtx.lineTo(128 + Math.cos(ang) * 128, 128 + Math.sin(ang) * 128);
    fCtx.stroke();

    fbCtx.strokeStyle = a % 2 === 0 ? '#2c2c2c' : '#d2d2d2';
    fbCtx.lineWidth = 3;
    fbCtx.beginPath();
    fbCtx.moveTo(128, 128);
    fbCtx.lineTo(128 + Math.cos(ang) * 128, 128 + Math.sin(ang) * 128);
    fbCtx.stroke();
  }
  const fungusMap = new THREE.CanvasTexture(fC);
  configureTex(fungusMap, 1, 1, true, maxAniso);
  const fungusBump = new THREE.CanvasTexture(fbC);
  configureTex(fungusBump, 1, 1, false, maxAniso);

  // Tree bark with green moss
  const [bkC, bkCtx] = makeCanvas(256, 256);
  const [bkbC, bkbCtx] = makeCanvas(256, 256);
  const randB = mulberry32(505);
  bkCtx.fillStyle = '#473e33';
  bkCtx.fillRect(0, 0, 256, 256);
  bkbCtx.fillStyle = '#808080';
  bkbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = randB() * 256;
    const w = 2 + randB() * 6;
    bkCtx.fillStyle = randB() > 0.3 ? 'rgba(32,26,22,0.55)' : 'rgba(98,88,72,0.42)';
    bkCtx.fillRect(x, 0, w, 256);
    bkbCtx.fillStyle = randB() > 0.5 ? '#353535' : '#c8c8c8';
    bkbCtx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 24; i++) {
    const mx = randB() * 256;
    const my = randB() * 256;
    const mr = 14 + randB() * 26;
    const g = bkCtx.createRadialGradient(mx, my, 2, mx, my, mr);
    g.addColorStop(0, 'rgba(66,88,42,0.72)');
    g.addColorStop(1, 'rgba(66,88,42,0)');
    bkCtx.fillStyle = g;
    bkCtx.beginPath();
    bkCtx.arc(mx, my, mr, 0, Math.PI * 2);
    bkCtx.fill();
  }
  const barkMap = new THREE.CanvasTexture(bkC);
  configureTex(barkMap, 1, 3, true, maxAniso);
  const barkBump = new THREE.CanvasTexture(bkbC);
  configureTex(barkBump, 1, 3, false, maxAniso);

  // Foliage cluster card with rich multi-layered alpha-cutout leaves & interior twigs
  const [flC, flCtx] = makeCanvas(256, 256);
  const randF = mulberry32(606);
  flCtx.clearRect(0, 0, 256, 256);
  // Subtle dark woody inner branch strokes
  flCtx.strokeStyle = 'rgba(42,35,24,0.85)';
  flCtx.lineWidth = 3;
  for (let b = 0; b < 7; b++) {
    const a = randF() * Math.PI * 2;
    flCtx.beginPath();
    flCtx.moveTo(128, 128);
    flCtx.lineTo(128 + Math.cos(a) * (65 + randF() * 35), 128 + Math.sin(a) * (65 + randF() * 35));
    flCtx.stroke();
  }
  // 2 passes: deep shadow leaves first, then sunlit olive/autumn tip leaves
  for (let pass = 0; pass < 2; pass++) {
    const count = pass === 0 ? 48 : 34;
    for (let i = 0; i < count; i++) {
      const ang = randF() * Math.PI * 2;
      const rad = Math.sqrt(randF()) * (pass === 0 ? 84 : 74);
      const lx = 128 + Math.cos(ang) * rad;
      const ly = 128 + Math.sin(ang) * rad;
      flCtx.save();
      flCtx.translate(lx, ly);
      flCtx.rotate(randF() * Math.PI * 2);
      const lLen = 18 + randF() * 22;
      const lWid = 8 + randF() * 7;
      const base = pass === 0 ? 34 + randF() * 28 : 58 + randF() * 44;
      const warm = randF() > 0.78 ? 22 : 0;
      flCtx.fillStyle = `rgb(${Math.floor(base * 0.78 + warm)}, ${Math.floor(base + 14 + warm * 0.4)}, ${Math.floor(base * 0.42)})`;
      flCtx.beginPath();
      flCtx.moveTo(-lLen, 0);
      flCtx.quadraticCurveTo(0, -lWid * 1.2, lLen, 0);
      flCtx.quadraticCurveTo(0, lWid * 1.2, -lLen, 0);
      flCtx.fill();
      flCtx.strokeStyle = `rgba(22, 30, 14, ${pass === 0 ? 0.5 : 0.25})`;
      flCtx.lineWidth = 1;
      flCtx.beginPath();
      flCtx.moveTo(-lLen * 0.85, 0);
      flCtx.lineTo(lLen * 0.85, 0);
      flCtx.stroke();
      flCtx.restore();
    }
  }
  const foliageCardMap = new THREE.CanvasTexture(flC);
  foliageCardMap.colorSpace = THREE.SRGBColorSpace;
  foliageCardMap.needsUpdate = true;

  // Soft radial contact shadow
  const [shC, shCtx] = makeCanvas(128, 128);
  const shg = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  shg.addColorStop(0, 'rgba(0,0,0,0.68)');
  shg.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  shg.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shg;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shC);

  // Soft glowing spore sprite
  const [spC, spCtx] = makeCanvas(64, 64);
  const spg = spCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  spg.addColorStop(0, 'rgba(255,246,214,0.95)');
  spg.addColorStop(0.35, 'rgba(220,206,158,0.45)');
  spg.addColorStop(1, 'rgba(220,206,158,0)');
  spCtx.fillStyle = spg;
  spCtx.fillRect(0, 0, 64, 64);
  const sporeSpriteMap = new THREE.CanvasTexture(spC);

  // Abandoned building recessed dark window interior texture
  const [wfC, wfCtx] = makeCanvas(128, 128);
  const wfg = wfCtx.createLinearGradient(0, 0, 0, 128);
  wfg.addColorStop(0, '#101414');
  wfg.addColorStop(0.55, '#19211f');
  wfg.addColorStop(1, '#0b0e0d');
  wfCtx.fillStyle = wfg;
  wfCtx.fillRect(0, 0, 128, 128);
  // Subtle diagonal shattered glass reflection
  wfCtx.fillStyle = 'rgba(130, 152, 146, 0.22)';
  wfCtx.beginPath();
  wfCtx.moveTo(0, 0);
  wfCtx.lineTo(54, 0);
  wfCtx.lineTo(18, 80);
  wfCtx.lineTo(0, 58);
  wfCtx.closePath();
  wfCtx.fill();
  const windowFacadeMap = new THREE.CanvasTexture(wfC);
  windowFacadeMap.colorSpace = THREE.SRGBColorSpace;

  const allTex = [
    asphaltMap,
    concreteMap,
    brickMap,
    rustedCarMap,
    infectedFleshMap,
    realSkinMap,
    asphaltRoughness,
    concreteBump,
    skinMap,
    skinBump,
    skinRoughness,
    nailMap,
    jacketMap,
    jacketBump,
    knurledMetalBump,
    creatureSkinMap,
    fungusMap,
    fungusBump,
    barkMap,
    barkBump,
    foliageCardMap,
    contactShadowMap,
    sporeSpriteMap,
    windowFacadeMap,
  ];

  return {
    asphaltMap,
    concreteMap,
    brickMap,
    rustedCarMap,
    infectedFleshMap,
    realSkinMap,
    asphaltRoughness,
    concreteBump,
    skinMap,
    skinBump,
    skinRoughness,
    nailMap,
    jacketMap,
    jacketBump,
    knurledMetalBump,
    creatureSkinMap,
    fungusMap,
    fungusBump,
    barkMap,
    barkBump,
    foliageCardMap,
    contactShadowMap,
    sporeSpriteMap,
    windowFacadeMap,
    dispose: () => {
      allTex.forEach((t) => t.dispose());
    },
  };
}
