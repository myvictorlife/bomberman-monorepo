import type { CharacterId, Direction, MountId } from '@libs/game-core';
import { canDraw3d } from './webgl';

export interface RiderShot {
  /** What they ride; on foot without one. */
  mountId?: MountId | null;
  /** Who it is; without one the mount is alone. */
  riderId?: CharacterId | null;
  /** The mount's portrait, from up close, with nobody on it. */
  close?: boolean;
  /** Which way they face, in radians: 0 to the camera, a quarter turn to its right. */
  yaw?: number;
  /** Mid-stride: where in the step they are, in radians. */
  stride?: number;
  /** For whoever breathes and blinks, in seconds; still without it. */
  time?: number;
}

/** Photographs riders and mounts in 3D onto the page's own 2D canvases. */
export interface RiderStudio {
  /**
   * Draws a square shot of `size` CSS pixels into `canvas`, resizing it. Someone
   * not built yet is built first, one per frame, and the shot comes later: what
   * is on the canvas stays until then. The last shot asked for is the one drawn.
   */
  shoot(canvas: HTMLCanvasElement, size: number, shot: RiderShot): void;
  dispose(): void;
}

/**
 * Opens a studio, one graphics context for as many pictures as a page has, or
 * answers `null` where 3D cannot run, for the page to keep its paintings.
 */
export async function openRiderStudio(): Promise<RiderStudio | null> {
  if (!canDraw3d()) return null;
  try {
    const { createRiderStudio } = await import('./three/create-rider-studio');
    return createRiderStudio();
  } catch {
    return null;
  }
}

/** Puts what `before` shows on `canvas`, to stay until its shot arrives. */
export function holdPicture(
  canvas: HTMLCanvasElement,
  before: Element | null,
): void {
  if (!(before instanceof HTMLCanvasElement) || !before.width) return;
  canvas.width = before.width;
  canvas.height = before.height;
  canvas.getContext('2d')?.drawImage(before, 0, 0);
}

const YAW: Record<Direction, number> = {
  down: 0,
  right: Math.PI / 2,
  up: Math.PI,
  left: -Math.PI / 2,
};
/** Where in the step each painted frame is: standing, one leg, the other. */
const STRIDE = [undefined, Math.PI / 2, -Math.PI / 2];
/** Radians of the step per second. */
const PACE = 9;
/** How fast it turns to a new side. */
const TURNING = 9;

/** The pose of a painted frame, for a shot that matches it. */
export function riderPose(
  facing: Direction,
  frame: number,
): Pick<RiderShot, 'yaw' | 'stride'> {
  return { yaw: YAW[facing], stride: STRIDE[frame] };
}

/** Where a moving figure is in its turn and its step, kept from pose to pose. */
export interface RiderMotion {
  yaw: number;
  stride: number;
}

/**
 * Keeps shooting `who` into `canvas` while it is on screen: breathing, walking
 * on the spot, turning the short way round to `facing`. One still shot for
 * whoever asked for less motion. Answers how to stop.
 */
export function performRider(
  studio: RiderStudio,
  canvas: HTMLCanvasElement,
  size: number,
  who: Pick<RiderShot, 'mountId' | 'riderId'>,
  { facing, walking }: { facing: Direction; walking: boolean },
  motion: RiderMotion,
): () => void {
  const to = YAW[facing];
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    motion.yaw = to;
    studio.shoot(canvas, size, { ...who, yaw: to });
    return () => undefined;
  }
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    const away = Math.atan2(
      Math.sin(to - motion.yaw),
      Math.cos(to - motion.yaw),
    );
    motion.yaw += away * (1 - Math.exp(-dt * TURNING));
    motion.stride += dt * PACE;
    studio.shoot(canvas, size, {
      ...who,
      yaw: motion.yaw,
      stride: walking ? motion.stride : undefined,
      time: now / 1000,
    });
  };
  // Before the first paint, so a new pose never blinks.
  frame(last);
  const seen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(raf);
    last = performance.now();
    if (entry?.isIntersecting) raf = requestAnimationFrame(frame);
  });
  seen.observe(canvas);
  return () => {
    cancelAnimationFrame(raf);
    seen.disconnect();
  };
}
