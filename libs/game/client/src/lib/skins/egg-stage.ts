import type { GameState } from '@libs/game-core';
import { EGG_STAGES } from './hd/egg';

/** How cracked an egg is: the nearer the closest living player, the further along. */
export function eggStage(
  state: Pick<GameState, 'players'>,
  col: number,
  row: number,
): number {
  let nearest = Infinity;
  for (const player of state.players) {
    if (!player.alive) continue;
    nearest = Math.min(nearest, Math.hypot(player.x - col, player.y - row));
  }
  if (nearest < 1.2) return EGG_STAGES - 1;
  if (nearest < 2) return 2;
  if (nearest < 3) return 1;
  return 0;
}
