import {
  BLOCK_BURN_TICKS,
  BOMB_FUSE_TICKS,
  CharacterId,
  DEATH_TICKS,
  Direction,
  findMap,
  flightPosition,
  GameEvent,
  GameState,
  hasBombOut,
  isDashing,
  isDecided,
  MountId,
  pizzaioloPose,
  Player,
  playerColor,
} from '@libs/game-core';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  CHARACTER_HEADROOM,
  colorSlot,
  FRAME_CHEER,
  FRAME_PLACE,
  FRAME_SCARED,
  MOUNTED_HEADROOM,
} from '../characters/cartoon/ink';
import {
  CHARACTER_TILE,
  paintCharacterInTile,
} from '../characters/paint-character';
import { previewTextures } from '../preview/arena-preview';
import { eggStage } from '../skins/egg-stage';
import {
  ALARM_SUFFIX,
  alarmAt,
  ARENA_THEMES,
  ArenaMoment,
  blackoutAt,
  PIZZA_TARGET_TEXTURE,
  PIZZA_TEXTURE,
  PIZZAIOLO_TEXTURE,
  sweepAt,
  themeTextures,
  tileTextureKey,
  tileVariantKey,
} from '../skins/hd/themes';
import { TEXTURE } from '../skins/texture-keys';
import { Cast, CastPose } from './figures/cast';
import { ItemProps } from './figures/item-props';
import { roomReflection } from './reflection';
import { solidLook, SolidLook, WORLD_LOOKS, WorldId } from './world-looks';

const WALK_CYCLE = [1, 0, 2, 0];
/** How far items tip towards the camera: more than people do. */
const ITEM_LEAN = 0.72;
/** Height of the border wall, where outsiders stand. */
const WALL_TOP = 0.78;
/** Height of a pillar or a crate. */
const SOLID = 0.86;
/** A figure's side on foot, in cells. */
const FIGURE = 1.5;
/** How much of the camera's tilt a model leans back by: its face shows, its feet stay down. */
const MODEL_LEAN = 0.34;
/** Pixels a figure is painted at. */
const FIGURE_PIXELS = 192;
/** Theme paintings are 64 units: four times that stays sharp up close. */
const TILE_RESOLUTION = 3;
const PARTICLES = 700;
const CHIPS = 120;
const FIRE_PER_FLAME = 3;
const SCARE_FUSE = Math.round(BOMB_FUSE_TICKS * 0.55);
const PLACE_TICKS = 14;
/** The outsiders' charcoal suit, no team's own. */
const OUTSIDER_TEAM = 1;
/** Frames in a row under this rate before the picture gives up some sharpness. */
const SLOW_FRAME = 1 / 36;
const SLOW_FRAMES = 40;

type Lit = THREE.MeshStandardMaterial;

interface BombView {
  group: THREE.Group;
  ball: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  spark: THREE.Sprite;
}

interface Chip {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  spin: number;
  left: number;
}

export interface FigurePose {
  characterId: CharacterId;
  facing: Direction;
  frame: number;
  team: number;
  mountId?: MountId | null;
}

export interface WorldOptions {
  /** Which look to build; the state's own arena when absent. */
  world?: WorldId;
  /** No shaking, no sparks drifting by. */
  calm?: boolean;
  /** Players, mounts and items as 3D models instead of their paintings. */
  models?: boolean;
}

