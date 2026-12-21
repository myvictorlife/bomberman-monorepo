import * as THREE from 'three';
import { Figure3d, Point, Workshop } from './kit';
import { Person } from './person';

/**
 * O Cara da Infra in 3D, after his painting (`cartoon/infra.ts`): man-bun,
 * full beard, half-closed eyes, a rack printed on the tee, a coil of cable
 * over the shoulder, keys, socks with sandals, and his chimarrão.
 */
export function buildInfra(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#d29f78',
    hair: '#6e3f1a',
    iris: '#4d6a35',
    lids: 0.38,
    lash: 0.055,
    brow: { thick: 0.05, tilt: 0.06, y: 0.28 },
  });
  const { kit, face, body, torso } = p;
  const tee = kit.cloth('#2a5cb0');
  const dark = kit.cloth('#1f4688', 12);

  p.legs({
    cloth: kit.cloth('#565b3c', 7),
    shorts: true,
    sock: kit.cloth('#c4c1b8', 6),
    shoe: () => kit.sandal('#3a271b'),
  });
  p.top(tee, dark);
  p.collar(dark, 0.045);
  p.print([512, 400], 0.76, 1.16, 1.05, (ctx) => {
    for (let i = 0; i < 3; i++) {
      const y = 24 + i * 122;
      ctx.fillStyle = '#a9c6f2';
      ctx.beginPath();
      ctx.roundRect(40, y, 432, 100, 20);
      ctx.fill();
      ctx.fillStyle = '#2a5cb0';
      for (let x = 74; x < 250; x += 34) ctx.fillRect(x, y + 32, 16, 36);
      [340, 400].forEach((x, n) => {
        ctx.fillStyle = i === 0 && n ? '#e23d36' : '#39b562';
        ctx.beginPath();
        ctx.arc(x, y + 50, 17, 0, 7);
        ctx.fill();
      });
    }
  });

  // Yellow cable, coiled over one shoulder and under the other arm.
  const cable = kit.material('#c99a1e', { roughness: 0.45, clearcoat: 0.3 });
  for (let i = 0; i < 4; i++) {
    const coil = kit.mesh(
      new THREE.TorusGeometry(0.47 + i * 0.014, 0.034, 12, 64),
      cable,
      [0.33 + i * 0.05, 1.02 - i * 0.012, 0],
    );
    coil.rotation.set(0, Math.PI / 2 + 0.12, 0);
    coil.scale.set(0.92, 1, 1);
    body.add(coil);
  }
  const end: Point = [0.4, 0.62, 0.52];
  body.add(
    kit.limb(cable, [[0.42, 0.98, 0.45], [0.36, 0.78, 0.53], end], 0.03, 10),
    kit.box(
      kit.material('#b9c0c6', { roughness: 0.3 }),
      [0.08, 0.12, 0.06],
      [0.405, 0.55, 0.52],
      0.015,
    ),
  );

  // The keys to rooms nobody else can open.
  const brass = kit.material('#a88c48', { roughness: 0.3, clearcoat: 0.5 });
  const ring = new THREE.Group();
  ring.position.set(...p.onTorso(-0.62, 0.56, 0.07));
  ring.add(kit.mesh(new THREE.TorusGeometry(0.06, 0.013, 10, 28), brass));
  for (const [lean, long] of [
    [-0.4, 0.17],
    [0, 0.2],
    [0.4, 0.16],
  ] as const) {
    const key = new THREE.Group();
    key.position.y = -0.055;
    key.rotation.z = lean;
    key.add(
      kit.mesh(
        new THREE.TorusGeometry(0.028, 0.013, 8, 20),
        brass,
        [0, -0.03, 0],
      ),
      kit.box(brass, [0.022, long, 0.014], [0, -0.05 - long / 2, 0], 0.005),
      kit.box(brass, [0.045, 0.02, 0.014], [0.018, -0.03 - long, 0], 0.005),
    );
    ring.add(key);
  }
  torso.add(ring);

  // The cuia, and the bomba leaning out of it.
  const left = p.arm(-1, 'hold', { cloth: tee, cuff: dark, sleeve: 0.4 });
  const cuia = p.wrap(left, -1, 0.15);
  const silver = kit.material('#a9afb6', { roughness: 0.2, clearcoat: 0.7 });
  cuia.add(
    kit.turned(kit.material('#5a6326', { roughness: 0.35, clearcoat: 0.6 }), [
      [0.001, -0.2],
      [0.09, -0.19],
      [0.15, -0.09],
      [0.155, 0.02],
      [0.125, 0.12],
      [0.15, 0.21],
    ]),
    kit.ring(silver, [0, 0.21, 0], 0.148, 0.02),
    kit.ball(
      kit.material('#6f8f35', { roughness: 0.95 }),
      [0, 0.19, 0],
      [0.14, 0.05, 0.14],
    ),
    kit.limb(
      silver,
      [
        [0.02, 0.18, 0],
        [0.07, 0.34, 0.01],
        [0.1, 0.44, -0.02],
        [0.1, 0.48, -0.08],
      ],
      0.017,
      10,
    ),
  );
  p.steam(cuia, 0.24);
  p.relax(p.arm(1, 'down', { cloth: tee, cuff: dark, sleeve: 0.4 }), 1);

  // Hair pulled up into the bun.
  const lit = kit.material('#8a5526', { roughness: 0.5, envMapIntensity: 0.3 });
  p.scalp(({ z }) => -0.35 + Math.max(0, z) * 1.08, 0.08);
  for (const [turn, start, kind] of [
    [-1.35, 0.1, 0],
    [-0.95, 0.42, 1],
    [-0.55, 0.62, 0],
    [-0.18, 0.7, 1],
    [0.18, 0.7, 0],
    [0.55, 0.62, 1],
    [0.95, 0.42, 0],
    [1.35, 0.1, 1],
  ] as const)
    p.strand(
      [
        p.onHead(turn, start, 1),
        p.onHead(turn, start + 0.25, 1.11),
        p.onHead(turn, 1.15, 1.12),
        [0, 0.8, -0.08],
      ],
      0.17,
      kind ? lit : p.hair,
      6,
    );
  face.add(
    kit.ring(p.accent, [0, 0.83, -0.08], 0.13, 0.045),
    kit.ball(p.hair, [0, 1.0, -0.08], [0.23, 0.2, 0.22]),
  );
  for (const turn of [0.6, -0.6])
    face.add(
      kit.limb(
        lit,
        [
          [turn * 0.28, 0.86, 0.06],
          [turn * 0.3, 1.04, 0.13],
          [turn * -0.05, 1.18, 0.02],
        ],
        0.05,
        12,
      ),
    );

  // The beard: ear to ear, longer at the chin.
  const line = (x: number, z: number) =>
    -0.38 + Math.abs(x) * 0.36 - Math.max(0, z - 0.8) * 0.4;
  p.shell(
    p.hair,
    ({ x, y, z }) =>
      THREE.MathUtils.smoothstep(line(x, z) - y, -0.06, 0.1) *
      THREE.MathUtils.smoothstep(z, -0.25, 0.05),
    ({ x, y, z }) =>
      0.12 +
      Math.max(0, z) * Math.max(0, -y - 0.35) * 0.35 +
      Math.sin(x * 17) * 0.012,
  );
  p.moustache(0.24, -0.33, 0.055, lit, 0.05);
  p.mouth(
    [
      [-0.09, -0.375],
      [0, -0.395],
      [0.09, -0.375],
    ],
    '#7c3a2c',
    0.03,
    0.125,
  );
  return p.done();
}
