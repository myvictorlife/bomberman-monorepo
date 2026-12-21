import { effect, Injectable, signal } from '@angular/core';

/** localStorage key holding the arena's view across sessions. */
export const VIEW_STORAGE_KEY = 'detona-view';

/** How a versus round is drawn: built in 3D, or flat from above. */
export type ArenaView = '3d' | '2d';
export const ARENA_VIEWS: readonly ArenaView[] = ['3d', '2d'];
export const DEFAULT_ARENA_VIEW: ArenaView = '2d';

export function isArenaView(value: unknown): value is ArenaView {
  return (ARENA_VIEWS as readonly unknown[]).includes(value);
}

/**
 * How the player likes the arena drawn, shared by the settings page, `/play`
 * and `/online`. Only a picture: the rules and the online room are the same,
 * so two people in one round may each have their own. Survives a reload.
 */
@Injectable({ providedIn: 'root' })
export class ViewSettingsService {
  readonly view = signal<ArenaView>(ViewSettingsService.restore());

  constructor() {
    effect(() => this.persist(this.view()));
  }

  setView(view: ArenaView): void {
    this.view.set(view);
  }

  private persist(view: ArenaView): void {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      // Private browsing or a full quota: the choice lasts for this page only.
    }
  }

  private static restore(): ArenaView {
    try {
      const saved = localStorage.getItem(VIEW_STORAGE_KEY);
      return isArenaView(saved) ? saved : DEFAULT_ARENA_VIEW;
    } catch {
      return DEFAULT_ARENA_VIEW;
    }
  }
}
