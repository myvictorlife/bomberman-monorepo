import {
  CharacterId,
  MountId,
  Player,
  playerColor,
  PlayerColorId,
} from '@libs/game-core';
import type * as Phaser from 'phaser';
import { MOUNT_IDS, TEXTURE } from '../texture-keys';
import { colorSlot, TEAM_COLORS } from '../../characters/cartoon/ink';
import { ArenaSkin } from '../skin';
import {
  canPhotographCast,
  CastLook,
  castPhotos,
  castPhotosNow,
} from './cast-photos';
import { HD_TILE } from './hd-palette';
import {
  OUTSIDER_TEAM_SLOT,
  paintCharacterTextures,
  paintHdTextures,
  paintMountTextures,
} from './hd-painter';

/**
 * How finely the art is painted on this screen: the device's pixels per CSS
 * pixel, whole, between 1 and 2. Painted at 64 px and shown on a dense
 * screen, every tile was scaled up and went soft; painted at 128 px the
 * canvas is scaled down to fit, which stays sharp. The cap keeps a phone at
 * 3× from painting four times the pixels it can show for little gain.
 */
export const HD_RESOLUTION = Math.min(
  2,
  Math.max(1, Math.round(globalThis.devicePixelRatio ?? 1)),
);

/**
 * The default skin: 64 px vector-style arena painted at runtime, with the
 * cast as the players: photographs of their 3D models (`cast-photos`), or the
 * cartoons (`characters/cartoon`) where 3D cannot run. The arena art is
 * still placeholder — the final sprites replace it through the same
 * {@link ArenaSkin} contract.
 */
export const hdSkin: ArenaSkin = {
  id: 'hd',
  tileSize: HD_TILE * HD_RESOLUTION,
  resolution: HD_RESOLUTION,
  pixelArt: false,
  playerColors: TEAM_COLORS.map((c) => c.suit),
  load(scene, characters, colors) {
    // Timed, so a slow first paint shows up in the performance timeline.
    performance.mark?.('hd-skin:paint:start');
    const textures = paintHdTextures(
      document,
      characters,
      colors,
      HD_RESOLUTION,
    );
    performance.measure?.('hd-skin:paint', 'hd-skin:paint:start');
    for (const [key, canvas] of textures) {
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas);
    }
    // Whoever was not photographed in time for the start changes as soon as they are.
    characters.forEach((characterId, slot) => {
      const color = colors?.[slot];
      const look = {
        characterId,
        team: teamOf(slot, color),
        resolution: HD_RESOLUTION,
      };
      whenPhotographed(scene, `${slot}:`, look, () =>
        addOrRepaint(
          scene,
          paintCharacterTextures(
            document,
            characterId,
            slot,
            undefined,
            color,
            HD_RESOLUTION,
          ),
        ),
      );
    });
  },
  loadCharacter(scene, characterId, slot, color) {
    const paint = () => {
      addOrRepaint(
        scene,
        paintCharacterTextures(
          document,
          characterId,
          slot,
          undefined,
          color,
          HD_RESOLUTION,
        ),
      );
    };
    paint();
    const team = slot === 'outsider' ? OUTSIDER_TEAM_SLOT : teamOf(slot, color);
    whenPhotographed(
      scene,
      `${slot}:${slot === 'outsider' ? characterId : ''}`,
      {
        characterId,
        team,
        resolution: HD_RESOLUTION,
      },
      paint,
    );
    // The slot's mounts already painted change look with it.
    if (slot === 'outsider') return;
    for (const mountId of MOUNT_IDS)
      if (
        scene.textures.exists(TEXTURE.playerMounted(slot, mountId, 'down', 0))
      )
        paintMount(scene, characterId, slot, mountId, color);
  },
  loadMount(scene, characterId, slot, mountId, color) {
    paintMount(scene, characterId, slot, mountId, color);
  },
};

const teamOf = (slot: number, color?: PlayerColorId) =>
  color ? colorSlot(color) : slot;

/**
 * A slot on a mount. Until its photographs are taken, a moment, the arena
 * shows the rider on foot; where there are none, the mount is drawn.
 */
function paintMount(
  scene: Phaser.Scene,
  characterId: CharacterId,
  slot: number,
  mountId: MountId,
  color?: PlayerColorId,
): void {
  const paint = () =>
    addOrRepaint(
      scene,
      paintMountTextures(
        document,
        characterId,
        slot,
        mountId,
        undefined,
        color,
        HD_RESOLUTION,
      ),
    );
  const look = {
    characterId,
    team: teamOf(slot, color),
    mountId,
    resolution: HD_RESOLUTION,
  };
  if (castPhotosNow(look) || !canPhotographCast()) paint();
  else whenPhotographed(scene, `${slot}:${mountId}`, look, paint);
}

/** What each texture set of a scene is waiting to become: the last look asked for wins. */
const awaited = new WeakMap<Phaser.Scene, Map<string, CastLook>>();

/** Paints again once `look` is photographed, unless it changed or the arena closed. */
function whenPhotographed(
  scene: Phaser.Scene,
  place: string,
  look: CastLook,
  paint: () => void,
): void {
  const places = awaited.get(scene) ?? new Map<string, CastLook>();
  awaited.set(scene, places);
  places.set(place, look);
  if (castPhotosNow(look)) return;
  void castPhotos(look).then(() => {
    // Without photographs too: a mount still has to be drawn.
    if (places.get(place) === look && scene.sys?.game?.isRunning) paint();
  });
}

/** Registers each canvas, or repaints a texture already drawn in place, so every sprite using it changes look. */
function addOrRepaint(
  scene: Phaser.Scene,
  textures: Map<string, HTMLCanvasElement>,
): void {
  for (const [key, canvas] of textures) {
    if (!scene.textures.exists(key)) {
      scene.textures.addCanvas(key, canvas);
      continue;
    }
    // (Phaser stays a type here: this file is imported by pages that never load it.)
    const existing = scene.textures.get(
      key,
    ) as Partial<Phaser.Textures.CanvasTexture>;
    const ctx = existing.context;
    if (!ctx || !existing.refresh) continue;
    // The first paint left its scale and headroom shift on this context: drawn
    // through them, the old top stayed (a cap floating over the head) and the
    // new look slid down, feet cut off. Repaint in plain pixels.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(canvas, 0, 0);
    existing.refresh();
  }
}

/** The most a match waits for its players' photographs before starting without. */
const PATIENCE = 2500;

/** Has everyone at the start photographed before the arena opens. */
export async function prepareCast(players: readonly Player[]): Promise<void> {
  await Promise.race([
    Promise.all(
      players.map((player) =>
        castPhotos({
          characterId: player.characterId,
          team: colorSlot(playerColor(player)),
          resolution: HD_RESOLUTION,
        }),
      ),
    ),
    new Promise((resolve) => setTimeout(resolve, PATIENCE)),
  ]);
}
