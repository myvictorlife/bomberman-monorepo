import type { CharacterId, MountId } from '@libs/game-core';
import { canDraw3d } from '../../webgl';

/** Who to photograph: one look of one player. */
export interface CastLook {
  characterId: CharacterId;
  /** Colour index; see `colorSlot`. */
  team: number;
  mountId?: MountId | null;
  /** Pixels per art unit; see `ArenaSkin.resolution`. */
  resolution: number;
}

/** A look from its four sides in every pose, by {@link photoKey}. */
export type CastPhotos = ReadonlyMap<string, HTMLCanvasElement>;

export interface CastPhotographer {
  shoot(look: CastLook): Promise<CastPhotos>;
  dispose(): void;
}

export const photoKey = (facing: string, frame: number) => `${facing}-${frame}`;

/** Looks kept: a full room, on foot and on a mount or two each. */
const KEPT = 24;
/** Without work this long, in ms, the photographer gives its graphics context back. */
const IDLE = 4000;

const keyOf = ({ characterId, team, mountId, resolution }: CastLook) =>
  [characterId, team, mountId ?? '', resolution].join(':');

/** Every look photographed so far, and the photographer while there is work. */
export class CastAlbum {
  private readonly taken = new Map<string, CastPhotos>();
  private readonly coming = new Map<string, Promise<CastPhotos | null>>();
  private photographer: Promise<CastPhotographer> | null = null;
  private able: boolean | null = null;
  private closing: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly hire: () => Promise<CastPhotographer>,
    private readonly check: () => boolean,
  ) {}

  /** Whether the flat arena's players can be photographs of their 3D models here. */
  get open(): boolean {
    this.able ??= this.check();
    return this.able;
  }

  /** The photographs of a look, if they were taken already. */
  now(look: CastLook): CastPhotos | undefined {
    return this.taken.get(keyOf(look));
  }

  /**
   * Photographs a look, once: whoever asks again gets the same pictures. Answers
   * `null` where 3D cannot run, for the skin to draw the character by hand.
   */
  get(look: CastLook): Promise<CastPhotos | null> {
    const key = keyOf(look);
    const now = this.taken.get(key);
    if (now) return Promise.resolve(now);
    if (!this.open) return Promise.resolve(null);
    let next = this.coming.get(key);
    if (!next) {
      next = this.shoot(look, key).finally(() => this.coming.delete(key));
      this.coming.set(key, next);
    }
    return next;
  }

  private async shoot(look: CastLook, key: string): Promise<CastPhotos | null> {
    clearTimeout(this.closing);
    try {
      this.photographer ??= this.hire();
      const photos = await (await this.photographer).shoot(look);
      this.taken.set(key, photos);
      const [oldest] = this.taken.keys();
      if (this.taken.size > KEPT && oldest) this.taken.delete(oldest);
      return photos;
    } catch {
      this.able = false;
      return null;
    } finally {
      // The last one out turns off the light.
      clearTimeout(this.closing);
      this.closing = setTimeout(() => this.rest(), IDLE);
    }
  }

  private rest(): void {
    if (this.coming.size) return;
    void this.photographer?.then(
      (p) => p.dispose(),
      () => undefined,
    );
    this.photographer = null;
  }
}

const album = new CastAlbum(
  () =>
    import('../../three/create-cast-photographer').then((m) =>
      m.createCastPhotographer(),
    ),
  () => typeof document !== 'undefined' && canDraw3d(),
);

/** See {@link CastAlbum}: one for the whole page. */
export const canPhotographCast = (): boolean => album.open;
export const castPhotosNow = (look: CastLook): CastPhotos | undefined =>
  album.now(look);
export const castPhotos = (look: CastLook): Promise<CastPhotos | null> =>
  album.get(look);

/** Puts a photograph over whatever `ctx` holds, pixel for pixel. */
export function stampPhoto(
  ctx: CanvasRenderingContext2D,
  photo: HTMLCanvasElement,
): void {
  ctx.save();
  // The painters leave their own scale on the context.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(photo, 0, 0);
  ctx.restore();
}
