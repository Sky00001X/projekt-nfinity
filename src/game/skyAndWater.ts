import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { WATER_ZONES } from './worldData';

export interface SkyAndWaterHandle {
  sunDirection: THREE.Vector3;
  sky: Sky;
  update: (time: number, playerX: number, playerZ: number, playerSpeed: number, ripplePulse: number) => void;
  dispose: () => void;
}

export function createSkyAndWater(scene: THREE.Scene): SkyAndWaterHandle {
  // Physically based Sky shader (late golden-hour overcast moody light like The Last of Us)
  const sky = new Sky();
  sky.scale.setScalar(420);
  scene.add(sky);

  const skyUniforms = sky.material.uniforms;
  skyUniforms['rayleigh'].value = 2.4;
  skyUniforms['mieCoefficient'].value = 0.038;
  skyUniforms['mieDirectionalG'].value = 0.84;

  const sunDirection = new THREE.Vector3();
  const phi = THREE.MathUtils.degToRad(90 - 15.5); // Low dramatic golden sun
  const theta = THREE.MathUtils.degToRad(198); // Shimmering right across northern skyline & water
  sunDirection.setFromSphericalCoords(1, phi, theta);
  skyUniforms['sunPosition'].value.copy(sunDirection);

  // Volumetric-feeling animated cloud dome layered beneath the sky sphere
  const cloudGeo = new THREE.SphereGeometry(260, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDirection.clone() },
      uCloudColorLight: { value: new THREE.Color('#e2c9a6') },
      uCloudColorDark: { value: new THREE.Color('#394345') },
      uHorizonColor: { value: new THREE.Color('#77817c') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uCloudColorLight;
      uniform vec3 uCloudColorDark;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = max(dir.y, 0.02);
        vec2 uv = dir.xz / (elev + 0.16) * 0.85;
        vec2 drift1 = vec2(uTime * 0.018, uTime * 0.008);
        vec2 drift2 = vec2(uTime * 0.032, -uTime * 0.011);

        float n1 = fbm(uv + drift1);
        float n2 = fbm(uv * 1.9 + drift2 + n1 * 0.45);
        float density = smoothstep(0.38, 0.78, n1 * 0.65 + n2 * 0.42);

        // Sunlit edge scattering
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float silverLining = pow(sunDot, 5.0) * (1.0 - density * 0.55);
        float topLight = smoothstep(0.35, 0.85, fbm(uv + drift1 + normalize(uSunDir).xz * 0.14));

        vec3 col = mix(uCloudColorDark, uCloudColorLight, 0.3 + topLight * 0.5 + silverLining * 0.7);
        float horizonFade = smoothstep(0.0, 0.22, dir.y);
        col = mix(uHorizonColor, col, horizonFade);

        float alpha = density * horizonFade * 0.86;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const cloudDome = new THREE.Mesh(cloudGeo, cloudMat);
  cloudDome.renderOrder = -1;
  scene.add(cloudDome);

  // Realistic dynamic floodwater ShaderMaterial shared across flooded zones
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDirection.clone() },
      uSunColor: { value: new THREE.Color('#ffdca8') },
      uSkyColor: { value: new THREE.Color('#7f9490') },
      uDeepColor: { value: new THREE.Color('#132220') },
      uShallowColor: { value: new THREE.Color('#2c3c2f') },
      uFogColor: { value: new THREE.Color('#69746f') },
      uFogDensity: { value: 0.0155 },
      uPlayerPos: { value: new THREE.Vector2(0, 32) },
      uPlayerSpeed: { value: 0 },
      uRipplePulse: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float wave = sin(wp.x * 0.6 + uTime * 1.1) * 0.012
                   + cos(wp.z * 0.75 - uTime * 0.9) * 0.01
                   + sin((wp.x + wp.z) * 1.3 + uTime * 1.6) * 0.005;
        wp.y += wave;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec2 uPlayerPos;
      uniform float uPlayerSpeed;
      uniform float uRipplePulse;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float waveH(vec2 p) {
        float h = 0.0;
        h += sin(p.x * 1.7 + uTime * 1.45 + p.y * 0.8) * 0.022;
        h += cos(p.y * 2.3 - uTime * 1.2 + p.x * 1.1) * 0.018;
        h += sin((p.x - p.y) * 3.8 + uTime * 2.1) * 0.009;
        h += cos((p.x * 2.1 + p.y * 3.2) - uTime * 2.6) * 0.006;

        // Player wading concentric ripples
        float dp = length(p - uPlayerPos);
        float rippleEnv = exp(-dp * 0.55) * (0.35 + uPlayerSpeed * 0.25 + uRipplePulse * 0.8);
        h += sin(dp * 12.0 - uTime * 7.5) * 0.022 * rippleEnv;
        return h;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.06;
        float hx = waveH(p + vec2(eps, 0.0)) - waveH(p - vec2(eps, 0.0));
        float hz = waveH(p + vec2(0.0, eps)) - waveH(p - vec2(0.0, eps));
        vec3 N = normalize(vec3(-hx * 5.2, 1.0, -hz * 5.2));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        fresnel = clamp(0.14 + fresnel * 0.82, 0.0, 1.0);

        // Specular sun glints
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 140.0);
        float broadSpec = pow(max(dot(N, H), 0.0), 18.0) * 0.24;

        // Soft edge foam & moss scum blending
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float depthFactor = smoothstep(0.0, 0.22, edgeDist);
        vec3 waterBody = mix(uShallowColor, uDeepColor, depthFactor);

        // Subtle shimmering caustics
        float caustic = sin(p.x * 5.5 + uTime * 1.4) * sin(p.y * 5.1 - uTime * 1.1);
        caustic = smoothstep(0.45, 0.95, caustic) * 0.14 * (1.0 - depthFactor * 0.5);
        waterBody += vec3(0.45, 0.56, 0.42) * caustic;

        vec3 reflectedSky = mix(uSkyColor, uSunColor * 0.85, pow(max(dot(reflect(-V, N), L), 0.0), 3.0) * 0.48);
        vec3 col = mix(waterBody, reflectedSky, fresnel);
        col += uSunColor * (spec * 1.85 + broadSpec);

        // Delicate shoreline ring froth around player footsteps
        float dp = length(p - uPlayerPos);
        float foamRing = smoothstep(0.55, 0.72, sin(dp * 10.0 - uTime * 7.5)) * exp(-dp * 0.65) * clamp(uPlayerSpeed * 0.18 + uRipplePulse * 0.45, 0.0, 0.5);
        col += vec3(0.75, 0.82, 0.78) * foamRing;

        // Exponential distance fog match
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

        float alpha = smoothstep(0.0, 0.045, edgeDist) * mix(0.68, 0.86, fresnel);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const waterMeshes: THREE.Mesh[] = [];
  for (const w of WATER_ZONES) {
    const geo = new THREE.PlaneGeometry(w.maxX - w.minX, w.maxZ - w.minZ, 28, 28);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, waterMat);
    mesh.position.set((w.minX + w.maxX) / 2, w.surfaceY, (w.minZ + w.maxZ) / 2);
    mesh.renderOrder = 2;
    scene.add(mesh);
    waterMeshes.push(mesh);
  }

  return {
    sunDirection,
    sky,
    update: (time, playerX, playerZ, playerSpeed, ripplePulse) => {
      cloudMat.uniforms.uTime.value = time;
      waterMat.uniforms.uTime.value = time;
      waterMat.uniforms.uPlayerPos.value.set(playerX, playerZ);
      waterMat.uniforms.uPlayerSpeed.value = playerSpeed;
      waterMat.uniforms.uRipplePulse.value = ripplePulse;
    },
    dispose: () => {
      cloudGeo.dispose();
      cloudMat.dispose();
      waterMat.dispose();
      waterMeshes.forEach((m) => m.geometry.dispose());
    },
  };
}
