import * as THREE from 'three';

export interface SssUniforms {
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSssColor: { value: THREE.Color };
  uSssStrength: { value: number };
  uSssPower: { value: number };
  uSssDistortion: { value: number };
  uSssAmbient: { value: number };
}

export interface TerrainUniforms extends SssUniforms {
  uNoiseStrength: { value: number };
  uSplatStrength: { value: number };
  uAoIntensity: { value: number };
  uRoughnessMul: { value: number };
}

/**
 * Injects physically-inspired view-dependent Subsurface Scattering (SSS)
 * into any MeshStandardMaterial or MeshPhysicalMaterial via onBeforeCompile,
 * preserving full PBR lighting, normal maps, shadows, and IBL reflections.
 */
export function applySubsurfaceScattering(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: {
    sunDir: THREE.Vector3;
    sunColor: THREE.Color;
    sssColor: number;
    strength?: number;
    power?: number;
    distortion?: number;
    ambient?: number;
    cacheKey?: string;
  },
): SssUniforms {
  const uniforms: SssUniforms = {
    uSunDir: { value: options.sunDir.clone().normalize() },
    uSunColor: { value: options.sunColor.clone() },
    uSssColor: { value: new THREE.Color(options.sssColor) },
    uSssStrength: { value: options.strength ?? 0.9 },
    uSssPower: { value: options.power ?? 3.0 },
    uSssDistortion: { value: options.distortion ?? 0.35 },
    uSssAmbient: { value: options.ambient ?? 0.14 },
  };

  material.userData.sssUniforms = uniforms;
  material.customProgramCacheKey = () =>
    `sss_${options.cacheKey ?? 'default'}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunColor = uniforms.uSunColor;
    shader.uniforms.uSssColor = uniforms.uSssColor;
    shader.uniforms.uSssStrength = uniforms.uSssStrength;
    shader.uniforms.uSssPower = uniforms.uSssPower;
    shader.uniforms.uSssDistortion = uniforms.uSssDistortion;
    shader.uniforms.uSssAmbient = uniforms.uSssAmbient;

    shader.vertexShader =
      `
varying vec3 vSssWorldNormal;
varying vec3 vSssWorldPos;
` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
#include <worldpos_vertex>
vec4 sssWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  sssWp = instanceMatrix * sssWp;
#endif
sssWp = modelMatrix * sssWp;
vSssWorldPos = sssWp.xyz;

vec3 sssWn = objectNormal;
#ifdef USE_INSTANCING
  sssWn = mat3( instanceMatrix ) * sssWn;
#endif
vSssWorldNormal = normalize( mat3( modelMatrix ) * sssWn );
`,
      );

    shader.fragmentShader =
      `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSssColor;
uniform float uSssStrength;
uniform float uSssPower;
uniform float uSssDistortion;
uniform float uSssAmbient;
varying vec3 vSssWorldNormal;
varying vec3 vSssWorldPos;
` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
vec3 sssViewDir = normalize( cameraPosition - vSssWorldPos );
vec3 sssLightVec = normalize( uSunDir + vSssWorldNormal * uSssDistortion );
float sssBack = pow( clamp( dot( sssViewDir, -sssLightVec ), 0.0, 1.0 ), uSssPower );
float sssWrap = clamp( dot( vSssWorldNormal, uSunDir ) * 0.5 + 0.5, 0.0, 1.0 );
float sssRim = pow( 1.0 - max( dot( sssViewDir, normalize( vSssWorldNormal ) ), 0.0 ), 2.2 );
vec3 sssGlow = ( sssBack * 0.42 + sssWrap * uSssAmbient * 0.65 + sssRim * 0.16 * sssWrap ) * uSssColor * uSunColor * uSssStrength;
gl_FragColor.rgb += sssGlow;
#include <dithering_fragment>
`,
      );
  };

  return uniforms;
}

/**
 * Creates the custom Golden Hour Sky Dome ShaderMaterial with Rayleigh & Mie
 * horizon scattering, radiant sun disk, soft corona, and warm sunset clouds.
 */
export function createGoldenHourSkyMaterial(sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uTime: { value: 0 },
      uZenithColor: { value: new THREE.Color(0x1f3668) },
      uMidSkyColor: { value: new THREE.Color(0x7c5876) },
      uHorizonColor: { value: new THREE.Color(0xf2a154) },
      uGroundColor: { value: new THREE.Color(0x4a3126) },
      uSunColor: { value: new THREE.Color(0xffdca0) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, -1.0, 1.0);

        // Sky gradient across Golden Hour atmospheric bands
        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, max(elev, 0.0)));
        sky = mix(sky, uZenithColor, smoothstep(0.20, 0.85, max(elev, 0.0)));
        sky = mix(uGroundColor, sky, smoothstep(-0.22, 0.04, elev));

        // Mie forward scattering glow around the low sun (balanced to avoid blinding glare)
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float haloWide = pow(sunDot, 5.0) * 0.28;
        float haloTight = pow(sunDot, 48.0) * 0.42;
        float sunDisk = smoothstep(0.9974, 0.9992, sunDot) * 1.45;
        sky += uSunColor * (haloWide * 0.48 + haloTight * 0.68 + sunDisk);

        // Subtle glowing sunset horizon band
        float horizonGlow = exp(-abs(elev) * 11.0) * (0.28 + 0.55 * pow(sunDot, 2.0));
        sky += vec3(1.0, 0.58, 0.24) * horizonGlow * 0.22;

        // Layered golden-rimmed cirrus clouds drifting slowly
        if (elev > 0.02) {
          vec2 cloudUv = dir.xz / (elev + 0.22) * 1.45 + vec2(uTime * 0.009, uTime * 0.004);
          float c = fbm(cloudUv);
          float cMask = smoothstep(0.46, 0.78, c) * smoothstep(0.02, 0.18, elev) * (1.0 - smoothstep(0.65, 0.96, elev));
          vec3 cloudShadow = mix(uMidSkyColor * 0.75, vec3(0.48, 0.34, 0.42), 0.5);
          vec3 cloudLit = mix(vec3(1.0, 0.76, 0.48), uSunColor * 1.35, pow(sunDot, 3.0));
          vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.35, 0.8, c + sunDot * 0.35));
          sky = mix(sky, cloudCol, cMask * 0.62);
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Layered volumetric mist / cloud sea drifting through the valley beneath the ridge.
 */
export function createVolumetricMistMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uColorWarm: { value: new THREE.Color(0xffbe76) },
      uColorCool: { value: new THREE.Color(0x9a88a8) },
      uSunDir: { value: new THREE.Vector3(-0.4, 0.22, -0.88).normalize() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColorWarm;
      uniform vec3 uColorCool;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        return 0.6 * noise(p) + 0.4 * noise(p * 2.07 + vec2(3.1, 1.7));
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float edgeFade = smoothstep(0.5, 0.14, length(centered));

        vec2 flow1 = vUv * 4.5 + vec2(uTime * 0.032, -uTime * 0.015);
        float density = fbm(flow1);
        float wisps = smoothstep(0.28, 0.80, density);

        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        float sunScatter = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 3.0);
        vec3 col = mix(uColorCool, uColorWarm, 0.52 + sunScatter * 0.48 + wisps * 0.18);

        float alpha = wisps * edgeFade * 0.16 * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Volumetric crepuscular sunbeams (god-rays) slanting from the Golden Hour sun.
 */
export function createGodRayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uColor: { value: new THREE.Color(0xffbd69) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        float hFade = sin(vUv.x * 3.14159265);
        hFade = pow(max(hFade, 0.0), 2.4);

        float shimmer = 0.72 + 0.28 * sin(vUv.x * 16.0 + uTime * 0.45) * cos(vUv.y * 5.0 - uTime * 0.28);
        float alpha = vFade * hFade * shimmer * 0.032 * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Animated GLSL Water Caustics shader for the submerged rocky beds of alpine meltwater pools!
 * Produces dual-layer drifting turquoise/gold interference light webs + subtle underwater absorption.
 */
export function createWaterCausticsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCausticsIntensity: { value: 1.25 },
      uDeepColor: { value: new THREE.Color(0x0b3a4a) },
      uShallowColor: { value: new THREE.Color(0x1f8291) },
      uCausticColor: { value: new THREE.Color(0x9ff7ff) },
      uSunTint: { value: new THREE.Color(0xffd28a) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uCausticsIntensity;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uCausticColor;
      uniform vec3 uSunTint;
      varying vec2 vUv;

      // Fast layered interference water caustics (no heavy nested 3x3 loops per pixel!)
      float fastCaustic(vec2 uv, float t) {
        vec2 p = uv * 6.0;
        float a = sin(p.x + sin(p.y * 1.3 + t)) + cos(p.y - cos(p.x * 1.1 - t * 0.8));
        float b = sin((p.x + p.y) * 0.8 - t * 1.1) + cos((p.x - p.y) * 0.9 + t * 0.9);
        float ridge = 1.0 - abs(a * 0.25 + b * 0.25);
        return pow(clamp(ridge, 0.0, 1.0), 5.0);
      }

      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c) * 2.0;
        float basin = smoothstep(1.0, 0.3, r);

        float pebble = 0.72 + 0.28 * sin(vUv.x * 26.0) * cos(vUv.y * 22.0);
        vec3 bed = mix(uShallowColor, uDeepColor, clamp(basin * 0.85, 0.0, 1.0)) * pebble;

        float c1 = fastCaustic(vUv * 1.35 + vec2(uTime * 0.08, -uTime * 0.06), uTime * 1.3);
        float c2 = fastCaustic(vUv * 1.85 - vec2(uTime * 0.07, uTime * 0.09), uTime * 1.1 + 2.4);
        float caustics = clamp((c1 * 0.78 + c2 * 0.62) * basin * uCausticsIntensity, 0.0, 1.6);

        vec3 glowCol = mix(uCausticColor, uSunTint, 0.28);
        vec3 col = bed + glowCol * caustics * 0.95;

        // Soft shoreline rim fade
        float alpha = smoothstep(1.0, 0.78, r);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

/**
 * Fallback translucent Fresnel reflective water overlay used on top of the caustics bed
 * when real planar Reflector is disabled or running under software WebGL.
 */
export function createWaterSurfaceFallbackMaterial(sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uSkyColor: { value: new THREE.Color(0xe6a66c) },
      uZenithColor: { value: new THREE.Color(0x28477d) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uZenithColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float mask = smoothstep(1.0, 0.8, r);
        vec3 n = normalize(vec3(
          sin(vUv.x * 28.0 + uTime * 2.2) * 0.06,
          1.0,
          cos(vUv.y * 24.0 - uTime * 1.9) * 0.06
        ));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        vec3 refl = mix(uZenithColor, uSkyColor, clamp(0.45 + fresnel * 0.55, 0.0, 1.0));
        vec3 halfV = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(n, halfV), 0.0), 96.0) * 1.8;
        gl_FragColor = vec4(refl + vec3(1.0, 0.86, 0.58) * spec, (0.22 + fresnel * 0.45) * mask);
      }
    `,
  });
}

