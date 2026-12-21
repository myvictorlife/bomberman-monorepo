import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { Person } from './person';

/**
 * O Staff do B.O. in 3D, after his painting (`cartoon/staff.ts`): charcoal
 * work jacket with a reflective band, cargo trousers, boots, a pager that
 * keeps blinking and the fire extinguisher. Bald, white goatee, unimpressed.
 */
export function buildStaff(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#935c3c',
    hair: '#aaa59d',
    iris: '#3a2417',
    lids: 0.36,
    ears: true,
    flush: '#a0402a33',
    brow: { thick: 0.052, tilt: 0.12, y: 0.31 },
  });
  const { kit, face, torso } = p;
  const jacket = kit.cloth('#2a2f35');
  const trim = kit.cloth('#1d2126', 12);
  const metal = kit.material('#a3a9b2', { roughness: 0.25, clearcoat: 0.5 });
  const red = kit.material('#a51f1a', { roughness: 0.25, clearcoat: 0.9 });
  const rubber = kit.material('#17181b', { roughness: 0.6 });

  p.legs({ cloth: kit.cloth('#232a3b', 7), shoe: () => kit.boot('#4b2d1a') });
  p.top(jacket, trim);
  p.collar(trim, 0.085);
  p.stitch(
    metal,
    [0.62, 0.8, 1, 1.2, 1.42].map((y) => [0, y] as const),
    0.018,
    0.026,
  );
  p.reflective(0.86);
  p.print(
    [256, 256],
    1.12,
    1.28,
    0.36,
    (ctx) => {
      ctx.fillStyle = '#c42a22';
      ctx.beginPath();
      ctx.arc(128, 128, 116, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#e9e5dc';
      ctx.beginPath();
      ctx.roundRect(112, 50, 32, 96, 14);
      ctx.arc(128, 188, 20, 0, 7);
      ctx.fill();
    },
    { turn: -0.55 },
  );
  p.stitch(
    trim,
    [
      [0.35, 1.24],
      [0.55, 1.24],
      [0.75, 1.24],
    ],
    0.02,
    0.006,
  );

  // The pager.
  const pager = new THREE.Group();
  pager.position.set(...p.onTorso(0.55, 0.68, 0.05));
  pager.rotation.y = 0.55;
  const light = kit.material('#3ad06a', { emissive: '#3ad06a' });
  pager.add(
    kit.box(rubber, [0.2, 0.13, 0.07], [0, 0, 0], 0.02),
    kit.box(light, [0.12, 0.05, 0.01], [0, 0.015, 0.038], 0.004),
  );
  torso.add(pager);
  p.habit((t) => {
    light.emissiveIntensity = Math.sin(t * 5) > 0.2 ? 0.9 : 0.05;
  });

  const hip = p.arm(-1, 'hip', { cloth: jacket, cuff: p.accent });
  p.fist(hip, -1).rotation.z = -0.4;

  // The extinguisher, always at hand.
  const right = p.arm(1, 'down', {
    cloth: jacket,
    cuff: p.accent,
    still: true,
  });
  // Closed on the handle from above, the fingers going under it.
  p.fist(right, 1).rotation.x = Math.PI / 2;
  const tank = new THREE.Group();
  tank.position.set(-0.02, -0.07, 0.02);
  tank.add(
    kit.turned(red, [
      [0.001, -0.56],
      [0.13, -0.56],
      [0.15, -0.52],
      [0.15, -0.2],
      [0.12, -0.11],
      [0.05, -0.08],
    ]),
    kit.mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.1, 18),
      metal,
      [0, -0.05, 0],
    ),
    kit.limb(
      rubber,
      [
        [0, -0.1, 0.03],
        [0, -0.02, 0.16],
        [0, 0.02, 0.2],
        [0, 0.02, 0.1],
        [0, 0.02, -0.18],
      ],
      0.03,
      14,
    ),
    kit.limb(
      rubber,
      [
        [0.04, -0.05, 0.02],
        [0.17, -0.08, 0.04],
        [0.2, -0.24, 0.06],
        [0.17, -0.4, 0.08],
      ],
      0.022,
      10,
    ),
    kit.mesh(
      new THREE.CylinderGeometry(0.025, 0.045, 0.13, 16),
      rubber,
      [0.165, -0.45, 0.085],
    ),
  );
  const label = kit.mesh(
    new THREE.CylinderGeometry(0.153, 0.153, 0.17, 30, 1, true, -0.65, 1.3),
    kit.material('#ffffff', {
      roughness: 0.5,
      map: kit.paint(256, 170, (ctx) => {
        ctx.fillStyle = '#cfccc4';
        ctx.fillRect(0, 0, 256, 170);
        ctx.fillStyle = '#b3241e';
        ctx.fillRect(28, 26, 200, 40);
        ctx.fillStyle = '#77787c';
        ctx.fillRect(28, 90, 200, 14);
        ctx.fillRect(28, 122, 140, 14);
      }),
    }),
    [0, -0.34, 0],
  );
  tank.add(label);
  right.grip.add(tank);

  // What is left of the hair keeps to the sides and the back.
  p.shell(
    p.hair,
    ({ y, z }) =>
      THREE.MathUtils.smoothstep(0.16 - z, 0, 0.14) *
      THREE.MathUtils.smoothstep(y, -0.55, -0.4) *
      (1 - THREE.MathUtils.smoothstep(y, 0.12, 0.26)),
    0.06,
  );

  // The goatee, and the lines of having seen worse.
  p.moustache(0.2, -0.38, 0.06, p.hair, 0.012);
  for (const [x, long, thick] of [
    [-0.09, 0.56, 0.075],
    [0, 0.64, 0.095],
    [0.09, 0.56, 0.075],
  ] as const)
    p.strand(
      [
        p.onFace(x, -0.44, 0),
        p.onFace(x, -0.52, 0.05),
        [x * 0.6, -long - 0.06, 0.42],
      ],
      thick,
      p.hair,
      1.8,
    );
  p.mouth(
    [
      [-0.1, -0.375],
      [0, -0.37],
      [0.1, -0.38],
    ],
    '#4c211a',
    0.024,
    0.02,
  );
  const crease = kit.material('#6f4029', {
    roughness: 0.9,
    envMapIntensity: 0,
  });
  for (const side of [-1, 1])
    for (const [y, dy] of [
      [0.09, 0.035],
      [0.04, 0],
      [-0.01, -0.035],
    ] as const) {
      const line = kit.limb(
        crease,
        [
          p.onFace(side * 0.52, y, 0.0),
          p.onFace(side * 0.57, y + dy * 0.5, 0.002),
          p.onFace(side * 0.62, y + dy, 0.0),
        ],
        0.009,
        6,
      );
      line.castShadow = false;
      face.add(line);
    }
  return p.done();
}
