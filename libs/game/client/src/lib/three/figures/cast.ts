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
const SEAT = 0.6;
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

/** One player's place: what moves, tips and turns, whoever stands on it. */
interface Spot {
  readonly root: THREE.Group;
  readonly turned: THREE.Group;
  yaw: number;
  stride: number;
  person: { key: string; mini: Miniature<Figure3d> } | null;
  mount: { key: string; mini: Miniature<Mount3d> } | null;
}

/** The players of an arena as 3D models, on foot or riding. */
export class Cast {
  private readonly spots = new Map<string, Spot>();
  private readonly people = new Map<string, Miniature<Figure3d>>();
  private readonly mounts = new Map<string, Miniature<Mount3d>>();
  private readonly seen = new Set<string>();
  private time = 0;
  private dt = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly own: Workshop['own'],
    private readonly calm: boolean,
  ) {}

  begin(time: number, dt: number): void {
    this.time = time;
    this.dt = dt;
    this.seen.clear();
  }

  /** Hides whoever was not placed since `begin`. */
  end(): void {
    for (const [id, { root }] of this.spots) root.visible = this.seen.has(id);
  }

  place(id: string, pose: CastPose, dark: number): void {
    const { time, dt } = this;
    this.seen.add(id);
    const spot = this.spot(id);
    const { root, turned } = spot;
    const [sx, sy] = pose.scale ?? [1, 1];
    root.position.set(...pose.at);
    root.rotation.z = pose.turn ?? 0;
    root.scale.set(sx * SIZE, sy * SIZE, sx * SIZE);

    // The short way round to where it faces.
    const to = TURN[pose.facing];
    const away = Math.atan2(Math.sin(to - spot.yaw), Math.cos(to - spot.yaw));
    spot.yaw += this.calm ? away : away * (1 - Math.exp(-dt * 16));
    turned.rotation.y = spot.yaw;

    const person = this.dress(spot, id, pose);
    const mount = this.saddle(spot, id, pose);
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

  private spot(id: string): Spot {
    let spot = this.spots.get(id);
    if (!spot) {
      const root = new THREE.Group();
      const turned = new THREE.Group();
      root.add(turned);
      this.scene.add(root);
      spot = { root, turned, yaw: 0, stride: 0, person: null, mount: null };
      this.spots.set(id, spot);
    }
    return spot;
  }

  private dress(spot: Spot, id: string, pose: CastPose): Miniature<Figure3d> {
    const { characterId, team } = pose;
    const key = `${id}:${characterId}:${team}`;
    if (spot.person?.key !== key) {
      spot.person?.mini.model.group.removeFromParent();
      let mini = this.people.get(key);
      if (!mini) {
        mini = miniature(FIGURES[characterId], this.own, team);
        this.people.set(key, mini);
      }
      spot.turned.add(mini.model.group);
      spot.person = { key, mini };
    }
    return spot.person.mini;
  }

  private saddle(
    spot: Spot,
    id: string,
    pose: CastPose,
  ): Miniature<Mount3d> | null {
    const { mountId, team } = pose;
    const key = mountId ? `${id}:${mountId}:${team}` : null;
    if ((spot.mount?.key ?? null) !== key) {
      spot.mount?.mini.model.group.removeFromParent();
      spot.mount = null;
      if (mountId && key) {
        let mini = this.mounts.get(key);
        if (!mini) {
          mini = miniature(MOUNTS_3D[mountId], this.own, team);
          this.mounts.set(key, mini);
        }
        spot.turned.add(mini.model.group);
        spot.mount = { key, mini };
      }
    }
    return spot.mount?.mini ?? null;
  }
}

const shade = new THREE.Color();
const shadeOf = (tint: string, light: number) =>
  shade.set(tint).multiplyScalar(light);