/**
 * Extends the mountain terrain PBR material with:
 * - Procedural Noise (FBM & ridged crack micro-detail)
 * - 4-Layer Texture Splatting (Granite Cliff, Mossy Alpine Earth, Packed Trail Gravel, Wind-Rippled Snow)
 * - Dynamic Roughness Map modulation (dry rock vs wet glossy trail seams & icy snow)
 * - Procedural Crevice Ambient Occlusion (AO)
 * - Golden Hour Snow Subsurface Scattering (SSS)!
 */
export function applyMountainTerrainShader(
  material: THREE.MeshStandardMaterial,
  sunDir: THREE.Vector3,
  sunColor: THREE.Color,
): TerrainUniforms {
  const uniforms: TerrainUniforms = {
    uSunDir: { value: sunDir.clone().normalize() },
    uSunColor: { value: sunColor.clone() },
    uSssColor: { value: new THREE.Color(0xffb56b) },
    uSssStrength: { value: 0.72 },
    uSssPower: { value: 3.0 },
    uSssDistortion: { value: 0.45 },
    uSssAmbient: { value: 0.14 },
    uNoiseStrength: { value: 1.0 },
    uSplatStrength: { value: 1.0 },
    uAoIntensity: { value: 1.0 },
    uRoughnessMul: { value: 1.0 },
  };
  material.userData.sssUniforms = uniforms;
  material.customProgramCacheKey = () => 'mountain_terrain_splat_pbr_sss_v2';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uSunColor = uniforms.uSunColor;
    shader.uniforms.uSssColor = uniforms.uSssColor;
    shader.uniforms.uSssStrength = uniforms.uSssStrength;
    shader.uniforms.uSssPower = uniforms.uSssPower;
    shader.uniforms.uSssDistortion = uniforms.uSssDistortion;
    shader.uniforms.uSssAmbient = uniforms.uSssAmbient;
    shader.uniforms.uNoiseStrength = uniforms.uNoiseStrength;
    shader.uniforms.uSplatStrength = uniforms.uSplatStrength;
    shader.uniforms.uAoIntensity = uniforms.uAoIntensity;
    shader.uniforms.uRoughnessMul = uniforms.uRoughnessMul;

    shader.vertexShader =
      `
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
varying float vTrailEdgeDist;
attribute float aTrailMask;
` +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
#include <worldpos_vertex>
vec4 tWp = modelMatrix * vec4( transformed, 1.0 );
vTerrainWorldPos = tWp.xyz;
vTerrainWorldNormal = normalize( mat3( modelMatrix ) * objectNormal );
vTrailEdgeDist = aTrailMask;
`,
      );

    shader.fragmentShader =
      `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSssColor;
uniform float uSssStrength;
uniform float uSssPower;
uniform float uSssDistortion;
uniform float uSssAmbient;
uniform float uNoiseStrength;
uniform float uSplatStrength;
uniform float uAoIntensity;
uniform float uRoughnessMul;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
varying float vTrailEdgeDist;

float trHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float trNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(trHash(i), trHash(i + vec2(1.0, 0.0)), u.x),
    mix(trHash(i + vec2(0.0, 1.0)), trHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float trFbm(vec2 p) {
  return 0.62 * trNoise(p) + 0.38 * trNoise(p * 2.13 + vec2(3.7, 1.9));
}
` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
#include <color_fragment>
// Fast multi-scale Procedural Noise in world space
float procMacro = trFbm(vTerrainWorldPos.xz * 0.1);
float procDetail = trNoise(vTerrainWorldPos.xz * 0.48 + vec2(4.2, 9.1));
float ridged = 1.0 - abs(procDetail * 2.0 - 1.0);
float strataNoise = sin(vTerrainWorldPos.y * 1.15 + procMacro * 4.2) * 0.5 + 0.5;

// --- 4-Layer Texture Splatting ---
float slopeUp = smoothstep(0.56, 0.86, vTerrainWorldNormal.y);
float altitudeNorm = clamp(vTerrainWorldPos.y / 210.0, 0.0, 1.0);

// Layer 1: Stratified Granite Cliff Rock (base)
vec3 cliffRock = diffuseColor.rgb * mix(0.84, 1.18, strataNoise * 0.6 + procMacro * 0.4);

// Layer 2: Mossy Alpine Meadow / Earth (lower ledges + moderate slope)
float mossMask = (1.0 - smoothstep(0.18, 0.62, altitudeNorm + procMacro * 0.16)) * slopeUp * smoothstep(0.15, 0.65, vTrailEdgeDist);
vec3 alpineMoss = vec3(0.24, 0.34, 0.20) * (0.78 + procDetail * 0.48);

// Layer 3: Warm Packed Trail Gravel (center walking path)
float trailMask = (1.0 - smoothstep(0.06, 0.48, vTrailEdgeDist + (procDetail - 0.5) * 0.12));
vec3 trailGravel = vec3(0.56, 0.44, 0.33) * (0.82 + procDetail * 0.38);

// Layer 4: Crystalline Wind-Rippled Snow (high ridges + flat crests)
float snowMask = clamp((smoothstep(0.28, 0.88, vTrailEdgeDist + (procMacro - 0.45) * 0.28) * slopeUp) + (smoothstep(0.25, 0.88, altitudeNorm + (procMacro - 0.5) * 0.2) * slopeUp * 0.72), 0.0, 0.94);
vec3 snowColor = vec3(0.90, 0.93, 0.98) * (0.92 + procDetail * 0.12);

vec3 splatted = mix(cliffRock, alpineMoss, mossMask * 0.82);
splatted = mix(splatted, trailGravel, trailMask * 0.72);
splatted = mix(splatted, snowColor, snowMask);

// Apply live Procedural Noise micro-cracks & strata relief
float noiseMod = mix(1.0, 0.80 + procDetail * 0.34 - pow(ridged, 4.0) * 0.22, uNoiseStrength);
splatted *= noiseMod;

// Blend smoothly between raw texture and full 4-layer splatting via slider
diffuseColor.rgb = mix(diffuseColor.rgb, splatted, clamp(uSplatStrength, 0.0, 1.0));

// Procedural Crevice & Cliff-Base Ambient Occlusion
float creviceAo = 1.0 - pow(ridged, 3.0) * 0.38 * uAoIntensity;
float cliffAo = mix(0.68, 1.0, smoothstep(0.2, 0.92, vTerrainWorldNormal.y));
float aoFactor = clamp(mix(1.0, creviceAo * cliffAo, clamp(uAoIntensity, 0.0, 1.2)), 0.35, 1.0);
diffuseColor.rgb *= aoFactor;
`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
#include <roughnessmap_fragment>
float rSlope = smoothstep(0.56, 0.86, vTerrainWorldNormal.y);
float rAlt = clamp(vTerrainWorldPos.y / 210.0, 0.0, 1.0);
float rSnow = clamp(smoothstep(0.28, 0.88, vTrailEdgeDist) * rSlope + smoothstep(0.25, 0.88, rAlt) * rSlope * 0.72, 0.0, 0.94);
float rNoise = trFbm(vTerrainWorldPos.xz * 0.38);
float dampPatch = smoothstep(0.68, 0.84, rNoise) * (1.0 - smoothstep(0.1, 0.45, vTrailEdgeDist));
roughnessFactor = mix(roughnessFactor, 0.28, rSnow);
roughnessFactor = mix(roughnessFactor, 0.14, dampPatch * 0.75);
roughnessFactor = clamp(roughnessFactor * uRoughnessMul, 0.08, 1.0);
`,
        )
        .replace(
          '#include <dithering_fragment>',
          `
// Snow Subsurface Scattering (SSS) glow backlit by Golden Hour sun
float snowUp = smoothstep(0.60, 0.90, vTerrainWorldNormal.y);
float sssElev = smoothstep(8.0, 120.0, vTerrainWorldPos.y) * 0.5 + smoothstep(0.25, 0.85, vTrailEdgeDist) * 0.5;
vec3 sView = normalize(cameraPosition - vTerrainWorldPos);
vec3 sL = normalize(uSunDir + vTerrainWorldNormal * uSssDistortion);
float sBack = pow(clamp(dot(sView, -sL), 0.0, 1.0), uSssPower);
vec3 snowSss = uSssColor * uSunColor * (sBack * 0.30 + uSssAmbient * 0.28) * snowUp * sssElev * uSssStrength;
gl_FragColor.rgb += snowSss;
#include <dithering_fragment>
`,
        );
  };

  return uniforms;
}
