import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { above, crown, Person } from './person';

/**
 * Tião in 3D, after his painting (`cartoon/tiao.ts`): white hard hat with a
 * stripe and a bolt, a moustache with seniority, navy work shirt with a
 * reflective band, tool belt, boots, and the red pliers.
 */
export function buildTiao(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#c08a64',
    hair: '#574636',
    lids: 0.14,
    ears: true,
    brow: { y: 0.27, thick: 0.04, tilt: 0.04 },
  });
  const { kit, face, torso } = p;
  const shirt = kit.cloth('#20325a');
  const trim = kit.cloth('#16233f', 12);
  const leather = kit.material('#6b4320', { roughness: 0.6 });
  const yellow = kit.material('#b8891f', { roughness: 0.65 });
  const steel = kit.material('#a5abb4', { roughness: 0.22, clearcoat: 0.6 });
  const red = kit.material('#a8241f', { roughness: 0.35, clearcoat: 0.6 });

  p.legs({ cloth: kit.cloth('#1c2946', 7), shoe: () => kit.boot('#4b2d1a') });
  p.top(shirt, trim);
  p.collar(trim, 0.075);
  p.stitch(
    trim,
    [0.8, 1, 1.2, 1.42].map((y) => [0, y] as const),
    0.02,
    0.006,
  );
  p.reflective(0.98);

  // The belt, its buckle, and the pouch where the good screwdriver lives.
  p.panel(leather, 0.66, 0.78, { out: 0.03 });
  const [bx, by, bz] = p.onTorso(0, 0.72, 0.05);
  torso.add(
    kit
      .mesh(new THREE.TorusGeometry(0.075, 0.02, 4, 4), steel, [bx, by, bz])
      .rotateZ(Math.PI / 4),
  );
  const pouch = new THREE.Group();
  pouch.position.set(...p.onTorso(-0.62, 0.62, 0.11));
  pouch.rotation.y = -0.62;
  pouch.add(
    kit.box(yellow, [0.28, 0.24, 0.15], [0, 0, 0], 0.05),
    kit.box(leather, [0.3, 0.05, 0.17], [0, 0.1, 0], 0.02),
    kit.mesh(
      new THREE.CylinderGeometry(0.035, 0.03, 0.16, 14),
      red,
      [0.06, 0.2, 0],
    ),
    kit.mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.14, 14),
      steel,
      [-0.06, 0.18, 0],
    ),
  );
  torso.add(pouch);

  p.relax(p.arm(-1, 'down', { cloth: shirt, cuff: trim }), -1);

  const right = p.arm(1, 'hold', { cloth: shirt, cuff: trim });
  const pliers = new THREE.Group();
  // Nearly shut, so both handles fit in one fist.
  pliers.position.y = 0.07;
  for (const side of [-1, 1])
    pliers.add(
      kit.limb(
        red,
        [
          [side * 0.045, -0.3, 0],
          [side * 0.033, -0.14, 0],
          [side * 0.031, 0.04, 0],
          [side * 0.04, 0.13, 0],
          [side * -0.01, 0.22, 0],
        ],
        0.03,
        12,
      ),
      kit.ball(red, [side * 0.045, -0.3, 0], 0.03),
      kit.limb(
        steel,
        [
          [side * -0.01, 0.2, 0],
          [side * 0.055, 0.29, 0],
          [side * 0.05, 0.38, 0],
          [side * 0.022, 0.46, 0],
        ],
        (t) => 0.038 - t * 0.016,
        10,
      ),
    );
  const pin = kit.mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.075, 20).rotateX(Math.PI / 2),
    steel,
    [0, 0.22, 0],
  );
  pliers.add(pin);
  p.grasp(right, 1, 'along', [-0.12, -0.3, -0.25]).add(pliers);

  // The hard hat: dome, ridge and a brim all round, longer in front.
  p.scalp(({ z }) => -0.3 + Math.max(0, z) * 0.95, 0.05);
  const shell = kit.material('#c3c1b9', { roughness: 0.28, clearcoat: 0.7 });
  const dome = crown(0.18, 0.22);
  p.shell(shell, ({ y }) => above(y, 0.5), dome);
  const brim = kit.mesh(
    new THREE.SphereGeometry(1, 56, 20),
    shell,
    [0, 0.37, 0.07],
  );
  brim.scale.set(0.97, 0.05, 0.95);
  brim.rotation.x = 0;
  face.add(brim);
  p.arch(p.accent, 0, dome, 0.065, 0.56);
  for (const x of [-0.2, 0.2]) p.arch(shell, x, dome, 0.03, 0.56);
  const [ex, ey, ez] = p.onHead(-0.6, 0.85, 1.28);
  const bolt = kit.card(0.2, 0.2, [ex, ey, ez], (ctx) => {
    ctx.fillStyle = '#d29a1c';
    ctx.beginPath();
    for (const [x, y] of [
      [150, 10],
      [60, 140],
      [118, 140],
      [92, 246],
      [196, 104],
      [136, 104],
    ] as const)
      ctx.lineTo(x, y);
    ctx.fill();
  });
  bolt.lookAt(ex * 2, ey * 2, ez * 2);
  face.add(bolt);

  p.moustache(0.3, -0.36, 0.095);
  p.mouth(
    [
      [-0.13, -0.4],
      [0, -0.44],
      [0.13, -0.4],
    ],
    '#7a3626',
    0.022,
    0.004,
  );
  return p.done();
}
