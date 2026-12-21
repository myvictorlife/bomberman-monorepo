import {
  BLOCK_BURN_TICKS,
  createGame,
  DEATH_TICKS,
  FLAME_TICKS,
  GameEvent,
  GameState,
  Player,
  TICK_RATE,
} from '@libs/game-core';
import * as THREE from 'three';
import type {
  BoardLayout,
  BoardMoment,
  BoardScene,
} from '../mount-board-scene';
import { ArenaWorld } from './arena-world';

/** From the middle of the board to the camera: high enough to see behind the stones. */
const EYE = new THREE.Vector3(0, 8.3, 4.3);
const AIM = new THREE.Vector3(0, 0, 0.12);

/**
 * The 3D arena showing a board nobody plays: every moment becomes the state of
 * a round that never ran. Reached through `mountBoardScene`'s dynamic import.
 */
export async function createBoardScene(
  host: HTMLElement,
  layout: BoardLayout,
): Promise<BoardScene> {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  canvas.dataset['view'] = '3d';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const world = new ArenaWorld(canvas, { world: 'crates', calm, models: true });
  host.append(canvas);

  const { cols, rows } = layout;
  const index = ([col, row]: readonly [number, number]) => row * cols + col;
  const state: GameState = {
    ...createGame({
      seed: 1,
      players: [0, 1].map((n) => ({ id: `${n}`, name: '' })),
      roundTicks: null,
    }),
    cols,
    rows,
    tiles: Array.from({ length: cols * rows }, () => 'empty'),
  };
  for (const cell of layout.pillars) state.tiles[index(cell)] = 'wall';
  for (const cell of layout.crates) state.tiles[index(cell)] = 'block';
  const cast = state.players;
  await world.warm(state);

  const stage = (moment: BoardMoment, seconds: number): GameEvent[] => {
    const before = {
      bombs: state.bombs.length,
      fires: state.flames.filter((f) => f.shape === 'center').length,
      item: state.powerUps[0],
      burning: state.burningBlocks[0],
      standing: state.players.filter((p) => p.alive).length,
    };
    state.tick = Math.round(seconds * TICK_RATE);

    const { crate, item } = moment;
    state.tiles.forEach((tile, i) => {
      if (tile === 'block') state.tiles[i] = 'empty';
    });
    for (const cell of layout.crates) state.tiles[index(cell)] = 'block';
    state.burningBlocks = [];
    if (crate) {
      state.tiles[index(crate.cell)] = 'block';
      const [col, row] = crate.cell;
      if (crate.burnt > 0)
        state.burningBlocks = [
          { col, row, ticksLeft: BLOCK_BURN_TICKS * (1 - crate.burnt) },
        ];
    }
    state.powerUps = item ? [{ col: item[0], row: item[1], kind: 'fire' }] : [];
    state.bombs = moment.bombs.map(({ x, y, fuse }, id) => ({
      id,
      col: x,
      row: y,
      ownerId: '0',
      fuse: fuse * TICK_RATE,
      range: 2,
      passThrough: [],
      pierce: false,
      remote: false,
    }));
    state.flames = moment.flames.flatMap(({ cells, life }) =>
      cells.map(([col, row, shape]) => ({
        col,
        row,
        shape,
        ticksLeft: FLAME_TICKS * life,
        ownerId: '0',
      })),
    );
    state.players = moment.actors.map((actor): Player => {
      const down = actor.fallen !== undefined;
      return {
        ...(cast[actor.slot % cast.length] as Player),
        id: actor.characterId,
        characterId: actor.characterId,
        slot: actor.slot,
        color: undefined,
        x: actor.x,
        y: actor.y,
        facing: actor.facing,
        moving: actor.walking,
        alive: !down,
        diedAtTick: down
          ? state.tick - Math.round((actor.fallen ?? 0) * DEATH_TICKS)
          : null,
      };
    });
    // The last one standing of a decided round is who cheers.
    state.endsAtTick = moment.actors.some((a) => a.cheering)
      ? state.tick
      : null;

    const events: GameEvent[] = [];
    const [me] = state.players.filter((p) => p.alive);
    const [bomb] = state.bombs;
    if (me && bomb && state.bombs.length > before.bombs && !before.fires)
      events.push({
        type: 'bomb-placed',
        col: bomb.col,
        row: bomb.row,
        playerId: me.id,
      });
    const fires = state.flames.filter((f) => f.shape === 'center');
    if (fires.length > before.fires)
      for (const { col, row } of fires.slice(before.fires))
        events.push({ type: 'explosion', col, row });
    if (before.burning && !state.burningBlocks.length) {
      const { col, row } = before.burning;
      events.push({ type: 'block-destroyed', col, row });
    }
    if (me && before.item && !item)
      events.push({
        type: 'power-up-collected',
        playerId: me.id,
        kind: 'fire',
      });
    const fallen = state.players.find((p) => !p.alive);
    if (fallen && before.standing > 1)
      events.push({ type: 'player-died', playerId: fallen.id, killerId: null });
    return events;
  };

  const eye = new THREE.Vector3();
  let last: BoardMoment | null = null;
  const show: BoardScene['show'] = (moment, now, dt) => {
    last = moment;
    const t = now / 1000;
    const events = stage(moment, t);
    eye.copy(EYE);
    if (!calm) eye.x += Math.sin(t * 0.35) * 0.45;
    // Wider or taller than the board: step back until it all fits.
    eye.multiplyScalar(
      Math.max(1, (cols / rows / (world.width / world.height)) * 1.02),
    );
    world.look(eye, AIM, dt);
    world.sync(state, events, t, dt);
    world.render(dt);
  };

  const sized = new ResizeObserver(() => {
    world.resize(host.clientWidth, host.clientHeight);
    if (last) show(last, performance.now(), 0);
  });
  sized.observe(host);
  world.resize(host.clientWidth, host.clientHeight);

  return {
    show,
    destroy: () => {
      sized.disconnect();
      world.dispose();
      canvas.remove();
    },
  };
}
