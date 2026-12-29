import * as THREE from 'three';
import { ClothSimulation } from './cloth';
import { applySubsurfaceScattering, SssUniforms } from './shaders';
import { ProceduralTextureLibrary } from './textures';
import { FoodType } from './types';

export interface PropMaterials {
  rockObstacle: THREE.MeshStandardMaterial;
  iceBarrier: THREE.MeshPhysicalMaterial;
  bark: THREE.MeshStandardMaterial;
  pineFoliage: THREE.MeshPhysicalMaterial;
  crevasseMat: THREE.MeshStandardMaterial;
  appleMat: THREE.MeshPhysicalMaterial;
  breadMat: THREE.MeshStandardMaterial;
  soupMat: THREE.MeshPhysicalMaterial;
  soupBowlMat: THREE.MeshStandardMaterial;
  berryMat: THREE.MeshPhysicalMaterial;
  goldRingMat: THREE.MeshBasicMaterial;
  flagMat: THREE.MeshPhysicalMaterial;
  tentMat: THREE.MeshPhysicalMaterial;
  woodMat: THREE.MeshStandardMaterial;
  steelPoleMat: THREE.MeshStandardMaterial;
  bioCyanMat: THREE.MeshStandardMaterial;
  bioVioletMat: THREE.MeshStandardMaterial;
  bioStemMat: THREE.MeshStandardMaterial;
  lanternGlowMat: THREE.MeshStandardMaterial;
  chalkHoldMat: THREE.MeshStandardMaterial;
  pitonMat: THREE.MeshStandardMaterial;
  ropeMat: THREE.MeshStandardMaterial;
  chestWoodMat: THREE.MeshStandardMaterial;
  chestBrassMat: THREE.MeshStandardMaterial;
  chestIronMat: THREE.MeshStandardMaterial;
  greenHoldMat: THREE.MeshStandardMaterial;
  greenHoldActiveMat: THREE.MeshStandardMaterial;
  crackedHoldMat: THREE.MeshStandardMaterial;
  greenRingMat: THREE.MeshBasicMaterial;
  sssList: SssUniforms[];
  dispose: () => void;
}

