import { CastAlbum, CastLook } from './cast-photos';

describe('CastAlbum', () => {
  const look: CastLook = { characterId: 'novato', team: 2, resolution: 1 };
  const photos = new Map([['down-0', document.createElement('canvas')]]);
  const shoot = vi.fn();
  const dispose = vi.fn();
  const hire = () => Promise.resolve({ shoot, dispose });

  beforeEach(() => {
    vi.useFakeTimers();
    shoot.mockReset().mockResolvedValue(photos);
    dispose.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it('photographs a look once, however many ask, and rests when idle', async () => {
    const album = new CastAlbum(hire, () => true);
    expect(album.now(look)).toBeUndefined();
    const both = await Promise.all([album.get(look), album.get(look)]);
    expect(both).toEqual([photos, photos]);
    expect(await album.get({ ...look })).toBe(photos);
    expect(shoot).toHaveBeenCalledTimes(1);
    expect(album.now(look)).toBe(photos);

    await album.get({ ...look, mountId: 'pato' });
    expect(shoot).toHaveBeenCalledTimes(2);
    expect(dispose).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps only the latest looks', async () => {
    const album = new CastAlbum(hire, () => true);
    for (let team = 0; team < 30; team++) await album.get({ ...look, team });
    expect(album.now({ ...look, team: 0 })).toBeUndefined();
    expect(album.now({ ...look, team: 29 })).toBe(photos);
  });

  it('answers null where 3D cannot run', async () => {
    const album = new CastAlbum(hire, () => false);
    expect(await album.get(look)).toBeNull();
    expect(shoot).not.toHaveBeenCalled();
  });

  it('stops trying after a failure', async () => {
    shoot.mockRejectedValue(new Error('no context'));
    const album = new CastAlbum(hire, () => true);
    expect(await album.get(look)).toBeNull();
    expect(album.open).toBe(false);
  });
});
