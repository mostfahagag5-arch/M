/**
 * Single source of truth for the winding alpine mountain slope.
 * Climber advances toward negative Z while climbing upward (+Y).
 * Slope rise: ~0.34 units of Y per unit of -Z (steep dramatic mountain grade ~19 deg).
 */
export const SLOPE_GRADE = 0.34;
export const TRAIL_HALF_WIDTH = 4.6;
export const ALTITUDE_SCALE = 1.9; // meters displayed per world -Z unit

/** Gentle S-curve meandering center of the mountain trail */
export function trailCenterX(z: number): number {
  return Math.sin(z * 0.022) * 3.8 + Math.sin(z * 0.0085 + 1.1) * 2.4;
}

/** Smooth derivative dX/dZ of trail center for tangent alignment */
export function trailTangentX(z: number): number {
  return Math.cos(z * 0.022) * 3.8 * 0.022 + Math.cos(z * 0.0085 + 1.1) * 2.4 * 0.0085;
}

/** Base vertical elevation along the centerline at world Z */
export function trailBaseY(z: number): number {
  const dist = -z;
  // Subtle natural terraces/steep pitches along the climb
  const terrace = Math.sin(dist * 0.045) * 0.65 + Math.sin(dist * 0.017) * 1.1;
  return dist * SLOPE_GRADE + terrace;
}

/** Smooth micro-undulation on the walking surface itself */
export function trailSurfaceMicroY(xLocal: number, z: number): number {
  return (
    Math.sin(xLocal * 0.55 + z * 0.14) * 0.09 +
    Math.cos(xLocal * 1.15 - z * 0.22) * 0.05
  );
}

/** Deterministic pseudo-noise for ridges outside the trail */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * valueNoise2D(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

/**
 * Full terrain height at world (x, z).
 * Inside the trail corridor, terrain forms a firm sculpted ridge shelf.
 * On the right side (-X or +X), dramatic cliffs rise sharply; on the outer flank,
 * alpine valleys drop away into the volumetric golden hour fog!
 */
export function terrainHeightAt(x: number, z: number): number {
  const cx = trailCenterX(z);
  const dx = x - cx;
  const absDx = Math.abs(dx);
  const baseY = trailBaseY(z);

  if (absDx <= TRAIL_HALF_WIDTH) {
    return baseY + trailSurfaceMicroY(dx, z);
  }

  const edge = absDx - TRAIL_HALF_WIDTH;
  const ridgeNoise = fbm2D(x * 0.085, z * 0.085, 3) - 0.35;
  const crag = Math.sin(z * 0.11 + x * 0.17) * 0.8 + ridgeNoise * 9.5;

  // Dramatic asymmetric canyon/ridge silhouette:
  // Right flank (+X) towers higher like a dramatic sunlit massif;
  // Left flank (-X) drops off into a misty valley with jagged sub-peaks farther out.
  if (dx > 0) {
    const wallRise = Math.pow(edge, 1.32) * 0.85;
    return baseY + wallRise + Math.max(-1.0, crag * Math.min(1, edge * 0.18));
  } else {
    if (edge < 14) {
      // Natural valley drop-off exposing the golden clouds & volumetric fog
      const drop = Math.pow(edge, 1.18) * 0.62;
      return baseY - drop + crag * 0.35 * Math.min(1, edge * 0.15);
    }
    // Distant rising ridge wall framing the far horizon
    const farEdge = edge - 14;
    const baseValley = baseY - Math.pow(14, 1.18) * 0.62;
    return baseValley + Math.pow(farEdge, 1.25) * 0.72 + Math.max(-2, crag * 1.1);
  }
}

/** Exact walkable height on the trail (clamped inside trail bounds) */
export function trailHeightAt(x: number, z: number): number {
  const cx = trailCenterX(z);
  const dx = Math.max(-TRAIL_HALF_WIDTH, Math.min(TRAIL_HALF_WIDTH, x - cx));
  return trailBaseY(z) + trailSurfaceMicroY(dx, z);
}

/** Convert world Z into displayed altitude in meters */
export function zToAltitude(z: number): number {
  return Math.max(0, Math.round(-z * ALTITUDE_SCALE));
}

/** Convert altitude in meters back to world Z */
export function altitudeToZ(alt: number): number {
  return -alt / ALTITUDE_SCALE;
}

/** Arabic zone name for current altitude */
export function getZoneName(altitude: number): string {
  if (altitude < 250) return 'سفح الجبل';
  if (altitude < 500) return 'ممر الصخور';
  if (altitude < 750) return 'فوق الغيوم';
  if (altitude < 1000) return 'القمة الجليدية';
  return 'القمة الذهبية';
}
