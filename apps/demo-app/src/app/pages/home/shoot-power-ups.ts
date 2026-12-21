import { openItemStudio, mountWhenNear } from '@libs/game-client';
import { PowerUpKind } from '@libs/game-core';

/**
 * Swaps the power-up cards' flat icons for stills of the 3D models, once
 * `host` is near. The studio closes after the last one, so the home does not
 * hold one more graphics context. Answers how to call it off.
 */
export function shootPowerUps(
  host: HTMLElement,
  icons: readonly { canvas: HTMLCanvasElement; kind: PowerUpKind }[],
): () => void {
  let gone = false;
  const stop = mountWhenNear(
    host,
    async () => {
      const studio = await openItemStudio();
      return studio && { studio, destroy: () => studio.dispose() };
    },
    async (opened) => {
      if (!opened) return;
      for (const { canvas, kind } of icons) {
        await opened.studio.prepare(kind);
        if (gone) return;
        canvas.dataset['view'] = '3d';
        opened.studio.shoot(canvas, canvas.clientWidth, { kind });
      }
      opened.destroy();
    },
  );
  return () => {
    gone = true;
    stop();
  };
}
