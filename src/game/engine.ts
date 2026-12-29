import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AlpineAudio } from './audio';
import { ClimberRig, createClimber } from './climber';
import {
  buildBioluminescentCluster,
  buildCampTent,
  buildCliffRestLedge,
  buildExpeditionFlag,
  buildFoodMesh,
  buildPineTree,
  buildSupplyChest,
  buildTrailLantern,
  buildWallHoldMesh,
  createPropMaterials,
  PropMaterials,
} from './props';
import {
  applyMountainTerrainShader,
  createGodRayMaterial,
  createGoldenHourSkyMaterial,
  createVolumetricMistMaterial,
  createWaterCausticsMaterial,
  createWaterSurfaceFallbackMaterial,
  TerrainUniforms,
} from './shaders';
import { createProceduralTextures, ProceduralTextureLibrary } from './textures';
import {
  CHECKPOINT_INTERVAL,
  DEFAULT_GRAPHICS_SETTINGS,
  FoodType,
  GamePhase,
  GraphicsSettings,
  HudState,
  InteractPrompt,
  PickupToast,
  SUMMIT_ALTITUDE,
} from './types';

const STORAGE_BEST_ALT = 'golden_summit_best_alt_v1';
const STORAGE_BEST_SCORE = 'golden_summit_best_score_v1';

const SUMMIT_WORLD_Y = 160; // 1000m displayed altitude
const PITCH_HEIGHT = 20; // 125m per pitch (8 pitches to summit!)
const WALL_WIDTH = 56;
const WALL_HALF_PLAY = 5.4;
const LEDGE_WIDTH = 12.2;
const LEDGE_DEPTH = 4.6;
const GRAB_RANGE = 3.55;
const SLAB_HEIGHT = 24;

type ClimberMode = 'ledge' | 'climbing' | 'lunging' | 'falling';

interface WallHold {
  id: number;
  kind: 'green' | 'cracked';
  x: number;
  y: number;
  z: number;
  pitchIndex: number;
  mesh: THREE.Group;
  holdMesh: THREE.Mesh;
  targetRing: THREE.Mesh | null;
  broken: boolean;
  grabbed: boolean;
}

interface RestLedge {
  index: number;
  y: number;
  altitude: number;
  mesh: THREE.Group;
  saved: boolean;
  flag: {
    anchor: THREE.Object3D;
    cloth: {
      reset: (a: THREE.Object3D) => void;
      update: (dt: number, a: THREE.Object3D, wind: number, wz?: number, wx?: number) => void;
      dispose: () => void;
      mesh: THREE.Mesh;
    };
  } | null;
}

interface SupplyChest {
  id: number;
  mesh: THREE.Group;
  lidPivot: THREE.Group;
  innerGlow: THREE.Mesh;
  markerRing: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  foodType: FoodType;
  opened: boolean;
  openProgress: number;
  revealMesh: THREE.Group | null;
  revealTimer: number;
  collected: boolean;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(renderer);
  } catch {
    return false;
  }
}

function yToAltitude(y: number): number {
  return Math.max(0, Math.round((y / SUMMIT_WORLD_Y) * SUMMIT_ALTITUDE));
}

function altitudeToY(alt: number): number {
  return (alt / SUMMIT_ALTITUDE) * SUMMIT_WORLD_Y;
}

function getZoneName(alt: number): string {
  if (alt < 250) return 'سفح الجدار الصخري';
  if (alt < 500) return 'ممر المقابض الخضراء';
  if (alt < 750) return 'فوق الغيوم الذهبية';
  if (alt < 1000) return 'الجدار الجليدي الشاهق';
  return 'القمة الذهبية';
}

/** Procedural relief height along the sheer rock face (world Z protrusion at x, y) */
function cliffSurfaceZ(x: number, y: number): number {
  const edge = Math.max(0, Math.abs(x) - WALL_HALF_PLAY);
  const framing = edge > 0 ? Math.min(8.5, Math.pow(edge, 1.15) * 0.52) : 0;
  const wave =
    Math.sin(y * 0.14 + x * 0.11) * 0.34 +
    Math.cos(y * 0.31 - x * 0.24) * 0.16;
  return framing + wave;
}

