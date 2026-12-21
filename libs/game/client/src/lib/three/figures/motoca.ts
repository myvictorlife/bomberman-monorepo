import * as THREE from 'three';
import type { Figure3d, Workshop } from './kit';
import { above, crown, Person } from './person';
import { phone } from './props';

/**
 * Zé Motoca in 3D, after his painting (`cartoon/motoca.ts`): open-face helmet
 * with the visor up, black jacket with reflective bands, the thermal bag on
 * his back, socks with sandals, the map in one hand and a thumbs up.
 */
export function buildMotoca(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#b0744a',
    hair: '#1d1512',
    lids: 0.12,
    brow: { y: 0.27, tilt: 0.02, thick: 0.034 },
  });
  const { kit, body, face } = p;
  const jacket = kit.cloth('#1c1f26');
  const trim = kit.cloth('#12141a', 12);
  const red = kit.material('#b01c1a', { roughness: 0.18, clearcoat: 1 });
  const black = kit.material('#121317', { roughness: 0.35, clearcoat: 0.6 });

  p.legs({
    cloth: kit.cloth('#26314a', 7),
    shoe: () => kit.sandal('#1d1d1f', true),
  });
  p.top(jacket, trim);
  p.collar(trim, 0.085);
  p.stitch(
    kit.material('#a3a9b2', { roughness: 0.25 }),
    [0.62, 0.8, 1, 1.2, 1.42].map((y) => [0, y] as const),
    0.018,
    0.026,
  );
  p.reflective(0.9);

  // The bag: straps in front, the box behind.
  const box = kit.cloth('#23272f', 6);
  body.add(
    kit.box(box, [1.0, 0.95, 0.6], [0, 1.0, -0.74], 0.06),
    kit.box(p.accent, [1.02, 0.09, 0.62], [0, 1.28, -0.74], 0.03),
  );
  for (const side of [-1, 1])
    p.stitch(
      trim,
      [
        [side * 0.9, 1.42],
        [side * 0.72, 1.25],
        [side * 0.78, 1.05],
        [side * 1.1, 0.82],
        [side * 1.5, 0.74],
      ],
      0.045,
      0.02,
    );

  p.grasp(
    p.arm(-1, 'hold', { cloth: jacket, cuff: trim }),
    -1,
    'up',
    [-0.05, -0.4, 0.08],
  );
  const right = p.arm(1, 'hold', { cloth: jacket, cuff: trim });
  phone(p, p.pinch(right, 1, 0.115), (ctx) => {
    ctx.fillStyle = '#6fae9f';
    ctx.fillRect(0, 0, 256, 435);
    ctx.strokeStyle = '#eef2ee';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(60, 435);
    ctx.lineTo(90, 280);
    ctx.lineTo(190, 210);
    ctx.lineTo(256, 60);
    ctx.moveTo(0, 130);
    ctx.lineTo(190, 210);
    ctx.stroke();
    ctx.fillStyle = '#c42a22';
    ctx.beginPath();
    ctx.arc(150, 150, 42, Math.PI, 0);
    ctx.lineTo(150, 238);
    ctx.fill();
    ctx.fillStyle = '#f1efe9';
    ctx.beginPath();
    ctx.arc(150, 150, 16, 0, 7);
    ctx.fill();
  });

  // The helmet: over everything but the face, padded round the opening.
  p.scalp(({ z }) => -0.1 + Math.max(0, z) * 0.75, 0.05);
  const dome = crown(0.18, 0.16);
  // The opening, an oval in degrees round the face.
  const wide = 1.12;
  const tall = 0.92;
  const middle = -0.36;
  p.shell(
    red,
    ({ x, y, z }) => {
      const turn = Math.atan2(x, z) / wide;
      const up = (Math.asin(THREE.MathUtils.clamp(y, -1, 1)) - middle) / tall;
      return THREE.MathUtils.smoothstep(Math.hypot(turn, up), 0.94, 1.08);
    },
    dome,
  );
  face.add(
    kit.limb(
      black,
      Array.from({ length: 41 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 40) * Math.PI * 2;
        return p.onHead(
          Math.cos(a) * wide * 1.04,
          middle + Math.sin(a) * tall * 1.04,
          1.13,
        );
      }),
      0.062,
      14,
    ),
  );
  p.arch(p.accent, 0, dome, 0.07, 0.62);
  // The visor, up.
  const visor = kit.material('#6f6a8c', {
    roughness: 0.2,
    clearcoat: 0.6,
    envMapIntensity: 0.4,
  });
  const rim = (up: number) =>
    kit.limb(
      black,
      Array.from({ length: 17 }, (_, i) =>
        p.onHead(-1.25 + (i / 16) * 2.5, up, 1.28),
      ),
      0.034,
      12,
    );
  p.shell(
    visor,
    ({ y, z }) => above(y, 0.58) * (1 - above(y, 0.8)) * above(z, 0.2, 0.05),
    0.27,
  );
  face.add(rim(0.6), rim(0.95));
  for (const side of [-1, 1])
    face.add(kit.ball(black, [side * 0.93, 0.3, 0.12], [0.06, 0.12, 0.12]));

  p.moustache(0.24, -0.26, 0.062);
  p.mouth([
    [-0.15, -0.33],
    [-0.05, -0.385],
    [0.05, -0.385],
    [0.15, -0.33],
  ]);
  return p.done();
}
