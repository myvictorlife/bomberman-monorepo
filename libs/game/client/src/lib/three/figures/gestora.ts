import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { Person } from './person';
import { coffee, earCup } from './props';

/**
 * A Gestora in 3D, after her painting (`cartoon/gestora.ts`): slate blazer
 * over a tee in the team's colour, a badge, the headset round her neck, a
 * laptop under one arm and a glass of coffee. Long hair swept to one side.
 */
export function buildGestora(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#dba88c',
    hair: '#5a2714',
    iris: '#5d3a22',
    lids: 0.36,
    lash: 0.085,
    bags: '#b07a6c',
    flush: '#e0605066',
    brow: { thick: 0.027, tilt: 0.02, y: 0.29 },
  });
  const { kit, body, face, torso } = p;
  const tee = kit.cloth(p.dye);
  const blazer = kit.cloth('#363b49');
  const edge = kit.cloth('#282c37', 12);
  const dark = kit.material('#1f2026', { roughness: 0.35, clearcoat: 0.6 });

  p.legs({ cloth: kit.cloth('#23273a', 7), shoe: () => kit.sneaker(p.team) });
  p.top(tee);
  p.jacket(blazer, edge, { gap: 0.95 });
  // Lapels.
  for (const side of [-1, 1])
    torso.add(
      kit.limb(
        edge,
        [
          p.onTorso(side * 0.5, 1.02, 0.075),
          p.onTorso(side * 0.56, 1.2, 0.085),
          p.onTorso(side * 0.62, 1.38, 0.08),
        ],
        (t) => 0.02 + Math.sin(Math.PI * t) * 0.05 + t * 0.02,
        14,
      ),
    );

  // The badge on its lanyard.
  for (const side of [-1, 1])
    p.stitch(
      p.accent,
      [
        [side * 0.55, 1.42],
        [side * 0.32, 1.24],
        [side * 0.05, 1.08],
      ],
      0.017,
      0.03,
    );
  const badge = new THREE.Group();
  badge.position.set(...p.onTorso(0, 0.97, 0.06));
  badge.rotation.x = -0.05;
  badge.add(
    kit.box(kit.material('#c4c2bb', { roughness: 0.4 }), [0.2, 0.24, 0.02]),
    kit.card(0.18, 0.22, [0, 0, 0.013], (ctx) => {
      ctx.fillStyle = '#cfccc4';
      ctx.fillRect(0, 0, 256, 320);
      ctx.fillStyle = '#5a2714';
      ctx.fillRect(70, 50, 116, 116);
      ctx.fillStyle = '#dba88c';
      ctx.beginPath();
      ctx.arc(128, 118, 36, 0, 7);
      ctx.fill();
      ctx.fillStyle = p.dye;
      ctx.fillRect(40, 208, 176, 24);
      ctx.fillStyle = '#8b8d95';
      ctx.fillRect(66, 254, 124, 14);
    }),
  );
  torso.add(badge);

  // The headset, resting between two calls.
  const band = kit.ring(dark, [0, 1.47, -0.03], 0.36, 0.035);
  band.rotation.x = 0.12;
  body.add(band);
  for (const side of [-1, 1]) {
    const cup = earCup(p, dark, 0.15);
    cup.position.set(side * 0.27, 1.42, 0.29);
    cup.rotation.set(1.2, 0, -side * 0.35);
    body.add(cup);
  }

  // Coffee, in a glass so everyone sees how much is left.
  const hand = p.arm(-1, 'hold', { cloth: blazer, cuff: edge });
  const glass = p.wrap(hand, -1, 0.15);
  const pane = kit.material('#dfeaf2', {
    transparent: true,
    opacity: 0.08,
    roughness: 0.04,
    clearcoat: 1,
    envMapIntensity: 0.12,
    depthWrite: false,
  });
  glass.add(
    kit.turned(pane, [
      [0.001, -0.18],
      [0.13, -0.18],
      [0.148, -0.14],
      [0.15, 0.24],
    ]),
    kit.turned(
      kit.material('#6b3517', { roughness: 0.6, envMapIntensity: 0.1 }),
      [
        [0.001, -0.16],
        [0.125, -0.155],
        [0.136, -0.12],
        [0.138, 0.1],
      ],
    ),
    coffee(p, 0.138, 0.1),
    kit.mesh(
      new THREE.TorusGeometry(0.09, 0.02, 12, 30),
      pane,
      [0.18, 0.03, 0],
    ),
    kit.ring(pane, [0, 0.24, 0], 0.148, 0.01),
  );
  p.steam(glass, 0.26);

  // The laptop, clamped to the ribs.
  const other = p.arm(1, 'down', { cloth: blazer, cuff: edge, still: true });
  p.grasp(other, 1, 'along');
  const metal = kit.material('#8d929d', { roughness: 0.3, clearcoat: 0.4 });
  const laptop = new THREE.Group();
  laptop.position.set(0.62, 0.82, 0.16);
  laptop.rotation.set(0.1, 0.12, 0.1);
  laptop.add(
    kit.box(metal, [0.05, 0.5, 0.68], [0, 0, 0], 0.022),
    kit.ball(p.accent, [0.028, 0.02, 0], [0.008, 0.05, 0.05]),
  );
  body.add(laptop);

  // Hair: parted on one side, all of it falling on the other.
  const lit = kit.material('#74371d', { roughness: 0.5, envMapIntensity: 0.3 });
  p.scalp(({ x, z }) => -0.55 + Math.max(0, z) * (1.26 + x * 0.12), 0.1);
  face.add(kit.ball(p.hair, [0.02, -0.18, -0.36], [0.74, 0.78, 0.46]));
  for (const [turn, tip, sweep, thick, shine] of [
    [-1.15, 0.0, -0.3, 0.2, 0],
    [-0.75, 0.36, -0.4, 0.19, 1],
    [-0.3, 0.55, -0.42, 0.16, 0],
    [0.2, 0.6, 0.42, 0.17, 0],
    [0.55, 0.42, 0.46, 0.19, 1],
    [1.0, 0.1, 0.34, 0.2, 0],
  ] as const)
    p.lock(turn, tip, sweep, thick, shine ? lit : p.hair);
  for (const [x, z, down, thick, shine] of [
    [0.72, 0.2, -1.02, 0.16, 0],
    [0.8, 0.02, -1.1, 0.17, 1],
    [0.74, -0.2, -1.12, 0.19, 0],
    [-0.76, 0.06, -0.72, 0.15, 0],
    [-0.74, -0.16, -0.86, 0.18, 1],
  ] as const) {
    const side = Math.sign(x);
    p.strand(
      [
        [x * 0.92, 0.3, z],
        [x * 1.12, -0.12, z + 0.02],
        [x * 1.02, -0.5, z + 0.1],
        [x * 0.94 + side * 0.06, down * 0.85, z + 0.14],
        [x * 0.8, down, z + 0.2],
      ],
      thick,
      shine ? lit : p.hair,
      3.2,
    );
  }
  // The lock that gave up.
  p.strand(
    [
      [0.02, 0.7, 0.1],
      [-0.02, 0.95, 0.12],
      [0.12, 1.02, 0.18],
      [0.2, 0.92, 0.22],
    ],
    0.05,
    p.hair,
    2,
  );

  p.mouth(
    [
      [-0.12, -0.31],
      [0, -0.345],
      [0.1, -0.33],
      [0.15, -0.295],
    ],
    '#9a4038',
    0.026,
  );
  return p.done();
}