/** A deterministic stream, so the ground looks the same on every visit. */
function stream(seed: number): () => number {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

/**
 * The arena in three dimensions: draws a versus {@link GameState} with the
 * game's own paintings — the theme's tiles become the faces of the blocks,
 * the characters stand up in the scene as cut-outs. It holds no rule and no
 * input: whoever owns it calls `sync` with the state, then `render`.
 *
 * One cell is one unit; the cell `(col, row)` is centred on `x(col), z(row)`.
 */
export class ArenaWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 90);
  width = 1;
  height = 1;

  private readonly gl: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly owned: { dispose(): void }[] = [];
  private readonly calm: boolean;
  private readonly world: WorldId | undefined;
  private readonly cast: Cast | null;
  private readonly props: ItemProps | null = null;
  private reflection: THREE.Texture | null = null;

  private readonly sky = new THREE.HemisphereLight('#dbe4f2', '#4a3526', 1);
  private readonly sun = new THREE.DirectionalLight('#f3efe6', 1);
  private readonly flashes: THREE.PointLight[] = [];

  /** Everything built for one round: dropped and rebuilt with the next. */
  private round = new THREE.Group();
  private built: GameState | null = null;
  private tiles: string[] = [];
  private solids = new Map<string, THREE.InstancedMesh>();
  private alarmed = false;
  private moment: ArenaMoment | null = null;
  private dark = 0;

  private readonly figures = new Map<string, THREE.Mesh>();
  private readonly cards = new Map<string, THREE.Mesh>();
  private readonly decals = new Map<string, THREE.Mesh>();
  private readonly bombs: BombView[] = [];
  private readonly fire: THREE.Sprite[] = [];
  private readonly burning: THREE.InstancedMesh;
  private readonly sweep: THREE.Mesh;
  private readonly rain: THREE.LineSegments;
  private pizzaiolo: THREE.Mesh | null = null;

  private readonly particles: THREE.Points;
  private readonly particleSpeed = new Float32Array(PARTICLES * 3);
  private readonly particleLeft = new Float32Array(PARTICLES);
  private nextParticle = 0;
  private readonly chipMesh: THREE.InstancedMesh;
  private readonly chips: Chip[] = [];
  private nextChip = 0;

  private readonly placedAt = new Map<string, number>();
  private lastTick = -1;
  private shake = 0;
  private ratio: number;
  private slow = 0;
  private frames = 0;
  private readonly eye = new THREE.Vector3(0, 14, 9);
  private readonly target = new THREE.Vector3();

  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();

  private readonly card = this.own(
    new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
  );
  private readonly flat = this.own(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  );
  private readonly boxShape = this.own(
    new RoundedBoxGeometry(0.93, SOLID, 0.93, 3, 0.06),
  );
  private readonly borderShape = this.own(
    new RoundedBoxGeometry(0.99, WALL_TOP, 0.99, 3, 0.05),
  );
  private readonly dot: THREE.Texture;

  /** Throws when the browser has no WebGL to give. */
  constructor(canvas: HTMLCanvasElement, options: WorldOptions = {}) {
    this.calm = options.calm ?? false;
    this.world = options.world;
    this.cast = options.models
      ? this.own(new Cast(this.scene, this.calm))
      : null;
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches;
    this.ratio = Math.min(globalThis.devicePixelRatio || 1, coarse ? 1.5 : 2);
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.15;

    this.sun.position.set(-8, 14, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -13,
      right: 13,
      top: 13,
      bottom: -13,
      near: 1,
      far: 40,
    });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sky, this.sun, this.round);
    for (let i = 0; i < 3; i++) {
      const flash = new THREE.PointLight('#ff7a2a', 0, 7, 1.6);
      this.flashes.push(flash);
      this.scene.add(flash);
    }

    this.dot = this.canvasTexture(64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });

    if (options.models)
      this.props = new ItemProps(
        this.scene,
        {
          own: (thing) => this.own(thing),
          environment: this.roomReflection(),
        },
        this.dot,
      );

    this.burning = this.instances(
      this.boxShape,
      this.own(
        new THREE.MeshStandardMaterial({
          color: '#5a2a12',
          emissive: '#ff6a20',
          emissiveIntensity: 1,
        }),
      ),
      64,
    );
    this.chipMesh = this.instances(
      this.own(new THREE.BoxGeometry(0.2, 0.1, 0.14)),
      this.own(new THREE.MeshStandardMaterial({ color: '#a8672f' })),
      CHIPS,
    );
    for (let i = 0; i < CHIPS; i++)
      this.chips.push({
        at: new THREE.Vector3(0, -9, 0),
        speed: new THREE.Vector3(),
        spin: 0,
        left: 0,
      });
    this.particles = this.buildParticles();
    this.sweep = new THREE.Mesh(
      this.own(new THREE.BoxGeometry(1, 0.05, 0.06)),
      this.own(
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.9) }),
      ),
    );
    this.sweep.visible = false;
    this.rain = this.buildRain();
    this.scene.add(this.sweep, this.rain);

    this.composer = new EffectComposer(
      this.gl,
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: 4,
      }),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.55, 0.92),
    );
    this.composer.addPass(new OutputPass());
  }

  // ── What the owner calls ───────────────────────────────────────────────

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.gl.setPixelRatio(this.ratio);
    this.gl.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(this.width, this.height);
  }

  /** Where the camera wants to be; it glides there, or jumps on the first call. */
  look(eye: THREE.Vector3, target: THREE.Vector3, dt: number): void {
    const first = this.frames === 0 || this.calm;
    const k = first ? 1 : 1 - Math.exp(-dt * 3.2);
    this.eye.lerp(eye, k);
    this.target.lerp(target, k);
  }

  /**
   * The match's camera: over the arena, leaning back, as near as shows the
   * whole border inside the 15 : 13 box the page lays out for it.
   */
  overview(state: GameState): [THREE.Vector3, THREE.Vector3] {
    const halfW = state.cols / 2;
    const halfH = state.rows / 2;
    const box = Math.min(1, (this.height * (15 / 13)) / this.width);
    const target = new THREE.Vector3(0, 0, 0);
    const eye = new THREE.Vector3();
    const probe = this.camera.clone();
    const corners = [
      [-halfW, WALL_TOP, -halfH],
      [halfW, WALL_TOP, -halfH],
      [-halfW, 0, halfH],
      [halfW, 0, halfH],
    ];
    const fits = (d: number): boolean => {
      eye.set(0, d * 0.93, d * 0.37);
      let top = -Infinity;
      let bottom = Infinity;
      let side = 0;
      const measure = () => {
        probe.position.copy(eye).add(target);
        probe.lookAt(target);
        probe.updateMatrixWorld();
        top = -Infinity;
        bottom = Infinity;
        side = 0;
        for (const [x = 0, y = 0, z = 0] of corners) {
          this.v.set(x, y, z).project(probe);
          top = Math.max(top, this.v.y);
          bottom = Math.min(bottom, this.v.y);
          side = Math.max(side, Math.abs(this.v.x));
        }
      };
      // The near edge is bigger on screen: slide the aim until both ends match.
      target.z = 0;
      for (let i = 0; i < 6; i++) {
        measure();
        target.z -=
          ((top + bottom) / 2) *
          d *
          Math.tan((this.camera.fov * Math.PI) / 360);
      }
      measure();
      return top < 0.97 && bottom > -0.97 && side < 0.985 * box;
    };
    let near = 5;
    let far = 80;
    for (let i = 0; i < 18; i++) {
      const middle = (near + far) / 2;
      if (fits(middle)) far = middle;
      else near = middle;
    }
    fits(far);
    return [eye.clone().add(target), target.clone()];
  }

  /** Makes the scene match `state`; `events` is what happened since the last call. */
  sync(
    state: GameState,
    events: readonly GameEvent[],
    time: number,
    dt: number,
  ): void {
    if (state !== this.built) this.build(state);
    if (state.tick < this.lastTick) this.placedAt.clear();
    this.lastTick = state.tick;
    this.react(state, events);
    this.syncMoment(state, time);
    this.syncTiles(state);
    this.syncBurning(state);
    this.cast?.begin(time, dt, this.pitch() * MODEL_LEAN);
    this.syncFigures(state);
    this.cast?.end();
    this.syncItems(state, time);
    this.syncBombs(state, time);
    this.syncFire(state, time);
    this.syncPizzas(state);
    this.moveParticles(dt);
  }

  /**
   * Has the graphics card get ready for `state` in the background, so the
   * first frame does not hold the page up.
   */
  async warm(state: GameState): Promise<void> {
    this.sync(state, [], 0, 0);
    const target = this.gl.getRenderTarget();
    // The programs depend on where they draw: the composer's own buffer.
    this.gl.setRenderTarget(this.composer.readBuffer);
    const ready = this.gl.compileAsync(this.scene, this.camera);
    this.gl.setRenderTarget(target);
    await ready;
  }

  render(dt: number): void {
    this.shake *= Math.exp(-dt * 7);
    const jolt = this.calm ? 0 : this.shake;
    this.camera.position.set(
      this.eye.x + (Math.random() - 0.5) * jolt,
      this.eye.y + (Math.random() - 0.5) * jolt,
      this.eye.z,
    );
    this.camera.lookAt(this.target);
    const far = this.eye.distanceTo(this.target);
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      fog.near = far + 3;
      fog.far = far + 20;
    }
    this.composer.render();
    this.frames++;
    this.easeOff(dt);
  }

  dispose(): void {
    this.dropRound();
    for (const texture of this.textures.values()) texture.dispose();
    for (const mesh of [
      ...this.figures.values(),
      ...this.cards.values(),
      ...this.decals.values(),
    ])
      (mesh.material as THREE.Material).dispose();
    for (const thing of this.owned) thing.dispose();
    this.composer.dispose();
    this.gl.dispose();
    // Browsers keep only a handful of contexts: give this one back now.
    this.gl.forceContextLoss();
  }

  // ── Pieces the title screen borrows ────────────────────────────────────

  /** A character's painting, once per pose. */
  figureTexture(pose: FigurePose): THREE.Texture {
    const mountId = pose.mountId ?? null;
    const pixels = FIGURE_PIXELS;
    const key = `figure:${pose.characterId}:${pose.facing}:${pose.frame}:${pose.team}:${mountId}`;
    return this.texture(key, () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = pixels;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(pixels / CHARACTER_TILE, pixels / CHARACTER_TILE);
        ctx.lineJoin = ctx.lineCap = 'round';
        paintCharacterInTile(ctx, {
          characterId: pose.characterId,
          facing: pose.facing,
          frame: pose.frame,
          slot: pose.team,
          mountId,
        });
      }
      return canvas;
    });
  }

  makeBomb(): BombView {
    const group = new THREE.Group();
    const ball = new THREE.Mesh(
      this.own(new THREE.SphereGeometry(0.36, 28, 20)),
      this.own(
        new THREE.MeshPhysicalMaterial({
          color: '#1b1e29',
          roughness: 0.25,
          clearcoat: 1,
          clearcoatRoughness: 0.15,
          emissive: '#ff3300',
          emissiveIntensity: 0,
        }),
      ),
    );
    ball.position.y = 0.38;
    ball.castShadow = true;
    const cap = new THREE.Mesh(
      this.own(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 14)),
      this.own(new THREE.MeshStandardMaterial({ color: '#5f5c5d' })),
    );
    cap.position.set(0.1, 0.75, 0);
    cap.rotation.z = -0.25;
    const fuse = new THREE.Mesh(
      this.own(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.11, 0.78, 0),
            new THREE.Vector3(0.16, 0.93, 0),
            new THREE.Vector3(0.28, 0.98, 0),
          ]),
          8,
          0.025,
          6,
        ),
      ),
      this.own(new THREE.MeshStandardMaterial({ color: '#d9c3a0' })),
    );
    const spark = this.glow();
    spark.material.color.setRGB(3, 1.3, 0.35);
    spark.position.set(0.28, 0.99, 0);
    group.add(ball, cap, fuse, spark);
    this.scene.add(group);
    return { group, ball, spark };
  }

  /** The bomb breathes, faster and redder as its fuse runs out. */
  burnFuse(bomb: BombView, fuse: number, time: number): void {
    const last = fuse < BOMB_FUSE_TICKS / 3;
    const wave = Math.sin(time * (last ? 26 : 11));
    bomb.ball.scale.set(1 + wave * 0.05, 1 - wave * 0.05, 1 + wave * 0.05);
    bomb.ball.material.emissiveIntensity = last ? 0.1 + wave * 0.1 : 0;
    bomb.spark.scale.setScalar(0.34 + Math.sin(time * 41) * 0.1);
  }

  ember(x: number, y: number, z: number, speed: number, seconds: number): void {
    const i = this.nextParticle++ % PARTICLES;
    this.particles.geometry.getAttribute('position').setXYZ(i, x, y, z);
    this.particleSpeed.set(
      [
        (Math.random() - 0.5) * speed,
        Math.random() * speed + 0.5,
        (Math.random() - 0.5) * speed,
      ],
      i * 3,
    );
    this.particleLeft[i] = seconds;
  }

  /** The skin's wooden crate, sharp enough for a close-up. */
  crateMaterial(): Lit {
    return this.own(
      new THREE.MeshStandardMaterial({
        map: this.texture('wood', () => paintWood()),
        roughness: 0.75,
      }),
    );
  }

  /** A soft-lit room for glossy things to reflect. */
  roomReflection(): THREE.Texture {
    return (this.reflection ??= roomReflection(this.gl, (thing) =>
      this.own(thing),
    ));
  }

  own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  // ── Building a round ───────────────────────────────────────────────────

  private x(col: number): number {
    return col - ((this.built?.cols ?? 15) - 1) / 2;
  }

  private z(row: number): number {
    return row - ((this.built?.rows ?? 13) - 1) / 2;
  }

  private dropRound(): void {
    this.scene.remove(this.round);
    this.round.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh)
        for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
    });
    this.round = new THREE.Group();
    this.solids.clear();
    this.pizzaiolo = null;
  }

  private build(state: GameState): void {
    this.dropRound();
    this.scene.add(this.round);
    this.built = state;
    this.tiles = [];
    this.lastTick = -1;
    this.moment = this.world
      ? null
      : (ARENA_THEMES[state.mapId]?.moment ?? null);
    for (const mesh of [
      ...this.figures.values(),
      ...this.cards.values(),
      ...this.decals.values(),
    ])
      mesh.visible = false;

    const look = WORLD_LOOKS[this.world ?? state.mapId];
    this.scene.background = new THREE.Color(look.air);
    this.scene.fog = new THREE.Fog(look.air, 17, 34);
    (this.chipMesh.material as Lit).color.set(look.block.body);
    const ground = new THREE.Mesh(
      this.flat,
      new THREE.MeshStandardMaterial({ color: look.ground, roughness: 1 }),
    );
    ground.scale.set(120, 1, 120);
    ground.position.y = -0.03;
    ground.receiveShadow = true;

    const floor = new THREE.Mesh(
      this.flat,
      new THREE.MeshStandardMaterial({
        map: this.texture(`floor:${this.world ?? state.mapId}`, () =>
          this.paintFloor(state),
        ),
        roughness: this.moment?.kind === 'rain' ? 0.35 : 0.8,
      }),
    );
    floor.scale.set(state.cols, 1, state.rows);
    floor.receiveShadow = true;
    this.round.add(ground, floor);

    const spot = this.world ? undefined : findMap(state.mapId).pizzaiolo;
    if (spot) {
      this.pizzaiolo = new THREE.Mesh(
        this.card,
        new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.1 }),
      );
      // Up on the wall, over his window: flat against it the crates hide him.
      this.pizzaiolo.scale.set(2.2, 1.25, 1);
      this.pizzaiolo.position.set(
        this.x(spot[0]) + 0.5,
        WALL_TOP,
        this.z(spot[1]) + 0.4,
      );
      this.pizzaiolo.rotation.x = -0.85;
      this.round.add(this.pizzaiolo);
    }
  }

  /** The art of the arena in play, whichever look it wears. */
  private paint(state: GameState, key: string): HTMLCanvasElement | undefined {
    if (this.world) return undefined;
    return (
      themeTextures(document, state.mapId, TILE_RESOLUTION).get(key) ??
      previewTextures(document, state.mapId).get(key)
    );
  }

  private paintFloor(state: GameState): HTMLCanvasElement {
    const side = 128;
    const canvas = document.createElement('canvas');
    canvas.width = state.cols * side;
    canvas.height = state.rows * side;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const random = stream(7);
    for (let row = 0; row < state.rows; row++) {
      for (let col = 0; col < state.cols; col++) {
        const [x, y] = [col * side, row * side];
        const key = tileVariantKey(
          state.mapId,
          TEXTURE.floor,
          col,
          row,
          (k) => !!this.paint(state, k),
        );
        const tile = this.paint(state, key);
        if (tile) {
          ctx.drawImage(tile, x, y, side, side);
          if ((col + row) % 2) {
            ctx.fillStyle = 'rgba(0,0,0,0.08)';
            ctx.fillRect(x, y, side, side);
          }
          continue;
        }
        const v = 72 + ((col + row) % 2 ? 0 : 5) + random() * 4;
        ctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 6})`;
        ctx.fillRect(x, y, side, side);
        ctx.strokeStyle = 'rgba(12,16,22,0.6)';
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, side, side);
        for (let i = 0; i < 24; i++) {
          ctx.fillStyle = `rgba(${random() > 0.5 ? '255,255,255' : '0,0,0'},${random() * 0.06})`;
          ctx.beginPath();
          ctx.arc(
            x + random() * side,
            y + random() * side,
            1 + random() * 4,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    }
    return canvas;
  }

  /** The solid cells, one instanced mesh per painting, rebuilt when a tile changes. */
  private syncTiles(state: GameState): void {
    const burning = new Set(
      state.burningBlocks.map((b) => b.row * state.cols + b.col),
    );
    const solid = (col: number, row: number) => {
      const i = row * state.cols + col;
      return state.tiles[i] !== 'empty' && !burning.has(i);
    };
    const look = WORLD_LOOKS[this.world ?? state.mapId];
    let changed = false;
    const keys = state.tiles.map((tile, i) => {
      const col = i % state.cols;
      const row = Math.floor(i / state.cols);
      const base = tileTextureKey(state, col, row, tile, solid);
      const key = base.startsWith(TEXTURE.floor)
        ? ''
        : tileVariantKey(
            state.mapId,
            base,
            col,
            row,
            (k) => !!this.paint(state, k),
          );
      if (key !== this.tiles[i]) changed = true;
      return key;
    });
    if (!changed) return;
    this.tiles = keys;
    const cells = new Map<string, number[]>();
    keys.forEach((key, i) => {
      if (key) cells.set(key, [...(cells.get(key) ?? []), i]);
    });
    for (const mesh of this.solids.values()) mesh.count = 0;
    for (const [key, list] of cells) {
      const solidOf = solidLook(look, key);
      if (!solidOf) continue;
      let mesh = this.solids.get(key);
      if (!mesh) {
        mesh = this.buildSolid(state, key, solidOf);
        this.solids.set(key, mesh);
        this.round.add(mesh);
      }
      const border = solidOf === look.border;
      const height = (border ? WALL_TOP : SOLID) / 2;
      list.forEach((i, n) =>
        mesh.setMatrixAt(
          n,
          this.m.makeTranslation(
            this.x(i % state.cols),
            height,
            this.z(Math.floor(i / state.cols)),
          ),
        ),
      );
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private buildSolid(
    state: GameState,
    key: string,
    look: SolidLook,
  ): THREE.InstancedMesh {
    const border = look === WORLD_LOOKS[this.world ?? state.mapId].border;
    const wood = key.startsWith(TEXTURE.block) && !this.themed(state, key);
    const plain = () =>
      new THREE.MeshStandardMaterial({ color: look.body, roughness: 0.75 });
    const painted = (crop = look.crop ?? 0) => {
      const map = this.solidTexture(state, key, look, crop);
      if (!map) return plain();
      return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.7,
        ...(look.glow
          ? {
              emissive: '#ffffff',
              emissiveMap: map,
              emissiveIntensity: look.glow,
            }
          : {}),
      });
    };
    let geometry: THREE.BufferGeometry = border
      ? this.borderShape
      : this.boxShape;
    let material: THREE.Material | THREE.Material[];
    if (wood) {
      material = new THREE.MeshStandardMaterial({
        map: this.texture('wood', () => paintWood()),
        roughness: 0.75,
      });
    } else if (look.shape === 'barrel') {
      geometry = this.shape(
        'barrel',
        () => new THREE.CylinderGeometry(0.4, 0.4, SOLID, 24),
      );
      const wrap = new THREE.MeshStandardMaterial({
        map: this.texture('barrel', paintBarrel),
        roughness: 0.4,
        metalness: 0.2,
      });
      const lid = new THREE.MeshStandardMaterial({
        map: this.texture('barrel-lid', paintBarrelLid),
        roughness: 0.4,
      });
      material = [wrap, lid, lid];
    } else if (look.shape === 'tires') {
      geometry = this.shape('tires', tireStack);
      const rubber = new THREE.MeshStandardMaterial({
        color: look.body,
        roughness: 0.9,
      });
      material = [
        rubber,
        new THREE.MeshStandardMaterial({
          map: this.texture('tire-top', paintTireTop),
          roughness: 0.6,
        }),
      ];
    } else if (look.shape === 'planter') {
      geometry = this.shape('planter', planter);
      material = [
        plain(),
        new THREE.MeshStandardMaterial({
          color: '#3f7f35',
          roughness: 1,
          flatShading: true,
        }),
      ];
    } else {
      // right, left, top, bottom, front, back. The border shows its painting
      // to the players on the front; everything else wears it on top as well.
      const face = painted();
      const body = plain();
      material = border
        ? [body, body, body, body, face, body]
        : [
            key.startsWith(TEXTURE.block) ? face : body,
            key.startsWith(TEXTURE.block) ? face : body,
            this.themed(state, key) ? face : body,
            body,
            face,
            body,
          ];
    }
    return this.instances(
      geometry,
      material,
      state.cols * state.rows,
      this.round,
    );
  }

  private themed(state: GameState, key: string): boolean {
    return (
      !this.world &&
      themeTextures(document, state.mapId, TILE_RESOLUTION).has(key)
    );
  }

  /** A tile's painting as the face of a solid: trimmed, on its body colour. */
  private solidTexture(
    state: GameState,
    key: string,
    look: SolidLook,
    crop: number,
  ): THREE.Texture | null {
    const tile = this.paint(state, key);
    if (!tile) return null;
    return this.texture(`solid:${state.mapId}:${key}`, () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 192;
      const ctx = canvas.getContext('2d');
      if (!ctx) return canvas;
      ctx.fillStyle = look.body;
      ctx.fillRect(0, 0, 192, 192);
      const cut = tile.width * crop;
      ctx.drawImage(
        tile,
        cut,
        cut,
        tile.width - 2 * cut,
        tile.height - 2 * cut,
        0,
        0,
        192,
        192,
      );
      return canvas;
    });
  }

  private readonly shapes = new Map<string, THREE.BufferGeometry>();

  private shape(
    key: string,
    make: () => THREE.BufferGeometry,
  ): THREE.BufferGeometry {
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = this.own(make());
      this.shapes.set(key, shape);
    }
    return shape;
  }

  // ── Keeping up with the match ──────────────────────────────────────────

  private syncMoment(state: GameState, time: number): void {
    const look = WORLD_LOOKS[this.world ?? state.mapId];
    this.dark = blackoutAt(this.moment, state.tick);
    const light = 1 - 0.93 * this.dark;
    const sweep = sweepAt(this.moment, state.tick);
    const alarmed = sweep !== null || alarmAt(this.moment, state.tick);
    this.sky.intensity = look.sky * light;
    this.sun.intensity = look.sun * light;
    this.sky.color.set(alarmed ? '#ff9aa8' : '#dbe4f2');
    this.sweep.visible = sweep !== null;
    if (sweep !== null) {
      this.sweep.scale.x = state.cols;
      this.sweep.position.set(0, SOLID + 0.1, (sweep - 0.5) * (state.rows + 1));
    }
    this.rain.visible = this.moment?.kind === 'rain' && !this.calm;
    if (this.rain.visible) this.rain.position.y = -((time * 14) % 8);

    if (alarmed !== this.alarmed) {
      this.alarmed = alarmed;
      // Screens and the eye have an alarm look: the same faces, repainted.
      for (const [key, mesh] of this.solids) {
        const other = `${key}${ALARM_SUFFIX}`;
        if (!this.paint(state, other)) continue;
        const solid = solidLook(look, key);
        if (!solid) continue;
        const map = this.solidTexture(
          state,
          alarmed ? other : key,
          solid,
          solid.crop ?? 0,
        );
        for (const m of [mesh.material].flat() as Lit[])
          if (m.map) {
            m.map = map;
            if (m.emissiveMap) m.emissiveMap = map;
          }
      }
    }
  }

  private syncBurning(state: GameState): void {
    state.burningBlocks.slice(0, 64).forEach((b, i) => {
      const life = 0.45 + 0.55 * (b.ticksLeft / BLOCK_BURN_TICKS);
      this.burning.setMatrixAt(
        i,
        this.m.compose(
          this.v.set(this.x(b.col), (SOLID / 2) * life, this.z(b.row)),
          this.q.identity(),
          this.s.setScalar(life),
        ),
      );
    });
    this.burning.count = Math.min(64, state.burningBlocks.length);
    this.burning.instanceMatrix.needsUpdate = true;
  }

  private syncFigures(state: GameState): void {
    const seen = new Set<string>();
    for (const player of state.players) {
      if (
        !player.alive &&
        (player.diedAtTick === null ||
          state.tick - player.diedAtTick >= DEATH_TICKS)
      )
        continue;
      seen.add(player.id);
      this.posePlayer(state, player);
    }
    for (const outsider of state.outsiders) {
      const id = `outsider:${outsider.id}`;
      seen.add(id);
      const frame = outsider.moving
        ? (WALK_CYCLE[Math.floor(state.tick / 8) % 4] ?? 0)
        : 0;
      const pose = {
        characterId: outsider.characterId,
        facing: outsider.facing,
        frame,
        team: OUTSIDER_TEAM,
      };
      const bob = outsider.moving
        ? 0
        : Math.abs(Math.sin(state.tick * 0.06)) * 0.06;
      this.stand(id, {
        ...pose,
        at: [this.x(outsider.x), WALL_TOP + bob, this.z(outsider.y) - 0.05],
        glow: 0.32,
      });
    }
    for (const [id, mesh] of this.figures) mesh.visible = seen.has(id);
  }

  private posePlayer(state: GameState, player: Player): void {
    const { tick } = state;
    const team = colorSlot(playerColor(player));
    let [x, y] = [player.x, player.y];
    let lift = 0;
    let turn = 0;
    let facing = player.facing;
    let frame = player.moving
      ? (WALK_CYCLE[Math.floor(tick / 8) % 4] ?? 0)
      : player.mountId
        ? ([0, 3, 4, 3][Math.floor(tick / 20) % 4] ?? 0)
        : 0;
    let [sx, sy] = [1, 1];
    let tint = '#ffffff';
    let glow = 0.3;

    if (!player.alive) {
      // A white flash, then onto the back, then gone.
      const elapsed = tick - (player.diedAtTick ?? tick);
      const t = elapsed / DEATH_TICKS;
      const fall = Math.min(1, t * 2.2);
      facing = 'down';
      frame = FRAME_SCARED;
      turn = 1.5 * (1 - (1 - fall) ** 2);
      lift = 0.1;
      const left = t < 0.7 ? 1 : Math.max(0.01, 1 - (t - 0.7) / 0.3);
      sx = sy = left;
      if (elapsed < 5) glow = 3;
    } else if (player.flight) {
      const [fx, fy, arc] = flightPosition(state, player.flight, tick);
      [x, y] = [fx, fy];
      lift = arc * 1.1;
      turn = (tick - player.flight.startTick) * 0.24;
      frame = 0;
    } else if (player.carriedBy) {
      const [up, back] = this.overhead(1.15);
      lift = up;
      y += back;
      turn = Math.sin(tick * 0.6) * 0.18;
      frame = WALK_CYCLE[Math.floor(tick / 5) % 4] ?? 0;
      sx = sy = 0.9;
    } else if (tick < player.stunnedUntilTick) {
      turn = Math.sin(tick * 0.5) * 0.25;
      frame = 0;
    } else if (player.jump) {
      const { startTick, endTick } = player.jump;
      const t = (tick - startTick) / Math.max(1, endTick - startTick);
      lift = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 1.1;
    } else if (isDashing(state, player)) {
      const side =
        player.facing === 'left' ? 1 : player.facing === 'right' ? -1 : 0;
      turn = side * 0.12 + Math.sin(tick * 1.3) * 0.04;
      [sx, sy] = [1.05, 0.97];
    } else if (!player.mountId) {
      const placed = tick - (this.placedAt.get(player.id) ?? -PLACE_TICKS);
      const last =
        isDecided(state) && state.players.filter((p) => p.alive).length === 1;
      if (last) {
        frame = FRAME_CHEER;
        lift = Math.abs(Math.sin(tick * 0.2)) * 0.22;
      } else if (placed >= 0 && placed < PLACE_TICKS) {
        frame = FRAME_PLACE;
        const squash = (1 - placed / PLACE_TICKS) * 0.14;
        [sx, sy] = [1 + squash, 1 - squash];
      } else if (
        !player.moving &&
        state.bombs.some(
          (b) =>
            b.fuse < SCARE_FUSE &&
            Math.abs(b.col - Math.round(player.x)) <= 1 &&
            Math.abs(b.row - Math.round(player.y)) <= 1,
        )
      ) {
        frame = FRAME_SCARED;
        turn = Math.sin(tick * 1.6) * 0.05;
      } else if (!player.moving) {
        sy = 1 + Math.sin(tick * 0.16) * 0.015;
      }
    }
    if (player.alive && tick < player.vestUntilTick) {
      tint = Math.floor(tick / 4) % 2 ? '#7ff5e2' : '#ffffff';
      glow = 0.6;
    } else if (player.alive && tick < player.shieldedUntilTick) {
      glow = Math.floor(tick / 4) % 2 ? 0.9 : 0.3;
    }

    this.stand(player.id, {
      characterId: player.characterId,
      facing,
      frame,
      team,
      mountId: player.alive ? player.mountId : null,
      walking: player.alive && player.moving,
      at: [this.x(x), lift, this.z(y)],
      scale: [sx, sy],
      turn,
      tint,
      glow,
    });
  }

  /** Puts a figure in the scene: its model, or its painting on a card. */
  private stand(id: string, pose: CastPose): void {
    if (this.cast) {
      this.cast.place(id, pose, this.dark);
      return;
    }
    const mesh = this.figure(id);
    const [x, y, z] = pose.at;
    const [sx, sy] = pose.scale ?? [1, 1];
    this.dress(mesh, pose);
    mesh.scale.x *= sx;
    mesh.scale.y *= sy;
    mesh.position.set(x, y, z + 0.3);
    mesh.rotation.set(this.lean(), 0, pose.turn ?? 0);
    this.shade(mesh, pose.tint ?? '#ffffff', pose.glow ?? 0.3);
  }

  /** Cut-outs lean back towards the camera, never quite flat on the floor. */
  private lean(): number {
    return this.pitch() * 0.68;
  }

  /** How far the camera looks down, as a turn that would face it. */
  private pitch(): number {
    this.v.copy(this.eye).sub(this.target).normalize();
    return -Math.asin(Math.min(1, Math.max(0, this.v.y)));
  }

  /** How far up and back a leaning figure's head is, `along` it from the feet. */
  private overhead(along: number): [up: number, back: number] {
    if (this.cast) return [along * 1.1, 0];
    const lean = this.lean();
    return [along * Math.cos(lean), along * Math.sin(lean)];
  }

  /** In a blackout everyone is a silhouette. */
  private shade(
    mesh: THREE.Mesh<THREE.BufferGeometry, Lit>,
    tint: string,
    glow: number,
  ): void {
    mesh.material.color.set(tint).multiplyScalar(0.88);
    mesh.material.emissiveIntensity = glow * (1 - 0.92 * this.dark);
  }

  private figure(id: string): THREE.Mesh<THREE.BufferGeometry, Lit> {
    let mesh = this.figures.get(id);
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.card,
        new THREE.MeshStandardMaterial({
          alphaTest: 0.4,
          side: THREE.DoubleSide,
          emissive: '#ffffff',
          emissiveIntensity: 0.3,
          roughness: 1,
        }),
      );
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.figures.set(id, mesh);
    }
    return mesh as THREE.Mesh<THREE.BufferGeometry, Lit>;
  }

  private dress(
    mesh: THREE.Mesh<THREE.BufferGeometry, Lit>,
    pose: FigurePose,
  ): void {
    this.wear(mesh, this.figureTexture(pose));
    // The painter shrinks a figure to fit its headroom in the square: undo it.
    const headroom = pose.mountId ? MOUNTED_HEADROOM : CHARACTER_HEADROOM;
    const size =
      (FIGURE * (CHARACTER_TILE + headroom)) /
      (CHARACTER_TILE + CHARACTER_HEADROOM);
    mesh.scale.set(size, size, 1);
  }

  private wear(
    mesh: THREE.Mesh<THREE.BufferGeometry, Lit>,
    map: THREE.Texture,
  ): void {
    const { material } = mesh;
    if (material.map === map) return;
    if (!material.map) material.needsUpdate = true;
    material.map = material.emissiveMap = map;
  }

  /** Small standing pictures: the items, a curse over a head, pizzas. */
  private cardFor(id: string, texture: THREE.Texture, size: number) {
    let mesh = this.cards.get(id) as
      | THREE.Mesh<THREE.BufferGeometry, Lit>
      | undefined;
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.card,
        new THREE.MeshStandardMaterial({
          alphaTest: 0.35,
          side: THREE.DoubleSide,
          emissive: '#ffffff',
          roughness: 1,
        }),
      );
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.cards.set(id, mesh);
    }
    this.wear(mesh, texture);
    mesh.visible = true;
    mesh.scale.setScalar(size);
    mesh.rotation.set(this.lean(), 0, 0);
    this.shade(mesh, '#ffffff', 0.55);
    return mesh;
  }

  private syncItems(state: GameState, time: number): void {
    for (const mesh of this.cards.values()) mesh.visible = false;
    if (this.props) return this.syncProps(this.props, state, time);
    const art = previewTextures(document, state.mapId);
    const picture = (key: string) =>
      this.texture(key, () => art.get(key) ?? document.createElement('canvas'));
    for (const item of state.powerUps) {
      const egg = item.kind === 'egg';
      const stage = egg ? eggStage(state, item.col, item.row) : 0;
      const phase = time * 3 + item.col + item.row;
      const mesh = this.cardFor(
        `item:${item.col},${item.row}`,
        picture(stage ? TEXTURE.egg(stage) : TEXTURE.powerUp(item.kind)),
        0.85,
      );
      mesh.position.set(
        this.x(item.col),
        egg ? 0 : 0.08 + Math.sin(phase) * 0.05,
        this.z(item.row) + 0.22,
      );
      if (egg) mesh.rotation.z = Math.sin(phase * 1.6) * (0.05 + stage * 0.04);
    }
    const [up, back] = this.overhead(1.3);
    for (const p of state.players) {
      if (!p.alive || !p.curse || state.tick >= p.curse.untilTick) continue;
      this.cardFor(
        `curse:${p.id}`,
        picture(TEXTURE.powerUp('skull')),
        0.5,
      ).position.set(
        this.x(p.x),
        up + Math.sin(time * 9) * 0.05,
        this.z(p.y) + 0.3 + back,
      );
    }
  }

  /** The items as objects: afloat over their own light, the egg on the floor. */
  private syncProps(props: ItemProps, state: GameState, time: number): void {
    const t = this.calm ? 0 : time;
    const lean = this.pitch() * ITEM_LEAN;
    props.begin(this.dark);
    for (const { kind, col, row } of state.powerUps) {
      const egg = kind === 'egg';
      const stage = egg ? eggStage(state, col, row) : 0;
      const phase = t * 3 + col + row;
      props.place({
        kind,
        stage,
        at: [
          this.x(col),
          egg ? 0.42 : 0.46 + Math.sin(phase) * 0.05,
          this.z(row),
        ],
        size: egg ? 0.78 : 0.64,
        medal: !egg,
        lean: egg ? lean * 0.4 : lean,
        // Swaying, never showing its back: it has to be read at a glance.
        yaw: egg ? 0 : Math.sin(phase * 0.5) * 0.5,
        tilt: egg ? Math.sin(phase * 1.6) * (0.05 + stage * 0.04) : 0,
        pad: 0.02,
      });
    }
    const [up, back] = this.overhead(1.3);
    for (const p of state.players)
      if (p.alive && p.curse && state.tick < p.curse.untilTick)
        props.place({
          kind: 'skull',
          at: [
            this.x(p.x),
            up + 0.25 + Math.sin(t * 9) * 0.05,
            this.z(p.y) + 0.3 + back,
          ],
          size: 0.42,
          lean,
          yaw: Math.sin(t * 4) * 0.4,
        });
    props.end();
  }

  private syncBombs(state: GameState, time: number): void {
    const shown: {
      x: number;
      y: number;
      lift: number;
      fuse: number;
      size: number;
      color: string;
      spin?: number;
    }[] = [];
    for (const b of state.bombs)
      shown.push({
        x: b.col,
        y: b.row,
        lift: 0,
        // A remote bomb waits: it never looks about to go.
        fuse: b.remote ? BOMB_FUSE_TICKS : b.fuse,
        size: 1,
        color: b.remote ? '#2546b8' : b.pierce ? '#a5201c' : '#1b1e29',
      });
    for (const b of state.thrownBombs) {
      const [x, y, arc] = flightPosition(state, b, state.tick);
      shown.push({
        x,
        y,
        lift: arc * 1.1 + 0.1,
        fuse: BOMB_FUSE_TICKS,
        size: 1,
        color: '#1b1e29',
        spin: (state.tick - b.startTick) * 0.2,
      });
    }
    const [up, back] = this.overhead(1.3);
    for (const p of state.players)
      if (p.alive && p.heldBomb)
        shown.push({
          x: p.x,
          y: p.y + 0.3 + back,
          lift: up,
          fuse: p.heldBomb.fuse,
          size: 0.85,
          color: '#1b1e29',
        });
    // The next in line hold one up while they have none out.
    for (const o of state.outsiders)
      if (!hasBombOut(state, o.id))
        shown.push({
          x: o.x,
          y: o.y + 0.25 + back,
          lift: WALL_TOP + up + Math.sin(time * 5) * 0.03,
          fuse: BOMB_FUSE_TICKS,
          size: 0.65,
          color: '#1b1e29',
        });
    while (this.bombs.length < shown.length) this.bombs.push(this.makeBomb());
    this.bombs.forEach((view, i) => {
      const bomb = shown[i];
      view.group.visible = !!bomb;
      if (!bomb) return;
      view.group.position.set(this.x(bomb.x), bomb.lift, this.z(bomb.y));
      view.group.rotation.set(0, 0, bomb.spin ?? 0);
      view.group.scale.setScalar(bomb.size);
      view.ball.material.color.set(bomb.color);
      this.burnFuse(view, bomb.fuse, time);
    });
  }

  private syncFire(state: GameState, time: number): void {
    let n = 0;
    for (const f of state.flames) {
      const life = Math.min(1, f.ticksLeft / 30);
      const wide =
        f.shape === 'horizontal' ||
        f.shape === 'end-left' ||
        f.shape === 'end-right';
      const tall =
        f.shape === 'vertical' ||
        f.shape === 'end-up' ||
        f.shape === 'end-down';
      for (let j = 0; j < FIRE_PER_FLAME; j++) {
        const sprite = (this.fire[n++] ??= this.glow());
        const along = (j - 1) * 0.34;
        const flicker =
          0.85 + 0.25 * Math.sin(time * 40 + j * 2 + f.col * 3 + f.row);
        sprite.visible = true;
        sprite.position.set(
          this.x(f.col) + (tall ? 0 : along),
          0.42 + Math.sin(time * 22 + j + f.col) * 0.08,
          this.z(f.row) + (tall ? along : wide ? 0 : 0),
        );
        sprite.scale.setScalar(
          (j === 1 ? 1.15 : 1.35) * flicker * Math.min(1, life * 1.7),
        );
        if (j === 1)
          sprite.material.color.setRGB(
            2.6 * life + 0.4,
            1.5 * life,
            0.5 * life,
          );
        else sprite.material.color.setRGB(1.5, 0.42 * life + 0.1, 0.05);
      }
    }
    for (; n < this.fire.length; n++) {
      const sprite = this.fire[n];
      if (sprite) sprite.visible = false;
    }
    const centres = state.flames.filter((f) => f.shape === 'center');
    this.flashes.forEach((flash, i) => {
      const f = centres[i];
      flash.intensity = f ? (42 * f.ticksLeft) / 30 : 0;
      if (f) flash.position.set(this.x(f.col), 1.2, this.z(f.row));
    });
  }

  private syncPizzas(state: GameState): void {
    for (const mesh of this.decals.values()) mesh.visible = false;
    if (!this.pizzaiolo || this.world) return;
    const picture = (key: string) =>
      this.texture(
        `${state.mapId}:${key}`,
        () => this.paint(state, key) ?? document.createElement('canvas'),
      );
    const cook = this.pizzaiolo.material as THREE.MeshBasicMaterial;
    const pose = this.alarmed ? 'panic' : pizzaioloPose(state);
    const map = picture(PIZZAIOLO_TEXTURE(pose));
    if (!cook.map) cook.needsUpdate = true;
    cook.map = map;
    for (const pizza of state.pizzas ?? []) {
      const id = `target:${pizza.id}`;
      let target = this.decals.get(id);
      if (!target) {
        target = new THREE.Mesh(
          this.flat,
          new THREE.MeshBasicMaterial({
            map: picture(PIZZA_TARGET_TEXTURE),
            transparent: true,
            depthWrite: false,
          }),
        );
        this.scene.add(target);
        this.decals.set(id, target);
      }
      target.visible = true;
      target.position.set(this.x(pizza.col), 0.03, this.z(pizza.row));
      target.scale.setScalar(
        1 + 0.08 * Math.sin((state.tick - pizza.startTick) * 0.3),
      );
      const [x, y, arc] = flightPosition(state, pizza, state.tick);
      const flying = this.cardFor(
        `pizza:${pizza.id}`,
        picture(PIZZA_TEXTURE),
        1,
      );
      flying.position.set(this.x(x), 0.2 + arc * 2, this.z(y) + 0.3);
    }
  }

  // ── Bursts, sparks, splinters ──────────────────────────────────────────

  private react(state: GameState, events: readonly GameEvent[]): void {
    const at = (id: string) => state.players.find((p) => p.id === id);
    const sparks = (
      spot: { x: number; y: number } | undefined,
      count: number,
    ) => {
      for (let i = 0; spot && i < count; i++)
        this.ember(this.x(spot.x), 0.6, this.z(spot.y), 3, 0.4 + Math.random());
    };
    for (const event of events) {
      switch (event.type) {
        case 'explosion':
          this.shake = Math.min(0.3, this.shake + 0.12);
          if (!this.calm)
            for (const f of state.flames.slice(0, 40))
              for (let i = 0; i < 3; i++)
                this.ember(
                  this.x(f.col) + Math.random() - 0.5,
                  0.3,
                  this.z(f.row) + Math.random() - 0.5,
                  3.4,
                  0.5 + Math.random(),
                );
          break;
        case 'bomb-placed':
          this.placedAt.set(event.playerId, state.tick);
          break;
        case 'block-destroyed':
          this.splinter(event.col, event.row, 9);
          break;
        case 'pizza-landed':
          this.splinter(event.col, event.row, 5);
          break;
        case 'wall-dropped':
          this.shake = Math.min(0.3, this.shake + 0.06);
          this.splinter(event.col, event.row, 5);
          break;
        case 'power-up-collected':
        case 'mount-gained':
        case 'ability-used':
        case 'mount-lost':
        case 'player-died':
        case 'player-landed':
        case 'player-bonked':
        case 'outsider-entered':
          sparks(at(event.playerId), 14);
          break;
      }
    }
  }

  private splinter(col: number, row: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const chip = this.chips[this.nextChip++ % CHIPS];
      if (!chip) return;
      chip.at.set(this.x(col), 0.4, this.z(row));
      chip.speed.set(
        (Math.random() - 0.5) * 5,
        2 + Math.random() * 4,
        (Math.random() - 0.5) * 5,
      );
      chip.left = 1.3;
    }
  }

  private moveParticles(dt: number): void {
    this.chips.forEach((chip, i) => {
      if (chip.left > 0) {
        chip.left -= dt;
        chip.speed.y -= 12 * dt;
        chip.at.addScaledVector(chip.speed, dt);
        chip.spin += dt * 7;
        if (chip.at.y < 0.06) {
          chip.at.y = 0.06;
          chip.speed.multiplyScalar(0.4);
          chip.speed.y *= -1;
        }
      }
      this.chipMesh.setMatrixAt(
        i,
        this.m.compose(
          chip.at,
          this.q.setFromAxisAngle(this.v.set(0.58, 0.58, 0.58), chip.spin),
          this.s.setScalar(Math.max(0, Math.min(1, chip.left * 2))),
        ),
      );
    });
    this.chipMesh.instanceMatrix.needsUpdate = true;

    const position = this.particles.geometry.getAttribute('position');
    const color = this.particles.geometry.getAttribute('color');
    for (let i = 0; i < PARTICLES; i++) {
      const left = this.particleLeft[i] ?? 0;
      if (left <= 0) continue;
      const now = left - dt;
      this.particleLeft[i] = now;
      const speed = (axis: number) => this.particleSpeed[i * 3 + axis] ?? 0;
      position.setXYZ(
        i,
        position.getX(i) + speed(0) * dt,
        now > 0 ? position.getY(i) + speed(1) * dt : -9,
        position.getZ(i) + speed(2) * dt,
      );
      const b = Math.min(1, Math.max(0, now));
      color.setXYZ(i, 2.4 * b, 0.9 * b, 0.25 * b);
    }
    position.needsUpdate = color.needsUpdate = true;
  }

  private buildParticles(): THREE.Points {
    const geometry = this.own(new THREE.BufferGeometry());
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(PARTICLES * 3).fill(-9), 3),
    );
    geometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(PARTICLES * 3), 3),
    );
    const points = new THREE.Points(
      geometry,
      this.own(
        new THREE.PointsMaterial({
          size: 0.16,
          map: this.dot,
          vertexColors: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      ),
    );
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  /** Streaks over the whole arena, two heights deep so the fall can loop. */
  private buildRain(): THREE.LineSegments {
    const random = stream(11);
    const points: number[] = [];
    for (let i = 0; i < 260; i++) {
      const [x, y, z] = [random() * 22 - 11, random() * 8, random() * 18 - 9];
      for (const up of [0, 8])
        points.push(x, y + up, z, x - 0.12, y + up + 0.55, z);
    }
    const geometry = this.own(new THREE.BufferGeometry());
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(points, 3),
    );
    const rain = new THREE.LineSegments(
      geometry,
      this.own(
        new THREE.LineBasicMaterial({
          color: '#bcd6ff',
          transparent: true,
          opacity: 0.28,
        }),
      ),
    );
    rain.visible = false;
    rain.frustumCulled = false;
    return rain;
  }

  // ── Small tools ────────────────────────────────────────────────────────

  private glow(): THREE.Sprite {
    const sprite = new THREE.Sprite(
      this.own(
        new THREE.SpriteMaterial({
          map: this.dot,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    this.scene.add(sprite);
    return sprite;
  }

  private instances(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    count: number,
    parent: THREE.Object3D = this.scene,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = parent === this.scene ? count : 0;
    parent.add(mesh);
    return mesh;
  }

  texture(key: string, paint: () => HTMLCanvasElement): THREE.Texture {
    let texture = this.textures.get(key);
    if (!texture) {
      texture = new THREE.CanvasTexture(paint());
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      this.textures.set(key, texture);
    }
    return texture;
  }

  private canvasTexture(
    size: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ): THREE.Texture {
    return this.texture('dot', () => square(size, paint));
  }

  /** A device that cannot keep up gets a softer picture rather than a slow one. */
  private easeOff(dt: number): void {
    if (this.frames < 30 || this.ratio <= 1) return;
    this.slow = dt > SLOW_FRAME ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow < SLOW_FRAMES) return;
    this.slow = 0;
    this.ratio = Math.max(1, this.ratio - 0.5);
    this.resize(this.width, this.height);
  }
}

function square(
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  return canvas;
}

/** Planks in a frame: one side of a crate. */
export function paintWood(): HTMLCanvasElement {
  return square(256, (ctx) => {
    const random = stream(5);
    ['#b87538', '#a96a30', '#bd7b3e', '#a3632b'].forEach((plank, i) => {
      ctx.fillStyle = plank;
      ctx.fillRect(0, i * 64, 256, 61);
      ctx.fillStyle = '#5a3013';
      ctx.fillRect(0, i * 64 + 61, 256, 3);
      ctx.strokeStyle = 'rgba(80,40,14,0.3)';
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 7; k++) {
        const y = i * 64 + 6 + random() * 50;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(
          80,
          y + random() * 8 - 4,
          170,
          y + random() * 8 - 4,
          256,
          y,
        );
        ctx.stroke();
      }
    });
    ctx.lineWidth = 30;
    ctx.strokeStyle = '#8a4f20';
    ctx.strokeRect(15, 15, 226, 226);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#4d2810';
    ctx.strokeRect(30, 30, 196, 196);
    ctx.fillStyle = '#e0b070';
    for (const x of [15, 241])
      for (const y of [15, 241]) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
  });
}

/** A fuel barrel unrolled: red, steel hoops, a white band with the flammable mark. */
function paintBarrel(): HTMLCanvasElement {
  return square(256, (ctx) => {
    ctx.fillStyle = '#c4322c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#efeae0';
    ctx.fillRect(0, 96, 256, 62);
    ctx.fillStyle = '#b9bec8';
    for (const y of [0, 60, 182, 236]) ctx.fillRect(0, y, 256, 20);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(32 + i * 64, 127);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ff8a1f';
      ctx.fillRect(-15, -15, 30, 30);
      ctx.fillStyle = '#1c1511';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
    }
  });
}

function paintBarrelLid(): HTMLCanvasElement {
  return square(128, (ctx) => {
    ctx.fillStyle = '#b9bec8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#d04a42';
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f1f1b';
    ctx.beginPath();
    ctx.arc(88, 48, 9, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** The painted top tyre of a track barrier: red and white, eight pieces. */
function paintTireTop(): HTMLCanvasElement {
  return square(256, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#d63a34' : '#f3efe8';
      ctx.beginPath();
      ctx.moveTo(128, 128);
      ctx.arc(128, 128, 200, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
      ctx.fill();
    }
    ctx.fillStyle = '#101114';
    ctx.beginPath();
    ctx.arc(128, 128, 56, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Joins shapes into one geometry, each drawn with the material of its place in the list. */
function join(parts: readonly THREE.BufferGeometry[][]): THREE.BufferGeometry {
  const joined = new THREE.BufferGeometry();
  const data: Record<'position' | 'normal' | 'uv', number[]> = {
    position: [],
    normal: [],
    uv: [],
  };
  let start = 0;
  parts.forEach((shapes, material) => {
    let count = 0;
    for (const shape of shapes) {
      const loose = shape.index ? shape.toNonIndexed() : shape;
      for (const name of ['position', 'normal', 'uv'] as const)
        for (const value of loose.getAttribute(name).array)
          data[name].push(value);
      count += loose.getAttribute('position').count;
      shape.dispose();
      loose.dispose();
    }
    joined.addGroup(start, count, material);
    start += count;
  });
  joined.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(data.position, 3),
  );
  joined.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(data.normal, 3),
  );
  joined.setAttribute('uv', new THREE.Float32BufferAttribute(data.uv, 2));
  return joined;
}

/** Three tyres, the top one painted. Centred on its own middle, like the boxes. */
function tireStack(): THREE.BufferGeometry {
  const tyre = (y: number) =>
    new THREE.TorusGeometry(0.31, 0.15, 10, 24)
      .rotateX(Math.PI / 2)
      .translate(0, y - SOLID / 2, 0);
  return join([
    [tyre(0.15), tyre(0.42), tyre(0.68)],
    [
      new THREE.CircleGeometry(0.4, 28)
        .rotateX(-Math.PI / 2)
        .translate(0, 0.835 - SOLID / 2, 0),
    ],
  ]);
}

/** A stone planter with a clipped bush. */
function planter(): THREE.BufferGeometry {
  return join([
    [
      new RoundedBoxGeometry(0.88, 0.5, 0.88, 2, 0.05).translate(
        0,
        0.25 - SOLID / 2,
        0,
      ),
    ],
    [
      new THREE.IcosahedronGeometry(0.42, 2)
        .scale(1, 0.72, 1)
        .translate(0, 0.62 - SOLID / 2, 0),
    ],
  ]);
}
