import * as THREE from 'three';
import { Point, vec } from './kit';

/** How far a point is from a surface: negative inside. */
export type Field = (x: number, y: number, z: number) => number;

/** Two shapes as one, their seam rounded over `soft`: flesh, not plumbing. */
export function blend(a: number, b: number, soft: number): number {
  const h = Math.max(0, soft - Math.abs(a - b)) / soft;
  return Math.min(a, b) - h * h * soft * 0.25;
}

/** Straight bits between two joints: enough for a bend to look round. */
const BITS = 3;

/** A tapering limb that curves through `joints`, each `[x, y, z, radius]`. */
export function sausage(
  joints: readonly (readonly [number, number, number, number])[],
): Field {
  const curve = new THREE.CatmullRomCurve3(
    joints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const last = joints.length - 1;
  const count = last > 1 ? last * BITS : 1;
  // Each bit: where it starts, the way to its end, one over its length squared,
  // its radius and how much that grows.
  const bits = new Float64Array(count * 9);
  const radius = (t: number) => {
    const i = Math.min(last - 1, Math.floor(t * last));
    const [a, b] = [joints[i]?.[3] ?? 0, joints[i + 1]?.[3] ?? 0];
    return a + (b - a) * (t * last - i);
  };
  for (let i = 0; i < count; i++) {
    const from = curve.getPoint(i / count);
    const way = curve.getPoint((i + 1) / count).sub(from);
    const r = radius(i / count);
    bits.set(
      [
        ...from.toArray(),
        ...way.toArray(),
        1 / way.lengthSq(),
        r,
        radius((i + 1) / count) - r,
      ],
      i * 9,
    );
  }
  return (x, y, z) => {
    let near = Infinity;
    for (let i = 0; i < bits.length; i += 9) {
      const px = x - (bits[i] as number);
      const py = y - (bits[i + 1] as number);
      const pz = z - (bits[i + 2] as number);
      const dx = bits[i + 3] as number;
      const dy = bits[i + 4] as number;
      const dz = bits[i + 5] as number;
      const t = Math.min(
        1,
        Math.max(0, (px * dx + py * dy + pz * dz) * (bits[i + 6] as number)),
      );
      const ex = px - dx * t;
      const ey = py - dy * t;
      const ez = pz - dz * t;
      const d =
        Math.sqrt(ex * ex + ey * ey + ez * ez) -
        (bits[i + 7] as number) -
        (bits[i + 8] as number) * t;
      if (d < near) near = d;
    }
    return near;
  };
}

/** The twelve edges of a cell: where each starts, and which way it runs. */
const EDGES = [0, 1, 2].flatMap((axis) =>
  [0, 1, 2, 3].map((n) => {
    const at = [n & 1, n >> 1];
    at.splice(axis, 0, 0);
    return [...at, axis] as unknown as readonly [
      number,
      number,
      number,
      number,
    ];
  }),
);

/**
 * The surface of `field` inside a box, as one smooth skin (surface nets): a
 * vertex in every cell the surface crosses, joined across every edge it cuts.
 * `color` is darker where the shape folds in on itself.
 */
export function sculpt(
  field: Field,
  low: Point,
  high: Point,
  cell: number,
): THREE.BufferGeometry {
  const from = vec(low);
  const [nx, ny, nz] = vec(high)
    .sub(from)
    .divideScalar(cell)
    .toArray()
    .map((n) => Math.ceil(n) + 1) as [number, number, number];
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const value = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; ) {
        const d = field(
          from.x + i * cell,
          from.y + j * cell,
          from.z + k * cell,
        );
        // Nothing is nearer than `d`, so the points before it are all alike.
        const alike = Math.max(1, Math.floor(Math.abs(d) / cell) - 1);
        value.fill(d, id(i, j, k), id(Math.min(nx, i + alike), j, k));
        i += alike;
      }
  const at = (n: number) => value[n] as number;

  const vertex = new Int32Array(value.length).fill(-1);
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const faces: number[] = [];
  const steps = [1, nx, nx * ny] as const;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e = cell * 0.5;
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const here = id(i, j, k);
        let cuts = 0;
        p.set(0, 0, 0);
        for (const [x, y, z, axis] of EDGES) {
          const start = id(i + x, j + y, k + z);
          const a = at(start);
          const b = at(start + (steps[axis] as number));
          if (a < 0 === b < 0) continue;
          p.x += x;
          p.y += y;
          p.z += z;
          p.setComponent(axis, p.getComponent(axis) + a / (a - b));
          cuts++;
        }
        if (!cuts) continue;
        p.divideScalar(cuts);
        p.set(i + p.x, j + p.y, k + p.z)
          .multiplyScalar(cell)
          .add(from);
        n.set(
          field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z),
          field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z),
          field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e),
        ).normalize();
        vertex[here] = position.length / 3;
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        // Open air a little way out means light gets here; flesh means a fold.
        const reach = 0.035;
        const open = THREE.MathUtils.clamp(
          field(p.x + n.x * reach, p.y + n.y * reach, p.z + n.z * reach) /
            reach,
          0,
          1,
        );
        const dark = 1 - open;
        color.push(1 - dark * 0.5, 1 - dark * 0.68, 1 - dark * 0.74);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const here = id(i, j, k);
        for (let axis = 0; axis < 3; axis++) {
          const inside = at(here) < 0;
          if (inside === at(here + (steps[axis] as number)) < 0) continue;
          const u = steps[(axis + 1) % 3] as number;
          const v = steps[(axis + 2) % 3] as number;
          const [a, b, c, d] = [here - u - v, here - v, here, here - u].map(
            (cellId) => vertex[cellId] as number,
          ) as [number, number, number, number];
          if (inside) faces.push(a, b, c, a, c, d);
          else faces.push(a, c, b, a, d, c);
        }
      }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(position, 3),
  );
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(faces);
  return geometry;
}
