import { ItemStudio } from '@libs/game-client';
import { createComponentFactory, Spectator } from '@ngneat/spectator/vitest';
import { ItemPicture } from './item-picture';

describe('ItemPicture', () => {
  let spectator: Spectator<ItemPicture>;
  const createComponent = createComponentFactory(ItemPicture);
  const studio = () => ({
    prepare: vi.fn(() => Promise.resolve()),
    shoot: vi.fn(),
    dispose: vi.fn(),
  });

  beforeEach(() => {
    spectator = createComponent({
      props: { kind: 'egg', paint: vi.fn(), size: 96, label: 'Egg' },
    });
  });

  it('is the painted tile while there is no studio', () => {
    expect(spectator.query('lib-sprite-tile')).toHaveText('Egg');
    expect(spectator.query('.picture')).toHaveAttribute('hidden');
  });

  it('becomes the model once it is built, as cracked as it is asked', async () => {
    const fake = studio();
    spectator.setInput({ studio: fake as ItemStudio, stage: 2 });
    expect(fake.prepare).toHaveBeenCalledWith('egg');
    expect(fake.shoot).not.toHaveBeenCalled();

    await spectator.fixture.whenStable();
    spectator.detectChanges();
    expect(spectator.query('lib-sprite-tile')).toBeNull();
    expect(spectator.query('.picture')).not.toHaveAttribute('hidden');
    expect(fake.shoot).toHaveBeenLastCalledWith(
      spectator.query('canvas'),
      96,
      expect.objectContaining({ kind: 'egg', stage: 2, tilt: 0 }),
    );
  });

  it('keeps drawing while it is live, and settles after', async () => {
    const fake = studio();
    spectator.setInput({ studio: fake as ItemStudio, live: true });
    await vi.waitFor(() => {
      spectator.detectChanges();
      expect(fake.shoot.mock.calls.length).toBeGreaterThan(4);
    });
    spectator.setInput({ live: false });
    // It settles over many frames, and a busy machine has few to give.
    await vi.waitFor(
      () =>
        expect(fake.shoot).toHaveBeenLastCalledWith(
          expect.anything(),
          96,
          expect.objectContaining({ tilt: 0 }),
        ),
      { timeout: 4000 },
    );
  });
});
