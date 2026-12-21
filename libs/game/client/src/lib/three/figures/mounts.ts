import type { MountId } from '@libs/game-core';
import * as THREE from 'three';
import { teamFor } from '../../characters/cartoon/ink';
import { FigureKit, Point, Workshop } from './kit';

/**
 * A mount in 3D, in the same units as the people: about one high, facing +z,
 * after its painting in `cartoon/`.
 */
export interface Mount3d {
  readonly group: THREE.Group;
  /** How high its back is, where the rider sits. */
  readonly seat: number;
  /** The middle of its head, for a portrait. */
  readonly face: THREE.Vector3;
  update(time: number, stride: number | undefined): void;
}

/** How much bigger than they are built: a match for whoever sits on them. */
const GROWN = 1.2;

/** What each mount is made on: a body that bobs, a head, legs that walk. */
class Beast {
  readonly kit: FigureKit;
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly head = new THREE.Group();
  readonly team: THREE.Material;
  readonly ink: THREE.Material;
  private readonly legs: { hip: THREE.Group; way: number }[] = [];

  constructor(shop: Workshop, head: Point) {
    this.kit = new FigureKit(shop);
    this.team = this.kit.material(teamFor(shop.team ?? 0).suit);
    this.ink = this.kit.material('#17100c', { roughness: 0.3 });
    this.head.position.set(...head);
    this.body.add(this.head);
    this.group.add(this.body);
  }

  leg(at: Point, way: number, ...parts: THREE.Object3D[]): void {
    const hip = new THREE.Group();
    hip.position.set(...at);
    hip.add(...parts);
    this.group.add(hip);
    this.legs.push({ hip, way });
  }

  /** Four short legs with round paws. */
  paws(material: THREE.Material, paw: THREE.Material, x: number, z: number) {
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        this.leg(
          [side * x, 0.42, end * z],
          side * end,
          this.kit.limb(
            material,
            [
              [0, 0.1, 0],
              [0, -0.3, 0],
            ],
            0.15,
          ),
          this.kit.ball(paw, [0, -0.33, 0.05], [0.16, 0.09, 0.2]),
        );
  }

  eyes(x: number, y: number, z: number, size: number): void {
    const white = this.kit.material('#e9e4da', { roughness: 0.3 });
    for (const side of [-1, 1])
      this.head.add(
        this.kit.ball(white, [side * x, y, z], size),
        this.kit.ball(
          this.ink,
          [side * x, y, z + size * 0.5],
          [size * 0.62, size * 0.62, size * 0.62],
        ),
      );
  }

  /** The team's saddle, on the back. */
  saddle(y: number, wide: number): void {
    this.body.add(
      this.kit.ball(this.team, [0, y, -0.05], [wide, 0.1, 0.42]),
      this.kit.ball(this.team, [0, y + 0.07, -0.42], [wide * 0.8, 0.14, 0.08]),
    );
  }

  done(seat: number, habit?: (time: number) => void): Mount3d {
    const { group, body, head, legs } = this;
    group.scale.setScalar(GROWN);
    return {
      group,
      seat: seat * GROWN,
      face: head.position.clone().multiplyScalar(GROWN),
      update: (time, stride) => {
        const step = stride === undefined ? 0 : Math.sin(stride);
        for (const { hip, way } of legs) hip.rotation.x = way * step * 0.7;
        body.position.y =
          stride === undefined
            ? Math.sin(time * 2.4) * 0.012
            : Math.abs(Math.cos(stride)) * 0.06;
        head.rotation.x =
          stride === undefined ? Math.sin(time * 1.3) * 0.05 : step * 0.09;
        habit?.(time);
      },
    };
  }
}

const armadillo = (shop: Workshop): Mount3d => {
  const b = new Beast(shop, [0, 0.52, 0.72]);
  const { kit, body, head } = b;
  const shell = kit.material('#7d6240');
  const band = kit.material('#4e3920');
  const hide = kit.material('#ab8f68');
  body.add(kit.ball(shell, [0, 0.62, -0.05], [0.58, 0.48, 0.78]));
  for (const z of [-0.4, -0.16, 0.08, 0.32]) {
    const k = Math.sqrt(1 - ((z + 0.05) / 0.78) ** 2);
    const ring = kit.mesh(
      new THREE.TorusGeometry(1, 0.05, kit.cut(12), kit.cut(48, 16)),
      band,
      [0, 0.62, z],
    );
    ring.scale.set(0.58 * k, 0.48 * k, 0.8);
    body.add(ring);
  }
  body.add(
    kit.ball(hide, [0, 0.42, 0], [0.48, 0.28, 0.66]),
    kit.limb(
      band,
      [
        [0, 0.5, -0.72],
        [0, 0.38, -1.0],
        [0, 0.42, -1.22],
      ],
      (t) => 0.13 - t * 0.09,
    ),
  );
  head.add(
    kit.ball(hide, [0, 0, 0], [0.26, 0.24, 0.3]),
    kit.ball(hide, [0, -0.06, 0.28], [0.13, 0.12, 0.24]),
    kit.ball(b.ink, [0, -0.04, 0.51], 0.055),
    kit.ball(shell, [0, 0.12, -0.02], [0.24, 0.16, 0.26]),
  );
  for (const side of [-1, 1])
    head.add(kit.ball(hide, [side * 0.17, 0.27, -0.08], [0.08, 0.17, 0.05]));
  b.eyes(0.15, 0.06, 0.2, 0.065);
  b.paws(hide, kit.material('#2c231a'), 0.34, 0.42);
  b.saddle(1.08, 0.36);
  return b.done(1.08);
};

