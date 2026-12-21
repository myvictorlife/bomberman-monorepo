import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { Person } from './person';
import { phone } from './props';

/**
 * O CEO Nervosinho in 3D, after his painting (`cartoon/ceo.ts`): fleece vest
 * over a shirt in the team's colour, chinos, one earbud, the chart going down
 * in one hand and the fourth energy drink in the other. He trembles.
 */
export function buildCeo(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#d6a07c',
    hair: '#3a291f',
    iris: '#54402c',
    lids: -0.08,
    veins: true,
    lash: 0.03,
    bags: '#a5685a',
    ears: true,
    brow: { tilt: -0.3, y: 0.3, thick: 0.032 },
  });
  const { kit, face } = p;
  const vest = kit.cloth('#1c2740');
  const seam = kit.cloth('#121a2c', 12);
  const shirt = kit.cloth(p.dye);
  const metal = kit.material('#aeb4bf', { roughness: 0.25, clearcoat: 0.5 });
  const white = kit.material('#cfcdc6', { roughness: 0.25, clearcoat: 0.8 });

  p.legs({ cloth: kit.cloth('#9b8560', 7), shoe: () => kit.sneaker(p.team) });
  p.top(vest, seam);
  for (const y of [0.76, 0.9, 1.04, 1.18])
    p.stitch(
      seam,
      Array.from(
        { length: 25 },
        (_, i) => [(i / 24) * Math.PI * 2, y] as const,
      ),
      0.012,
      0.002,
    );
  p.stitch(
    metal,
    [0.62, 0.8, 1, 1.2, 1.4].map((y) => [0, y] as const),
    0.018,
    0.004,
  );
  p.collar(vest, 0.085);

  const left = p.arm(-1, 'hold', { cloth: shirt, sleeve: 0.62 });
  const can = p.wrap(left, -1, 0.115);
  can.add(
    kit.turned(metal, [
      [0.001, -0.19],
      [0.09, -0.19],
      [0.112, -0.15],
      [0.112, 0.17],
      [0.092, 0.21],
      [0.085, 0.2],
      [0.001, 0.2],
    ]),
    kit
      .mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.26, 40, 1, true),
        kit.material('#ffffff', {
          roughness: 0.25,
          clearcoat: 0.8,
          map: kit.paint(512, 180, (ctx) => {
            ctx.fillStyle = '#14161c';
            ctx.fillRect(0, 0, 512, 180);
            ctx.fillStyle = '#4fc3ea';
            // The cylinder starts at +z: the bolt goes over both ends.
            for (const x of [0, 512, 256]) {
              ctx.beginPath();
              for (const [dx, y] of [
                [14, 14],
                [-34, 98],
                [-4, 98],
                [-18, 166],
                [34, 76],
                [4, 76],
                [14, 14],
              ] as const)
                ctx.lineTo(x + dx, y);
              ctx.fill();
            }
          }),
        }),
        [0, 0.01, 0],
      )
      .rotateY(1),
  );

  const right = p.arm(1, 'hold', { cloth: shirt, sleeve: 0.62 });
  phone(p, p.pinch(right, 1, 0.115), (ctx) => {
    ctx.fillStyle = '#c4c2bc';
    ctx.fillRect(0, 0, 256, 435);
    ctx.strokeStyle = '#c9c6bf';
    ctx.lineWidth = 4;
    for (let y = 90; y < 400; y += 70) ctx.strokeRect(20, y, 216, 0);
    ctx.strokeStyle = '#d6322c';
    ctx.lineWidth = 22;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of [
      [34, 80],
      [90, 150],
      [120, 120],
      [170, 270],
      [190, 240],
      [220, 350],
    ] as const)
      ctx.lineTo(x, y);
    ctx.stroke();
  });
  // The watch that tells him to breathe.
  const watch = kit.ring(
    kit.material('#16181d'),
    [0, -0.1, -0.09],
    0.115,
    0.03,
  );
  watch.rotation.x = 0.6;
  right.grip.add(watch);

  // Combed back in a hurry, grey at the temples.
  const grey = kit.material('#77716a', { roughness: 0.6 });
  const lit = kit.material('#51392a', { roughness: 0.5 });
  p.scalp(({ x, z }) => -0.25 + Math.max(0, z) * (1.1 + x * x * 0.1), 0.07);
  for (const [turn, thick, kind] of [
    [-1.2, 0.15, 2],
    [-0.85, 0.17, 0],
    [-0.5, 0.17, 1],
    [-0.16, 0.17, 0],
    [0.18, 0.16, 1],
    [0.5, 0.17, 0],
    [0.85, 0.17, 1],
    [1.2, 0.15, 2],
  ] as const) {
    const start = 0.84 - Math.abs(turn) * 0.28;
    p.strand(
      [
        p.onHead(turn, start - 0.1, 0.86),
        p.onHead(turn * 0.97, start + 0.22, 1.15),
        p.onHead(turn * 0.8, 1.25, 1.14),
        // Down the back of the head, and into it.
        p.onHead(Math.PI - turn * 0.8, 0.95, 1.1),
        p.onHead(Math.PI - turn * 0.8, 0.35, 1.02),
        p.onHead(Math.PI - turn * 0.8, 0, 0.86),
      ],
      thick,
      [p.hair, lit, grey][kind],
      4,
    );
  }
  for (const [x, lean] of [
    [-0.2, -0.16],
    [0.04, 0.12],
    [0.26, 0.2],
  ] as const)
    p.strand(
      [
        [x, 0.66, 0.2],
        [x + lean * 0.2, 0.9, 0.24],
        [x + lean, 0.97, 0.36],
        [x + lean * 1.5, 0.88, 0.44],
      ],
      0.036,
      p.hair,
      2,
    );

  // One earbud, one drop of sweat.
  face.add(
    kit.ball(white, [-0.87, -0.1, 0.1], 0.06),
    kit.limb(
      white,
      [
        [-0.88, -0.1, 0.13],
        [-0.875, -0.18, 0.16],
        [-0.86, -0.27, 0.17],
      ],
      0.028,
      10,
    ),
  );
  const drop = kit.ball(
    kit.material('#8fc4e6', { roughness: 0.05, clearcoat: 1 }),
    [0, 0, 0],
    [0.04, 0.06, 0.03],
  );
  face.add(drop);

  p.grin(0.24, -0.29, 0.16, true);

  const { body } = p;
  drop.userData['moves'] = true;
  p.habit((t) => {
    body.position.x = Math.sin(t * 41) * 0.005;
    body.position.z = Math.sin(t * 37) * 0.004;
    const slide = (t * 0.22) % 1;
    drop.position.set(
      ...p.onFace(0.54 + slide * 0.06, 0.24 - slide * 0.42, 0.01),
    );
    drop.scale
      .setScalar(1)
      .multiply(
        new THREE.Vector3(0.04, 0.06, 0.03).multiplyScalar(
          Math.min(1, slide * 6, (1 - slide) * 6) + 0.001,
        ),
      );
  });
  return p.done();
}