export function createPropMaterials(
  textures: ProceduralTextureLibrary,
  sunDir: THREE.Vector3,
  sunColor: THREE.Color,
): PropMaterials {
  const sssList: SssUniforms[] = [];

  const rockObstacle = new THREE.MeshStandardMaterial({
    map: textures.rock.map,
    normalMap: textures.rock.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures.rock.roughnessMap,
    displacementMap: textures.rock.displacementMap,
    displacementScale: 0.16,
    displacementBias: -0.06,
    aoMap: textures.rock.aoMap,
    color: 0xa29082,
    roughness: 0.9,
    metalness: 0.04,
  });

  const iceBarrier = new THREE.MeshPhysicalMaterial({
    color: 0x99d9f2,
    normalMap: textures.ice.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.ice.roughnessMap,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.88,
    ior: 1.31,
  });
  sssList.push(
    applySubsurfaceScattering(iceBarrier, {
      sunDir,
      sunColor,
      sssColor: 0x5ce0ff,
      strength: 1.35,
      power: 2.2,
      distortion: 0.55,
      ambient: 0.25,
      cacheKey: 'ice_barrier',
    }),
  );

  const bark = new THREE.MeshStandardMaterial({
    map: textures.bark.map,
    normalMap: textures.bark.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.bark.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });

  const pineFoliage = new THREE.MeshPhysicalMaterial({
    color: 0x2f5a3f,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.3,
    sheenColor: new THREE.Color(0x9bd17b),
  });
  sssList.push(
    applySubsurfaceScattering(pineFoliage, {
      sunDir,
      sunColor,
      sssColor: 0x86c959,
      strength: 0.95,
      power: 2.6,
      distortion: 0.45,
      ambient: 0.12,
      cacheKey: 'pine',
    }),
  );

  const crevasseMat = new THREE.MeshStandardMaterial({
    color: 0x0b1628,
    emissive: 0x1b6ca8,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.3,
  });

  // Food Materials with vivid readability + SSS glow
  const appleMat = new THREE.MeshPhysicalMaterial({
    color: 0xe62d26,
    roughness: 0.18,
    metalness: 0.0,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    emissive: 0x450606,
    emissiveIntensity: 0.4,
  });
  sssList.push(
    applySubsurfaceScattering(appleMat, {
      sunDir,
      sunColor,
      sssColor: 0xff5e42,
      strength: 1.0,
      power: 2.5,
      distortion: 0.4,
      cacheKey: 'apple',
    }),
  );

  const breadMat = new THREE.MeshPhysicalMaterial({
    color: 0xd99b43,
    roughness: 0.78,
    metalness: 0.0,
    emissive: 0x3f2104,
    emissiveIntensity: 0.35,
  });

  const soupMat = new THREE.MeshPhysicalMaterial({
    color: 0xffa62b,
    emissive: 0xff6e1a,
    emissiveIntensity: 0.75,
    roughness: 0.12,
    clearcoat: 0.85,
  });

  const soupBowlMat = new THREE.MeshStandardMaterial({
    color: 0xf0e4d2,
    roughness: 0.32,
    metalness: 0.15,
  });

  const berryMat = new THREE.MeshPhysicalMaterial({
    color: 0xffbe2e,
    emissive: 0xb86d06,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    clearcoat: 1.0,
  });
  sssList.push(
    applySubsurfaceScattering(berryMat, {
      sunDir,
      sunColor,
      sssColor: 0xffe066,
      strength: 1.4,
      power: 2.0,
      distortion: 0.45,
      cacheKey: 'berries',
    }),
  );

  const goldRingMat = new THREE.MeshBasicMaterial({
    color: 0xffcf70,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const flagMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6492d,
    map: textures.fabric.map,
    normalMap: textures.fabric.normalMap,
    roughness: 0.86,
    side: THREE.DoubleSide,
    sheen: 0.7,
    sheenColor: new THREE.Color(0xffbd78),
  });
  sssList.push(
    applySubsurfaceScattering(flagMat, {
      sunDir,
      sunColor,
      sssColor: 0xff7038,
      strength: 1.25,
      power: 2.2,
      distortion: 0.5,
      cacheKey: 'flag',
    }),
  );

  const tentMat = new THREE.MeshPhysicalMaterial({
    color: 0xf28d35,
    roughness: 0.62,
    metalness: 0.0,
    sheen: 0.5,
    side: THREE.DoubleSide,
  });
  sssList.push(
    applySubsurfaceScattering(tentMat, {
      sunDir,
      sunColor,
      sssColor: 0xffbe68,
      strength: 0.8,
      power: 2.8,
      distortion: 0.4,
      cacheKey: 'tent',
    }),
  );

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b452c,
    roughness: 0.9,
    metalness: 0.0,
  });

  const steelPoleMat = new THREE.MeshStandardMaterial({
    color: 0xc8d0da,
    roughness: 0.25,
    metalness: 0.92,
  });

  // Bioluminescent & Emissive accent materials (softly balanced to prevent glare)
  const bioCyanMat = new THREE.MeshStandardMaterial({
    color: 0x1ee8d8,
    emissive: 0x00cfc2,
    emissiveIntensity: 0.9,
    roughness: 0.32,
    metalness: 0.05,
    toneMapped: true,
  });

  const bioVioletMat = new THREE.MeshStandardMaterial({
    color: 0x9b5cff,
    emissive: 0x7c3aed,
    emissiveIntensity: 0.8,
    roughness: 0.35,
    metalness: 0.05,
    toneMapped: true,
  });

  const bioStemMat = new THREE.MeshStandardMaterial({
    color: 0xbfe8ec,
    emissive: 0x145a63,
    emissiveIntensity: 0.3,
    roughness: 0.65,
  });

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffa030,
    emissiveIntensity: 1.05,
    roughness: 0.2,
    toneMapped: true,
  });

  // Climbing Hold, Piton, Rope & Supply Chest materials
  const chalkHoldMat = new THREE.MeshStandardMaterial({
    color: 0xf4f0e8,
    emissive: 0xd9a15b,
    emissiveIntensity: 0.28,
    roughness: 0.88,
    metalness: 0.0,
  });

  const pitonMat = new THREE.MeshStandardMaterial({
    color: 0xd94e28,
    emissive: 0xa63214,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.65,
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xe6a844,
    roughness: 0.85,
    metalness: 0.0,
  });

  const chestWoodMat = new THREE.MeshStandardMaterial({
    map: textures.bark.map,
    normalMap: textures.bark.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x7b4e2b,
    roughness: 0.78,
    metalness: 0.05,
  });

  const chestBrassMat = new THREE.MeshStandardMaterial({
    color: 0xdca542,
    emissive: 0x8f5b12,
    emissiveIntensity: 0.2,
    roughness: 0.3,
    metalness: 0.88,
  });

  const chestIronMat = new THREE.MeshStandardMaterial({
    color: 0x2c2f36,
    roughness: 0.45,
    metalness: 0.82,
  });

  // Vivid emerald-GREEN climbable handholds (unmistakable safe grip spots!)
  const greenHoldMat = new THREE.MeshStandardMaterial({
    color: 0x19c95f,
    emissive: 0x0b7a38,
    emissiveIntensity: 0.42,
    roughness: 0.58,
    metalness: 0.05,
  });

  const greenHoldActiveMat = new THREE.MeshStandardMaterial({
    color: 0x4dff91,
    emissive: 0x1fe06a,
    emissiveIntensity: 0.78,
    roughness: 0.35,
    metalness: 0.08,
  });

  // Dark crumbling red-cracked warning holds (slip/break if grabbed!)
  const crackedHoldMat = new THREE.MeshStandardMaterial({
    color: 0x6b2f28,
    emissive: 0x3b120e,
    emissiveIntensity: 0.18,
    roughness: 0.94,
    metalness: 0.0,
  });

  const greenRingMat = new THREE.MeshBasicMaterial({
    color: 0x4dff91,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  return {
    rockObstacle,
    iceBarrier,
    bark,
    pineFoliage,
    crevasseMat,
    appleMat,
    breadMat,
    soupMat,
    soupBowlMat,
    berryMat,
    goldRingMat,
    flagMat,
    tentMat,
    woodMat,
    steelPoleMat,
    bioCyanMat,
    bioVioletMat,
    bioStemMat,
    lanternGlowMat,
    chalkHoldMat,
    pitonMat,
    ropeMat,
    chestWoodMat,
    chestBrassMat,
    chestIronMat,
    greenHoldMat,
    greenHoldActiveMat,
    crackedHoldMat,
    greenRingMat,
    sssList,
    dispose: () => {
      [
        rockObstacle,
        iceBarrier,
        bark,
        pineFoliage,
        crevasseMat,
        appleMat,
        breadMat,
        soupMat,
        soupBowlMat,
        berryMat,
        goldRingMat,
        flagMat,
        tentMat,
        woodMat,
        steelPoleMat,
        bioCyanMat,
        bioVioletMat,
        bioStemMat,
        lanternGlowMat,
        chalkHoldMat,
        pitonMat,
        ropeMat,
        chestWoodMat,
        chestBrassMat,
        chestIronMat,
        greenHoldMat,
        greenHoldActiveMat,
        crackedHoldMat,
        greenRingMat,
      ].forEach((m) => m.dispose());
    },
  };
}

/** Build a recognizable composite 3D food item with a subtle ground aura ring */
export function buildFoodMesh(type: FoodType, mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();

  // Floating item inner container
  const inner = new THREE.Group();
  inner.position.y = 0.88;
  g.add(inner);

  // Subtle horizontal golden halo ring at ground level for instant gameplay readability
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.58, 24), mats.goldRingMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);

  if (type === 'apple') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), mats.appleMat);
    body.scale.set(1.06, 0.92, 1.06);
    body.castShadow = true;
    inner.add(body);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.24, 6), mats.woodMat);
    stem.position.set(0, 0.36, 0);
    stem.rotation.z = 0.18;
    inner.add(stem);

    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mats.pineFoliage);
    leaf.scale.set(1.6, 0.25, 0.7);
    leaf.position.set(0.14, 0.39, 0);
    leaf.rotation.z = 0.35;
    inner.add(leaf);
  } else if (type === 'bread') {
    const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), mats.breadMat);
    loaf.scale.set(1.25, 0.62, 0.88);
    loaf.castShadow = true;
    inner.add(loaf);

    // Score lines across golden loaf
    [-0.18, 0, 0.18].forEach((x) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.5), mats.woodMat);
      band.position.set(x, 0.18, 0);
      band.rotation.y = 0.28;
      inner.add(band);
    });
  } else if (type === 'soup') {
    // Steaming ceramic alpine bowl with glowing amber soup
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.24, 0.34, 16),
      mats.soupBowlMat,
    );
    bowl.castShadow = true;
    inner.add(bowl);

    const broth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.37, 0.06, 16),
      mats.soupMat,
    );
    broth.position.y = 0.15;
    inner.add(broth);

    // Handle spoon accent
    const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.03), mats.steelPoleMat);
    spoon.position.set(0.2, 0.26, 0);
    spoon.rotation.z = -0.45;
    inner.add(spoon);
  } else {
    // Rare glowing Golden Mountain Berries cluster
    const offsets: Array<[number, number, number]> = [
      [0, 0.14, 0],
      [-0.2, -0.05, 0.1],
      [0.2, -0.05, 0.08],
      [0, -0.1, -0.16],
      [-0.08, 0.06, -0.18],
    ];
    offsets.forEach(([x, y, z]) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mats.berryMat);
      b.position.set(x, y, z);
      b.castShadow = true;
      inner.add(b);
    });
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 5), mats.pineFoliage);
    leaf.position.set(0, 0.34, 0);
    leaf.rotation.z = 0.5;
    inner.add(leaf);
  }

  g.userData.inner = inner;
  g.userData.ring = ring;
  return g;
}

