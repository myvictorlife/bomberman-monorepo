import type { CharacterId, Direction, FlameShape } from '@libs/game-core';
import { canDraw3d } from './webgl';

type Cell = readonly [col: number, row: number];

/** A slice of an arena with no border: what never moves on it. */
export interface BoardLayout {
  cols: number;
  rows: number;
  pillars: readonly Cell[];
  crates: readonly Cell[];
}

/** One moment on the board, in cells and seconds. */
export interface BoardMoment {
  /** The crate the story is about, while it stands, and how far it has burnt (0…1). */
  crate?: { cell: Cell; burnt: number } | null;
  /** The power-up on the floor. */
  item?: Cell | null;
  bombs: readonly { x: number; y: number; fuse: number }[];
  /** `life` goes from 1 to 0 as the fire dies down. */
  flames: readonly {
    cells: readonly (readonly [number, number, FlameShape])[];
    life: number;
  }[];
  actors: readonly {
    characterId: CharacterId;
    slot: number;
    x: number;
    y: number;
    facing: Direction;
    walking: boolean;
    cheering?: boolean;
    /** How far they are into falling, 0…1; standing without it. */
    fallen?: number;
  }[];
}

export interface BoardScene {
  /** Draws a moment; what changed since the last one throws its own sparks. */
  show(moment: BoardMoment, now: number, dt: number): void;
  destroy(): void;
}

/**
 * Builds a small staged board in the 3D arena, inside `host`, for a page that
 * acts something out on it. Answers `null` where 3D cannot run.
 */
export async function mountBoardScene(
  host: HTMLElement,
  layout: BoardLayout,
): Promise<BoardScene | null> {
  if (!canDraw3d()) return null;
  try {
    const { createBoardScene } = await import('./three/create-board-scene');
    return await createBoardScene(host, layout);
  } catch {
    return null;
  }
}
