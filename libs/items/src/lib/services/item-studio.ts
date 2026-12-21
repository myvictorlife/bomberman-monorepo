import {
  afterNextRender,
  DestroyRef,
  inject,
  InjectionToken,
  Signal,
  signal,
} from '@angular/core';
import { ItemStudio, openItemStudio } from '@libs/game-client';

/** Opens the 3D studio of the page's pictures; a token so unit tests can hand in a fake. */
export const ITEM_STUDIO = new InjectionToken<() => Promise<ItemStudio | null>>(
  'ITEM_STUDIO',
  { factory: () => openItemStudio },
);

/** The page's studio: `null` until it opens, and where 3D cannot run. Closed with the page. */
export function injectItemStudio(): Signal<ItemStudio | null> {
  const open = inject(ITEM_STUDIO);
  const studio = signal<ItemStudio | null>(null);
  let gone = false;
  afterNextRender(() => {
    void open().then((opened) => {
      // Left the page while the 3D library was downloading.
      if (gone) opened?.dispose();
      else studio.set(opened);
    });
  });
  inject(DestroyRef).onDestroy(() => {
    gone = true;
    studio()?.dispose();
  });
  return studio.asReadonly();
}