/** Build a composite multi-part rolling granite boulder with displaced rugged facets */
export function buildBoulderMesh(radius: number, mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n =
      1 +
      Math.sin(vx * 3.1 + vy * 2.2) * 0.11 +
      Math.cos(vz * 4.3 - vx * 2.7) * 0.08;
    pos.setXYZ(i, vx * n, vy * n, vz * n);
  }
  geo.computeVertexNormals();
  geo.setAttribute('uv2', geo.attributes.uv);

  const rock = new THREE.Mesh(geo, mats.rockObstacle);
  rock.castShadow = true;
  rock.receiveShadow = true;
  g.add(rock);
  g.userData.mesh = rock;
  return g;
}

/** Build a jagged translucent SSS ice barrier slab (jump over or dodge around!) */
export function buildIceBarrierMesh(width: number, height: number, mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const count = 4;
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) - 0.5 : 0;
    const h = height * (0.72 + ((i * 37) % 10) * 0.048);
    const shard = new THREE.Mesh(
      new THREE.ConeGeometry(width * 0.24, h, 5),
      mats.iceBarrier,
    );
    shard.position.set(t * width * 0.72, h * 0.42, ((i % 2) - 0.5) * 0.18);
    shard.rotation.z = (i - 1.5) * 0.12;
    shard.scale.set(1.1, 1, 0.52);
    shard.castShadow = true;
    shard.receiveShadow = true;
    g.add(shard);
  }
  return g;
}

