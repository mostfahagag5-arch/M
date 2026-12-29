import * as THREE from 'three';
import { ClothSimulation } from './cloth';
import { applySubsurfaceScattering, SssUniforms } from './shaders';
import { ProceduralTextureLibrary } from './textures';

export interface ClimberRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  headGroup: THREE.Group;
  scarfAnchor: THREE.Object3D;
  scarf: ClothSimulation;
  contactShadow: THREE.Mesh;
  sssUniforms: SssUniforms[];
  scarfMaterial: THREE.MeshPhysicalMaterial;
  jacketMaterial: THREE.MeshPhysicalMaterial;
  steelMaterial: THREE.MeshPhysicalMaterial;
  updateAnimation: (params: {
    dt: number;
    climbSpeed: number;
    lateralVel: number;
    isGrounded: boolean;
    airVelY: number;
    hurtTimer: number;
    celebrating: boolean;
    windStrength: number;
    isClimbingWall?: boolean;
    wallClimbSpeed?: number;
    isFreeFalling?: boolean;
    isReaching?: boolean;
  }) => number;
  dispose: () => void;
}

/** Generate a quilted horizontal-baffle normal map for the alpine down puffer jacket */
function createQuiltedJacketNormalMap(): THREE.DataTexture {
  const size = 128;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    // Rounded horizontal down chambers (6 baffles)
    const baffle = Math.sin(v * Math.PI * 12);
    const puff = Math.sqrt(Math.max(0.05, Math.abs(baffle))) * 0.85;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const microWeave = (Math.sin(u * Math.PI * 36) * Math.sin(v * Math.PI * 36)) * 0.04;
      height[y * size + x] = puff + microWeave;
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = height[y * size + ((x - 1 + size) % size)];
      const r = height[y * size + ((x + 1) % size)];
      const u = height[((y - 1 + size) % size) * size + x];
      const d = height[((y + 1) % size) * size + x];
      const dx = (r - l) * 3.8;
      const dy = (d - u) * 3.8;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * size + x) * 4;
      data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Sculpted anatomical torso using LatheGeometry with broad shoulders, tapered waist, and baffle profile */
function buildSculptedTorsoGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.185, 0.02),
    new THREE.Vector2(0.205, 0.11), // waist baffle
    new THREE.Vector2(0.192, 0.14), // seam
    new THREE.Vector2(0.222, 0.24), // lower rib baffle
    new THREE.Vector2(0.208, 0.27), // seam
    new THREE.Vector2(0.246, 0.38), // mid chest baffle
    new THREE.Vector2(0.232, 0.41), // seam
    new THREE.Vector2(0.268, 0.52), // upper chest / lats
    new THREE.Vector2(0.252, 0.60), // shoulder slope
    new THREE.Vector2(0.15, 0.66), // collar base
    new THREE.Vector2(0.105, 0.69), // neck opening
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1.08, 1.0, 0.72); // natural front-back athletic torso ratio
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted rounded expedition backpack shell (beveled ExtrudeGeometry, never a raw brick!) */
function buildSculptedPackGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const w = 0.22;
  const h = 0.3;
  s.moveTo(-w + 0.08, -h);
  s.quadraticCurveTo(0, -h - 0.04, w - 0.08, -h);
  s.quadraticCurveTo(w + 0.02, -h, w + 0.02, -h + 0.1);
  s.lineTo(w, h - 0.09);
  s.quadraticCurveTo(w, h + 0.02, w - 0.1, h + 0.02);
  s.quadraticCurveTo(0, h + 0.07, -w + 0.1, h + 0.02);
  s.quadraticCurveTo(-w, h + 0.02, -w, h - 0.09);
  s.lineTo(-w - 0.02, -h + 0.1);
  s.quadraticCurveTo(-w - 0.02, -h, -w + 0.08, -h);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.045,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/** Ergonomic curved forged-steel ice axe head pick blade */
function buildIceAxeBladeGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.08, 0.02);
  s.lineTo(0.04, 0.03);
  s.quadraticCurveTo(0.14, 0.015, 0.23, -0.055); // curved drooping pick
  s.lineTo(0.19, -0.072);
  s.quadraticCurveTo(0.12, -0.035, 0.04, -0.02);
  s.lineTo(-0.09, -0.018);
  s.lineTo(-0.11, 0.01);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.018,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a high-detail anatomically proportioned 3D mountaineer:
 * - Quilted baffle-sculpted down puffer jacket (LatheGeometry + custom baffle normalMap + sheen)
 * - Articulated hip -> knee -> ankle legs with sculpted multi-part Vibram/crampon boots
 * - Articulated shoulder -> elbow -> glove arms holding curved ergonomic ice axes
 * - Contoured expedition backpack with rope coil, sleeping pad, carabiners, compression straps
 * - Sculpted head, fleece balaclava, ventilated climbing helmet, headlamp, curved iridescent goggles
 * - Flowing Verlet-simulated woven crimson scarf with golden SSS edge backlighting
 */
export function createClimber(
  textures: ProceduralTextureLibrary,
  sunDir: THREE.Vector3,
  sunColor: THREE.Color,
): ClimberRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const sssUniforms: SssUniforms[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const quiltNormal = createQuiltedJacketNormalMap();
  extraTextures.push(quiltNormal);

  // --- Rich PBR Materials ---
  const jacketMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc84d1a, // Rich expedition rust-orange down jacket
      roughness: 0.52,
      metalness: 0.06,
      sheen: 0.65,
      sheenRoughness: 0.48,
      sheenColor: new THREE.Color(0xffb884),
      normalMap: quiltNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      clearcoat: 0.14,
      clearcoatRoughness: 0.55,
    }),
  );

  const jacketTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2128,
      roughness: 0.72,
      metalness: 0.12,
    }),
  );

  const pantsMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2833,
      roughness: 0.82,
      metalness: 0.05,
      normalMap: textures.fabric.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
  );

  const leatherMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2416,
      roughness: 0.5,
      metalness: 0.08,
    }),
  );

  const soleMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121417,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const steelMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e7ee,
      roughness: 0.2,
      metalness: 0.95,
      anisotropy: 0.85,
      clearcoat: 0.3,
    }),
  );

  const brassMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd9a648,
      roughness: 0.28,
      metalness: 0.9,
    }),
  );

  const packShellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x243e3d,
      roughness: 0.68,
      metalness: 0.08,
      sheen: 0.35,
      normalMap: textures.fabric.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
    }),
  );

  const packAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97d26,
      roughness: 0.58,
      metalness: 0.06,
    }),
  );

  const ropeMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe5b94c,
      roughness: 0.86,
      metalness: 0.0,
    }),
  );

  const matRollMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c6e58,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const helmetMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x26313d,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.16,
    }),
  );

  const headlampLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc66e,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      toneMapped: true,
    }),
  );

  const skinMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd49c79,
      roughness: 0.54,
      metalness: 0.0,
      sheen: 0.22,
    }),
  );
  sssUniforms.push(
    applySubsurfaceScattering(skinMaterial, {
      sunDir,
      sunColor,
      sssColor: 0xff6e4a,
      strength: 0.85,
      power: 2.6,
      distortion: 0.4,
      cacheKey: 'skin_v2',
    }),
  );

  const goggleVisorMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x101c30,
      roughness: 0.06,
      metalness: 0.82,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: 0.8,
      iridescenceIOR: 1.45,
    }),
  );

  const scarfMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.fabric.map,
      normalMap: textures.fabric.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.fabric.roughnessMap,
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.9,
      sheenRoughness: 0.52,
      sheenColor: new THREE.Color(0xff9e7d),
      side: THREE.DoubleSide,
    }),
  );
  sssUniforms.push(
    applySubsurfaceScattering(scarfMaterial, {
      sunDir,
      sunColor,
      sssColor: 0xff5a36,
      strength: 1.25,
      power: 2.3,
      distortion: 0.5,
      ambient: 0.18,
      cacheKey: 'scarf_v2',
    }),
  );

  // Soft radial contact shadow decal beneath boots
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.5, 1.5));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // --- Pelvis / Hips (rounded Capsule silhouette) ---
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.185, 0.11, 6, 14)),
    pantsMaterial,
  );
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(0.86, 1.0, 0.84);
  pelvis.position.y = 0.91;
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  bodyPivot.add(pelvis);

  // Climbing harness waist belt & leg loops
  const belt = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.215, 0.025, 8, 22)),
    jacketTrimMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.78, 1);
  belt.position.y = 0.96;
  belt.castShadow = true;
  bodyPivot.add(belt);

  const beltBuckle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.048, 0.032)),
    brassMaterial,
  );
  beltBuckle.position.set(0, 0.96, -0.175);
  bodyPivot.add(beltBuckle);

  // --- Sculpted Torso Group (allows natural spine counter-rotation!) ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.94;
  bodyPivot.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(trackGeo(buildSculptedTorsoGeometry()), jacketMaterial);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // High quilted storm collar wrapping neck
  const collar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.125, 0.145, 0.12, 16)),
    jacketTrimMat,
  );
  collar.position.set(0, 0.7, 0);
  collar.castShadow = true;
  torsoGroup.add(collar);

  // Subtle jacket shoulder yoke trim
  const yoke = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.155, 0.24, 6, 12)),
    jacketTrimMat,
  );
  yoke.rotation.z = Math.PI / 2;
  yoke.scale.set(0.62, 1.0, 1.15);
  yoke.position.set(0, 0.56, 0.01);
  torsoGroup.add(yoke);

  // Harness shoulder straps
  [-0.125, 0.125].forEach((sx) => {
    const strap = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.24, 0.022, 6, 18, Math.PI * 1.15)),
      jacketTrimMat,
    );
    strap.rotation.y = Math.PI / 2;
    strap.rotation.x = 0.25;
    strap.scale.set(0.76, 1.12, 1);
    strap.position.set(sx, 0.36, 0.01);
    torsoGroup.add(strap);
  });

  // --- Sculpted Expedition Backpack ---
  const packGroup = new THREE.Group();
  packGroup.position.set(0, 0.37, 0.22);
  packGroup.rotation.x = 0.08;
  torsoGroup.add(packGroup);

  const packShell = new THREE.Mesh(trackGeo(buildSculptedPackGeometry()), packShellMat);
  packShell.castShadow = true;
  packShell.receiveShadow = true;
  packGroup.add(packShell);

  // Contoured top lid brain flap
  const lid = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.125, 0.26, 6, 12)),
    packAccentMat,
  );
  lid.rotation.z = Math.PI / 2;
  lid.scale.set(0.76, 1.0, 0.92);
  lid.position.set(0, 0.31, 0.01);
  lid.castShadow = true;
  packGroup.add(lid);

  // Side hydration pockets
  [-0.245, 0.245].forEach((sx) => {
    const pocket = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8)),
      jacketTrimMat,
    );
    pocket.position.set(sx, -0.08, 0.01);
    packGroup.add(pocket);
  });

  // Rolled sleeping mat strapped horizontally under pack
  const matRoll = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.48, 12)),
    matRollMaterial,
  );
  matRoll.rotation.z = Math.PI / 2;
  matRoll.position.set(0, -0.35, 0.02);
  matRoll.castShadow = true;
  packGroup.add(matRoll);

  // Sleeping mat leather strap rings
  [-0.14, 0.14].forEach((sx) => {
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.075, 0.012, 6, 12)),
      leatherMaterial,
    );
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sx, -0.35, 0.02);
    packGroup.add(ring);
  });

  // Coiled alpine climbing rope clipped to back
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 4;
    ropePts.push(
      new THREE.Vector3(Math.cos(a) * 0.135, 0.02 + Math.sin(a) * 0.14, 0.15 + Math.sin(a * 2) * 0.015),
    );
  }
  const ropeCoil = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 32, 0.02, 6, false)),
    ropeMaterial,
  );
  ropeCoil.castShadow = true;
  packGroup.add(ropeCoil);

  // Brushed steel carabiners + safety reflector accent
  [-0.21, 0.21].forEach((cx) => {
    const biner = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.036, 0.0085, 6, 12)),
      steelMaterial,
    );
    biner.position.set(cx, 0.1, 0.12);
    packGroup.add(biner);
  });
  const beacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.028, 8, 8)),
    headlampLensMat,
  );
  beacon.position.set(0, 0.34, 0.12);
  packGroup.add(beacon);

  // --- Head + Fleece Balaclava + Ventilated Climbing Helmet + Curved Goggles ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.85, -0.02);
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.152, 16, 14)),
    skinMaterial,
  );
  head.scale.set(0.9, 1.06, 0.96);
  head.castShadow = true;
  headGroup.add(head);

  const balaclava = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.158, 14, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)),
    jacketTrimMat,
  );
  balaclava.scale.set(0.93, 1.02, 0.98);
  balaclava.position.set(0, -0.015, 0.01);
  headGroup.add(balaclava);

  // Contoured hard-shell helmet dome
  const helmet = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.175, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    helmetMaterial,
  );
  helmet.scale.set(0.96, 0.98, 1.05);
  helmet.position.set(0, 0.028, 0.0);
  helmet.castShadow = true;
  headGroup.add(helmet);

  // Helmet spine crest ridge
  const crest = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.028, 0.18, 4, 8)),
    packAccentMat,
  );
  crest.rotation.x = Math.PI / 2;
  crest.position.set(0, 0.185, 0.02);
  headGroup.add(crest);

  // Glowing front headlamp
  const lampMount = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.045, 0.045)),
    jacketTrimMat,
  );
  lampMount.position.set(0, 0.095, -0.172);
  headGroup.add(lampMount);
  const lampLens = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10)),
    headlampLensMat,
  );
  lampLens.rotation.x = Math.PI / 2;
  lampLens.position.set(0, 0.095, -0.194);
  headGroup.add(lampLens);

  // Curved ski goggle strap wrapping around helmet + iridescent visor lens
  const goggleStrap = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.168, 0.018, 6, 22)),
    jacketTrimMat,
  );
  goggleStrap.rotation.x = Math.PI / 2 + 0.08;
  goggleStrap.scale.set(0.98, 1.06, 1);
  goggleStrap.position.set(0, 0.025, 0.01);
  headGroup.add(goggleStrap);

  const visor = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.048, 0.155, 6, 12)),
    goggleVisorMaterial,
  );
  visor.rotation.z = Math.PI / 2;
  visor.scale.set(0.85, 1.0, 0.65);
  visor.position.set(0, 0.025, -0.158);
  headGroup.add(visor);

  // --- Articulated Legs (Hip -> Knee -> Sculpted Mountaineering Boot + Crampon) ---
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0.87, 0);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.088, 0.3, 6, 12)),
      pantsMaterial,
    );
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    // Reinforced knee joint pivot
    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const kneePad = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.072, 10, 8)),
      jacketTrimMat,
    );
    kneePad.scale.set(0.95, 1.0, 0.78);
    kneePad.position.set(0, 0, -0.028);
    knee.add(kneePad);

    const calf = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.072, 0.28, 6, 12)),
      pantsMaterial,
    );
    calf.position.y = -0.2;
    calf.castShadow = true;
    knee.add(calf);

    // Snow gaiter cuff overlapping boot top
    const gaiter = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.074, 0.082, 0.12, 12)),
      jacketTrimMat,
    );
    gaiter.position.set(0, -0.34, 0);
    knee.add(gaiter);

    // Multi-part sculpted mountaineering boot
    const bootUpper = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.068, 0.16, 6, 12)),
      leatherMaterial,
    );
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.scale.set(1.0, 1.0, 0.86);
    bootUpper.position.set(0, -0.415, -0.055);
    bootUpper.castShadow = true;
    knee.add(bootUpper);

    const sole = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.072, 0.18, 4, 10)),
      soleMaterial,
    );
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.04, 1.0, 0.34);
    sole.position.set(0, -0.46, -0.058);
    knee.add(sole);

    // Brushed steel crampon frame under boot
    const crampon = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.145, 0.018, 0.26)),
      steelMaterial,
    );
    crampon.position.set(0, -0.478, -0.058);
    knee.add(crampon);

    bodyPivot.add(hip);
    return { hip, knee };
  };

  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // --- Articulated Arms (Shoulder -> Elbow -> Glove -> Ergonomic Curved Ice Axe) ---
  const buildArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.285, 0.56, 0);

    const upper = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.078, 0.21, 6, 12)),
      jacketMaterial,
    );
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.064, 0.2, 6, 12)),
      jacketMaterial,
    );
    forearm.position.y = -0.135;
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.058, 0.075, 10)),
      jacketTrimMat,
    );
    cuff.position.y = -0.255;
    elbow.add(cuff);

    const glove = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.052, 0.055, 6, 10)),
      leatherMaterial,
    );
    glove.scale.set(0.95, 1.0, 0.78);
    glove.position.set(0, -0.32, -0.01);
    glove.castShadow = true;
    elbow.add(glove);

    // Ergonomic Curved Alpine Ice Axe (TubeGeometry shaft + beveled steel pick)
    const axe = new THREE.Group();
    axe.position.set(side * 0.015, -0.34, -0.025);
    axe.rotation.x = -0.95;

    const shaftCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.14, 0),
      new THREE.Vector3(0, 0.06, -0.028),
      new THREE.Vector3(0, 0.28, -0.012),
      new THREE.Vector3(0, 0.42, 0.015),
    ]);
    const shaft = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(shaftCurve, 14, 0.014, 6, false)),
      brassMaterial,
    );
    shaft.castShadow = true;
    axe.add(shaft);

    // Rubberized grip
    const grip = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.018, 0.16, 8)),
      jacketTrimMat,
    );
    grip.position.set(0, -0.04, -0.012);
    axe.add(grip);

    // Sculpted forged steel pick blade
    const blade = new THREE.Mesh(trackGeo(buildIceAxeBladeGeometry()), steelMaterial);
    blade.rotation.y = Math.PI / 2;
    blade.position.set(0, 0.41, -0.06);
    blade.castShadow = true;
    axe.add(blade);

    elbow.add(axe);
    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const armL = buildArm(-1);
  const armR = buildArm(1);

  // --- Flowing Verlet Cloth Scarf (pinned to back of storm collar) ---
  const scarfAnchor = new THREE.Object3D();
  scarfAnchor.position.set(0, 0.67, 0.14);
  torsoGroup.add(scarfAnchor);

  const scarf = new ClothSimulation({
    cols: 5,
    rows: 11,
    width: 0.28,
    height: 1.9,
    material: scarfMaterial,
    gravity: -6.4,
    damping: 0.945,
    iterations: 4,
    pinnedTopRow: true,
    castShadow: true,
  });

  let walkPhase = 0;
  let lastStepHalf = 0;

  const updateAnimation: ClimberRig['updateAnimation'] = ({
    dt,
    climbSpeed,
    lateralVel,
    isGrounded,
    airVelY,
    hurtTimer,
    celebrating,
    windStrength,
    isClimbingWall = false,
    wallClimbSpeed = 0,
    isFreeFalling = false,
    isReaching = false,
  }) => {
    let triggeredStep = 0;

    if (isFreeFalling) {
      // Dramatic tumbling free-fall pose when missing a green hold!
      walkPhase += dt * 11;
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, 0.42 + Math.sin(walkPhase * 0.7) * 0.25, 10, dt);
      torsoGroup.rotation.z = Math.sin(walkPhase * 0.9) * 0.35;
      bodyPivot.position.y = Math.sin(walkPhase) * 0.05;
      armL.shoulder.rotation.set(-2.55 + Math.sin(walkPhase) * 0.45, 0, -0.65);
      armL.elbow.rotation.x = -0.35;
      armR.shoulder.rotation.set(-2.55 - Math.sin(walkPhase) * 0.45, 0, 0.65);
      armR.elbow.rotation.x = -0.35;
      legL.hip.rotation.x = Math.sin(walkPhase) * 0.45;
      legL.knee.rotation.x = 0.65;
      legR.hip.rotation.x = -Math.sin(walkPhase) * 0.45;
      legR.knee.rotation.x = 0.75;
    } else if (celebrating) {
      walkPhase += dt * 4.5;
      bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * 0.1;
      torsoGroup.rotation.set(-0.08, Math.sin(walkPhase * 0.5) * 0.12, Math.sin(walkPhase * 0.5) * 0.05);
      armL.shoulder.rotation.set(-2.35 + Math.sin(walkPhase * 2) * 0.18, 0, -0.22);
      armL.elbow.rotation.x = -0.3;
      armR.shoulder.rotation.set(-2.35 - Math.sin(walkPhase * 2) * 0.18, 0, 0.22);
      armR.elbow.rotation.x = -0.3;
      legL.hip.rotation.x = 0.08;
      legL.knee.rotation.x = 0.12;
      legR.hip.rotation.x = -0.06;
      legR.knee.rotation.x = 0.1;
    } else if (isClimbingWall) {
      // Hand-over-hand vertical cliff climbing pose gripping the green holds!
      const moveAmt = THREE.MathUtils.clamp(
        isReaching ? 1 : Math.abs(wallClimbSpeed) / 1.8 + Math.abs(lateralVel) / 2.6,
        0,
        1,
      );
      if (moveAmt > 0.08) {
        const dir = wallClimbSpeed < -0.2 ? -1 : 1;
        walkPhase += dt * dir * (isReaching ? 6.5 : 2.8 + Math.abs(wallClimbSpeed) * 1.1);
        const stepHalf = Math.floor(walkPhase / Math.PI);
        if (stepHalf !== lastStepHalf) {
          triggeredStep = 1;
          lastStepHalf = stepHalf;
        }
      }
      const reach = Math.sin(walkPhase) * moveAmt;
      const sway = Math.cos(walkPhase) * 0.09 * moveAmt;

      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, -0.06, 12, dt);
      torsoGroup.rotation.y = THREE.MathUtils.damp(torsoGroup.rotation.y, sway * 1.2, 12, dt);
      torsoGroup.rotation.z = THREE.MathUtils.damp(torsoGroup.rotation.z, -sway + THREE.MathUtils.clamp(-lateralVel * 0.04, -0.2, 0.2), 12, dt);
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, Math.abs(reach) * 0.06, 12, dt);

      // Arms reach high overhead for green holds & lock firmly!
      const reachExtra = isReaching ? -0.42 : 0;
      armL.shoulder.rotation.set(THREE.MathUtils.damp(armL.shoulder.rotation.x, -2.2 + reach * 0.56 + reachExtra, 14, dt), 0, -0.26);
      armL.elbow.rotation.x = THREE.MathUtils.damp(armL.elbow.rotation.x, -0.62 - Math.max(0, reach) * 0.55, 14, dt);
      armR.shoulder.rotation.set(THREE.MathUtils.damp(armR.shoulder.rotation.x, -2.2 - reach * 0.56 + reachExtra, 14, dt), 0, 0.26);
      armR.elbow.rotation.x = THREE.MathUtils.damp(armR.elbow.rotation.x, -0.62 - Math.max(0, -reach) * 0.55, 14, dt);

      // Knees drive upward tightly against the vertical stone wall
      legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, -0.8 - reach * 0.34, 14, dt);
      legL.knee.rotation.x = THREE.MathUtils.damp(legL.knee.rotation.x, 1.08 + reach * 0.28, 14, dt);
      legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, -0.8 + reach * 0.34, 14, dt);
      legR.knee.rotation.x = THREE.MathUtils.damp(legR.knee.rotation.x, 1.08 - reach * 0.28, 14, dt);

      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, -0.35, 10, dt);
      headGroup.rotation.y = sway;
    } else if (isGrounded) {
      const absForward = Math.abs(climbSpeed);
      const absLat = Math.abs(lateralVel);
      const moveAmt = THREE.MathUtils.clamp(absForward / 5.5 + absLat / 6.5, 0, 1);

      if (moveAmt > 0.06) {
        const dirSign = climbSpeed < -0.35 ? -1 : 1;
        walkPhase += dt * dirSign * (1.8 + Math.max(absForward, absLat * 0.7) * 0.85);
        const stepHalf = Math.floor(walkPhase / Math.PI);
        if (stepHalf !== lastStepHalf && (absForward > 1.2 || absLat > 1.6)) {
          triggeredStep = 1;
          lastStepHalf = stepHalf;
        }
      } else {
        // Gentle idle breathing clock when standing still on the mountain
        walkPhase += dt * 1.9;
      }

      const stride = Math.sin(walkPhase) * moveAmt;
      const breath = Math.sin(walkPhase) * (1 - moveAmt);

      // Natural uphill climbing posture when moving, poised ready stance when idle
      const targetLeanX = -0.08 - moveAmt * (0.18 + Math.min(0.14, absForward * 0.012));
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, targetLeanX, 9, dt);
      torsoGroup.rotation.y = THREE.MathUtils.damp(
        torsoGroup.rotation.y,
        -stride * 0.14 + breath * 0.025,
        10,
        dt,
      );
      torsoGroup.rotation.z = THREE.MathUtils.damp(
        torsoGroup.rotation.z,
        THREE.MathUtils.clamp(-lateralVel * 0.045, -0.22, 0.22),
        10,
        dt,
      );
      bodyPivot.position.y = THREE.MathUtils.damp(
        bodyPivot.position.y,
        Math.abs(Math.cos(walkPhase)) * 0.06 * moveAmt + breath * 0.018,
        10,
        dt,
      );

      // Legs plant steadily when idle and lift smoothly over knees when climbing
      legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, stride * 0.56 - 0.06 * (1 - moveAmt), 12, dt);
      legL.knee.rotation.x = THREE.MathUtils.damp(
        legL.knee.rotation.x,
        Math.max(0.08, -stride * 0.68 + 0.16) * moveAmt + 0.16 * (1 - moveAmt),
        12,
        dt,
      );
      legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, -stride * 0.56 + 0.05 * (1 - moveAmt), 12, dt);
      legR.knee.rotation.x = THREE.MathUtils.damp(
        legR.knee.rotation.x,
        Math.max(0.08, stride * 0.68 + 0.16) * moveAmt + 0.12 * (1 - moveAmt),
        12,
        dt,
      );

      // Opposite arm swing with ice axes while climbing; relaxed guard grip when standing
      armL.shoulder.rotation.set(
        THREE.MathUtils.damp(armL.shoulder.rotation.x, -0.42 - 0.22 * moveAmt - stride * 0.45 + breath * 0.03, 10, dt),
        0,
        -0.1 - 0.04 * (1 - moveAmt),
      );
      armL.elbow.rotation.x = THREE.MathUtils.damp(
        armL.elbow.rotation.x,
        -0.55 - 0.15 * moveAmt - Math.max(0, stride * 0.35),
        10,
        dt,
      );
      armR.shoulder.rotation.set(
        THREE.MathUtils.damp(armR.shoulder.rotation.x, -0.42 - 0.22 * moveAmt + stride * 0.45 + breath * 0.03, 10, dt),
        0,
        0.1 + 0.04 * (1 - moveAmt),
      );
      armR.elbow.rotation.x = THREE.MathUtils.damp(
        armR.elbow.rotation.x,
        -0.55 - 0.15 * moveAmt - Math.max(0, -stride * 0.35),
        10,
        dt,
      );

      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, 0.1 + 0.12 * moveAmt + breath * 0.02, 8, dt);
      headGroup.rotation.y = stride * 0.08 + breath * 0.04;
    } else {
      // Dynamic mid-air athletic vault pose
      const airLift = THREE.MathUtils.clamp(airVelY * 0.04, -0.35, 0.35);
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, -0.22 - airLift * 0.25, 8, dt);
      torsoGroup.rotation.z = THREE.MathUtils.damp(
        torsoGroup.rotation.z,
        THREE.MathUtils.clamp(-lateralVel * 0.045, -0.25, 0.25),
        8,
        dt,
      );
      legL.hip.rotation.x = THREE.MathUtils.damp(legL.hip.rotation.x, -0.78, 10, dt);
      legL.knee.rotation.x = THREE.MathUtils.damp(legL.knee.rotation.x, 1.05, 10, dt);
      legR.hip.rotation.x = THREE.MathUtils.damp(legR.hip.rotation.x, 0.35, 10, dt);
      legR.knee.rotation.x = THREE.MathUtils.damp(legR.knee.rotation.x, 0.48, 10, dt);

      armL.shoulder.rotation.set(THREE.MathUtils.damp(armL.shoulder.rotation.x, -1.65, 9, dt), 0, -0.2);
      armL.elbow.rotation.x = -0.4;
      armR.shoulder.rotation.set(THREE.MathUtils.damp(armR.shoulder.rotation.x, -1.25, 9, dt), 0, 0.2);
      armR.elbow.rotation.x = -0.55;
    }

    if (hurtTimer > 0) {
      const flash = Math.sin(hurtTimer * 28) > 0;
      jacketMaterial.emissive.setHex(flash ? 0xff2b1a : 0x000000);
      jacketMaterial.emissiveIntensity = flash ? 0.55 : 0;
    } else {
      jacketMaterial.emissive.setHex(0x000000);
      jacketMaterial.emissiveIntensity = 0;
    }

    root.updateMatrixWorld(true);
    scarf.update(
      dt,
      scarfAnchor,
      windStrength,
      4.5 + climbSpeed * 1.05,
      2.2 + lateralVel * -0.85,
    );

    return triggeredStep;
  };

  return {
    root,
    bodyPivot,
    torsoGroup,
    leftLeg: legL.hip,
    leftKnee: legL.knee,
    rightLeg: legR.hip,
    rightKnee: legR.knee,
    leftArm: armL.shoulder,
    leftElbow: armL.elbow,
    rightArm: armR.shoulder,
    rightElbow: armR.elbow,
    headGroup,
    scarfAnchor,
    scarf,
    contactShadow,
    sssUniforms,
    scarfMaterial,
    jacketMaterial,
    steelMaterial,
    updateAnimation,
    dispose: () => {
      scarf.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      extraTextures.forEach((t) => t.dispose());
    },
  };
}
