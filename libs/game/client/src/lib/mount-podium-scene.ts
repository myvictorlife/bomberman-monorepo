import type { CharacterId } from '@libs/game-core';
import { canDraw3d } from './webgl';

/** Who stands on a step. */
export interface PodiumGuest {
  /** 1, 2 or 3. */
  place: number;
  characterId: CharacterId;
  /** Which of the team colours they wear. */
  slot: number;
}

/** Where the page keeps a step, in CSS pixels from the host's top left corner. */
export interface PodiumStepBox {
  place: number;
  /** The step's front. */
  left: number;
  top: number;
  width: number;
  /** How tall the figure over it may be, crown and all. */
  figure: number;
}

export interface PodiumScene {
  destroy(): void;
}

/**
 * Builds the podium in 3D inside `host`, on a see-through canvas: the steps
 * exactly where `boxes` says the page keeps them, so its numbers stay on their
 * fronts, and the guests standing on top. `boxes` is asked again whenever the
 * host changes size. Answers `null` where 3D cannot run, for the page to keep
 * its paintings.
 */
export async function mountPodiumScene(
  host: HTMLElement,
  guests: readonly PodiumGuest[],
  boxes: () => readonly PodiumStepBox[],
): Promise<PodiumScene | null> {
  if (!canDraw3d()) return null;
  try {
    const { createPodiumScene } = await import('./three/create-podium-scene');
    return createPodiumScene(host, guests, boxes);
  } catch {
    return null;
  }
}
