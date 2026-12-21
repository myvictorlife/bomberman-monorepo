import { CharacterFrame } from '@libs/game-client';
import { createComponentFactory, Spectator } from '@ngneat/spectator/vitest';
import { MOUNT_SPRITE_PAINTER } from '../../services/mount-painter';
import { MountSprite } from './mount-sprite';

describe('MountSprite', () => {
  let spectator: Spectator<MountSprite>;
  const painted: CharacterFrame[] = [];
  const createComponent = createComponentFactory({
    component: MountSprite,
    providers: [
      {
        provide: MOUNT_SPRITE_PAINTER,
        useValue: (doc: Document, frame: CharacterFrame) => {
          painted.push(frame);
          return doc.createElement('canvas');
        },
      },
    ],
  });

  beforeEach(() => {
    painted.length = 0;
    spectator = createComponent({
      props: { mountId: 'pato', riderId: 'lia', size: 56 },
    });
  });

  it('paints the rider on the mount, hidden from assistive tech, and again when a pose changes', () => {
    const canvas = spectator.query('canvas') as HTMLCanvasElement;
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas.dataset).toMatchObject({
      mount: 'pato',
      character: 'lia',
      facing: 'down',
      frame: '0',
    });
    expect(spectator.query('.sprite')).toHaveStyle({ width: '56px' });

    spectator.setInput({ facing: 'left', frame: 2 });
    expect(
      (spectator.query('canvas') as HTMLCanvasElement).dataset,
    ).toMatchObject({ facing: 'left', frame: '2' });
    expect(painted).toHaveLength(2);
    expect(painted[1]).toEqual({
      characterId: 'lia',
      facing: 'left',
      frame: 2,
      mountId: 'pato',
      rider: true,
      slot: 0,
      size: 56,
    });
  });

  it('is photographed instead where there is a studio, turned and mid-step', () => {
    const shoot = vi.fn();
    spectator.setInput({
      studio: { shoot, dispose: vi.fn() },
      facing: 'right',
      frame: 1,
    });
    const canvas = spectator.query('canvas') as HTMLCanvasElement;
    expect(canvas.dataset).toMatchObject({ mount: 'pato', facing: 'right' });
    expect(shoot).toHaveBeenLastCalledWith(canvas, 56, {
      mountId: 'pato',
      riderId: 'lia',
      yaw: Math.PI / 2,
      stride: Math.PI / 2,
    });
    expect(painted).toHaveLength(1);
  });

  it('leaves the mount alone when nobody rides, in 3D and painted', () => {
    spectator.setInput('ridden', false);
    expect(painted.at(-1)).toMatchObject({ mountId: 'pato', rider: false });
    expect(
      (spectator.query('canvas') as HTMLCanvasElement).dataset['character'],
    ).toBe('none');
    const shoot = vi.fn();
    spectator.setInput('studio', { shoot, dispose: vi.fn() });
    expect(shoot.mock.lastCall?.[2]).toMatchObject({
      mountId: 'pato',
      riderId: null,
    });
  });

  it('keeps moving while live, and stops when it leaves', () => {
    const frames: FrameRequestCallback[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) =>
      frames.push(f),
    );
    vi.stubGlobal('cancelAnimationFrame', cancel);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    try {
      const shoot = vi.fn();
      spectator.setInput({
        studio: { shoot, dispose: vi.fn() },
        live: true,
        walking: true,
        facing: 'left',
      });
      const before = shoot.mock.lastCall?.[2];
      frames.at(-1)?.(performance.now() + 50);
      const after = shoot.mock.lastCall?.[2];
      expect(after.yaw).toBeLessThan(before.yaw);
      expect(after.stride).toBeGreaterThan(before.stride);
      spectator.fixture.destroy();
      expect(cancel).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
