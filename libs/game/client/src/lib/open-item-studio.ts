import type { PowerUpKind } from '@libs/game-core';
import { canDraw3d } from './webgl';

export interface ItemShot {
  kind: PowerUpKind;
  /** The egg's: how cracked it is. */
  stage?: number;
  /** Turned this much, in radians; 0 faces the camera. */
  yaw?: number;
  /** Tipped to a side, in radians. */
  tilt?: number;
}

/** Photographs the items in 3D onto the page's own 2D canvases. */
export interface ItemStudio {
  /** Builds an item without holding the page up; `shoot` it after. */
  prepare(kind: PowerUpKind): Promise<void>;
  /** Draws a square shot of `size` CSS pixels into `canvas`, resizing it. */
  shoot(canvas: HTMLCanvasElement, size: number, shot: ItemShot): void;
  dispose(): void;
}

/** How an item stands when nothing moves it: three quarters to the camera. */
export const ITEM_YAW = -0.45;

/**
 * Opens a studio, one graphics context for as many pictures as a page has, or
 * answers `null` where 3D cannot run, for the page to keep its paintings.
 */
export async function openItemStudio(): Promise<ItemStudio | null> {
  if (!canDraw3d()) return null;
  try {
    const { createItemStudio } = await import('./three/create-item-studio');
    return createItemStudio();
  } catch {
    return null;
  }
}
