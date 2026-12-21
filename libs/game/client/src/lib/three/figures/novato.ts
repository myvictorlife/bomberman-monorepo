import type { Figure3d, Workshop } from './kit';
import { above, crown, Person } from './person';

/**
 * Novato in 3D, after his painting (`cartoon/novato.ts`): no job, no props.
 * A tee and a cap in the team's colour, shorts, socks, sneakers, a wide grin.
 */
export function buildNovato(shop: Workshop): Figure3d {
  const p = new Person(shop, {
    skin: '#d39a6e',
    hair: '#3b2416',
    lids: 0.05,
    ears: true,
    brow: { y: 0.27, tilt: -0.04, thick: 0.034 },
  });
  const { kit, face } = p;
  const tee = kit.cloth('#2a5cb0');
  const dark = kit.cloth('#1f4688', 12);
  const shorts = kit.cloth('#2f3644', 7);

  p.legs({
    cloth: shorts,
    shorts: true,
    sock: kit.cloth('#c4c1b8', 6),
    shoe: () => kit.sneaker(p.team),
  });
  p.top(tee, dark);
  p.collar(dark, 0.045);
  for (const side of [-1, 1] as const)
    p.relax(
      p.arm(side, 'down', { cloth: tee, cuff: dark, sleeve: 0.42 }),
      side,
    );

  // The cap: a dome, its seams, a button and a brim that keeps the sun off.
  p.scalp(({ z }) => -0.22 + Math.max(0, z) * 0.95, 0.05);
  const line = 0.5;
  const dome = crown(0.14, 0.24);
  p.shell(tee, ({ y }) => above(y, line), dome);
  for (const turn of [-1.05, 0, 1.05, 2.1, Math.PI, -2.1])
    face.add(
      kit.limb(
        dark,
        [0.56, 0.8, 1.1, 1.5].map((up) =>
          p.onHead(
            turn,
            up,
            1.002 + 0.14 + Math.max(0, Math.sin(up) - 0.45) * 0.24,
          ),
        ),
        0.012,
        8,
      ),
    );
  face.add(
    kit.ball(p.accent, [0, 0.9, 0], [0.07, 0.04, 0.07]),
    kit.limb(
      dark,
      Array.from({ length: 25 }, (_, i) =>
        p.onHead((i / 24) * Math.PI * 2, 0.53, 1.14),
      ),
      0.028,
      10,
    ),
  );
  const brim = kit.ball(tee, [0, 0.39, 0.56], [0.62, 0.045, 0.48]);
  brim.rotation.x = -0.04;
  face.add(brim);

  p.grin(0.25, -0.28, 0.2);
  return p.done();
}
