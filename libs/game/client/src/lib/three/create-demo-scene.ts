import { GameEvent, TICK_RATE } from '@libs/game-core';
import type { DemoScene3d } from '../mount-demo-scene';
import { DemoScene, ModeDemo } from '../preview/demo-scenes';
import { ArenaWorld } from './arena-world';
import { runOnScreen } from './run-on-screen';

/** A frame never catches up more than this: a tab coming back does not fast-forward. */
const MAX_TICKS_PER_FRAME = 4;
/** Wider than this, width over height, the camera comes closer and crops. */
const WIDE = 1.35;
/** The closest it comes, of the distance that shows the whole arena. */
const CLOSEST = 0.68;

/**
 * A scripted match in the 3D arena, drawn as `/play` and `/online` draw a real
 * one. Reached through `mountDemoScene`'s dynamic import.
 */
export async function createDemoScene(
  host: HTMLElement,
  scene: DemoScene,
): Promise<DemoScene3d> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  canvas.dataset['view'] = '3d';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const world = new ArenaWorld(canvas, { calm, models: true });
  host.append(canvas);

  const demo = new ModeDemo(scene);
  if (calm) while (demo.state.tick < (scene.stillAt ?? 0)) demo.step();

  await world.warm(demo.state);

  let carry = 0;
  const overview = () => {
    const [eye, target] = world.overview(demo.state);
    const closer = Math.min(1, (WIDE * world.height) / world.width);
    eye.lerp(target, 1 - Math.max(CLOSEST, closer));
    return [eye, target] as const;
  };
  let view = overview();
  const stop = runOnScreen(
    host,
    calm,
    () => {
      world.resize(host.clientWidth, host.clientHeight);
      view = overview();
    },
    (now, delta) => {
      const events: GameEvent[] = [];
      carry += calm ? 0 : (delta / 1000) * TICK_RATE;
      const ticks = Math.min(MAX_TICKS_PER_FRAME, Math.floor(carry));
      carry = Math.min(1, carry - ticks);
      for (let i = 0; i < ticks; i++) {
        demo.step();
        events.push(...demo.takeEvents());
      }
      const dt = Math.min(0.1, delta / 1000);
      world.look(...view, dt);
      world.sync(demo.state, events, now / 1000, dt);
      world.render(dt);
    },
  );

  return {
    destroy: () => {
      stop();
      world.dispose();
      canvas.remove();
    },
  };
}