const duck = (shop: Workshop): Mount3d => {
  const b = new Beast(shop, [0, 1.02, 0.6]);
  const { kit, body, head } = b;
  const down = kit.material('#d3a321');
  const wing = kit.material('#b98a14');
  const beak = kit.material('#c96a1a', { roughness: 0.45 });
  body.add(
    kit.ball(down, [0, 0.66, -0.05], [0.54, 0.44, 0.74]),
    kit.limb(
      down,
      [
        [0, 0.66, 0.4],
        [0, 0.86, 0.6],
        [0, 1.05, 0.6],
      ],
      0.23,
    ),
    kit.limb(
      down,
      [
        [0, 0.72, -0.6],
        [0, 0.88, -0.85],
        [0, 1.05, -0.95],
      ],
      (t) => 0.24 - t * 0.17,
    ),
  );
  for (const side of [-1, 1])
    body.add(kit.ball(wing, [side * 0.5, 0.68, -0.1], [0.11, 0.26, 0.46]));
  head.add(
    kit.ball(down, [0, 0.08, 0], [0.32, 0.31, 0.32]),
    kit.ball(beak, [0, 0.02, 0.36], [0.2, 0.06, 0.22]),
    kit.ball(beak, [0, -0.05, 0.32], [0.16, 0.05, 0.17]),
  );
  b.eyes(0.17, 0.15, 0.22, 0.075);
  for (const side of [-1, 1])
    b.leg(
      [side * 0.24, 0.36, 0],
      side,
      kit.limb(
        beak,
        [
          [0, 0.05, 0],
          [0, -0.3, 0],
        ],
        0.065,
      ),
      kit.ball(beak, [0, -0.32, 0.1], [0.17, 0.045, 0.23]),
    );
  b.saddle(1.08, 0.34);
  return b.done(1.08);
};

const saintBernard = (shop: Workshop): Mount3d => {
  const b = new Beast(shop, [0, 0.98, 0.7]);
  const { kit, body, head } = b;
  const fur = kit.material('#beb49f', { roughness: 0.95 });
  const patch = kit.material('#7f4c26', { roughness: 0.95 });
  const oak = kit.material('#69401f');
  body.add(
    kit.ball(fur, [0, 0.72, -0.05], [0.5, 0.42, 0.78]),
    kit.ball(patch, [0.17, 0.8, -0.35], [0.38, 0.36, 0.34]),
    kit.ball(patch, [-0.2, 0.78, 0.2], [0.33, 0.35, 0.28]),
    kit.limb(
      patch,
      [
        [0, 0.85, -0.72],
        [0.06, 1.05, -0.95],
        [0.16, 1.24, -0.94],
      ],
      (t) => 0.13 - t * 0.05,
    ),
  );
  head.add(
    kit.ball(fur, [0, 0, 0], [0.36, 0.33, 0.33]),
    kit.ball(patch, [-0.17, 0.1, 0.02], [0.23, 0.26, 0.29]),
    kit.ball(patch, [0.17, 0.1, 0.02], [0.23, 0.26, 0.29]),
    kit.ball(fur, [0, -0.09, 0.28], [0.23, 0.17, 0.2]),
    kit.ball(b.ink, [0, 0.0, 0.47], [0.085, 0.06, 0.05]),
    kit.ball(
      kit.material('#b84a5a'),
      [0.03, -0.25, 0.36],
      [0.075, 0.12, 0.035],
    ),
  );
  for (const side of [-1, 1])
    head.add(kit.ball(patch, [side * 0.37, -0.05, -0.02], [0.09, 0.27, 0.17]));
  b.eyes(0.16, 0.1, 0.27, 0.065);
  // The cask, for emergencies.
  const cask = kit.mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.34, kit.cut(24, 10)).rotateZ(
      Math.PI / 2,
    ),
    oak,
    [0, 0.56, 0.84],
  );
  body.add(cask, kit.ring(b.team, [0, 0.74, 0.62], 0.33, 0.05));
  b.paws(fur, fur, 0.29, 0.45);
  b.saddle(1.13, 0.34);
  return b.done(1.12);
};

