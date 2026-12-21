import * as THREE from 'three';
import type { Figure3d, Point, Workshop } from './kit';
import { Person, stubble } from './person';
import { headphones, mug, roundGlasses } from './props';

/**
 * The Dev Cansado in 3D, after his painting (`cartoon/byte.ts`): graphite
 * hoodie with a `</>` print, headphones, round glasses, stubble, one hand in
 * the pocket and the other on a steaming mug. He nods off now and then.
 */
export function buildDev(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#d9a27a',
    hair: '#5a2a15',
    iris: '#7a4a26',
    lids: 0.36,
    lash: 0.03,
    bags: '#a8705c',
    paint: stubble,
  });
  const { kit, body, face } = p;
  const hoodie = kit.cloth('#343b49');
  const trim = kit.cloth('#2c313c', 14);
  const plastic = kit.material('#232730', { roughness: 0.32, clearcoat: 0.7 });

  p.legs({ cloth: kit.cloth('#35496f', 7), shoe: () => kit.sneaker(p.team) });
  p.top(hoodie, trim);

  // The pouch, a panel of its own standing off the front, piped around.
  p.panel(hoodie, 0.67, 0.95, { out: 0.035, arc: 1.55 });
  p.stitch(
    trim,
    Array.from({ length: 11 }, (_, i) => [-0.775 + i * 0.155, 0.95] as const),
    0.02,
    0.032,
  );
  for (const side of [-0.775, 0.775])
    p.stitch(
      trim,
      [0.95, 0.86, 0.77, 0.67].map((y) => [side, y] as const),
      0.02,
      0.032,
    );
  p.print([512, 256], 0.99, 1.25, 1.02, (ctx) => {
    ctx.font = '900 190px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7fa9f5';
    ctx.fillText('</>', 256, 134);
  });

  // The hood, down on his back, and its strings.
  const hood = kit.ring(hoodie, [0, 1.44, -0.05], 0.33, 0.14);
  hood.rotation.x = -0.16;
  body.add(hood, kit.ball(hoodie, [0, 1.36, -0.42], [0.42, 0.24, 0.24]));
  for (const side of [-1, 1])
    body.add(
      kit.limb(
        p.accent,
        [
          [side * 0.13, 1.4, 0.4],
          [side * 0.15, 1.33, 0.46],
          [side * 0.17, 1.22, 0.455],
        ],
        0.021,
        10,
      ),
      kit.ball(plastic, [side * 0.172, 1.2, 0.455], [0.028, 0.045, 0.028]),
    );

  p.arm(-1, 'pocket', { cloth: hoodie });
  const hand = p.arm(1, 'hold', { cloth: hoodie, cuff: trim });
  mug(p, p.wrap(hand, 1, 0.155));

  // Bed hair: locks laid over the scalp, swept to one side, never combed.
  p.scalp(({ x, z }) => {
    const front = Math.max(0, z);
    return -0.3 + front + Math.sin(x * 11) * 0.035 * front;
  });
  for (const [turn, tip, sweep, thick] of [
    [-1.35, 0.34, -0.2, 0.17],
    [-1.0, 0.5, -0.24, 0.18],
    [-0.62, 0.56, -0.26, 0.18],
    [-0.24, 0.6, -0.3, 0.17],
    [0.12, 0.54, -0.34, 0.18],
    [0.45, 0.62, 0.24, 0.17],
    [0.82, 0.52, 0.26, 0.18],
    [1.25, 0.34, 0.2, 0.17],
  ] as const)
    p.lock(turn, tip, sweep, thick);
  // The one tuft no pillow ever fixed.
  for (const [x, lean] of [
    [-0.06, -0.16],
    [0.07, 0.14],
  ] as const) {
    const tuft: Point[] = [
      [x, 0.68, 0.12],
      [x + lean * 0.3, 0.86, 0.14],
      [x + lean, 0.97, 0.2],
    ];
    p.strand(tuft, 0.1, p.hair, 1.6);
  }

  roundGlasses(p, plastic);
  headphones(p, face, plastic);
  // The smile of someone on the fourth coffee: more on one side.
  p.mouth([
    [-0.12, -0.335],
    [-0.02, -0.365],
    [0.08, -0.35],
    [0.155, -0.3],
  ]);

  // Every so often the eyes give in, the head drops, and he wakes with a start.
  p.habit((t, { cheer }) => {
    const cycle = t % 13;
    p.drowsy = cheer
      ? 0
      : THREE.MathUtils.smoothstep(cycle, 9.2, 11.6) *
        (1 - THREE.MathUtils.smoothstep(cycle, 11.7, 11.9));
  });
  return p.done();
}
