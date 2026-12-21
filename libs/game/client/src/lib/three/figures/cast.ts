import type { CharacterId, Direction, MountId } from '@libs/game-core';
import * as THREE from 'three';
import { FRAME_CHEER, FRAME_SCARED } from '../../characters/cartoon/ink';
import { FIGURES } from './figures';
import type { Figure3d, Workshop } from './kit';
import { Miniature, miniature } from './miniature';
import { Mount3d, MOUNTS_3D } from './mounts';

/** Cells per unit of a figure: about one cell and a quarter tall. */
const SIZE = 0.43;
/** Brighter than the scene says, to stand out from the crates at night. */
const LIGHT = 1.45;
/** The height of a figure's seat, from its own feet. */
export const SEAT = 0.6;
/** Out of sight this long, in seconds, someone has left: their model goes. */
const GONE = 20;
const TURN: Record<Direction, number> = {
  down: 0,
  right: Math.PI / 2,
  up: Math.PI,
  left: -Math.PI / 2,
};

export interface CastPose {
  characterId: CharacterId;
  facing: Direction;
  frame: number;
  team: number;
  mountId?: MountId | null;
  walking?: boolean;
  /** Its feet, in the scene. */
  at: readonly [x: number, y: number, z: number];
  /** Squash and stretch: across and up. */
  scale?: readonly [number, number];
  /** Tipped to the side, in radians. */
  turn?: number;
  tint?: string;
  glow?: number;
}

interface Made<T> {
  readonly key: string;
  readonly mini: Miniature<T>;
  free(): void;
}

/** One player's place: what moves, tips and turns, whoever stands on it. */
interface Spot {
  readonly root: THREE.Group;
  readonly turned: THREE.Group;
  yaw: number;
  stride: number;
  seenAt: number;
  person: Made<Figure3d> | null;
  mount: Made<Mount3d> | null;
  /** Every mount they rode so far. */
  readonly stable: Map<string, Made<Mount3d>>;
}

/** The players of an arena as 3D models, on foot or riding. */
export class Cast {
  private readonly spots = new Map<string, Spot>();
  private readonly seen = new Set<string>();
  private time = 0;
  private dt = 0;
  private lean = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly calm: boolean,
  ) {}

  /** `lean` tips everyone back, in radians: faces for a camera high above. */
  begin(time: number, dt: number, lean = 0): void {
    this.lean = lean;
    this.time = time;
    this.dt = dt;
    this.seen.clear();
  }

  /** Hides whoever was not placed since `begin`, and lets go of who left. */
  end(): void {
    for (const [id, spot] of this.spots) {
      const here = this.seen.has(id);
      spot.root.visible = here;
      if (here) spot.seenAt = this.time;
      else if (this.time - spot.seenAt > GONE) this.dismiss(id);
    }
  }

  place(id: string, pose: CastPose, dark: number): void {
    const { time, dt } = this;
    this.seen.add(id);
    const spot = this.spot(id);
    const { root, turned } = spot;
    const [sx, sy] = pose.scale ?? [1, 1];
    root.position.set(...pose.at);
    root.rotation.set(this.lean, 0, pose.turn ?? 0);
    root.scale.set(sx * SIZE, sy * SIZE, sx * SIZE);

    // The short way round to where it faces.
    const to = TURN[pose.facing];
    const away = Math.atan2(Math.sin(to - spot.yaw), Math.cos(to - spot.yaw));
    spot.yaw += this.calm ? away : away * (1 - Math.exp(-dt * 16));
    turned.rotation.y = spot.yaw;

    const person = this.dress(spot, pose);
    const mount = this.saddle(spot, pose);
    if (pose.walking) spot.stride += dt * 13;
    const stride = pose.walking ? spot.stride : undefined;
    const upset = pose.frame === FRAME_CHEER || pose.frame === FRAME_SCARED;
    person.model.update(time, dt, {
      look: { x: 0, y: 0 },
      cheer: upset ? 1 : 0,
      calm: this.calm,
      stride: mount ? undefined : stride,
      seated: !!mount,
    });
    if (mount) {
      mount.model.update(this.calm ? 0 : time, stride);
      person.model.group.position.y += mount.model.seat - SEAT;
      person.model.group.position.z = -0.08;
    } else person.model.group.position.z = 0;

    const lit = Math.max(0, (pose.glow ?? 0.3) - 0.3) * 0.6;
    const tint = pose.tint ?? '#ffffff';
    for (const mini of [person, mount]) {
      // In a blackout everyone is a silhouette.
      mini?.shade(shadeOf(tint, LIGHT * (1 - 0.85 * dark)), lit * (1 - dark));
    }
  }

  dispose(): void {
    for (const id of [...this.spots.keys()]) this.dismiss(id);
  }

  private spot(id: string): Spot {
    let spot = this.spots.get(id);
    if (!spot) {
      const root = new THREE.Group();
      const turned = new THREE.Group();
      root.add(turned);
      this.scene.add(root);
      spot = {
        root,
        turned,
        yaw: 0,
        stride: 0,
        seenAt: this.time,
        person: null,
        mount: null,
        stable: new Map(),
      };
      this.spots.set(id, spot);
    }
    return spot;
  }

  private dismiss(id: string): void {
    const spot = this.spots.get(id);
    if (!spot) return;
    spot.root.removeFromParent();
    spot.person?.free();
    for (const mount of spot.stable.values()) mount.free();
    this.spots.delete(id);
  }

  private dress(spot: Spot, pose: CastPose): Miniature<Figure3d> {
    const { characterId, team } = pose;
    const key = `${characterId}:${team}`;
    if (spot.person?.key !== key) {
      spot.person?.mini.model.group.removeFromParent();
      spot.person?.free();
      spot.person = make(key, FIGURES[characterId], team);
      spot.turned.add(spot.person.mini.model.group);
    }
    return spot.person.mini;
  }

  private saddle(spot: Spot, pose: CastPose): Miniature<Mount3d> | null {
    const { mountId, team } = pose;
    const key = mountId ? `${mountId}:${team}` : null;
    if ((spot.mount?.key ?? null) !== key) {
      spot.mount?.mini.model.group.removeFromParent();
      spot.mount = null;
      if (mountId && key) {
        // Kept once built: mounts are lost and found again all match long.
        const mount =
          spot.stable.get(key) ?? make(key, MOUNTS_3D[mountId], team);
        spot.stable.set(key, mount);
        spot.turned.add(mount.mini.model.group);
        spot.mount = mount;
      }
    }
    return spot.mount?.mini ?? null;
  }
}

/** Builds a miniature that knows how to give back all it was made of. */
function make<T extends { readonly group: THREE.Group }>(
  key: string,
  build: (shop: Workshop) => T,
  team: number,
): Made<T> {
  const things: { dispose(): void }[] = [];
  const mini = miniature(
    build,
    (thing) => {
      things.push(thing);
      return thing;
    },
    team,
  );
  return {
    key,
    mini,
    free: () => {
      for (const thing of things) thing.dispose();
    },
  };
}

const shade = new THREE.Color();
const shadeOf = (tint: string, light: number) =>
  shade.set(tint).multiplyScalar(light);