export class MountainGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudState) => void;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private fog!: THREE.FogExp2;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private waterCausticsMat!: THREE.ShaderMaterial;
  private waterFallbackMat!: THREE.ShaderMaterial;
  private sharedReflector: Reflector | null = null;
  private bioParticles!: THREE.Points;
  private bioPositions!: Float32Array;
  private readonly bioCount = 26;

  private textures!: ProceduralTextureLibrary;
  private propMats!: PropMaterials;
  private terrainMat!: THREE.MeshStandardMaterial;
  private terrainSss!: TerrainUniforms;
  private skyMat!: THREE.ShaderMaterial;
  private skyMesh!: THREE.Mesh;
  private mistMat!: THREE.ShaderMaterial;
  private mistGroup!: THREE.Group;
  private godRayMat!: THREE.ShaderMaterial;
  private godRayGroup!: THREE.Group;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private sunDir = new THREE.Vector3(-0.6, 0.3, -0.74).normalize();
  private sunColor = new THREE.Color(0xffb86c);

  private climber!: ClimberRig;
  private audio = new AlpineAudio();

  private wallSlabs = new Map<number, THREE.Mesh>();
  private restLedges: RestLedge[] = [];
  private wallHolds: WallHold[] = [];
  private supplyChests: SupplyChest[] = [];
  private campfireLight: THREE.PointLight | null = null;
  private baseCampGroup: THREE.Group | null = null;

  // Ambient Snow & Golden Dust Particle System
  private ambientParticles!: THREE.Points;
  private ambientPositions!: Float32Array;
  private ambientSpeeds!: Float32Array;
  private readonly ambientCount = 300;

  // Burst Particle Pool
  private burstPoints!: THREE.Points;
  private burstPosAttr!: THREE.BufferAttribute;
  private burstColAttr!: THREE.BufferAttribute;
  private burstPool: BurstParticle[] = [];
  private readonly burstMax = 160;

  private settings: GraphicsSettings = { ...DEFAULT_GRAPHICS_SETTINGS };

  // Game state
  private phase: GamePhase = 'menu';
  private health = 100;
  private food = 100;
  private grip = 100;
  private score = 0;
  private foodsCollected = 0;
  private chestsOpened = 0;
  private holdsGrabbed = 0;
  private falls = 0;
  private checkpointReached = 0;
  private checkpointWorldY = 0;
  private bestAltitude = 0;
  private bestScore = 0;
  private maxReachedY = 0;
  private endless = false;
  private deathReason: 'obstacles' | 'hunger' | 'fall' | null = null;
  private muted = false;
  private toast: PickupToast | null = null;
  private toastTimer = 0;
  private toastId = 1;
  private webglError: string | null = null;
  private interactPrompt: InteractPrompt | null = null;

  // Climber state on vertical cliff
  private mode: ClimberMode = 'ledge';
  private playerX = 0;
  private playerY = 0;
  private playerZ = 2.0;
  private velX = 0;
  private velY = 0;
  private currentHold: WallHold | null = null;
  private targetHold: WallHold | null = null;
  private lungeStart = new THREE.Vector3();
  private lungeEnd = new THREE.Vector3();
  private lungeTimer = 0;
  private lungeDuration = 0.24;
  private lungeTargetHold: WallHold | null = null;
  private fallTimer = 0;
  private hurtTimer = 0;
  private cameraShake = 0;
  private currentLedgeIndex = 0;

  // Input flags
  private keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private touchForward = false;
  private touchBackward = false;

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private disposed = false;
  private nextItemId = 1;

  private readonly _vec3 = new THREE.Vector3();
  private readonly _camTargetPos = new THREE.Vector3();
  private readonly _camLookAt = new THREE.Vector3();
  private readonly _colorLow = new THREE.Color(0xff9248);
  private readonly _colorHigh = new THREE.Color(0xffe0ac);
  private readonly _colorWarm = new THREE.Color(0xffbd6b);

  constructor(container: HTMLElement, onHudUpdate: (hud: HudState) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    try {
      this.bestAltitude = Number(localStorage.getItem(STORAGE_BEST_ALT) || '0') || 0;
      this.bestScore = Number(localStorage.getItem(STORAGE_BEST_SCORE) || '0') || 0;
    } catch {
      // ignore
    }

    try {
      this.initScene();
      this.applyGraphicsSettings(this.settings);
      this.buildMountainWorld();
      this.resetWorldState('menu', 0);
      this.bindEvents();
      this.lastTime = performance.now();
      this.tick();
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      this.webglError =
        'تعذر تشغيل العرض ثلاثي الأبعاد. تأكد من دعم WebGL في المتصفح ثم أعد المحاولة.';
      this.emitHud(true);
    }
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.25));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.webglError = 'تم فقدان سياق الرسومات مؤقتاً، جارٍ الاستعادة…';
      this.emitHud(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.webglError = null;
      this.emitHud(true);
    });

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xd8a880, 0.0034);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0xd8a880);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = this.settings.pbrEnvIntensity;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.25, 340);
    this.textures = createProceduralTextures(this.renderer, this.isSoftwareGl);

    // 1. Golden Hour Sky Dome
    this.skyMat = createGoldenHourSkyMaterial(this.sunDir);
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(240, 24, 16), this.skyMat);
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);

    // 2. Balanced Golden Hour 3-Point Lighting Rig + Soft Shadows
    this.hemiLight = new THREE.HemisphereLight(0x88a8dc, 0x5d4330, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb86c, 2.45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 14;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.radius = 3.5;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.032;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xffd6a0, 0.62);
    this.rimLight.position.set(16, 18, 22);
    this.scene.add(this.rimLight);

    // 3. Cliff Wall PBR Material with Displacement + Normal + Roughness + AO + Texture Splatting + SSS
    this.terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.rock.map,
      normalMap: this.textures.rock.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: this.textures.rock.roughnessMap,
      displacementMap: this.textures.rock.displacementMap,
      displacementScale: this.settings.displacementScale,
      displacementBias: -0.28,
      aoMap: this.textures.rock.aoMap,
      aoMapIntensity: 0.85,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.terrainSss = applyMountainTerrainShader(this.terrainMat, this.sunDir, this.sunColor);

    this.propMats = createPropMaterials(this.textures, this.sunDir, this.sunColor);
    this.waterCausticsMat = createWaterCausticsMaterial();
    this.waterFallbackMat = createWaterSurfaceFallbackMaterial(this.sunDir);

    // Single shared lightweight 256x256 Planar Reflector on the canyon meltwater pool at base camp!
    if (!this.isSoftwareGl) {
      const reflGeo = new THREE.CircleGeometry(7.2, 24);
      const reflector = new Reflector(reflGeo, {
        clipBias: 0.004,
        textureWidth: 256,
        textureHeight: 256,
        color: 0x8db2c4,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(-10.5, -2.18, 12.5);
      const reflMat = reflector.material as THREE.ShaderMaterial;
      reflMat.transparent = true;
      reflMat.opacity = 0.52;
      reflector.renderOrder = 3;
      this.scene.add(reflector);
      this.sharedReflector = reflector;
    }

    // 4. Volumetric Mist Layers in the deep canyon valley
    this.mistMat = createVolumetricMistMaterial();
    this.mistGroup = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), this.mistMat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(0, -14 - i * 6, 36);
      this.mistGroup.add(plane);
    }
    this.scene.add(this.mistGroup);

    // 5. Volumetric Crepuscular God-Rays
    this.godRayMat = createGodRayMaterial();
    this.godRayGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(12, 72), this.godRayMat);
      ray.position.set(-20 + i * 16, 18 + (i % 2) * 5, 14 + i * 5);
      ray.rotation.set(0.12, 0.25, -0.5);
      this.godRayGroup.add(ray);
    }
    this.scene.add(this.godRayGroup);

    // 6. Sculpted Anatomical 3D Climber + Verlet Cloth Scarf
    this.climber = createClimber(this.textures, this.sunDir, this.sunColor);
    this.scene.add(this.climber.root);
    this.scene.add(this.climber.scarf.mesh);

    // 7. Particle Systems
    this.initParticles();

    // 8. Quarter-Res UnrealBloomPass (GPU only, ultra crisp threshold so zero glare!)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width / 4), Math.max(1, height / 4)),
        this.settings.bloomStrength,
        0.32,
        1.22,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initParticles(): void {
    const geo = new THREE.BufferGeometry();
    this.ambientPositions = new Float32Array(this.ambientCount * 3);
    this.ambientSpeeds = new Float32Array(this.ambientCount * 3);
    const colors = new Float32Array(this.ambientCount * 3);

    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 32;
      this.ambientPositions[i * 3 + 1] = Math.random() * 26 - 4;
      this.ambientPositions[i * 3 + 2] = Math.random() * 18;
      this.ambientSpeeds[i * 3] = 2.0 + Math.random() * 2.4;
      this.ambientSpeeds[i * 3 + 1] = -0.8 - Math.random() * 1.1;
      this.ambientSpeeds[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
      const isGolden = Math.random() > 0.45;
      colors[i * 3] = isGolden ? 1.0 : 0.94;
      colors[i * 3 + 1] = isGolden ? 0.84 : 0.96;
      colors[i * 3 + 2] = isGolden ? 0.58 : 1.0;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.ambientParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.24,
        map: this.textures.particleSoft,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.scene.add(this.ambientParticles);

    // Burst pool
    const burstGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(this.burstMax * 3);
    const bCol = new Float32Array(this.burstMax * 3);
    for (let i = 0; i < this.burstMax; i++) {
      bPos[i * 3 + 1] = -999;
      this.burstPool.push({
        active: false,
        x: 0, y: -999, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        r: 1, g: 1, b: 1,
      });
    }
    this.burstPosAttr = new THREE.BufferAttribute(bPos, 3);
    this.burstColAttr = new THREE.BufferAttribute(bCol, 3);
    burstGeo.setAttribute('position', this.burstPosAttr);
    burstGeo.setAttribute('color', this.burstColAttr);
    this.burstPoints = new THREE.Points(
      burstGeo,
      new THREE.PointsMaterial({
        size: 0.42,
        map: this.textures.particleSoft,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.scene.add(this.burstPoints);

    // Bioluminescent spores along cliff crevices
    const bioGeo = new THREE.BufferGeometry();
    this.bioPositions = new Float32Array(this.bioCount * 3);
    const bioColors = new Float32Array(this.bioCount * 3);
    for (let i = 0; i < this.bioCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.bioPositions[i * 3] = side * (WALL_HALF_PLAY + 1.2 + Math.random() * 5.0);
      this.bioPositions[i * 3 + 1] = Math.random() * 32 - 4;
      this.bioPositions[i * 3 + 2] = 0.8 + Math.random() * 5.0;
      const isCyan = Math.random() > 0.42;
      bioColors[i * 3] = isCyan ? 0.2 : 0.7;
      bioColors[i * 3 + 1] = isCyan ? 0.95 : 0.45;
      bioColors[i * 3 + 2] = isCyan ? 0.9 : 1.0;
    }
    bioGeo.setAttribute('position', new THREE.BufferAttribute(this.bioPositions, 3));
    bioGeo.setAttribute('color', new THREE.BufferAttribute(bioColors, 3));
    this.bioParticles = new THREE.Points(
      bioGeo,
      new THREE.PointsMaterial({
        size: 0.36,
        map: this.textures.particleSoft,
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.scene.add(this.bioParticles);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: number,
    speed: number,
    upBias: number,
    life: number,
  ): void {
    if (!this.settings.particles) return;
    const c = new THREE.Color(hex);
    let spawned = 0;
    for (let i = 0; i < this.burstPool.length && spawned < count; i++) {
      const p = this.burstPool[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * speed;
      p.vx = Math.cos(a) * r;
      p.vy = upBias * (0.4 + Math.random() * 0.8);
      p.vz = Math.abs(Math.sin(a) * r * 0.65) + 0.3;
      p.life = life * (0.65 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.r = c.r;
      p.g = c.g;
      p.b = c.b;
      spawned++;
    }
  }

  private buildCliffSlab(slabIdx: number): THREE.Mesh {
    const segX = 28;
    const segY = 12;
    const geo = new THREE.PlaneGeometry(WALL_WIDTH, SLAB_HEIGHT, segX, segY);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uvs = geo.attributes.uv as THREE.BufferAttribute;
    const trailMask = new Float32Array(pos.count);

    const baseY = slabIdx * SLAB_HEIGHT;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const wy = baseY + ly;
      const wz = cliffSurfaceZ(lx, wy);
      pos.setZ(i, wz);
      uvs.setXY(i, (lx + WALL_WIDTH * 0.5) * 0.12, wy * 0.12);
      // Center climbing corridor gets rougher exposed granite texture; outer flanks blend snow/moss
      trailMask[i] = Math.min(1, Math.abs(lx) / (WALL_HALF_PLAY + 5));
    }
    geo.setAttribute('aTrailMask', new THREE.BufferAttribute(trailMask, 1));
    geo.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(uvs.array), 2));
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.position.set(0, baseY, 0);
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private buildMountainWorld(): void {
    // Base Camp Valley floor + Alpine Meltwater Pool with Water Caustics & Planar Reflector!
    const baseGroup = new THREE.Group();
    const valleyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 60),
      this.propMats.rockObstacle,
    );
    valleyFloor.rotation.x = -Math.PI / 2;
    valleyFloor.position.set(0, -2.5, 22);
    valleyFloor.receiveShadow = true;
    baseGroup.add(valleyFloor);

    // Meltwater Caustics Pool beside base camp
    const poolX = -10.5;
    const poolZ = 12.5;
    const poolRim = new THREE.Mesh(
      new THREE.TorusGeometry(7.4, 0.72, 8, 28),
      this.propMats.rockObstacle,
    );
    poolRim.rotation.x = Math.PI / 2;
    poolRim.position.set(poolX, -2.35, poolZ);
    baseGroup.add(poolRim);

    const causticsBed = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 28),
      this.waterCausticsMat,
    );
    causticsBed.rotation.x = -Math.PI / 2;
    causticsBed.position.set(poolX, -2.26, poolZ);
    causticsBed.renderOrder = 1;
    baseGroup.add(causticsBed);

    const shimmerMesh = new THREE.Mesh(
      new THREE.CircleGeometry(7.15, 24),
      this.waterFallbackMat,
    );
    shimmerMesh.rotation.x = -Math.PI / 2;
    shimmerMesh.position.set(poolX, -2.2, poolZ);
    shimmerMesh.renderOrder = 2;
    baseGroup.add(shimmerMesh);

    // Bioluminescent flora framing the meltwater pool
    const bioA = buildBioluminescentCluster(this.propMats, 'cyan', 1.3);
    bioA.position.set(poolX + 5.8, -2.35, poolZ + 3.2);
    baseGroup.add(bioA);
    const bioB = buildBioluminescentCluster(this.propMats, 'violet', 1.15);
    bioB.position.set(poolX - 5.2, -2.35, poolZ - 3.0);
    baseGroup.add(bioB);

    // Cozy base camp tent & pine trees framing the cliff foot
    const tent = buildCampTent(this.propMats);
    tent.position.set(-4.3, 0, 2.2);
    tent.rotation.y = 0.55;
    baseGroup.add(tent);

    const fireLight = new THREE.PointLight(0xff9c3e, 3.2, 16, 1.8);
    fireLight.position.set(-3.2, 1.4, 3.5);
    baseGroup.add(fireLight);
    this.campfireLight = fireLight;

    [
      [-10.5, 4.5, 1.25],
      [9.5, 5.2, 1.35],
      [13.2, 9.0, 1.1],
      [-15.5, 8.2, 1.15],
    ].forEach(([tx, tz, ts]) => {
      const pine = buildPineTree(this.propMats, ts);
      pine.position.set(tx, -2.4, tz);
      baseGroup.add(pine);
    });

    this.scene.add(baseGroup);
    this.baseCampGroup = baseGroup;

    // Build vertical cliff slabs spanning below base up to above summit
    const maxSlab = Math.ceil((SUMMIT_WORLD_Y + 30) / SLAB_HEIGHT);
    for (let s = -1; s <= maxSlab; s++) {
      this.wallSlabs.set(s, this.buildCliffSlab(s));
    }
  }

  private clearClimbEntities(): void {
    this.restLedges.forEach((l) => {
      this.scene.remove(l.mesh);
      if (l.flag) l.flag.cloth.dispose();
    });
    this.restLedges = [];
    this.wallHolds.forEach((h) => this.scene.remove(h.mesh));
    this.wallHolds = [];
    this.supplyChests.forEach((c) => {
      this.scene.remove(c.mesh);
      if (c.revealMesh) this.scene.remove(c.revealMesh);
    });
    this.supplyChests = [];
  }

  private generateClimbRoute(): void {
    this.clearClimbEntities();
    const numPitches = Math.round(SUMMIT_WORLD_Y / PITCH_HEIGHT); // 8 pitches

    // Build Checkpoint Rest Ledges (index 0 = Base Camp, index 8 = Golden Summit!)
    for (let p = 0; p <= numPitches; p++) {
      const ly = p * PITCH_HEIGHT;
      const alt = yToAltitude(ly);
      const isSummit = p === numPitches;

      const mesh = buildCliffRestLedge(isSummit ? 15.0 : LEDGE_WIDTH, isSummit ? 6.2 : LEDGE_DEPTH, this.propMats);
      mesh.position.set(0, ly, 0);

      // Warm checkpoint lantern on ledge edge
      const lantern = buildTrailLantern(this.propMats);
      lantern.position.set(p % 2 === 0 ? -4.2 : 4.2, 0, LEDGE_DEPTH - 1.1);
      mesh.add(lantern);

      // Verlet cloth expedition checkpoint flag!
      const flag = buildExpeditionFlag(
        this.propMats,
        isSummit ? 0xffbf36 : p === 0 ? 0xd93a2b : 0x22c55e,
        isSummit ? 1.35 : 0.95,
      );
      flag.group.position.set(p % 2 === 0 ? 4.4 : -4.4, 0, LEDGE_DEPTH - 1.15);
      mesh.add(flag.group);
      this.scene.add(flag.cloth.mesh);

      // Bioluminescent crystal accents on higher shaded corners
      if (p > 0) {
        const bio = buildBioluminescentCluster(
          this.propMats,
          p % 2 === 0 ? 'cyan' : 'violet',
          0.78,
        );
        bio.position.set(p % 2 === 0 ? -5.1 : 5.1, 0, 0.9);
        mesh.add(bio);
      }

      this.scene.add(mesh);
      this.restLedges.push({
        index: p,
        y: ly,
        altitude: alt,
        mesh,
        saved: p === 0,
        flag: { anchor: flag.anchor, cloth: flag.cloth },
      });

      // Spawn a wooden Expedition Supply Chest on EVERY checkpoint rest ledge (including pitch 1+)!
      if (p > 0 && p < numPitches) {
        const chestX = p % 2 === 0 ? 2.4 : -2.4;
        const chestZ = 2.0;
        const chestFood: FoodType =
          p % 3 === 0 ? 'berries' : p % 2 === 0 ? 'soup' : 'bread';
        this.spawnSupplyChestAt(chestX, ly, chestZ, chestFood);
      }
    }

    // Build ascending GREEN Handhold Routes + occasional cracked red crumbling holds on every pitch!
    for (let p = 0; p < numPitches; p++) {
      const startY = p * PITCH_HEIGHT;
      const endY = (p + 1) * PITCH_HEIGHT;
      const steps = 8; // generous clear holds every ~2.3m vertical!
      const stepY = (endY - startY - 2.6) / steps;
      let prevX = 0;

      for (let s = 0; s < steps; s++) {
        const hy = startY + 2.2 + s * stepY;
        // Zigzag clearly left/right so player genuinely steers & grabs each GREEN hold!
        const spread = Math.min(3.1, 1.55 + p * 0.22);
        const dir = s === 0 ? 0 : s % 2 === 1 ? -1 : 1;
        let hx = dir * (spread * (0.65 + (Math.sin(p * 3.1 + s * 1.7) * 0.5 + 0.5) * 0.45));
        // Guarantee horizontal reachability from previous hold!
        hx = THREE.MathUtils.clamp(hx, prevX - 2.75, prevX + 2.75);
        hx = THREE.MathUtils.clamp(hx, -4.1, 4.1);
        prevX = hx;

        const hz = Math.max(0.05, cliffSurfaceZ(hx, hy));
        const holdGroup = buildWallHoldMesh('green', this.propMats);
        holdGroup.position.set(hx, hy, hz);
        this.scene.add(holdGroup);

        this.wallHolds.push({
          id: this.nextItemId++,
          kind: 'green',
          x: hx,
          y: hy,
          z: hz,
          pitchIndex: p,
          mesh: holdGroup,
          holdMesh: holdGroup.userData.holdMesh as THREE.Mesh,
          targetRing: (holdGroup.userData.targetRing as THREE.Mesh) || null,
          broken: false,
          grabbed: false,
        });

        // Add decoy crumbling red/brown hold opposite side on pitches 1+
        if (p >= 1 && s % 2 === 1) {
          const fakeX = THREE.MathUtils.clamp(-hx + (Math.random() - 0.5) * 0.9, -4.3, 4.3);
          if (Math.abs(fakeX - hx) > 1.85) {
            const fakeZ = Math.max(0.05, cliffSurfaceZ(fakeX, hy));
            const fakeGroup = buildWallHoldMesh('cracked', this.propMats);
            fakeGroup.position.set(fakeX, hy, fakeZ);
            this.scene.add(fakeGroup);
            this.wallHolds.push({
              id: this.nextItemId++,
              kind: 'cracked',
              x: fakeX,
              y: hy,
              z: fakeZ,
              pitchIndex: p,
              mesh: fakeGroup,
              holdMesh: fakeGroup.userData.holdMesh as THREE.Mesh,
              targetRing: null,
              broken: false,
              grabbed: false,
            });
          }
        }
      }
    }
  }

  private spawnSupplyChestAt(x: number, y: number, z: number, foodType: FoodType): void {
    const mesh = buildSupplyChest(this.propMats);
    mesh.position.set(x, y, z);
    mesh.rotation.y = x > 0 ? -0.32 : 0.32;
    this.scene.add(mesh);
    this.supplyChests.push({
      id: this.nextItemId++,
      mesh,
      lidPivot: mesh.userData.lidPivot as THREE.Group,
      innerGlow: mesh.userData.innerGlow as THREE.Mesh,
      markerRing: mesh.userData.markerRing as THREE.Mesh,
      x,
      y,
      z,
      foodType,
      opened: false,
      openProgress: 0,
      revealMesh: null,
      revealTimer: 0,
      collected: false,
    });
  }

  private resetWorldState(targetPhase: GamePhase, startAlt = 0): void {
    this.generateClimbRoute();

    const startY = altitudeToY(startAlt);
    this.currentLedgeIndex = Math.round(startY / PITCH_HEIGHT);
    this.checkpointReached = yToAltitude(this.currentLedgeIndex * PITCH_HEIGHT);
    this.checkpointWorldY = this.currentLedgeIndex * PITCH_HEIGHT;
    this.maxReachedY = this.checkpointWorldY;

    this.mode = 'ledge';
    this.playerX = 0;
    this.playerY = this.checkpointWorldY;
    this.playerZ = 2.1;
    this.velX = 0;
    this.velY = 0;
    this.currentHold = null;
    this.targetHold = null;
    this.lungeTargetHold = null;
    this.fallTimer = 0;
    this.hurtTimer = 0;
    this.cameraShake = 0;
    this.interactPrompt = null;
    this.deathReason = null;
    this.endless = false;
    this.grip = 100;

    if (startAlt === 0) {
      this.health = 100;
      this.food = 100;
      this.score = 0;
      this.foodsCollected = 0;
      this.chestsOpened = 0;
      this.holdsGrabbed = 0;
      this.falls = 0;
    } else {
      this.health = Math.max(70, this.health);
      this.food = Math.max(75, this.food);
    }

    this.phase = targetPhase;
    this.climber.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.climber.root.updateMatrixWorld(true);
    this.climber.scarf.reset(this.climber.scarfAnchor);
    this.positionCameraImmediate();
    this.emitHud(true);
  }

  private positionCameraImmediate(): void {
    this.camera.position.set(this.playerX + 1.4, this.playerY + 2.8, 12.2);
    this.camera.lookAt(this.playerX, this.playerY + 3.2, 0.2);
  }

  private showToast(label: string, kind: PickupToast['kind']): void {
    this.toast = { id: this.toastId++, label, kind };
    this.toastTimer = 2.1;
    this.emitHud(true);
  }

  // --- Public API called from React UI ---
  startGame(): void {
    this.audio.unlock();
    this.resetWorldState('playing', 0);
    this.showToast('أمسك المقابض الخضراء بـ Space أو E لتصعد الجدار!', 'checkpoint');
  }

  continueFromCheckpoint(): void {
    this.audio.unlock();
    this.resetWorldState('playing', this.checkpointReached);
  }

  continueEndless(): void {
    this.audio.unlock();
    this.resetWorldState('playing', 0);
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.emitHud(true);
    }
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.audio.unlock();
    this.audio.setMuted(this.muted);
    this.emitHud(true);
  }

  setTouchMove(dir: -1 | 0 | 1): void {
    this.touchLeft = dir === -1;
    this.touchRight = dir === 1;
  }

  setTouchForward(dir: -1 | 0 | 1): void {
    this.touchForward = dir === 1;
    this.touchBackward = dir === -1;
  }

  triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.attemptGrabAction();
  }

  triggerInteract(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    // Prioritize opening a nearby closed chest on the ledge
    const chest = this.findNearbyClosedChest();
    if (chest) {
      this.openSupplyChest(chest);
      return;
    }
    this.attemptGrabAction();
  }

  private findNearbyClosedChest(): SupplyChest | null {
    if (this.mode !== 'ledge') return null;
    for (let i = 0; i < this.supplyChests.length; i++) {
      const c = this.supplyChests[i];
      if (c.opened) continue;
      const dx = this.playerX - c.x;
      const dy = this.playerY - c.y;
      const dz = this.playerZ - c.z;
      if (dx * dx + dz * dz < 6.5 && Math.abs(dy) < 1.8) {
        return c;
      }
    }
    return null;
  }

  private findBestReachableHold(): WallHold | null {
    // Player aim direction biases which green hold locks on!
    const aimX = (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchRight ? 1 : 0) -
                 (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchLeft ? 1 : 0);
    const aimY = (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchForward ? 1 : 0) -
                 (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBackward ? 1 : 0);

    const originX = this.playerX + aimX * 1.15;
    const originY = this.playerY + (this.mode === 'ledge' ? 1.85 : 0.85) + aimY * 1.35;

    let best: WallHold | null = null;
    let bestScore = Infinity;
    for (let i = 0; i < this.wallHolds.length; i++) {
      const h = this.wallHolds[i];
      if (h.broken || h === this.currentHold) continue;
      // Don't select holds below current checkpoint ledge
      if (h.y < this.playerY - 1.2) continue;

      const dx = h.x - this.playerX;
      const dy = h.y - (this.mode === 'ledge' ? this.playerY + 1.0 : this.playerY);
      const dist = Math.hypot(dx, dy);
      if (dist > GRAB_RANGE) continue;

      const scoreDist = Math.hypot(h.x - originX, h.y - originY) + (h.kind === 'cracked' ? 0.55 : 0);
      if (scoreDist < bestScore) {
        bestScore = scoreDist;
        best = h;
      }
    }
    return best;
  }

  private attemptGrabAction(): void {
    if (this.mode === 'falling' || this.mode === 'lunging') return;

    // If holding near the top of the current pitch, mantle straight onto the Checkpoint Rest Ledge!
    const nextLedgeIdx = this.currentLedgeIndex + 1;
    if (nextLedgeIdx < this.restLedges.length) {
      const nextLedge = this.restLedges[nextLedgeIdx];
      if (this.mode === 'climbing' && this.playerY >= nextLedge.y - 4.4) {
        this.mantleOntoLedge(nextLedge);
        return;
      }
    }

    const hold = this.targetHold ?? this.findBestReachableHold();
    if (!hold) {
      // MISSED! No green hold in reach -> lose grip and fall to last checkpoint!
      if (this.mode === 'climbing') {
        this.triggerSlipFall('لم تمسك بمقبض أخضر! سقطت...');
      }
      return;
    }

    if (hold.kind === 'cracked') {
      // Grabbed a crumbling red decoy hold -> snaps and drops player!
      hold.broken = true;
      hold.mesh.visible = false;
      this.spawnBurst(hold.x, hold.y, hold.z + 0.4, 18, 0x8a4538, 4.2, 1.5, 0.75);
      this.triggerSlipFall('مقبض مكسور! امسك اللون الأخضر فقط');
      return;
    }

    // Lunge cleanly onto the GREEN handhold!
    this.mode = 'lunging';
    this.lungeTimer = 0;
    this.lungeStart.set(this.playerX, this.playerY, this.playerZ);
    this.lungeEnd.set(hold.x, hold.y - 0.55, Math.max(0.55, hold.z + 0.58));
    this.lungeTargetHold = hold;
    this.audio.playJump();
    this.spawnBurst(this.playerX, this.playerY + 1.0, this.playerZ, 8, 0xf2eee4, 2.2, 1.5, 0.4);
  }

  private mantleOntoLedge(ledge: RestLedge): void {
    this.mode = 'ledge';
    this.currentHold = null;
    this.targetHold = null;
    this.currentLedgeIndex = ledge.index;
    this.playerY = ledge.y;
    this.playerZ = 2.1;
    this.playerX = THREE.MathUtils.clamp(this.playerX, -4.4, 4.4);
    this.velX = 0;
    this.velY = 0;
    this.grip = 100;

    if (ledge.y > this.maxReachedY) {
      this.score += (ledge.y - this.maxReachedY) * 6;
      this.maxReachedY = ledge.y;
    }

    const isSummit = ledge.index === this.restLedges.length - 1;
    if (isSummit) {
      this.score += 600 + Math.round(this.health * 4);
      this.saveBestScore();
      this.phase = 'victory';
      this.audio.playVictory();
      this.spawnBurst(this.playerX, ledge.y + 2.2, 2.0, 48, 0xffd066, 6.2, 5.5, 1.3);
      this.emitHud(true);
      return;
    }

    if (!ledge.saved) {
      ledge.saved = true;
      this.checkpointReached = ledge.altitude;
      this.checkpointWorldY = ledge.y;
      this.health = Math.min(100, this.health + 15);
      this.score += 220;
      if (ledge.altitude > this.bestAltitude) {
        this.bestAltitude = ledge.altitude;
        try {
          localStorage.setItem(STORAGE_BEST_ALT, String(this.bestAltitude));
        } catch {
          // ignore
        }
      }
      this.audio.playCheckpoint();
      this.spawnBurst(this.playerX, ledge.y + 1.2, 2.0, 28, 0x4dff91, 4.8, 4.0, 0.95);
      this.showToast(`تشيك بوينت محفوظ · ${ledge.altitude} م · افتح الصندوق!`, 'checkpoint');
    } else {
      this.audio.playFootstep(true);
    }
    this.emitHud(true);
  }

  private triggerSlipFall(reason: string): void {
    this.mode = 'falling';
    this.currentHold = null;
    this.targetHold = null;
    this.velY = -1.5;
    this.fallTimer = 0;
    this.falls++;
    this.cameraShake = 0.5;
    this.audio.playHit();
    this.showToast(reason, 'damage');
    this.emitHud(true);
  }

  private respawnAtCheckpoint(): void {
    const dmg = 16;
    this.health = Math.max(0, this.health - dmg);
    if (this.health <= 0) {
      this.deathReason = 'fall';
      this.saveBestScore();
      this.phase = 'gameover';
      this.emitHud(true);
      return;
    }

    // Restore crumbling holds so player can retry cleanly
    this.wallHolds.forEach((h) => {
      if (h.broken) {
        h.broken = false;
        h.mesh.visible = true;
      }
    });

    this.mode = 'ledge';
    this.currentHold = null;
    this.targetHold = null;
    this.playerX = 0;
    this.playerY = this.checkpointWorldY;
    this.playerZ = 2.1;
    this.velX = 0;
    this.velY = 0;
    this.grip = 100;
    this.hurtTimer = 0.9;
    this.spawnBurst(0, this.checkpointWorldY + 1.0, 2.0, 18, 0xffd066, 3.8, 2.8, 0.65);
    this.showToast(`العودة إلى التشيك بوينت (${this.checkpointReached} م) · -${dmg} صحة`, 'damage');
    this.emitHud(true);
  }

  private openSupplyChest(c: SupplyChest): void {
    c.opened = true;
    c.innerGlow.visible = true;
    c.markerRing.visible = false;
    this.chestsOpened++;
    this.score += 150;
    this.audio.playCheckpoint();
    this.spawnBurst(c.x, c.y + 0.75, c.z, 26, 0xffd066, 4.2, 3.8, 0.85);

    const foodMesh = buildFoodMesh(c.foodType, this.propMats);
    foodMesh.position.set(c.x, c.y + 0.55, c.z);
    this.scene.add(foodMesh);
    c.revealMesh = foodMesh;
    c.revealTimer = 0.01;
    this.emitHud(true);
  }

  private collectChestFood(c: SupplyChest): void {
    this.foodsCollected++;
    let fGain = 30;
    let hGain = 15;
    let label = 'صندوق مؤن: تفاح جبلي · +30 طعام';
    if (c.foodType === 'bread') {
      fGain = 42; hGain = 12;
      label = 'صندوق مؤن: خبز مخيم · +42 طعام';
    } else if (c.foodType === 'soup') {
      fGain = 24; hGain = 38;
      label = 'صندوق مؤن: شوربة دافئة · +38 صحة';
    } else if (c.foodType === 'berries') {
      fGain = 36; hGain = 26;
      this.score += 180;
      label = 'صندوق نادر: توت ذهبي · +180 نقطة';
    }
    this.food = Math.min(100, this.food + fGain);
    this.health = Math.min(100, this.health + hGain);
    this.grip = 100;
    this.audio.playFoodPickup(hGain >= 20);
    this.spawnBurst(c.x, c.y + 1.4, c.z, 20, 0xffe45e, 4.2, 3.2, 0.75);
    this.showToast(label, hGain >= 25 ? 'health' : 'food');
  }

  applyGraphicsSettings(next: GraphicsSettings): void {
    this.settings = { ...next };
    if (!this.renderer) return;

    const elevRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(next.sunElevation, 6, 45));
    const azimRad = -0.68;
    this.sunDir.set(
      Math.sin(azimRad) * Math.cos(elevRad),
      Math.sin(elevRad),
      Math.cos(azimRad) * Math.cos(elevRad),
    ).normalize();

    const sunT = THREE.MathUtils.clamp((next.sunElevation - 6) / 34, 0, 1);
    this.sunColor.copy(this._colorLow).lerp(this._colorHigh, sunT);
    this.sunLight.color.copy(this.sunColor);
    this.sunLight.intensity = 2.35 + sunT * 0.45;

    this.skyMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.skyMat.uniforms.uSunColor.value.copy(this._colorWarm).lerp(this._colorHigh, sunT * 0.5);
    this.skyMat.uniforms.uHorizonColor.value.setHex(0xe89a5c).lerp(new THREE.Color(0xf2d1ad), sunT);
    this.skyMat.uniforms.uZenithColor.value.setHex(0x1f3564).lerp(new THREE.Color(0x3f70b0), sunT);

    this.fog.color.copy(this.skyMat.uniforms.uHorizonColor.value).multiplyScalar(0.84);
    (this.scene.background as THREE.Color).copy(this.fog.color);
    this.fog.density = 0.002 + next.volumetricFog * 0.0042;

    const shadowEnabled = next.softShadows && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowEnabled;
    this.sunLight.castShadow = shadowEnabled;

    this.terrainMat.displacementScale = next.displacementScale;
    this.propMats.rockObstacle.displacementScale = next.displacementScale * 0.35;
    this.terrainMat.normalScale.set(1.2 * next.normalStrength, 1.2 * next.normalStrength);
    this.propMats.rockObstacle.normalScale.set(1.25 * next.normalStrength, 1.25 * next.normalStrength);
    this.climber.scarfMaterial.normalScale.set(0.9 * next.normalStrength, 0.9 * next.normalStrength);

    this.scene.environmentIntensity = next.pbrEnvIntensity;

    this.terrainSss.uSunDir.value.copy(this.sunDir);
    this.terrainSss.uSunColor.value.copy(this.sunColor);
    this.terrainSss.uSssStrength.value = 0.28 * next.sssIntensity;

    this.climber.sssUniforms.forEach((u) => {
      u.uSunDir.value.copy(this.sunDir);
      u.uSunColor.value.copy(this.sunColor);
      u.uSssStrength.value = 0.55 * next.sssIntensity;
    });
    this.propMats.sssList.forEach((u) => {
      u.uSunDir.value.copy(this.sunDir);
      u.uSunColor.value.copy(this.sunColor);
      u.uSssStrength.value = 0.55 * next.sssIntensity;
    });

    this.ambientParticles.visible = next.particles;
    this.burstPoints.visible = next.particles;

    this.mistMat.uniforms.uIntensity.value = next.volumetricFog;
    this.mistMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.mistGroup.visible = next.volumetricFog > 0.02;
    this.godRayMat.uniforms.uIntensity.value = next.volumetricFog;
    this.godRayGroup.visible = next.volumetricFog > 0.05;

    this.renderer.toneMapping = next.acesToneMapping
      ? THREE.ACESFilmicToneMapping
      : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = next.exposure;

    this.terrainSss.uNoiseStrength.value = next.proceduralNoise;
    this.terrainSss.uSplatStrength.value = next.textureSplatting;
    this.terrainSss.uRoughnessMul.value = next.roughnessStrength;
    this.terrainSss.uAoIntensity.value = next.aoIntensity;
    this.terrainMat.aoMapIntensity = 0.85 * next.aoIntensity;

    this.waterCausticsMat.uniforms.uCausticsIntensity.value = next.waterCaustics;
    this.waterFallbackMat.uniforms.uSunDir.value.copy(this.sunDir);
    this.waterFallbackMat.uniforms.uSkyColor.value.copy(this.skyMat.uniforms.uHorizonColor.value);
    if (this.sharedReflector) {
      this.sharedReflector.visible = next.planarReflection && this.playerY < 38;
    }

    if (this.bloomPass) {
      this.bloomPass.strength = next.bloomStrength;
      this.bloomPass.enabled = next.bloomStrength > 0.01;
    }

    this.bioParticles.visible = next.bioluminescence > 0.02;
    this.propMats.bioCyanMat.emissiveIntensity = 0.9 * next.bioluminescence;
    this.propMats.bioVioletMat.emissiveIntensity = 0.8 * next.bioluminescence;
    this.propMats.bioStemMat.emissiveIntensity = 0.3 * next.bioluminescence;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private handleResize = (): void => {
    if (this.disposed || !this.renderer) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) this.composer.setSize(width, height);
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.max(1, width / 4), Math.max(1, height / 4));
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'Space' && this.phase === 'playing') {
      this.triggerJump();
    } else if (e.code === 'KeyE' && this.phase === 'playing') {
      this.triggerInteract();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      this.togglePause();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      this.updateSimulation(dt);
    }

    if (this.composer && !this.isSoftwareGl && this.settings.bloomStrength > 0.01) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateSimulation(dt: number): void {
    const alt = yToAltitude(this.playerY);
    const altRatio = Math.min(1, alt / SUMMIT_ALTITUDE);

    this.skyMat.uniforms.uTime.value = this.elapsed;
    this.mistMat.uniforms.uTime.value = this.elapsed;
    this.godRayMat.uniforms.uTime.value = this.elapsed;
    this.waterCausticsMat.uniforms.uTime.value = this.elapsed;
    this.waterFallbackMat.uniforms.uTime.value = this.elapsed;
    const bioPulse = 0.88 + Math.sin(this.elapsed * 2.1) * 0.16;
    this.propMats.bioCyanMat.emissiveIntensity = 0.9 * this.settings.bioluminescence * bioPulse;
    this.propMats.bioVioletMat.emissiveIntensity = 0.8 * this.settings.bioluminescence * bioPulse;
    this.audio.updateWind(altRatio, this.settings.clothWind);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.emitHud(true);
      }
    }

    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);

    if (this.phase === 'playing') {
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchLeft;
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchRight;
      const up = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchForward;
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchBackward;
      const moveX = (right ? 1 : 0) - (left ? 1 : 0);
      const moveY = (up ? 1 : 0) - (down ? 1 : 0);

      if (this.mode === 'ledge') {
        this.velX = THREE.MathUtils.damp(this.velX, moveX * 5.2, 12, dt);
        this.playerX = THREE.MathUtils.clamp(this.playerX + this.velX * dt, -5.0, 5.0);
        const targetZ = moveY > 0 ? 0.95 : moveY < 0 ? 3.2 : 2.1;
        this.playerZ = THREE.MathUtils.damp(this.playerZ, targetZ, 7, dt);
        this.grip = Math.min(100, this.grip + 45 * dt);
        this.food = Math.max(0, this.food - 0.28 * dt);

        // If player presses W directly toward the cliff wall while under a green hold, smoothly allow Space/E prompt
        this.targetHold = this.findBestReachableHold();
      } else if (this.mode === 'climbing') {
        // Gentle micro-reach leaning while hanging on the current green hold
        this.velX = THREE.MathUtils.damp(this.velX, moveX * 1.4, 10, dt);
        if (this.currentHold) {
          this.playerX = THREE.MathUtils.clamp(
            this.currentHold.x + moveX * 0.35,
            -WALL_HALF_PLAY + 0.5,
            WALL_HALF_PLAY - 0.5,
          );
          this.playerY = this.currentHold.y - 0.55 + moveY * 0.2;
          this.playerZ = Math.max(0.55, this.currentHold.z + 0.58);
        }

        // Grip stamina drains gently while hanging on the wall (faster when food is low!)
        const drainRate = (this.food < 20 ? 11.5 : 5.4) + altRatio * 1.6;
        this.grip = Math.max(0, this.grip - drainRate * dt);
        this.food = Math.max(0, this.food - 0.9 * dt);
        if (this.grip <= 0) {
          this.triggerSlipFall('نفد ثبات يديك! سقطت للتشيك بوينت');
        }

        this.targetHold = this.findBestReachableHold();
      } else if (this.mode === 'lunging') {
        this.lungeTimer += dt;
        const t = Math.min(1, this.lungeTimer / this.lungeDuration);
        const eased = 1 - Math.pow(1 - t, 3);
        this.playerX = THREE.MathUtils.lerp(this.lungeStart.x, this.lungeEnd.x, eased);
        this.playerY = THREE.MathUtils.lerp(this.lungeStart.y, this.lungeEnd.y, eased);
        this.playerZ = THREE.MathUtils.lerp(this.lungeStart.z, this.lungeEnd.z, eased) + Math.sin(t * Math.PI) * 0.55;

        if (t >= 1 && this.lungeTargetHold) {
          const h = this.lungeTargetHold;
          this.currentHold = h;
          this.lungeTargetHold = null;
          this.mode = 'climbing';
          this.grip = 100;
          if (!h.grabbed) {
            h.grabbed = true;
            this.holdsGrabbed++;
            this.score += 35;
          }
          if (h.y > this.maxReachedY) {
            this.score += (h.y - this.maxReachedY) * 6;
            this.maxReachedY = h.y;
          }
          const newAlt = yToAltitude(this.playerY);
          if (newAlt > this.bestAltitude) {
            this.bestAltitude = newAlt;
            try { localStorage.setItem(STORAGE_BEST_ALT, String(this.bestAltitude)); } catch { /* ignore */ }
          }
          this.audio.playFootstep(true);
          this.spawnBurst(h.x, h.y, h.z + 0.45, 10, 0x4dff91, 2.8, 1.8, 0.55);

          // Automatically mantle onto the next rest ledge if grabbing the final top hold!
          const nextLedge = this.restLedges[this.currentLedgeIndex + 1];
          if (nextLedge && h.y >= nextLedge.y - 3.6) {
            this.mantleOntoLedge(nextLedge);
          }
        }
      } else if (this.mode === 'falling') {
        this.fallTimer += dt;
        this.velY -= 26.0 * dt;
        this.playerY += this.velY * dt;
        this.playerZ = THREE.MathUtils.damp(this.playerZ, 2.8, 4, dt);
        if (this.fallTimer >= 0.92 || this.playerY <= this.checkpointWorldY - 6) {
          this.respawnAtCheckpoint();
        }
      }

      if (this.food <= 0 && this.mode !== 'falling') {
        this.health = Math.max(0, this.health - 4.5 * dt);
        if (this.health <= 0) {
          this.deathReason = 'hunger';
          this.saveBestScore();
          this.phase = 'gameover';
          this.emitHud(true);
        }
      }

      // Highlight the currently targeted GREEN hold unmistakably!
      this.wallHolds.forEach((h) => {
        if (h.kind === 'green') {
          const isTarget = this.targetHold === h && (this.mode === 'ledge' || this.mode === 'climbing');
          h.holdMesh.material = isTarget ? this.propMats.greenHoldActiveMat : this.propMats.greenHoldMat;
          if (h.targetRing) {
            h.targetRing.visible = isTarget;
            if (isTarget) {
              h.targetRing.scale.setScalar(0.95 + Math.sin(this.elapsed * 7.5) * 0.1);
            }
          }
        }
      });

      // Context-sensitive interact prompt
      let nextPrompt: InteractPrompt | null = null;
      const nearChest = this.findNearbyClosedChest();
      const nextLedge = this.restLedges[this.currentLedgeIndex + 1];
      if (nearChest) {
        nextPrompt = { kind: 'chest', key: 'E', label: 'افتح صندوق المؤن' };
      } else if (this.mode === 'climbing' && nextLedge && this.playerY >= nextLedge.y - 4.4) {
        nextPrompt = { kind: 'ledge', key: 'Space', label: `اصعد إلى حافة التشيك بوينت (${nextLedge.altitude} م)` };
      } else if (this.targetHold && this.targetHold.kind === 'green') {
        nextPrompt = { kind: 'grab', key: 'Space', label: 'أمسك المقبض الأخضر' };
      } else if (this.mode === 'climbing') {
        nextPrompt = { kind: 'warning', key: 'A/D', label: 'وجّه نحو مقبض أخضر قبل أن تسقط!' };
      }

      if (
        nextPrompt?.kind !== this.interactPrompt?.kind ||
        nextPrompt?.label !== this.interactPrompt?.label
      ) {
        this.interactPrompt = nextPrompt;
        this.emitHud(true);
      }
    }

    // Update Supply Chest lid opening animations
    for (let i = 0; i < this.supplyChests.length; i++) {
      const c = this.supplyChests[i];
      if (!c.opened) {
        c.markerRing.scale.setScalar(0.94 + Math.sin(this.elapsed * 3.2 + c.id) * 0.08);
      } else {
        if (c.openProgress < 1) {
          c.openProgress = Math.min(1, c.openProgress + dt * 3.8);
          c.lidPivot.rotation.x = -c.openProgress * 1.92;
        }
        if (c.revealMesh && !c.collected) {
          c.revealTimer += dt;
          const lift = Math.min(1, c.revealTimer / 0.65);
          c.revealMesh.position.set(c.x, c.y + 0.55 + lift * 1.15, c.z);
          c.revealMesh.rotation.y += dt * 4.5;
          if (c.revealTimer >= 0.85) {
            c.collected = true;
            this.scene.remove(c.revealMesh);
            c.revealMesh = null;
            this.collectChestFood(c);
          }
        }
      }
    }

    // Update Verlet cloth checkpoint flags
    this.restLedges.forEach((l) => {
      if (l.flag && Math.abs(l.y - this.playerY) < 42) {
        l.flag.cloth.update(dt, l.flag.anchor, this.settings.clothWind, 2.2, 6.0);
      }
    });

    if (this.campfireLight) {
      this.campfireLight.intensity = 3.0 + Math.sin(this.elapsed * 10) * 0.6;
    }

    // Toggle shared reflector visibility when canyon pool is far below
    if (this.sharedReflector) {
      this.sharedReflector.visible = this.settings.planarReflection && this.playerY < 38;
    }

    // Climber world placement & realistic pose
    this.climber.root.position.set(this.playerX, this.playerY, this.playerZ);
    this.climber.contactShadow.visible = this.mode === 'ledge';
    this.climber.contactShadow.position.y = 0.05;
    this.climber.updateAnimation({
      dt,
      climbSpeed: this.mode === 'ledge' ? Math.abs(this.velX) : 0,
      lateralVel: this.velX,
      isGrounded: this.mode === 'ledge',
      airVelY: this.velY,
      hurtTimer: this.hurtTimer,
      celebrating: this.phase === 'victory',
      windStrength: this.settings.clothWind,
      isClimbingWall: this.mode === 'climbing' || this.mode === 'lunging',
      wallClimbSpeed: this.mode === 'lunging' ? 4.2 : Math.abs(this.velX) * 0.6,
      isFreeFalling: this.mode === 'falling',
      isReaching: this.mode === 'lunging',
    });

    // Keep lights, sky, fog, and particles centered around the climber's vertical height!
    this.skyMesh.position.set(0, this.playerY, 0);
    this.sunLight.position.set(
      this.playerX + this.sunDir.x * 38,
      this.playerY + this.sunDir.y * 38 + 6,
      this.playerZ + this.sunDir.z * 38 + 26,
    );
    this.sunLight.target.position.set(this.playerX, this.playerY + 2, 0.5);
    this.sunLight.target.updateMatrixWorld();

    if (this.settings.particles) {
      const windMul = 0.4 + this.settings.clothWind * 0.75;
      for (let i = 0; i < this.ambientCount; i++) {
        const i3 = i * 3;
        this.ambientPositions[i3] += this.ambientSpeeds[i3] * windMul * dt;
        this.ambientPositions[i3 + 1] += this.ambientSpeeds[i3 + 1] * dt;
        if (this.ambientPositions[i3] > 16) this.ambientPositions[i3] -= 32;
        if (this.ambientPositions[i3 + 1] - this.playerY < -8) this.ambientPositions[i3 + 1] += 26;
        if (this.ambientPositions[i3 + 1] - this.playerY > 18) this.ambientPositions[i3 + 1] -= 26;
      }
      this.ambientParticles.geometry.attributes.position.needsUpdate = true;

      let dirty = false;
      for (let i = 0; i < this.burstPool.length; i++) {
        const p = this.burstPool[i];
        if (!p.active) continue;
        dirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          this.burstPosAttr.setXYZ(i, 0, -999, 0);
          continue;
        }
        p.vy -= 10.5 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const fade = p.life / p.maxLife;
        this.burstPosAttr.setXYZ(i, p.x, p.y, p.z);
        this.burstColAttr.setXYZ(i, p.r * fade, p.g * fade, p.b * fade);
      }
      if (dirty) {
        this.burstPosAttr.needsUpdate = true;
        this.burstColAttr.needsUpdate = true;
      }
    }

    if (this.bioParticles.visible) {
      for (let i = 0; i < this.bioCount; i++) {
        const i3 = i * 3;
        this.bioPositions[i3] += Math.sin(this.elapsed + i * 1.4) * 0.35 * dt;
        this.bioPositions[i3 + 1] += Math.cos(this.elapsed * 1.2 + i) * 0.28 * dt;
        if (this.bioPositions[i3 + 1] - this.playerY < -10) this.bioPositions[i3 + 1] += 28;
        if (this.bioPositions[i3 + 1] - this.playerY > 18) this.bioPositions[i3 + 1] -= 28;
      }
      this.bioParticles.geometry.attributes.position.needsUpdate = true;
    }

    // Smooth Cinematic Camera framing the sheer cliff wall & green handholds!
    if (this.phase === 'menu') {
      const sway = Math.sin(this.elapsed * 0.32) * 2.8;
      this._camTargetPos.set(sway, 3.6, 13.8);
      this._camLookAt.set(0, 5.2, 0.2);
    } else if (this.phase === 'victory') {
      const a = this.elapsed * 0.45;
      this._camTargetPos.set(Math.sin(a) * 9.5, this.playerY + 4.8, Math.cos(a) * 9.5 + 2.5);
      this._camLookAt.set(0, this.playerY + 2.0, 1.5);
    } else if (this.mode === 'falling') {
      this._camTargetPos.set(this.playerX * 0.5, this.playerY + 4.6, 14.2);
      this._camLookAt.set(this.playerX, this.playerY - 1.5, 0.5);
    } else if (this.mode === 'ledge') {
      this._camTargetPos.set(this.playerX * 0.55, this.playerY + 3.1, 12.6);
      this._camLookAt.set(this.playerX * 0.4, this.playerY + 3.5, 0.2);
    } else {
      this._camTargetPos.set(this.playerX * 0.65, this.playerY + 1.8, 11.4);
      this._camLookAt.set(this.playerX * 0.65, this.playerY + 3.2, 0.2);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this._camTargetPos.x, 6.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this._camTargetPos.y, 6.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this._camTargetPos.z, 6.5, dt);

    if (this.cameraShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.8;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 9, dt);
    }

    this._vec3.copy(this._camLookAt);
    this.camera.lookAt(this._vec3);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud(false);
    }
  }

  private saveBestScore(): void {
    const rounded = Math.round(this.score);
    if (rounded > this.bestScore) {
      this.bestScore = rounded;
      try { localStorage.setItem(STORAGE_BEST_SCORE, String(rounded)); } catch { /* ignore */ }
    }
  }

  private emitHud(force: boolean): void {
    if (!force && this.disposed) return;
    const alt = yToAltitude(this.playerY);
    this.onHudUpdate({
      phase: this.phase,
      health: Math.round(this.health),
      maxHealth: 100,
      food: Math.round(this.food),
      maxFood: 100,
      grip: Math.round(this.grip),
      maxGrip: 100,
      altitude: alt,
      summitAltitude: SUMMIT_ALTITUDE,
      score: Math.round(this.score),
      bestAltitude: this.bestAltitude,
      bestScore: this.bestScore,
      foodsCollected: this.foodsCollected,
      chestsOpened: this.chestsOpened,
      holdsGrabbed: this.holdsGrabbed,
      falls: this.falls,
      checkpointReached: this.checkpointReached,
      zoneName: getZoneName(alt),
      muted: this.muted,
      endless: this.endless,
      isClimbingWall: this.mode === 'climbing' || this.mode === 'lunging',
      inGreenHoldRange: this.targetHold?.kind === 'green',
      interactPrompt: this.interactPrompt,
      deathReason: this.deathReason,
      toast: this.toast,
      webglError: this.webglError,
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    this.audio.dispose();
    this.clearClimbEntities();
    this.wallSlabs.forEach((m) => m.geometry.dispose());
    this.wallSlabs.clear();
    if (this.baseCampGroup) this.scene.remove(this.baseCampGroup);
    this.climber?.dispose();
    this.propMats?.dispose();
    this.textures?.dispose();
    this.terrainMat?.dispose();
    this.skyMat?.dispose();
    this.mistMat?.dispose();
    this.godRayMat?.dispose();
    this.waterCausticsMat?.dispose();
    this.waterFallbackMat?.dispose();
    if (this.sharedReflector) {
      this.sharedReflector.geometry.dispose();
      this.sharedReflector.dispose();
      this.sharedReflector = null;
    }
    this.composer?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
      }
    }
  }
}