/** Build a jumpable fallen alpine pine log with bark PBR normal map */
export function buildFallenLogMesh(width: number, mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.37, width, 12),
    mats.bark,
  );
  log.rotation.z = Math.PI / 2;
  log.position.y = 0.32;
  log.castShadow = true;
  log.receiveShadow = true;
  g.add(log);

  // Small broken branch accent
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 7), mats.bark);
  stub.position.set(width * 0.2, 0.55, 0.15);
  stub.rotation.set(0.4, 0, -0.55);
  stub.castShadow = true;
  g.add(stub);

  return g;
}

/** Build an icy glowing ground crevasse (jump over!) */
export function buildCrevasseMesh(width: number, mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const crack = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 1.45), mats.crevasseMat);
  crack.position.y = 0.04;
  crack.receiveShadow = true;
  g.add(crack);

  // Jagged snow lips flanking the fissure
  [-0.74, 0.74].forEach((z) => {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 1.02, 0.14, 0.2), mats.iceBarrier);
    lip.position.set(0, 0.06, z);
    g.add(lip);
  });

  return g;
}

/** Build a multi-tier alpine pine tree with SSS foliage + grounded trunk */
export function buildPineTree(mats: PropMaterials, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 1.9, 8), mats.bark);
  trunk.position.y = 0.95;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const tiers = [
    { y: 2.0, r: 1.55, h: 2.2 },
    { y: 3.3, r: 1.22, h: 2.0 },
    { y: 4.45, r: 0.85, h: 1.7 },
    { y: 5.4, r: 0.48, h: 1.3 },
  ];
  tiers.forEach((tier) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r, tier.h, 7),
      mats.pineFoliage,
    );
    cone.position.y = tier.y;
    cone.rotation.y = Math.random() * Math.PI;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  });

  g.scale.setScalar(scale);
  return g;
}

