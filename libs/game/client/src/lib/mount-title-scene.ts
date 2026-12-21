import type { CharacterId } from '@libs/game-core';
import { canDraw3d } from './webgl';

export interface TitleScene {
  /** Puts another character up front. */
  choose(characterId: CharacterId): void;
  destroy(): void;
}

/**
 * Draws the title screen's arena inside `host`, or answers `null` where 3D
 * cannot run, for the page to show a flat picture. The 3D library is only
 * downloaded here.
 */
export async function mountTitleScene(
  host: HTMLElement,
  characterId: CharacterId,
): Promise<TitleScene | null> {
  if (!canDraw3d()) return null;
  try {
    const { createTitleScene } = await import('./three/create-title-scene');
    return createTitleScene(host, characterId);
  } catch {
    return null;
  }
}
