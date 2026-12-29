import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  displacementMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
}

export interface ProceduralTextureLibrary {
  rock: PbrTextureSet;
  snow: PbrTextureSet;
  fabric: PbrTextureSet;
  bark: PbrTextureSet;
  ice: { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture };
  contactShadow: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  particleSpark: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast tileable 2D value noise using periodic lattice wrapping
function periodicHash(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

function periodicNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = periodicHash(ix, iy, freq, seed);
  const b = periodicHash(ix + 1, iy, freq, seed);
  const c = periodicHash(ix, iy + 1, freq, seed);
  const d = periodicHash(ix + 1, iy + 1, freq, seed);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * periodicNoise(u, v, freq, seed + i * 17.3);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Generate tangent-space normal map from a tileable scalar height array [0..1] via Sobel */
function heightToNormalData(
  height: Float32Array,
  size: number,
  strength: number,
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;

      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * size + x) * 4;
      data[idx] = clampByte((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = clampByte((-dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return data;
}

function makeDataTexture(
  data: Uint8Array,
  size: number,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRockSet(size: number, anisotropy: number): PbrTextureSet {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const disp = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Stratified granite rock layers + angular cracks
      const warp = tileableFbm(u, v, 4, 3, 1.3) * 0.14;
      const strata = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
      const base = tileableFbm(u, v, 6, 4, 4.7);
      const ridge = 1.0 - Math.abs(tileableFbm(u, v, 8, 3, 12.1) * 2 - 1);
      const crack = Math.pow(ridge, 5);
      const micro = periodicNoise(u, v, 32, 21.5);

      const h = Math.max(0, Math.min(1, base * 0.52 + strata * 0.24 + micro * 0.12 - crack * 0.32 + 0.14));
      const i = y * size + x;
      height[i] = h;

      // Warm alpine slate/granite palette (ochre-grey sunlit tones + deep umber cracks)
      const rockR = 88 + h * 86 + strata * 16 - crack * 44;
      const rockG = 78 + h * 76 + strata * 10 - crack * 40;
      const rockB = 72 + h * 70 - strata * 2 - crack * 35;
      const p = i * 4;
      albedo[p] = clampByte(rockR);
      albedo[p + 1] = clampByte(rockG);
      albedo[p + 2] = clampByte(rockB);
      albedo[p + 3] = 255;

      // Crevices rougher (matte), exposed stone facets slightly smoother
      const rVal = clampByte((0.72 + (1 - h) * 0.22 + crack * 0.12) * 255);
      rough[p] = rough[p + 1] = rough[p + 2] = rVal;
      rough[p + 3] = 255;

      const dVal = clampByte(h * 255);
      disp[p] = disp[p + 1] = disp[p + 2] = dVal;
      disp[p + 3] = 255;

      const aoVal = clampByte((0.55 + h * 0.45 - crack * 0.35) * 255);
      ao[p] = ao[p + 1] = ao[p + 2] = aoVal;
      ao[p + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedo, size, true, anisotropy, 6, 12),
    normalMap: makeDataTexture(heightToNormalData(height, size, 5.4), size, false, anisotropy, 6, 12),
    roughnessMap: makeDataTexture(rough, size, false, anisotropy, 6, 12),
    displacementMap: makeDataTexture(disp, size, false, anisotropy, 6, 12),
    aoMap: makeDataTexture(ao, size, false, anisotropy, 6, 12),
  };
}

function createSnowSet(size: number, anisotropy: number): PbrTextureSet {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const disp = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Wind-sculpted sastrugi ripples + micro crystal sparkle
      const drift = tileableFbm(u * 1, v * 1, 4, 3, 33.1);
      const ripple = Math.sin((u * 4 + v * 2 + drift * 0.8) * Math.PI * 2) * 0.5 + 0.5;
      const sparkle = periodicNoise(u, v, 64, 91.2);
      const h = Math.max(0, Math.min(1, drift * 0.65 + ripple * 0.28 + sparkle * 0.07));
      const i = y * size + x;
      height[i] = h;

      const p = i * 4;
      // Crisp cool-blue shadowed troughs, pure bright crests
      albedo[p] = clampByte(226 + h * 26);
      albedo[p + 1] = clampByte(230 + h * 23);
      albedo[p + 2] = clampByte(242 + h * 13);
      albedo[p + 3] = 255;

      // Subtle icy glint facets
      const glint = sparkle > 0.86 ? -0.35 : 0;
      const rVal = clampByte((0.46 + (1 - h) * 0.24 + glint) * 255);
      rough[p] = rough[p + 1] = rough[p + 2] = rVal;
      rough[p + 3] = 255;

      const dVal = clampByte(h * 255);
      disp[p] = disp[p + 1] = disp[p + 2] = dVal;
      disp[p + 3] = 255;

      const aoVal = clampByte((0.78 + h * 0.22) * 255);
      ao[p] = ao[p + 1] = ao[p + 2] = aoVal;
      ao[p + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedo, size, true, anisotropy, 4, 4),
    normalMap: makeDataTexture(heightToNormalData(height, size, 3.6), size, false, anisotropy, 4, 4),
    roughnessMap: makeDataTexture(rough, size, false, anisotropy, 4, 4),
    displacementMap: makeDataTexture(disp, size, false, anisotropy, 4, 4),
    aoMap: makeDataTexture(ao, size, false, anisotropy, 4, 4),
  };
}

function createFabricSet(size: number, anisotropy: number): PbrTextureSet {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const disp = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin((x / size) * Math.PI * 48) * 0.5 + 0.5;
      const weft = Math.sin((y / size) * Math.PI * 48) * 0.5 + 0.5;
      const checker = ((x >> 2) + (y >> 2)) & 1;
      const weave = checker ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3;
      const wool = periodicNoise(x / size, y / size, 16, 44.3) * 0.16;
      const h = Math.max(0, Math.min(1, weave * 0.8 + wool));

      const i = y * size + x;
      height[i] = h;
      const p = i * 4;
      // Rich crimson alpine scarf with subtle gold expedition trim stripe
      const stripe = y > size * 0.12 && y < size * 0.19;
      if (stripe) {
        albedo[p] = clampByte(228 * (0.85 + h * 0.15));
        albedo[p + 1] = clampByte(174 * (0.85 + h * 0.15));
        albedo[p + 2] = clampByte(78 * (0.85 + h * 0.15));
      } else {
        albedo[p] = clampByte(192 * (0.78 + h * 0.28));
        albedo[p + 1] = clampByte(42 * (0.78 + h * 0.28));
        albedo[p + 2] = clampByte(38 * (0.78 + h * 0.28));
      }
      albedo[p + 3] = 255;

      const rVal = clampByte((0.76 + (1 - h) * 0.2) * 255);
      rough[p] = rough[p + 1] = rough[p + 2] = rVal;
      rough[p + 3] = 255;

      const dVal = clampByte(h * 255);
      disp[p] = disp[p + 1] = disp[p + 2] = dVal;
      disp[p + 3] = 255;

      const aoVal = clampByte((0.7 + h * 0.3) * 255);
      ao[p] = ao[p + 1] = ao[p + 2] = aoVal;
      ao[p + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedo, size, true, anisotropy, 1, 1),
    normalMap: makeDataTexture(heightToNormalData(height, size, 2.0), size, false, anisotropy, 1, 1),
    roughnessMap: makeDataTexture(rough, size, false, anisotropy, 1, 1),
    displacementMap: makeDataTexture(disp, size, false, anisotropy, 1, 1),
    aoMap: makeDataTexture(ao, size, false, anisotropy, 1, 1),
  };
}

function createBarkSet(size: number, anisotropy: number): PbrTextureSet {
  const height = new Float32Array(size * size);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const disp = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ridge = tileableFbm(u * 1, v * 1, 8, 4, 71.9);
      const furrow = Math.sin((u * 14 + ridge * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      const h = Math.max(0, Math.min(1, furrow * 0.65 + ridge * 0.35));
      const i = y * size + x;
      height[i] = h;
      const p = i * 4;
      albedo[p] = clampByte(58 + h * 64);
      albedo[p + 1] = clampByte(38 + h * 42);
      albedo[p + 2] = clampByte(26 + h * 26);
      albedo[p + 3] = 255;

      const rVal = clampByte((0.82 + (1 - h) * 0.16) * 255);
      rough[p] = rough[p + 1] = rough[p + 2] = rVal;
      rough[p + 3] = 255;

      const dVal = clampByte(h * 255);
      disp[p] = disp[p + 1] = disp[p + 2] = dVal;
      disp[p + 3] = 255;

      const aoVal = clampByte((0.5 + h * 0.5) * 255);
      ao[p] = ao[p + 1] = ao[p + 2] = aoVal;
      ao[p + 3] = 255;
    }
  }

  return {
    map: makeDataTexture(albedo, size, true, anisotropy, 2, 2),
    normalMap: makeDataTexture(heightToNormalData(height, size, 3.2), size, false, anisotropy, 2, 2),
    roughnessMap: makeDataTexture(rough, size, false, anisotropy, 2, 2),
    displacementMap: makeDataTexture(disp, size, false, anisotropy, 2, 2),
    aoMap: makeDataTexture(ao, size, false, anisotropy, 2, 2),
  };
}

function createIceMaps(size: number, anisotropy: number) {
  const height = new Float32Array(size * size);
  const rough = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const fracture = 1 - Math.abs(tileableFbm(u, v, 6, 4, 88.2) * 2 - 1);
      const h = Math.max(0, Math.min(1, tileableFbm(u, v, 4, 3, 55.4) * 0.65 + Math.pow(fracture, 3) * 0.35));
      height[y * size + x] = h;
      const p = (y * size + x) * 4;
      const rVal = clampByte((0.12 + (1 - h) * 0.25) * 255);
      rough[p] = rough[p + 1] = rough[p + 2] = rVal;
      rough[p + 3] = 255;
    }
  }
  return {
    normalMap: makeDataTexture(heightToNormalData(height, size, 3.0), size, false, anisotropy, 2, 2),
    roughnessMap: makeDataTexture(rough, size, false, anisotropy, 2, 2),
  };
}

function createRadialTexture(
  stops: Array<[number, string]>,
  size = 128,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  for (const [pos, col] of stops) {
    grad.addColorStop(pos, col);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): ProceduralTextureLibrary {
  const anisotropy = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texSize = 256;
  const fabricSize = 128;

  const rock = createRockSet(texSize, anisotropy);
  const snow = createSnowSet(texSize, anisotropy);
  const fabric = createFabricSet(fabricSize, anisotropy);
  const bark = createBarkSet(fabricSize, anisotropy);
  const ice = createIceMaps(fabricSize, anisotropy);

  const contactShadow = createRadialTexture([
    [0.0, 'rgba(18, 12, 10, 0.72)'],
    [0.45, 'rgba(20, 14, 12, 0.36)'],
    [1.0, 'rgba(20, 14, 12, 0.0)'],
  ]);

  const particleSoft = createRadialTexture([
    [0.0, 'rgba(255, 250, 240, 1.0)'],
    [0.35, 'rgba(255, 240, 215, 0.65)'],
    [1.0, 'rgba(255, 230, 195, 0.0)'],
  ]);

  const particleSpark = createRadialTexture([
    [0.0, 'rgba(255, 255, 240, 1.0)'],
    [0.2, 'rgba(255, 212, 125, 0.9)'],
    [0.55, 'rgba(255, 145, 55, 0.35)'],
    [1.0, 'rgba(255, 120, 30, 0.0)'],
  ]);

  const disposeSet = (set: PbrTextureSet) => {
    set.map.dispose();
    set.normalMap.dispose();
    set.roughnessMap.dispose();
    set.displacementMap.dispose();
    set.aoMap.dispose();
  };

  return {
    rock,
    snow,
    fabric,
    bark,
    ice,
    contactShadow,
    particleSoft,
    particleSpark,
    dispose: () => {
      disposeSet(rock);
      disposeSet(snow);
      disposeSet(fabric);
      disposeSet(bark);
      ice.normalMap.dispose();
      ice.roughnessMap.dispose();
      contactShadow.dispose();
      particleSoft.dispose();
      particleSpark.dispose();
    },
  };
}