/** Build a checkpoint flagpole with a real Verlet-simulated waving cloth banner */
export function buildExpeditionFlag(
  mats: PropMaterials,
  height = 4.2,
  flagWidth = 1.9,
  flagHeight = 1.05,
): { group: THREE.Group; anchor: THREE.Object3D; cloth: ClothSimulation } {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.075, height, 10),
    mats.steelPoleMat,
  );
  pole.position.y = height / 2;
  pole.castShadow = true;
  group.add(pole);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mats.breadMat);
  finial.position.y = height;
  group.add(finial);

  const anchor = new THREE.Object3D();
  anchor.position.set(0.04, height - flagHeight * 0.56, 0);
  group.add(anchor);

  const cloth = new ClothSimulation({
    cols: 9,
    rows: 5,
    width: flagWidth,
    height: flagHeight,
    material: mats.flagMat,
    gravity: -2.2,
    damping: 0.94,
    iterations: 4,
    pinnedTopRow: false,
    pinnedLeftCol: true,
    castShadow: true,
  });

  return { group, anchor, cloth };
}

/** Build a glowing alpine expedition tent for base camp & summit */
export function buildCampTent(mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(1.7, 1.55, 4),
    mats.tentMat,
  );
  body.rotation.y = Math.PI / 4;
  body.scale.set(1.0, 1.0, 1.3);
  body.position.y = 0.77;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Dark entrance flap
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.95, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.9 }),
  );
  door.position.set(0, 0.48, 1.15);
  door.rotation.x = -0.35;
  g.add(door);

  return g;
}

/**
 * Composite glowing Bioluminescent Alpine Mushroom & Crystal Cluster.
 * Positioned along shadowed cliff ledges & ice edges for rich warm/cool contrast + Bloom!
 */
export function buildBioluminescentCluster(
  mats: PropMaterials,
  variant: 'cyan' | 'violet' = 'cyan',
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const capMat = variant === 'cyan' ? mats.bioCyanMat : mats.bioVioletMat;

  // 4 organic varied mushrooms pivoting cleanly from bottom-center
  const specs: Array<[number, number, number, number]> = [
    [0, 0, 0.72, 0.34],
    [-0.36, 0.18, 0.5, 0.25],
    [0.34, -0.14, 0.56, 0.27],
    [0.08, 0.34, 0.36, 0.19],
  ];
  specs.forEach(([ox, oz, h, r], i) => {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.2, r * 0.28, h, 7),
      mats.bioStemMat,
    );
    stem.position.set(ox, h * 0.5, oz);
    stem.rotation.z = (i - 1.5) * 0.11;
    g.add(stem);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      capMat,
    );
    cap.position.set(ox + Math.sin(stem.rotation.z) * -h * 0.35, h * 0.92, oz);
    cap.scale.set(1.18, 0.65, 1.18);
    g.add(cap);
  });

  // Glowing companion glacier crystal spire
  const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 5), capMat);
  crystal.position.set(-0.22, 0.38, -0.26);
  crystal.rotation.set(-0.25, 0.4, 0.22);
  g.add(crystal);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Warm emissive alpine trail guide lantern (drives UnrealBloomPass golden glow!)
 */
