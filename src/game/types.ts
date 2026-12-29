export type GamePhase = 'menu' | 'playing' | 'paused' | 'victory' | 'gameover';

export type FoodType = 'apple' | 'bread' | 'soup' | 'berries';

export type ObstacleType = 'boulder' | 'iceBarrier' | 'log' | 'crevasse' | 'fallingRock';

export interface GraphicsSettings {
  /** 1. Golden Hour sun elevation in degrees (6..40) */
  sunElevation: number;
  /** 2. Soft PCF Shadows toggle */
  softShadows: boolean;
  /** 3. Displacement Map intensity (0..1.4) */
  displacementScale: number;
  /** 4. Normal Map strength (0..2.0) */
  normalStrength: number;
  /** 5. PBR Environment & IBL intensity (0..1.6) */
  pbrEnvIntensity: number;
  /** 6. Cloth Simulation wind strength (0..2.0) */
  clothWind: number;
  /** 7. Subsurface Scattering translucency intensity (0..1.8) */
  sssIntensity: number;
  /** 8. Particle System enabled */
  particles: boolean;
  /** 9. Volumetric Fog & God-Rays intensity (0..1.6) */
  volumetricFog: number;
  /** 10. ACES Filmic Tone Mapping enabled + exposure */
  acesToneMapping: boolean;
  exposure: number;

  /** New 12 Advanced Visual Features */
  /** Procedural Noise detail strength (0..1.5) */
  proceduralNoise: number;
  /** 4-Layer Texture Splatting blend strength (0..1.5) */
  textureSplatting: number;
  /** Roughness Map multiplier (0.2..1.6) */
  roughnessStrength: number;
  /** Ambient Occlusion crevice intensity (0..1.5) */
  aoIntensity: number;
  /** Water Caustics shimmer intensity (0..1.8) */
  waterCaustics: number;
  /** Planar Reflection enabled */
  planarReflection: boolean;
  /** Emissive + UnrealBloomPass strength (0..1.5) */
  bloomStrength: number;
  /** Bioluminescence glow intensity (0..2.0) */
  bioluminescence: number;
}

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  sunElevation: 18,
  softShadows: true,
  displacementScale: 0.72,
  normalStrength: 1.25,
  pbrEnvIntensity: 0.85,
  clothWind: 1.05,
  sssIntensity: 0.55,
  particles: true,
  volumetricFog: 0.32,
  acesToneMapping: true,
  exposure: 0.94,

  proceduralNoise: 0.95,
  textureSplatting: 1.0,
  roughnessStrength: 1.0,
  aoIntensity: 1.0,
  waterCaustics: 0.95,
  planarReflection: true,
  bloomStrength: 0.14,
  bioluminescence: 0.55,
};

export interface PickupToast {
  id: number;
  label: string;
  kind: 'food' | 'health' | 'bonus' | 'damage' | 'checkpoint';
}

export interface InteractPrompt {
  kind: 'grab' | 'chest' | 'ledge' | 'warning';
  key: string;
  label: string;
}

export interface HudState {
  phase: GamePhase;
  health: number;
  maxHealth: number;
  food: number;
  maxFood: number;
  grip: number;
  maxGrip: number;
  altitude: number;
  summitAltitude: number;
  score: number;
  bestAltitude: number;
  bestScore: number;
  foodsCollected: number;
  chestsOpened: number;
  holdsGrabbed: number;
  falls: number;
  checkpointReached: number;
  zoneName: string;
  muted: boolean;
  endless: boolean;
  isClimbingWall: boolean;
  inGreenHoldRange: boolean;
  interactPrompt: InteractPrompt | null;
  deathReason: 'obstacles' | 'hunger' | 'fall' | null;
  toast: PickupToast | null;
  webglError: string | null;
}

export const SUMMIT_ALTITUDE = 1000;
export const CHECKPOINT_INTERVAL = 125;
