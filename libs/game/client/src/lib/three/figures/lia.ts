import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { Person } from './person';

/**
 * Dra. Lia in 3D, after her painting (`cartoon/lia.ts`): white coat open over
 * scrubs in the team's colour, stethoscope, pens in the pocket, a bun, clogs,
 * and the clipboard where Dev's prescription for sleep has been written thrice.
 */
export function buildLia(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#7a4a2e',
    hair: '#17100d',
    iris: '#40281a',
    lids: 0.1,
    lash: 0.08,
    flush: '#b0402c44',
    ears: true,
    brow: { thick: 0.03, tilt: 0.02, y: 0.28 },
    paint: (ctx) => {
      ctx.fillStyle = '#2c160e';
      ctx.beginPath();
      ctx.arc(318, 352, 5, 0, 7);
      ctx.fill();
    },
  });
  const { kit, face, body, torso } = p;
  const scrubs = kit.cloth('#2a5cb0');
  const coat = kit.cloth('#bfbdb6');
  const edge = kit.cloth('#a5a39c', 12);
  const rubber = kit.material('#1c1d22', { roughness: 0.4, clearcoat: 0.4 });
  const steel = kit.material('#a5abb4', { roughness: 0.2, clearcoat: 0.7 });

  p.legs({ cloth: scrubs, shoe: () => kit.clog('#bdbbb4'), cuff: false });
  p.top(scrubs);
  p.jacket(coat, edge, { gap: 1.0, hem: 0.44, flare: 0.06 });
  p.collar(coat, 0.05);
  for (const side of [-1, 1])
    torso.add(
      kit.limb(
        coat,
        [
          p.onTorso(side * 0.52, 1.0, 0.075),
          p.onTorso(side * 0.6, 1.2, 0.09),
          p.onTorso(side * 0.68, 1.4, 0.08),
        ],
        (t) => 0.02 + Math.sin(Math.PI * t) * 0.06 + t * 0.02,
        14,
      ),
    );
  // Pocket and pens.
  p.stitch(
    edge,
    [
      [0.72, 1.12],
      [0.88, 1.12],
      [1.04, 1.12],
    ],
    0.02,
    0.055,
  );
  for (const [turn, color] of [
    [0.8, '#2f6bd0'],
    [0.9, '#a8241f'],
  ] as const) {
    const [x, y, z] = p.onTorso(turn, 1.15, 0.075);
    torso.add(
      kit.mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.14, 12),
        kit.material(color, { roughness: 0.3 }),
        [x, y, z],
      ),
    );
  }

  // The stethoscope.
  body.add(
    kit.limb(
      rubber,
      [
        [-0.2, 1.36, 0.36],
        [-0.33, 1.47, 0.12],
        [-0.22, 1.52, -0.22],
        [0.22, 1.52, -0.22],
        [0.33, 1.47, 0.12],
        [0.2, 1.36, 0.36],
        [0.06, 1.16, 0.47],
        [0.03, 1.0, 0.5],
      ],
      0.026,
      12,
    ),
    kit.limb(
      rubber,
      [
        [-0.2, 1.36, 0.36],
        [-0.08, 1.22, 0.45],
        [0.05, 1.13, 0.475],
      ],
      0.026,
      12,
    ),
  );
  const disc = new THREE.Group();
  disc.position.set(0.03, 0.95, 0.5);
  disc.rotation.x = Math.PI / 2 - 0.05;
  disc.add(
    kit.mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 32), steel),
    kit.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 32), rubber),
  );
  body.add(disc);

  // The clipboard.
  const left = p.arm(-1, 'hold', { cloth: coat, cuff: edge });
  const board = p.pinch(left, -1, 0.19);
  board.add(
    kit.box(
      kit.material('#5a3a22', { roughness: 0.6 }),
      [0.38, 0.5, 0.03],
      [0, 0.06, 0],
      0.012,
    ),
    kit.card(0.32, 0.41, [0, 0.04, 0.019], (ctx) => {
      ctx.fillStyle = '#d2d0c9';
      ctx.fillRect(0, 0, 256, 328);
      ctx.strokeStyle = '#8d8f96';
      ctx.lineCap = 'round';
      ctx.lineWidth = 11;
      for (const [y, x] of [
        [58, 214],
        [104, 190],
        [150, 214],
        [196, 130],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(44, y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.strokeStyle = '#2f6bd0';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(110, 256);
      ctx.lineTo(142, 286);
      ctx.lineTo(206, 224);
      ctx.stroke();
    }),
    kit.box(steel, [0.16, 0.06, 0.045], [0, 0.3, 0.015], 0.014),
  );
  p.arm(1, 'pocket', { cloth: coat });
  p.stitch(
    edge,
    [
      [0.42, 0.9],
      [0.62, 0.92],
      [0.82, 0.94],
    ],
    0.024,
    0.07,
  );

  // Hair parted in the middle and pulled back into a bun.
  p.scalp(
    ({ x, z }) => -0.3 + Math.max(0, z) * (1.22 - Math.abs(x) * 0.25),
    0.08,
  );
  for (const side of [-1, 1])
    for (const [turn, up, thick] of [
      [0.42, 0.78, 0.2],
      [0.85, 0.42, 0.2],
    ] as const)
      p.strand(
        [
          p.onHead(side * 0.04, 1.02 - turn * 0.12, 0.98),
          p.onHead(side * turn * 0.75, up + 0.16, 1.05),
          p.onHead(side * (turn + 0.35), up + 0.05, 1.04),
          p.onHead(side * (turn + 1.0), 0.5, 1.0),
        ],
        thick,
        p.hair,
        6,
      );
  face.add(
    kit.ring(p.accent, [0, 0.76, -0.24], 0.15, 0.045).rotateX(-0.35),
    kit.ball(p.hair, [0, 0.93, -0.3], [0.27, 0.23, 0.26]),
  );
  for (const side of [-1, 1])
    face.add(kit.ball(p.accent, [side * 0.86, -0.24, 0.06], 0.05));

  p.mouth(
    [
      [-0.16, -0.29],
      [-0.06, -0.345],
      [0.06, -0.345],
      [0.16, -0.29],
    ],
    '#8c342c',
    0.03,
  );
  return p.done();
}
