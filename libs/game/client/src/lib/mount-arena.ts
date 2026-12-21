import type { BotSetup } from '@libs/game-ai';
import { MapId, PlayerSetup } from '@libs/game-core';
import { ControlScheme, PlayerController } from './controls';
import { HudSnapshot } from './hud';
import { ArenaSession } from './session/arena-session';
import { ArenaSkin } from './skins/skin';
import { canDraw3d } from './webgl';

export interface ArenaOptions {
  /**
   * Draw this session instead of running a local round — an online round
   * mirrored from the server. `players`, `seed` and `mapId` are then ignored,
   * and `restart` does nothing: the server decides when the next round starts.
   */
  session?: ArenaSession;
  players: PlayerSetup[];
  /** Seats the computer plays, by player id; ignored with a `session`. */
  bots?: readonly BotSetup[];
  /** Which keys drive which player. Players without a scheme stand still. */
  controls: readonly ControlScheme[];
  /** Defaults to a fresh arena every time. */
  seed?: number;
  /** Which arena to play on; defaults to the first of the roster. */
  mapId?: MapId;
  /** Plays this stage of the campaign: its arena, creatures and gate; `mapId` is then ignored. */
  stageId?: string;
  /** Defaults to the HD skin. */
  skin?: ArenaSkin;
  /** `2d` keeps a versus round flat, from above, even where 3D would run; defaults to 3D. */
  view?: '3d' | '2d';
  /** Start with sound off. */
  muted?: boolean;
  /** Start with the arena theme playing; defaults to on. */
  music?: boolean;
  /** Called whenever something the HUD shows changes. */
  onHud?: (hud: HudSnapshot) => void;
}

export interface ArenaHandle {
  /** A new round with the same players. */
  restart(seed?: number): void;
  setMuted(muted: boolean): void;
  /** Plays or stops the arena theme. */
  setMusic(on: boolean): void;
  /**
   * A second pair of hands for `playerId`, beside any keys bound to it: what
   * a touch controller drives. Directions it holds and keys held at the same
   * time share one tracker, so the last one pressed wins either way.
   */
  controller(playerId: string): PlayerController;
  /** Stops the game loop, removes the canvas and every keyboard listener. */
  destroy(): void;
}

export type ArenaLauncher = (
  host: HTMLElement,
  options: ArenaOptions,
) => Promise<ArenaHandle>;

/**
 * Starts a match inside `host`. A versus round is drawn in 3D where the
 * browser has a graphics card for it, unless `view` asks for 2D; a campaign
 * stage, a chosen skin and everything else get the 2D arena. Either renderer (~1 MB) is loaded here
 * with `import()`, so it is only downloaded when someone opens the game.
 */
export const mountArena: ArenaLauncher = async (host, options) => {
  const stage = options.stageId ?? options.session?.state.stage;
  if (options.view !== '2d' && !stage && !options.skin && canDraw3d()) {
    try {
      const { createArena3d } = await import('./three/create-arena-3d');
      return createArena3d(host, options);
    } catch (error) {
      console.warn('The 3D arena could not start; drawing it in 2D.', error);
    }
  }
  const { createArenaGame } = await import('./phaser/create-arena-game');
  return createArenaGame(host, options);
};
