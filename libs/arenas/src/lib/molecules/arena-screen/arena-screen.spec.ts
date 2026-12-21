import { createComponentFactory, Spectator } from '@ngneat/spectator/vitest';
import { ViewSettingsService } from '@libs/view-settings';
import {
  ARENA_DEMO_SCENE,
  ARENA_DEMO_VIDEOS,
} from '../../services/arena-preview-painter';
import { ArenaScreen } from './arena-screen';

describe('ArenaScreen', () => {
  let spectator: Spectator<ArenaScreen>;
  const stop = vi.fn();
  const destroy = vi.fn();
  const mount = vi.fn(() => Promise.resolve<{ destroy(): void } | null>(null));
  const createComponent = createComponentFactory({
    component: ArenaScreen,
    providers: [
      { provide: ARENA_DEMO_VIDEOS, useValue: () => ({ stop }) },
      { provide: ARENA_DEMO_SCENE, useValue: mount },
    ],
  });
  const settled = async () => {
    await spectator.fixture.whenStable();
    spectator.detectChanges();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Always about to be seen.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly tell: (e: object[]) => void) {}
        observe = () => this.tell([{ isIntersecting: true }]);
        disconnect = vi.fn();
      },
    );
    spectator = createComponent({ props: { map: 'gramado' } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('plays the flat match, and the 3D one when that is the choice', async () => {
    expect(spectator.query('canvas')).toHaveAttribute(
      'data-video',
      'arena:gramado',
    );
    expect(mount).not.toHaveBeenCalled();

    mount.mockResolvedValueOnce({ destroy });
    const views = spectator.inject(ViewSettingsService);
    views.setView('3d');
    spectator.detectChanges();
    await settled();
    expect(mount).toHaveBeenCalledWith(
      spectator.query('.stage'),
      'arena:gramado',
    );
    expect(spectator.query('canvas')).toBeNull();
    expect(stop).toHaveBeenCalledTimes(1);

    views.setView('2d');
    spectator.detectChanges();
    await settled();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(spectator.query('canvas')).not.toBeNull();
  });

  it('keeps the flat one where 3D cannot run', async () => {
    spectator.inject(ViewSettingsService).setView('3d');
    spectator.detectChanges();
    await settled();
    expect(mount).toHaveBeenCalled();
    expect(spectator.query('canvas')).not.toBeNull();
    expect(stop).not.toHaveBeenCalled();
  });
});