export function buildTrailLantern(mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 2.35, 8), mats.bark);
  post.position.y = 1.17;
  post.castShadow = true;
  g.add(post);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), mats.bark);
  arm.position.set(0.28, 2.22, 0);
  arm.castShadow = true;
  g.add(arm);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 6), mats.steelPoleMat);
  cap.position.set(0.54, 2.02, 0);
  g.add(cap);

  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), mats.lanternGlowMat);
  bulb.position.set(0.54, 1.84, 0);
  g.add(bulb);

  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.06, 6), mats.steelPoleMat);
  baseRing.position.set(0.54, 1.69, 0);
  g.add(baseRing);

  return g;
}

/**
 * Sculpted climbable cliff wall + elevated terrace + sloped back exit ramp.
 * Features clearly readable chalked handhold routes, orange/brass pitons, and fixed climbing ropes
 * so the player sees the EXACT spots to grab and climb!
 */
export function buildClimbingWall(
  width: number,
  height: number,
  terraceDepth: number,
  rampLength: number,
  holdLocalXs: number[],
  mats: PropMaterials,
): THREE.Group {
  const g = new THREE.Group();

  // Core flat-topped granite terrace block extending from z=0 (front cliff face) to z=-terraceDepth
  const coreGeo = new THREE.BoxGeometry(width, height + 2.2, terraceDepth, 4, 2, 2);
  const corePos = coreGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < corePos.count; i++) {
    const vx = corePos.getX(i);
    const vy = corePos.getY(i);
    const vz = corePos.getZ(i);
    // Keep top terrace walkable and flat, roughen outer rock sides slightly
    const isTop = vy > (height + 2.2) * 0.45;
    if (!isTop) {
      const rockJitter = Math.sin(vx * 1.1 + vy * 1.4 + vz * 0.9) * 0.16;
      corePos.setX(i, vx + Math.sign(vx) * Math.max(0, Math.abs(vx) > width * 0.42 ? rockJitter : 0));
      corePos.setZ(i, vz + (vz > terraceDepth * 0.42 ? rockJitter * 0.7 : 0));
    }
  }
  coreGeo.computeVertexNormals();
  const core = new THREE.Mesh(coreGeo, mats.rockObstacle);
  core.position.set(0, (height - 2.2) * 0.5, -terraceDepth * 0.5);
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  // Subtle snow/gravel top deck cap so the elevated ledge reads super clearly from below
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xcab8a2,
    roughness: 0.9,
    metalness: 0.0,
  });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.15, 0.22, terraceDepth + 0.1), capMat);
  cap.position.set(0, height - 0.08, -terraceDepth * 0.5);
  cap.receiveShadow = true;
  g.add(cap);

  // Sloped exit ramp descending from back of terrace down to trail
  const rampSlope = Math.hypot(rampLength, height);
  const rampAngle = Math.atan2(height, rampLength);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 1.4, rampSlope), mats.rockObstacle);
  ramp.position.set(0, height * 0.5 - 0.65, -terraceDepth - rampLength * 0.5);
  ramp.rotation.x = rampAngle;
  ramp.receiveShadow = true;
  g.add(ramp);

  // Front cliff crag ribs framing the sides
  for (let side of [-1, 1]) {
    const crag = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.15, 0),
      mats.rockObstacle,
    );
    crag.position.set(side * (width * 0.48), height * 0.42, 0.2);
    crag.scale.set(1.1, height * 0.52, 0.9);
    crag.castShadow = true;
    crag.receiveShadow = true;
    g.add(crag);
  }

  // Painted chalked Handhold Routes + Piton Carabiners + Fixed Climbing Rope + Base Chalk Pad
  const holdCount = Math.max(5, Math.round(height * 1.45));
  holdLocalXs.forEach((hx) => {
    // Fixed golden climbing rope hanging cleanly down the rock face
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, height + 0.65, 6),
      mats.ropeMat,
    );
    rope.position.set(hx, height * 0.5 + 0.25, 0.22);
    g.add(rope);

    // Top steel anchor ring sticking up at the rim
    const anchorPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.075, 0.65, 6),
      mats.steelPoleMat,
    );
    anchorPost.position.set(hx, height + 0.28, -0.18);
    anchorPost.castShadow = true;
    g.add(anchorPost);

    const anchorRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.035, 6, 12),
      mats.pitonMat,
    );
    anchorRing.position.set(hx, height + 0.52, 0.08);
    anchorRing.rotation.y = Math.PI * 0.5;
    g.add(anchorRing);

    // Individual chalked sculpted stone handholds alternating slightly left/right
    for (let i = 0; i < holdCount; i++) {
      const t = (i + 0.5) / holdCount;
      const hy = 0.45 + t * (height - 0.85);
      const zig = (i % 2 === 0 ? -1 : 1) * 0.28;
      const hold = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.16, 0.26),
        mats.chalkHoldMat,
      );
      hold.position.set(hx + zig, hy, 0.14);
      hold.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
      hold.castShadow = true;
      g.add(hold);

      // Every other hold gets an orange/brass piton marker so it pops vividly from afar
      if (i % 2 === 1) {
        const piton = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.08, 0.34),
          mats.pitonMat,
        );
        piton.position.set(hx + zig * 0.35, hy + 0.14, 0.16);
        g.add(piton);
      }
    }

    // Chalk marker pad right on the ground showing exact spot to stand & grab!
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.66, 20),
      mats.goldRingMat,
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(hx, 0.08, 1.05);
    g.add(pad);
  });

  return g;
}

