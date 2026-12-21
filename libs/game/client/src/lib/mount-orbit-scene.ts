import type { PowerUpKind } from '@libs/game-core';
import { canDraw3d } from './webgl';

export interface OrbitScene {
  /** Turns the ring until this one is up front, or lets it go round. */
  choose(kind: PowerUpKind | null): void;
  destroy(): void;
}

/**
 * Builds the power-ups as objects circling an open crate, inside `host`, on a
 * see-through canvas. Answers `null` where 3D cannot run, for the page to
 * keep its flat picture.
 */
export async function mountOrbitScene(
  host: HTMLElement,
  kinds: readonly PowerUpKind[],
): Promise<OrbitScene | null> {
  if (!canDraw3d()) return null;
  try {
    const { createOrbitScene } = await import('./three/create-orbit-scene');
    return createOrbitScene(host, kinds);
  } catch {
    return null;
  }
}
