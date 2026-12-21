import { screenCols } from '@libs/game-core';
import * as Phaser from 'phaser';
import type { ArenaHandle, ArenaOptions } from '../mount-arena';
import { Music } from '../audio/music';
import { Sfx } from '../audio/sfx';
import { Voice } from '../audio/voice';
import { LocalSession } from '../session/local-session';
import { hdSkin, prepareCast } from '../skins/hd/hd-skin';
import { ArenaScene } from './arena-scene';

/** Only reached through `mountArena`'s dynamic import — Phaser stays out of every other chunk. */
export async function createArenaGame(
  host: HTMLElement,
  options: ArenaOptions,
): Promise<ArenaHandle> {
  const skin = options.skin ?? hdSkin;
  const sfx = new Sfx();
  sfx.muted = options.muted ?? false;
  const voice = new Voice();
  voice.muted = sfx.muted;
  const music = new Music();
  if (options.music ?? true) music.start();
  const local = options.session
    ? null
    : new LocalSession(
        {
          seed: options.seed ?? Date.now(),
          players: options.players,
          mapId: options.mapId,
          stageId: options.stageId,
        },
        options.bots,
      );
  const session = options.session ?? (local as LocalSession);
  if (skin === hdSkin) await prepareCast(session.state.players);
  const scene = new ArenaScene({
    session,
    controls: options.controls,
    skin,
    sfx,
    voice,
    onHud: options.onHud,
  });

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    // A long stage shows a screen of it at a time; the scene's camera follows the view.
    width: screenCols(session.state) * skin.tileSize,
    height: session.state.rows * skin.tileSize,
    pixelArt: skin.pixelArt,
    roundPixels: skin.pixelArt,
    antialias: !skin.pixelArt,
    backgroundColor: '#0b0b12',
    banner: false,
    scale: {
      mode: Phaser.Scale.FIT,
      // Centred by the host's stylesheet (`canvas { inset: 0; margin: auto }`),
      // not by Phaser: it would measure the canvas through any CSS turn of the
      // page — a phone held upright plays sideways — and centre it wrong.
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene,
  });

  return {
    restart: (seed) => local?.restart(seed),
    setMuted: (muted) => {
      sfx.muted = muted;
      voice.muted = muted;
    },
    setMusic: (on) => (on ? music.start() : music.stop()),
    controller: (playerId) => scene.controller(playerId),
    destroy: () => {
      music.close();
      voice.close();
      sfx.close();
      const gl = (game.renderer as { gl?: WebGLRenderingContext }).gl;
      game.destroy(true);
      // A destroyed game's WebGL context lives on until garbage collection, and
      // browsers allow only a handful per page: after a few visits the oldest
      // live one is dropped and the arena flickers. Release it now instead.
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