/**
 * Detailed wooden/brass Expedition Supply Chest resting on elevated ledges.
 * Exposes `userData.lidPivot` and `userData.markerRing` for smooth lid-opening animation!
 */
export function buildSupplyChest(mats: PropMaterials): THREE.Group {
  const g = new THREE.Group();

  // Base wooden box
  const baseW = 1.05;
  const baseH = 0.54;
  const baseD = 0.72;
  const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), mats.chestWoodMat);
  base.position.y = baseH * 0.5;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Forged iron reinforcing straps around base
  [-0.36, 0.36].forEach((sx) => {
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, baseH + 0.02, baseD + 0.03),
      mats.chestIronMat,
    );
    strap.position.set(sx, baseH * 0.5, 0);
    g.add(strap);
  });

  // Brass front clasp lock plate
  const lockPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.06),
    mats.chestBrassMat,
  );
  lockPlate.position.set(0, baseH - 0.06, baseD * 0.5 + 0.02);
  g.add(lockPlate);

  // Hinged lid pivot at rear top edge so rotating X negatively opens the lid upward!
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, baseH, -baseD * 0.5);
  const lidMesh = new THREE.Mesh(
    new THREE.BoxGeometry(baseW + 0.04, 0.22, baseD + 0.04),
    mats.chestWoodMat,
  );
  lidMesh.position.set(0, 0.11, baseD * 0.5);
  lidMesh.castShadow = true;
  lidPivot.add(lidMesh);

  // Rounded arched top trim on lid
  const archGeo = new THREE.CylinderGeometry(baseD * 0.51, baseD * 0.51, baseW + 0.02, 10, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateX(-Math.PI / 2);
  const arch = new THREE.Mesh(archGeo, mats.chestWoodMat);
  arch.position.set(0, 0.18, baseD * 0.5);
  arch.scale.set(1, 0.45, 1);
  arch.castShadow = true;
  lidPivot.add(arch);

  [-0.36, 0.36].forEach((sx) => {
    const lidStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.25, baseD + 0.06),
      mats.chestBrassMat,
    );
    lidStrap.position.set(sx, 0.11, baseD * 0.5);
    lidPivot.add(lidStrap);
  });

  g.add(lidPivot);

  // Warm glowing supply cushion inside the chest revealed on open
  const innerGlow = new THREE.Mesh(
    new THREE.BoxGeometry(baseW - 0.14, 0.08, baseD - 0.14),
    mats.lanternGlowMat,
  );
  innerGlow.position.set(0, baseH - 0.03, 0);
  innerGlow.visible = false;
  g.add(innerGlow);

  // Subtle brass beacon ring around base while closed
  const markerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.94, 24),
    mats.goldRingMat,
  );
  markerRing.rotation.x = -Math.PI / 2;
  markerRing.position.y = 0.04;
  g.add(markerRing);

  g.userData.lidPivot = lidPivot;
  g.userData.innerGlow = innerGlow;
  g.userData.markerRing = markerRing;

  return g;
}