const capybara = (shop: Workshop): Mount3d => {
  const b = new Beast(shop, [0, 0.96, 0.74]);
  const { kit, body, head } = b;
  const coat = kit.material('#745430', { roughness: 0.95 });
  const dark = kit.material('#4c351c', { roughness: 0.95 });
  const belly = kit.material('#977a50', { roughness: 0.95 });
  body.add(
    kit.ball(coat, [0, 0.72, -0.1], [0.55, 0.47, 0.84]),
    kit.ball(belly, [0, 0.55, -0.05], [0.47, 0.34, 0.72]),
  );
  // The blunt face of someone nothing has ever bothered.
  head.add(
    kit.ball(coat, [0, 0, 0], [0.31, 0.29, 0.36]),
    kit.box(coat, [0.46, 0.4, 0.42], [0, -0.05, 0.26], 0.17),
    kit.ball(dark, [0, -0.02, 0.46], [0.19, 0.13, 0.05]),
  );
  for (const side of [-1, 1])
    head.add(
      kit.ball(dark, [side * 0.23, 0.26, -0.14], [0.08, 0.09, 0.05]),
      kit.ball(b.ink, [side * 0.27, 0.1, 0.17], [0.045, 0.05, 0.06]),
      kit.ball(coat, [side * 0.275, 0.145, 0.17], [0.05, 0.035, 0.075]),
    );
  b.paws(coat, dark, 0.32, 0.46);
  b.saddle(1.17, 0.37);
  return b.done(1.16);
};

const hen = (shop: Workshop): Mount3d => {
  const b = new Beast(shop, [0, 1.14, 0.56]);
  const { kit, body, head } = b;
  const feather = kit.material('#c5c0b4', { roughness: 0.95 });
  const shade = kit.material('#a39a86', { roughness: 0.95 });
  const red = kit.material('#b52a1e');
  const beak = kit.material('#c98b1c');
  const spark = kit.material('#ffd84a', {
    emissive: '#ffc21a',
    emissiveIntensity: 1.2,
  });
  body.add(
    kit.ball(feather, [0, 0.72, -0.05], [0.54, 0.46, 0.68]),
    kit.limb(
      feather,
      [
        [0, 0.78, 0.34],
        [0, 1.0, 0.54],
        [0, 1.16, 0.56],
      ],
      (t) => 0.31 - t * 0.09,
    ),
  );
  for (const [lean, tall] of [
    [-0.24, 1.2],
    [0, 1.32],
    [0.24, 1.2],
  ] as const)
    body.add(
      kit.limb(
        feather,
        [
          [lean * 0.4, 0.82, -0.55],
          [lean * 0.8, 1.02, -0.82],
          [lean, tall, -0.88],
        ],
        (t) => 0.15 - t * 0.07,
      ),
    );
  for (const side of [-1, 1])
    body.add(
      kit.ball(shade, [side * 0.5, 0.74, -0.1], [0.1, 0.27, 0.42]),
      kit.ball(spark, [side * 0.53, 0.64, -0.46], [0.06, 0.1, 0.13]),
    );
  head.add(
    kit.ball(feather, [0, 0.08, 0], [0.27, 0.28, 0.27]),
    kit.ball(beak, [0, 0.04, 0.32], [0.08, 0.07, 0.15]),
    kit.ball(red, [0, -0.12, 0.25], [0.06, 0.11, 0.05]),
    // A comb with a bolt's zigzag.
    kit.limb(
      red,
      [
        [0, 0.3, 0.16],
        [0, 0.5, 0.12],
        [0, 0.4, 0],
        [0, 0.6, -0.06],
        [0, 0.36, -0.18],
      ],
      0.06,
    ),
  );
  b.eyes(0.15, 0.13, 0.18, 0.065);
  for (const side of [-1, 1])
    b.leg(
      [side * 0.22, 0.4, 0],
      side,
      kit.limb(
        beak,
        [
          [0, 0.05, 0],
          [0, -0.34, 0],
        ],
        0.055,
      ),
      ...[-0.5, 0, 0.5].map((a) =>
        kit.limb(
          beak,
          [
            [0, -0.36, 0],
            [Math.sin(a) * 0.24, -0.37, Math.cos(a) * 0.24],
          ],
          0.038,
        ),
      ),
    );
  b.saddle(1.16, 0.33);
  return b.done(1.16, (t) => {
    spark.emissiveIntensity = 0.8 + Math.sin(t * 23) * Math.sin(t * 7) * 0.8;
  });
};

export const MOUNTS_3D: Record<MountId, (shop: Workshop) => Mount3d> = {
  tatu: armadillo,
  pato: duck,
  bernardo: saintBernard,
  capivara: capybara,
  galinha: hen,
};
