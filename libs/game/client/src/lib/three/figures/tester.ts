import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { above, crown, Person, stubble } from './person';
import { lensGlass, squareGlasses } from './props';

/**
 * O Tester do Contra in 3D, after his painting (`cartoon/tester.ts`): beanie,
 * square glasses, open flannel over a tee with a crossed-out bug, a magnifying
 * glass, and the stamp that says no. One brow up: he has found something.
 */
export function buildTester(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#ad7450',
    hair: '#1c1613',
    lids: 0.25,
    paint: stubble,
    flush: '#c0503833',
    brow: { uneven: 0.03, tilt: 0.04, y: 0.29, thick: 0.034 },
  });
  const { kit, face } = p;
  const wool = kit.cloth('#2a5cb0', 5);
  const cuff = kit.cloth('#1f4688', 5);
  const plaid = kit.cloth('#ffffff', 9);
  plaid.map = kit.paint(256, 256, (ctx) => {
    ctx.fillStyle = '#8f4a1f';
    ctx.fillRect(0, 0, 256, 256);
    for (const [color, at, wide] of [
      ['#5b2a1066', 20, 62],
      ['#5b2a1066', 148, 62],
      ['#d9a05a66', 108, 10],
      ['#d9a05a66', 236, 10],
    ] as const) {
      ctx.fillStyle = color;
      ctx.fillRect(at, 0, wide, 256);
      ctx.fillRect(0, at, 256, wide);
    }
  });
  plaid.map.wrapS = plaid.map.wrapT = THREE.RepeatWrapping;
  plaid.map.repeat.set(5, 2);
  const edge = kit.cloth('#6b3514', 12);
  const wood = kit.material('#7a4a26', { roughness: 0.5, clearcoat: 0.3 });

  p.legs({
    cloth: kit.cloth('#454a55', 7),
    shoe: () => kit.sneaker(p.team, '#26272d'),
  });
  p.top(kit.cloth('#c2beb4'));
  p.print([512, 400], 0.76, 1.24, 1.2, (ctx) => {
    ctx.translate(256, 200);
    ctx.strokeStyle = ctx.fillStyle = '#1d1b1b';
    ctx.lineCap = 'round';
    ctx.lineWidth = 15;
    for (const side of [-1, 1])
      for (const y of [-44, 4, 52]) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(side * 74, y + (y - 4) * 0.35);
        ctx.stroke();
      }
    ctx.beginPath();
    ctx.ellipse(0, 12, 48, 70, 0, 0, 7);
    ctx.arc(0, -66, 30, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#2f6bd0';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, 7);
    ctx.moveTo(-104, -104);
    ctx.lineTo(104, 104);
    ctx.stroke();
  });
  p.jacket(plaid, edge, { gap: 1.35, flare: 0.05 });
  p.collar(edge, 0.05);

  // The magnifying glass, up at eye level.
  const right = p.arm(1, 'hold', { cloth: plaid, cuff: edge });
  p.fist(right, 1);
  const brass = kit.material('#a8812f', { roughness: 0.25, clearcoat: 0.7 });
  const loupe = new THREE.Group();
  loupe.position.set(0, 0.02, 0.05);
  loupe.rotation.set(-0.15, -0.1, -0.2);
  const lens = kit.ball(lensGlass(p), [0, 0.44, 0], [0.2, 0.2, 0.04]);
  lens.castShadow = false;
  loupe.add(
    kit.limb(
      wood,
      [
        [0, -0.16, 0],
        [0, 0, 0],
        [0, 0.16, 0],
      ],
      0.042,
      14,
    ),
    kit.ball(wood, [0, -0.16, 0], 0.05),
    kit.mesh(
      new THREE.CylinderGeometry(0.03, 0.045, 0.1, 16),
      brass,
      [0, 0.2, 0],
    ),
    kit.mesh(new THREE.TorusGeometry(0.21, 0.034, 16, 48), brass, [0, 0.44, 0]),
    lens,
  );
  right.grip.add(loupe);

  // The stamp. It has never said yes.
  const left = p.arm(-1, 'down', { cloth: plaid, cuff: edge });
  p.fist(left, -1);
  const red = kit.material('#a8241f', { roughness: 0.5 });
  const stamp = new THREE.Group();
  stamp.position.set(0, -0.07, 0.05);
  stamp.add(
    kit.ball(wood, [0, 0.14, 0], 0.062),
    kit.mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.3, 16),
      wood,
      [0, 0, 0],
    ),
    kit.box(wood, [0.32, 0.07, 0.17], [0, -0.17, 0], 0.025),
    kit.box(red, [0.3, 0.035, 0.15], [0, -0.215, 0], 0.012),
  );
  left.grip.add(stamp);

  // The beanie: ribbed wool over a turned-up cuff.
  p.scalp(({ z }) => -0.35 + Math.max(0, z) * 1.0, 0.05);
  const ribs = (x: number, z: number) =>
    Math.cos(Math.atan2(x, z) * 34) * 0.012;
  p.shell(
    wool,
    ({ y }) => above(y, 0.55),
    (at) => crown(0.17, 0.42)(at) + ribs(at.x, at.z) * (1 - at.y ** 2),
  );
  p.shell(
    cuff,
    ({ y }) => above(y, 0.5) * (1 - above(y, 0.76, 0.04)),
    ({ x, z }) => 0.24 + ribs(x, z),
  );
  const [lx, ly, lz] = p.onHead(0, 0.66, 1.3);
  const label = kit.box(
    kit.material('#c9c5bb', { roughness: 0.7 }),
    [0.2, 0.11, 0.02],
    [lx, ly, lz],
  );
  label.rotation.x = -0.68;
  face.add(label);

  squareGlasses(p, kit.material('#171515', { roughness: 0.3, clearcoat: 0.7 }));
  // Pulled to one side: the ticket is coming back.
  p.mouth(
    [
      [-0.13, -0.33],
      [0, -0.335],
      [0.1, -0.31],
      [0.17, -0.25],
    ],
    '#5b2a20',
  );
  return p.done();
}