/**
 * Sculpted realistic climbing wall handhold (green safe jug/crimp hold or cracked red crumbling hold).
 * Exposes `userData.holdMesh` and `userData.targetRing` for crisp live highlight feedback!
 */
export function buildWallHoldMesh(
  kind: 'green' | 'cracked',
  mats: PropMaterials,
): THREE.Group {
  const g = new THREE.Group();

  const holdGeo = new THREE.DodecahedronGeometry(0.46, 0);
  const pos = holdGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Flatten bottom & back slightly like a real sculpted protruding cliff climbing hold
    pos.setX(i, x * 1.48);
    pos.setY(i, y < 0 ? y * 0.48 : y * 0.72);
    pos.setZ(i, z < 0 ? z * 0.35 : z * 0.92);
  }
  holdGeo.computeVertexNormals();

  const holdMat = kind === 'green' ? mats.greenHoldMat : mats.crackedHoldMat;
  const holdMesh = new THREE.Mesh(holdGeo, holdMat);
  holdMesh.position.z = 0.22;
  holdMesh.castShadow = true;
  holdMesh.receiveShadow = true;
  g.add(holdMesh);

  // Subtle top lip rim / chalk grip bar for green holds so they stand out unmistakably
  if (kind === 'green') {
    const bolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.14, 6),
      mats.steelPoleMat,
    );
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 0.02, 0.56);
    g.add(bolt);

    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.84, 24),
      mats.greenRingMat,
    );
    targetRing.position.set(0, 0.04, 0.16);
    targetRing.visible = false;
    g.add(targetRing);
    g.userData.targetRing = targetRing;
  } else {
    // Crack cross scar on crumbling red holds
    const scar = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.07, 0.12),
      mats.chestIronMat,
    );
    scar.position.set(0, 0.04, 0.55);
    scar.rotation.z = 0.52;
    g.add(scar);
  }

  g.userData.holdMesh = holdMesh;
  return g;
}

/**
 * Wide elevated mountain cliff rest ledge / checkpoint terrace jutting cleanly out of the sheer wall.
 */
export function buildCliffRestLedge(
  width: number,
  depth: number,
  mats: PropMaterials,
): THREE.Group {
  const g = new THREE.Group();

  const block = new THREE.Mesh(
    new THREE.BoxGeometry(width, 1.35, depth),
    mats.rockObstacle,
  );
  block.position.set(0, -0.68, depth * 0.5);
  block.castShadow = true;
  block.receiveShadow = true;
  g.add(block);

  // Underside jagged support crags anchoring ledge into the cliff face
  [-width * 0.34, 0, width * 0.34].forEach((ox) => {
    const brace = new THREE.Mesh(new THREE.ConeGeometry(width * 0.16, 2.5, 6), mats.rockObstacle);
    brace.rotation.x = Math.PI;
    brace.position.set(ox, -2.1, depth * 0.35);
    g.add(brace);
  });

  // Flat gravel/snow landing surface deck
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xcab8a0,
    roughness: 0.9,
    metalness: 0.0,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.16, depth + 0.1), deckMat);
  deck.position.set(0, -0.02, depth * 0.5);
  deck.receiveShadow = true;
  g.add(deck);

  // Subtle snow rim along outer lip
  const snowLipMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf5,
    roughness: 0.55,
    metalness: 0.0,
  });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.98, 0.14, 0.45), snowLipMat);
  lip.position.set(0, 0.04, depth - 0.16);
  g.add(lip);

  return g;
}



