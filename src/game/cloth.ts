import * as THREE from 'three';

interface ClothConstraint {
  a: number;
  b: number;
  rest: number;
  stiffness: number;
}

export interface ClothOptions {
  cols: number;
  rows: number;
  width: number;
  height: number;
  material: THREE.Material;
  gravity?: number;
  damping?: number;
  iterations?: number;
  pinnedTopRow?: boolean;
  pinnedLeftCol?: boolean;
  castShadow?: boolean;
}

/**
 * Real-time Verlet particle cloth simulation (structural + shear + bend constraints).
 * Zero allocations inside update(); supports wind gusts, anchor motion, and real normals.
 */
export class ClothSimulation {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly cols: number;
  readonly rows: number;
  readonly count: number;

  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  private readonly invMass: Float32Array;
  private readonly constraints: ClothConstraint[] = [];
  private readonly localAnchors: Float32Array;
  private readonly gravity: number;
  private readonly damping: number;
  private readonly iterations: number;
  private readonly pinnedLeftCol: boolean;
  private readonly pinnedTopRow: boolean;
  private time = 0;

  // Scratch vectors to avoid per-frame GC
  private readonly _tmpAnchor = new THREE.Vector3();
  private readonly _windDir = new THREE.Vector3();

  constructor(opts: ClothOptions) {
    this.cols = opts.cols;
    this.rows = opts.rows;
    this.count = opts.cols * opts.rows;
    this.gravity = opts.gravity ?? -9.5;
    this.damping = opts.damping ?? 0.965;
    this.iterations = opts.iterations ?? 4;
    this.pinnedTopRow = opts.pinnedTopRow ?? true;
    this.pinnedLeftCol = opts.pinnedLeftCol ?? false;

    this.pos = new Float32Array(this.count * 3);
    this.prev = new Float32Array(this.count * 3);
    this.localAnchors = new Float32Array(this.count * 3);
    this.invMass = new Float32Array(this.count);

    const uvs = new Float32Array(this.count * 2);
    const indices: number[] = [];

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const u = this.cols > 1 ? c / (this.cols - 1) : 0;
        const v = this.rows > 1 ? r / (this.rows - 1) : 0;

        let x = 0;
        let y = 0;
        let z = 0;
        if (this.pinnedLeftCol) {
          // Flag layout: extends along +X, vertical along Y
          x = u * opts.width;
          y = (0.5 - v) * opts.height;
          z = 0;
        } else {
          // Scarf layout: centered on X, flows backward along +Z and slightly down -Y
          x = (u - 0.5) * opts.width;
          y = -v * opts.height * 0.25;
          z = v * opts.height;
        }

        this.pos[idx * 3] = x;
        this.pos[idx * 3 + 1] = y;
        this.pos[idx * 3 + 2] = z;
        this.prev[idx * 3] = x;
        this.prev[idx * 3 + 1] = y;
        this.prev[idx * 3 + 2] = z;
        this.localAnchors[idx * 3] = x;
        this.localAnchors[idx * 3 + 1] = y;
        this.localAnchors[idx * 3 + 2] = z;

        const isPinned =
          (this.pinnedTopRow && r === 0) || (this.pinnedLeftCol && c === 0);
        this.invMass[idx] = isPinned ? 0 : 1;

        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = 1 - v;
      }
    }

    const addConstraint = (a: number, b: number, stiffness: number) => {
      const dx = this.pos[b * 3] - this.pos[a * 3];
      const dy = this.pos[b * 3 + 1] - this.pos[a * 3 + 1];
      const dz = this.pos[b * 3 + 2] - this.pos[a * 3 + 2];
      this.constraints.push({
        a,
        b,
        rest: Math.sqrt(dx * dx + dy * dy + dz * dz),
        stiffness,
      });
    };

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        // Structural constraints
        if (c < this.cols - 1) addConstraint(idx, idx + 1, 1.0);
        if (r < this.rows - 1) addConstraint(idx, idx + this.cols, 1.0);
        // Shear constraints
        if (c < this.cols - 1 && r < this.rows - 1) {
          addConstraint(idx, idx + this.cols + 1, 0.7);
          addConstraint(idx + 1, idx + this.cols, 0.7);
        }
        // Bending constraints (skip 1)
        if (c < this.cols - 2) addConstraint(idx, idx + 2, 0.45);
        if (r < this.rows - 2) addConstraint(idx, idx + this.cols * 2, 0.45);

        if (c < this.cols - 1 && r < this.rows - 1) {
          const i0 = idx;
          const i1 = idx + 1;
          const i2 = idx + this.cols;
          const i3 = idx + this.cols + 1;
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.computeVertexNormals();

    this.mesh = new THREE.Mesh(this.geometry, opts.material);
    this.mesh.castShadow = opts.castShadow ?? true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // Vertices move in world space
  }

  /** Reset cloth particles cleanly around the current anchor matrix */
  reset(anchorObject: THREE.Object3D): void {
    anchorObject.updateMatrixWorld(true);
    for (let i = 0; i < this.count; i++) {
      this._tmpAnchor
        .set(
          this.localAnchors[i * 3],
          this.localAnchors[i * 3 + 1],
          this.localAnchors[i * 3 + 2],
        )
        .applyMatrix4(anchorObject.matrixWorld);
      this.pos[i * 3] = this._tmpAnchor.x;
      this.pos[i * 3 + 1] = this._tmpAnchor.y;
      this.pos[i * 3 + 2] = this._tmpAnchor.z;
      this.prev[i * 3] = this._tmpAnchor.x;
      this.prev[i * 3 + 1] = this._tmpAnchor.y;
      this.prev[i * 3 + 2] = this._tmpAnchor.z;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  /** Step Verlet cloth physics in world space relative to an anchor transform */
  update(
    dt: number,
    anchorObject: THREE.Object3D,
    windStrength: number,
    baseWindZ = 5.5,
    baseWindX = 2.6,
  ): void {
    const safeDt = Math.min(dt, 0.035);
    const dt2 = safeDt * safeDt;
    this.time += safeDt;

    // 1. Update pinned vertices to match anchor's world matrix
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        if (this.invMass[idx] === 0) {
          this._tmpAnchor
            .set(
              this.localAnchors[idx * 3],
              this.localAnchors[idx * 3 + 1],
              this.localAnchors[idx * 3 + 2],
            )
            .applyMatrix4(anchorObject.matrixWorld);
          this.pos[idx * 3] = this._tmpAnchor.x;
          this.pos[idx * 3 + 1] = this._tmpAnchor.y;
          this.pos[idx * 3 + 2] = this._tmpAnchor.z;
          this.prev[idx * 3] = this._tmpAnchor.x;
          this.prev[idx * 3 + 1] = this._tmpAnchor.y;
          this.prev[idx * 3 + 2] = this._tmpAnchor.z;
        }
      }
    }

    // 2. Verlet integration with harmonic alpine wind gusts
    const gust =
      (0.75 + 0.45 * Math.sin(this.time * 2.4) + 0.28 * Math.sin(this.time * 5.7 + 1.3)) *
      windStrength;

    for (let i = 0; i < this.count; i++) {
      if (this.invMass[i] === 0) continue;
      const i3 = i * 3;
      const px = this.pos[i3];
      const py = this.pos[i3 + 1];
      const pz = this.pos[i3 + 2];

      const vx = (px - this.prev[i3]) * this.damping;
      const vy = (py - this.prev[i3 + 1]) * this.damping;
      const vz = (pz - this.prev[i3 + 2]) * this.damping;

      this.prev[i3] = px;
      this.prev[i3 + 1] = py;
      this.prev[i3 + 2] = pz;

      // Per-vertex turbulence flutter
      const flutter = Math.sin(this.time * 9.5 + i * 0.9) * 3.8 * windStrength;
      const flutterY = Math.cos(this.time * 7.2 + i * 0.7) * 2.2 * windStrength;

      this._windDir.set(
        baseWindX * gust + flutter,
        this.gravity + flutterY + 1.4 * gust,
        baseWindZ * gust + Math.sin(this.time * 6.0 + i * 0.45) * 1.8 * windStrength,
      );

      this.pos[i3] = px + vx + this._windDir.x * dt2;
      this.pos[i3 + 1] = py + vy + this._windDir.y * dt2;
      this.pos[i3 + 2] = pz + vz + this._windDir.z * dt2;
    }

    // 3. Relax distance constraints
    for (let iter = 0; iter < this.iterations; iter++) {
      for (let k = 0; k < this.constraints.length; k++) {
        const con = this.constraints[k];
        const a3 = con.a * 3;
        const b3 = con.b * 3;
        const wA = this.invMass[con.a];
        const wB = this.invMass[con.b];
        const wSum = wA + wB;
        if (wSum === 0) continue;

        const dx = this.pos[b3] - this.pos[a3];
        const dy = this.pos[b3 + 1] - this.pos[a3 + 1];
        const dz = this.pos[b3 + 2] - this.pos[a3 + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
        const diff = ((dist - con.rest) / dist) * con.stiffness;

        const cx = dx * diff;
        const cy = dy * diff;
        const cz = dz * diff;

        const shareA = wA / wSum;
        const shareB = wB / wSum;

        if (wA > 0) {
          this.pos[a3] += cx * shareA;
          this.pos[a3 + 1] += cy * shareA;
          this.pos[a3 + 2] += cz * shareA;
        }
        if (wB > 0) {
          this.pos[b3] -= cx * shareB;
          this.pos[b3 + 1] -= cy * shareB;
          this.pos[b3 + 2] -= cz * shareB;
        }
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
