import * as THREE from 'three';
import type { Figure3d, Point, Workshop } from './kit';
import { above, Person } from './person';

/**
 * Faísca in 3D, after his painting (`cartoon/faisca.ts`): bandana and sash in
 * the team's colour, goggles pushed up, sleeveless shirt, shorts, boots,
 * gloves and a charge pouch. Hands on hips, a plaster on the cheek.
 */
export function buildFaisca(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#c08850',
    hair: '#1f1511',
    lids: 0.12,
    ears: true,
    brow: { y: 0.27, tilt: -0.1, thick: 0.034 },
  });
  const { kit, face, torso } = p;
  const shirt = kit.cloth('#bdb59d');
  const sash = kit.cloth('#2a5cb0');
  const glove = kit.material('#26211f', { roughness: 0.65 });
  const leather = kit.material('#4a2d1b', { roughness: 0.6 });

  p.legs({
    cloth: kit.cloth('#4a4a2e', 7),
    shorts: true,
    shoe: () => kit.boot('#5a3119'),
  });
  p.top(shirt);
  p.collar(shirt, 0.04);

  // The sash, wound twice and tied at the side.
  p.panel(sash, 0.64, 0.86, { out: 0.03 });
  for (const y of [0.64, 0.75, 0.86])
    p.stitch(
      sash,
      Array.from(
        { length: 25 },
        (_, i) => [(i / 24) * Math.PI * 2, y + Math.sin(i) * 0.008] as const,
      ),
      0.026,
      0.028,
    );
  const knot = p.onTorso(-0.62, 0.74, 0.06);
  torso.add(kit.ball(sash, knot, [0.09, 0.08, 0.08]));
  for (const [x, y] of [
    [-0.1, 0.36],
    [0.04, 0.42],
  ] as const) {
    const [kx, , kz] = knot;
    torso.add(
      kit.limb(
        sash,
        [knot, [kx + x * 0.4, 0.6, kz + 0.06], [kx + x, y, kz + 0.04]],
        (t) => 0.04 + t * 0.035,
        12,
      ),
    );
  }

  // The charge pouch.
  const pouch = new THREE.Group();
  pouch.position.set(...p.onTorso(0.62, 0.6, 0.1));
  pouch.rotation.y = 0.62;
  pouch.add(
    kit.box(leather, [0.24, 0.24, 0.13], [0, 0, 0], 0.04),
    kit.box(leather, [0.26, 0.11, 0.15], [0, 0.08, 0.005], 0.04),
    kit.ball(
      kit.material('#b08a3c', { roughness: 0.3 }),
      [0, 0.04, 0.085],
      0.022,
    ),
  );
  torso.add(pouch);

  for (const side of [-1, 1] as const)
    p.fist(
      p.arm(side, 'hip', { cloth: shirt, sleeve: 0, hand: glove }),
      side,
      glove,
    ).rotation.z = side * 0.4;

  // Singed hair over a bandana.
  p.scalp(({ z }) => -0.12 + Math.max(0, z) * 0.7, 0.05);
  for (const [turn, lean, tall] of [
    [-1.3, 0.35, 0.95],
    [-0.75, 0.2, 1.05],
    [-0.25, 0.1, 1.12],
    [0.25, -0.05, 1.14],
    [0.75, -0.2, 1.05],
    [1.3, -0.35, 0.95],
    [2.2, 0.2, 0.98],
    [-2.2, -0.2, 0.98],
    [3.1, 0, 1.05],
  ] as const) {
    const [x, , z] = p.onHead(turn, 0.95, 1);
    p.strand(
      [
        [x * 0.7, 0.5, z * 0.7],
        [x * 0.95, tall * 0.76, z * 0.95],
        [x * 1.15 + lean * 0.12, tall * 0.94, z * 1.15],
      ],
      0.21,
      p.hair,
      1.15,
    );
  }
  p.shell(sash, ({ y }) => above(y, 0.48) * (1 - above(y, 0.8)), 0.09);
  // Its ends fly out at the side.
  for (const [dx, dy] of [
    [0.3, -0.22],
    [0.22, -0.02],
  ] as const) {
    const root: Point = [-0.72, 0.42, -0.1];
    face.add(
      kit.limb(
        sash,
        [
          root,
          [root[0] - dx * 0.5, root[1] + 0.03, -0.12],
          [root[0] - dx, root[1] + dy, -0.06],
        ],
        (t) => 0.05 + t * 0.03 - t ** 6 * 0.05,
        12,
      ),
    );
  }

  // Goggles, up where they do not protect anything.
  const rubber = kit.material('#1d1a1a', { roughness: 0.5 });
  const lens = kit.material('#2b7f94', {
    roughness: 0.2,
    clearcoat: 0.5,
    envMapIntensity: 0.35,
  });
  for (const side of [-1, 1]) {
    const cup = new THREE.Group();
    cup.position.set(...p.onHead(side * 0.4, 0.8, 1.14));
    cup.lookAt(vecAway(cup.position));
    const rim = kit.mesh(new THREE.TorusGeometry(0.17, 0.05, 16, 40), rubber);
    cup.add(rim, kit.ball(lens, [0, 0, 0], [0.16, 0.16, 0.05]));
    face.add(cup);
  }
  face.add(
    kit.limb(
      rubber,
      [-0.1, 0, 0.1].map((turn) => p.onHead(turn, 0.8, 1.18)),
      0.03,
      10,
    ),
  );

  // A plaster, and a half smile that explains it.
  p.patch(
    kit.material('#c9ab8c', { roughness: 0.8 }),
    0.47,
    0.1,
    () => -0.13,
    () => -0.2,
    0.014,
  );
  p.mouth([
    [-0.17, -0.29],
    [-0.04, -0.35],
    [0.1, -0.33],
    [0.2, -0.25],
  ]);
  return p.done();
}

/** Straight out from the middle of the head. */
const vecAway = (at: THREE.Vector3) => at.clone().multiplyScalar(2);
