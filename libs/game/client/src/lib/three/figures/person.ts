import * as THREE from 'three';
import { teamFor } from '../../characters/cartoon/ink';
import {
  Eye,
  Figure3d,
  FigureKit,
  FigureMood,
  Point,
  shape,
  stretch,
  vec,
  Workshop,
} from './kit';

const HEAD: Point = [0.8, 0.7, 0.7];
/** Where the legs swing from. */
const HIP_Y = 0.72;
/** Where the head turns, on the neck. */
const NECK_Y = 1.45;
/** The torso, from the hem up: radius and height. */
const TORSO = [
  [0.5, 0.58],
  [0.565, 0.72],
  [0.555, 0.95],
  [0.5, 1.2],
  [0.4, 1.4],
  [0.24, 1.5],
] as const;
/** The torso is wider than it is deep: a body, not a barrel. */
const DEPTH = 0.8;

/** What an arm does; its path is drawn from the shoulder, outwards being +x. */
type Reach = 'hold' | 'down' | 'hip' | 'pocket';
const REACH: Record<Reach, { path: readonly Point[]; hand: Point }> = {
  hold: {
    path: [
      [-0.01, 0.01, 0],
      [0.25, -0.2, 0.02],
      [0.33, -0.36, 0.14],
      [0.29, -0.25, 0.4],
      [0.27, -0.13, 0.5],
    ],
    hand: [0.27, -0.03, 0.58],
  },
  down: {
    path: [
      [-0.01, 0.01, 0],
      [0.18, -0.18, 0.01],
      [0.28, -0.4, 0.06],
      [0.31, -0.54, 0.14],
    ],
    hand: [0.32, -0.63, 0.19],
  },
  hip: {
    path: [
      [-0.01, 0.01, 0],
      [0.26, -0.17, 0],
      [0.36, -0.36, 0.08],
      [0.22, -0.46, 0.25],
      [0.14, -0.48, 0.32],
    ],
    hand: [0.06, -0.48, 0.37],
  },
  pocket: {
    path: [
      [-0.01, 0.01, 0],
      [0.25, -0.19, 0.02],
      [0.27, -0.39, 0.14],
      [0.07, -0.47, 0.32],
      [-0.15, -0.47, 0.36],
    ],
    hand: [-0.15, -0.47, 0.36],
  },
};

export type Side = -1 | 1;

export interface PersonLook {
  readonly skin: string;
  readonly hair: string;
  readonly iris?: string;
  readonly lash?: number;
  readonly veins?: boolean;
  /** How far the lids hang at rest: 0 wide open … 1 shut. */
  readonly lids?: number;
  /** Dark circles, in this colour. */
  readonly bags?: string;
  readonly brow?: {
    readonly color?: string;
    readonly thick?: number;
    /** Inner ends up (worried) or down (cross). */
    readonly tilt?: number;
    readonly y?: number;
    /** One side higher than the other. */
    readonly uneven?: number;
  };
  readonly ears?: boolean;
  /** Pink on the cheeks. */
  readonly flush?: string;
  /** Paints on the skin itself: the face's middle is (256, 256) of 1024 × 512. */
  readonly paint?: (ctx: CanvasRenderingContext2D) => void;
}

export interface Hold {
  /** What the hand carries goes here, in front of the palm. */
  readonly grip: THREE.Group;
  readonly arm: THREE.Group;
}

/** Something of its own a character does, beside breathing and looking about. */
export type Habit = (time: number, mood: FigureMood) => void;

/**
 * The body the whole cast shares: proportions, face, arms and what keeps them
 * alive. A character is one of these, dressed. Sides are as seen: -1 is left.
 */
export class Person {
  readonly kit: FigureKit;
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly torso = new THREE.Group();
  /** What turns with the head; its origin is the middle of the skull. */
  readonly face = new THREE.Group();
  /** The team's colour: `team` on hard things, `dye` and `dyeDark` on cloth. */
  readonly team: string;
  readonly dye: string;
  readonly dyeDark: string;
  readonly accent: THREE.MeshPhysicalMaterial;
  readonly skin: THREE.MeshPhysicalMaterial;
  readonly hair: THREE.MeshPhysicalMaterial;
  /** 0 awake … 1 asleep on his feet; a habit may set it. */
  drowsy = 0;

  private readonly head = new THREE.Group();
  private readonly eyes: Eye[] = [];
  private readonly brows: THREE.Group[] = [];
  private readonly arms: { side: Side; reach: Reach; hold: Hold }[] = [];
  private readonly habits: Habit[] = [];
  private readonly still = new Set<THREE.Group>();
  private readonly hips: THREE.Group[] = [];

  constructor(
    readonly shop: Workshop,
    private readonly looks: PersonLook,
  ) {
    const kit = (this.kit = new FigureKit(shop));
    this.team = teamFor(shop.team ?? 0).suit;
    // Cloth drinks the light less than paint does: the same colour, deeper.
    const deeper = (k: number) =>
      `#${new THREE.Color(this.team).multiplyScalar(k).getHexString()}`;
    this.dye = deeper(0.54);
    this.dyeDark = deeper(0.3);
    this.accent = kit.material(this.team, {
      roughness: 0.35,
      clearcoat: 0.6,
      emissive: this.team,
      emissiveIntensity: 0.12,
    });
    const bloom = {
      roughness: 0.55,
      sheen: 0.5,
      sheenColor: new THREE.Color(looks.skin).lerp(
        new THREE.Color('#ff8a66'),
        0.5,
      ),
    };
    this.skin = kit.material(looks.skin, bloom);
    this.hair = kit.material(looks.hair, {
      roughness: 0.58,
      envMapIntensity: 0.25,
    });
    this.group.add(this.body);
    this.torso.scale.z = DEPTH;
    this.head.position.y = NECK_Y;
    this.face.position.y = 0.62;
    this.head.add(this.face);
    this.body.add(
      this.torso,
      this.head,
      kit.limb(
        this.skin,
        [
          [0, 1.35, 0],
          [0, 1.6, 0],
        ],
        0.2,
      ),
    );
    this.buildFace(
      kit.material('#ffffff', { ...bloom, map: this.paintSkin() }),
    );
  }

  // ── Head ───────────────────────────────────────────────────────────────

  private paintSkin(): THREE.Texture {
    const { skin, flush = '#e8795a66', paint } = this.looks;
    return this.kit.paint(1024, 512, (ctx) => {
      ctx.fillStyle = skin;
      ctx.fillRect(0, 0, 1024, 512);
      for (const side of [-1, 1]) smudge(ctx, 256 + side * 82, 312, 44, flush);
      paint?.(ctx);
    });
  }

  private buildFace(skin: THREE.Material): void {
    const { kit, face, looks } = this;
    face.add(
      kit.mesh(
        shape(
          new THREE.SphereGeometry(1, kit.cut(72, 20), kit.cut(48, 14)),
          (p) => skull(p),
        ),
        skin,
      ),
      kit.ball(this.skin, [0, -0.13, 0.72], [0.085, 0.07, 0.075]),
    );
    if (looks.ears)
      for (const side of [-1, 1])
        face.add(
          kit.ball(this.skin, [side * 0.8, -0.06, 0.02], [0.09, 0.16, 0.12]),
          kit
            .ring(this.skin, [side * 0.85, -0.06, 0.04], 0.085, 0.03)
            .rotateZ(Math.PI / 2),
        );
    const brow = { thick: 0.038, tilt: 0.1, y: 0.34, ...looks.brow };
    const browHair = brow.color
      ? kit.material(brow.color, { roughness: 0.7 })
      : this.hair;
    for (const side of [-1, 1]) {
      const eye = kit.eye({
        iris: looks.iris ?? '#6b4226',
        lid: this.skin,
        size: 0.165,
        lash: looks.lash,
        veins: looks.veins,
      });
      eye.group.position.set(side * 0.285, 0.05, 0.615);
      eye.group.rotation.y = side * 0.2;
      this.eyes.push(eye);
      face.add(eye.group);
      if (looks.bags) {
        const bag = kit.limb(
          kit.material(looks.bags, { roughness: 0.9, envMapIntensity: 0 }),
          [
            [side * 0.17, -0.145, 0.67],
            [side * 0.285, -0.185, 0.655],
            [side * 0.4, -0.14, 0.6],
          ],
          (t) => 0.017 * Math.sin(Math.PI * (0.12 + t * 0.76)),
          10,
        );
        bag.castShadow = false;
        face.add(bag);
      }
      const line = new THREE.Group();
      line.position.set(side * 0.29, 0, 0.66);
      line.add(
        kit.limb(
          browHair,
          [
            [side * -0.13, 0.03, 0.03],
            [0, 0.035, 0.02],
            [side * 0.14, -0.02, -0.06],
          ],
          (t) => brow.thick * Math.sqrt(Math.sin(Math.PI * (0.06 + t * 0.88))),
          12,
        ),
      );
      this.brows.push(line);
      face.add(line);
    }
  }

  /** The skin at `(x, y)` of the face, `out` in front of it. */
  onFace(x: number, y: number, out = 0): Point {
    const rest = 1 - (x / HEAD[0]) ** 2 - (y / HEAD[1]) ** 2;
    return [x, y, HEAD[2] * Math.sqrt(Math.max(0, rest)) + out];
  }

  /** A point over the skull: `turn` from the face, `up` from the ears. */
  onHead(turn: number, up: number, out: number): Point {
    return [
      Math.sin(turn) * Math.cos(up) * HEAD[0] * out,
      Math.sin(up) * HEAD[1] * out,
      Math.cos(turn) * Math.cos(up) * HEAD[2] * out,
    ];
  }

  /**
   * A second skin over the skull — hair, a beard, a hat — `lift` thick where
   * `cover` says 1 and inside the skull where it says 0.
   */
  shell(
    material: THREE.Material,
    cover: (p: THREE.Vector3) => number,
    lift: number | ((p: THREE.Vector3) => number) = 0.11,
  ): THREE.Mesh {
    const mesh = this.kit.mesh(
      shape(
        new THREE.SphereGeometry(1, this.kit.cut(128), this.kit.cut(96)),
        (p) => {
          const thick = typeof lift === 'number' ? lift : lift(p);
          const k = THREE.MathUtils.clamp(cover(p), 0, 1);
          skull(p).multiplyScalar(0.94 + k * (0.06 + thick));
        },
      ),
      material,
    );
    this.face.add(mesh);
    return mesh;
  }

  /** A strip over the top of the head, front to back, `lift` off the skull. */
  arch(
    material: THREE.Material,
    x: number,
    lift: (p: THREE.Vector3) => number,
    thick: number,
    from = 0.5,
  ): void {
    const at = new THREE.Vector3();
    this.face.add(
      this.kit.limb(
        material,
        Array.from({ length: 17 }, (_, i) => {
          const up = from + (i / 16) * 2.1;
          const k = Math.sqrt(1 - x * x);
          at.set(x, Math.sin(up) * k, Math.cos(up) * k);
          const out = 1 + lift(at);
          return [
            at.x * HEAD[0] * out,
            at.y * HEAD[1] * out,
            at.z * HEAD[2] * out,
          ] as const;
        }),
        thick,
        14,
      ),
    );
  }

  /** Hair from `line` up, a little uneven. */
  scalp(
    line: (p: THREE.Vector3) => number,
    lift = 0.11,
    material: THREE.Material = this.hair,
  ): THREE.Mesh {
    return this.shell(
      material,
      (p) => THREE.MathUtils.smoothstep(p.y, line(p) - 0.08, line(p) + 0.12),
      (p) => lift + Math.sin(p.x * 13 + p.z * 5) * 0.018 * (0.3 + p.y),
    );
  }

  /** A strand through `points`, full until near its tip. */
  strand(
    points: readonly Point[],
    thick: number,
    material: THREE.Material = this.hair,
    full = 2.6,
  ): THREE.Mesh {
    const mesh = this.kit.limb(
      material,
      points,
      (t) => thick * Math.sqrt(Math.max(0, 1 - t ** full)),
      18,
    );
    this.face.add(mesh);
    return mesh;
  }

  /** A lock lying on the head, from the crown down to `tip`. */
  lock(
    turn: number,
    tip: number,
    sweep: number,
    thick: number,
    material: THREE.Material = this.hair,
  ): THREE.Mesh {
    return this.strand(
      [
        this.onHead(turn - sweep * 0.6, 1.25, 1),
        this.onHead(turn - sweep * 0.2, 0.98, 1.09),
        this.onHead(turn + sweep * 0.35, (0.98 + tip) / 2, 1.12),
        this.onHead(turn + sweep, tip, 1.09),
      ],
      thick,
      material,
    );
  }

  /** A closed mouth through `points`, `(x, y)` on the face. */
  mouth(
    points: readonly (readonly [number, number])[],
    color = '#7a3626',
    thick = 0.021,
    out = 0,
  ): void {
    const mesh = this.kit.limb(
      this.kit.material(color, { roughness: 0.6 }),
      points.map(([x, y]) => this.onFace(x, y, out)),
      (t) => thick * Math.sqrt(Math.sin(Math.PI * (0.08 + t * 0.84))),
      10,
    );
    mesh.castShadow = false;
    this.face.add(mesh);
  }

  /** A piece lying on the face between two curves; `u` runs -1…1 across it. */
  patch(
    material: THREE.Material,
    x: number,
    half: number,
    top: (u: number) => number,
    bottom: (u: number) => number,
    out: number,
  ): void {
    const mesh = this.kit.mesh(
      shape(
        new THREE.PlaneGeometry(2, 1, this.kit.cut(32, 10), this.kit.cut(8, 3)),
        (p) => {
          const low = bottom(p.x);
          p.set(
            ...this.onFace(
              x + p.x * half,
              low + (top(p.x) - low) * (p.y + 0.5),
              out,
            ),
          );
        },
      ),
      material,
    );
    mesh.castShadow = false;
    this.face.add(mesh);
  }

  /** An open mouth: dark inside, with `teeth` painted or plain. */
  grin(half: number, y: number, drop: number, clenched = false): void {
    const { kit } = this;
    const top = (u: number) => y + u * u * 0.055;
    const round = (u: number) => Math.sqrt(Math.max(0, 1 - u ** 4));
    const bottom = (u: number) => top(u) - drop * round(u);
    const lip = (line: (u: number) => number) =>
      kit.limb(
        kit.material('#6b2c22', { roughness: 0.6 }),
        Array.from({ length: 13 }, (_, i) => {
          const u = i / 6 - 1;
          return this.onFace(u * half, line(u), 0.012);
        }),
        0.017,
        10,
      );
    this.patch(
      kit.material('#4a1a1c', { roughness: 0.6 }),
      0,
      half,
      top,
      bottom,
      0.008,
    );
    const enamel = kit.material('#ffffff', {
      roughness: 0.25,
      clearcoat: 0.6,
      map: kit.paint(256, 64, (ctx) => {
        ctx.fillStyle = '#d3cec4';
        ctx.fillRect(0, 0, 256, 64);
        if (!clenched) return;
        ctx.strokeStyle = '#8d7f74';
        ctx.lineWidth = 3;
        for (let x = 32; x < 256; x += 32) ctx.strokeRect(x, -4, 0, 72);
        ctx.strokeRect(-4, 34, 264, 0);
      }),
    });
    this.patch(
      enamel,
      0,
      half * 0.95,
      (u) => top(u * 0.95) - 0.006,
      (u) =>
        clenched
          ? bottom(u * 0.95) + 0.01
          : top(u * 0.95) - drop * 0.42 * round(u),
      0.014,
    );
    if (!clenched)
      this.patch(
        kit.material('#c9606a', { roughness: 0.5 }),
        0,
        half * 0.5,
        (u) => y - drop * (0.72 + u * u * 0.12),
        (u) => y - drop * (0.96 - u * u * 0.12),
        0.013,
      );
    this.face.add(lip(top), lip(bottom));
  }

  /** Two wings from under the nose out to `half`, tips at `tip`. */
  moustache(
    half: number,
    tip: number,
    thick: number,
    material: THREE.Material = this.hair,
    out = 0.02,
  ): void {
    for (const side of [-1, 1])
      this.strand(
        [
          this.onFace(side * 0.0, -0.245, out),
          this.onFace(side * half * 0.4, -0.25, out + 0.02),
          this.onFace(side * half * 0.8, (tip - 0.27) / 2, out + 0.01),
          this.onFace(side * half, tip, out),
        ],
        thick,
        material,
        1.7,
      );
  }

  // ── Clothes ────────────────────────────────────────────────────────────

  legs(options: {
    readonly cloth: THREE.Material;
    readonly shoe: () => THREE.Group;
    readonly shorts?: boolean;
    readonly sock?: THREE.Material;
    readonly cuff?: boolean;
  }): void {
    const { kit } = this;
    const { cloth, shoe, shorts, sock, cuff = true } = options;
    for (const side of [-1, 1]) {
      // Swings from the hip; what is built below is measured from the ground.
      const hip = new THREE.Group();
      hip.position.y = HIP_Y;
      const group = new THREE.Group();
      group.position.y = -HIP_Y;
      hip.add(group);
      this.group.add(hip);
      this.hips.push(hip);
      const foot = shoe();
      foot.position.set(side * 0.3, 0, 0.06);
      foot.rotation.y = side * 0.24;
      group.add(foot);
      const leg: Point[] = [
        [side * 0.29, 0.2, 0],
        [side * 0.27, 0.42, 0.02],
        [side * 0.24, 0.72, 0],
      ];
      if (!shorts) {
        group.add(kit.limb(cloth, leg, (t) => 0.185 + t * 0.03));
        if (cuff)
          group.add(kit.ring(cloth, [side * 0.29, 0.25, 0], 0.175, 0.042));
        continue;
      }
      group.add(
        kit.limb(this.skin, leg, 0.135),
        kit.limb(cloth, stretch(leg, 0.42, 1), (t) => 0.235 - t * 0.01),
        kit.ring(cloth, [side * 0.274, 0.425, 0.02], 0.215, 0.026),
      );
      if (sock)
        group.add(
          kit.limb(sock, stretch(leg, 0, 0.26), 0.155),
          kit.ring(sock, [side * 0.283, 0.335, 0.012], 0.145, 0.026),
        );
    }
  }

  /** The torso's radius at height `y`. */
  private radius(y: number): number {
    const i = Math.max(
      1,
      TORSO.findIndex(([, top]) => top >= y),
    );
    const [r0, y0] = TORSO[i - 1] ?? TORSO[0];
    const [r1, y1] = TORSO[i] ?? TORSO[0];
    return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }

  /** A point on the torso (in its own space): `turn` from the front. */
  onTorso(turn: number, y: number, out = 0): Point {
    const r = this.radius(y) + out;
    return [Math.sin(turn) * r, y, Math.cos(turn) * r];
  }

  top(cloth: THREE.Material, hem?: THREE.Material): void {
    this.torso.add(this.kit.turned(cloth, TORSO));
    if (hem) this.torso.add(this.kit.ring(hem, [0, 0.6, 0], 0.485, 0.062));
  }

  /** A layer over the torso from `from` up to `to`, `arc` wide at `turn`. */
  panel(
    material: THREE.Material,
    from: number,
    to: number,
    options: { out?: number; arc?: number; turn?: number; flare?: number } = {},
  ): THREE.Mesh {
    const { out = 0.02, arc = Math.PI * 2, turn = 0, flare = 0 } = options;
    const mesh = this.kit.turned(
      material,
      [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = from + (to - from) * t;
        return [this.radius(y) + out + flare * (1 - t) ** 2, y] as const;
      }),
      arc,
    );
    mesh.rotation.y = turn;
    this.torso.add(mesh);
    return mesh;
  }

  /** A seam, a zip or a cord over the torso, through `[turn, y]` points. */
  stitch(
    material: THREE.Material,
    points: readonly (readonly [number, number])[],
    thick = 0.018,
    out = 0.02,
  ): void {
    this.torso.add(
      this.kit.limb(
        material,
        points.map(([turn, y]) => this.onTorso(turn, y, out)),
        thick,
        10,
      ),
    );
  }

  /** A print on the cloth. */
  print(
    size: readonly [number, number],
    from: number,
    to: number,
    arc: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
    options: { turn?: number; out?: number } = {},
  ): void {
    const mesh = this.panel(
      this.kit.material('#ffffff', {
        map: this.kit.paint(...size, draw),
        transparent: true,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      from,
      to,
      { out: 0.008, ...options, arc },
    );
    mesh.castShadow = false;
  }

  /** An open jacket: everything but a gap `gap` wide at the front, edged. */
  jacket(
    cloth: THREE.Material,
    edge: THREE.Material,
    options: { gap: number; hem?: number; flare?: number },
  ): void {
    const { gap, hem = 0.55, flare = 0.03 } = options;
    cloth.side = THREE.DoubleSide;
    this.panel(cloth, hem, 1.47, {
      out: 0.05,
      arc: Math.PI * 2 - gap,
      turn: Math.PI,
      flare,
    });
    for (const side of [-1, 1]) {
      const at = (y: number): Point => {
        const t = (y - hem) / (1.47 - hem);
        return this.onTorso((side * gap) / 2, y, 0.05 + flare * (1 - t) ** 2);
      };
      this.torso.add(
        this.kit.limb(edge, [hem, 0.7, 0.9, 1.1, 1.3, 1.45].map(at), 0.024, 10),
      );
    }
  }

  /** A band that shines in headlights: the team's colour between two pale lines. */
  reflective(y: number, out = 0.02): void {
    const pale = this.kit.material('#c3c8d0', { roughness: 0.3 });
    this.panel(this.accent, y, y + 0.1, { out });
    this.panel(pale, y + 0.1, y + 0.13, { out });
    this.panel(pale, y - 0.03, y, { out });
  }

  collar(cloth: THREE.Material, thick = 0.07): THREE.Mesh {
    const ring = this.kit.ring(cloth, [0, 1.46, 0], 0.27, thick);
    ring.rotation.x = 0.1;
    this.body.add(ring);
    return ring;
  }

  // ── Arms ───────────────────────────────────────────────────────────────

  /**
   * An arm in a sleeve that ends `sleeve` of the way down (1 at the wrist, 0
   * bare). Answers where its hand holds things.
   */
  arm(
    side: Side,
    reach: Reach,
    options: {
      readonly cloth: THREE.Material;
      readonly cuff?: THREE.Material;
      readonly sleeve?: number;
      readonly hand?: THREE.Material;
      /** Stays where it is when the rest cheers. */
      readonly still?: boolean;
    },
  ): Hold {
    const { kit } = this;
    const { cloth, cuff = cloth, sleeve = 1, hand = this.skin } = options;
    const { path, hand: end } = REACH[reach];
    const arm = new THREE.Group();
    arm.position.set(side * 0.43, 1.27, 0);
    this.body.add(arm);
    const at = (points: readonly Point[]) =>
      points.map(([x, y, z]) => [x * side, y, z] as const);
    const way = at(path);
    if (sleeve < 1)
      arm.add(
        kit.ball(sleeve ? cloth : this.skin, [0, 0, 0], sleeve ? 0.19 : 0.17),
        kit.limb(this.skin, way, (t) => 0.15 - t * 0.05),
        // Rounds off the wrist, so the hand grows out of it without a step.
        kit.ball(this.skin, way[way.length - 1] ?? [0, 0, 0], 0.1),
      );
    else arm.add(kit.ball(cloth, [0, 0, 0], 0.19));
    if (sleeve) {
      arm.add(
        kit.limb(
          cloth,
          sleeve < 1 ? stretch(way, 0, sleeve) : way,
          (t) => 0.187 - t * 0.045 * sleeve,
        ),
      );
      if (reach !== 'pocket') {
        const curve = new THREE.CatmullRomCurve3(way.map(vec));
        const cut = Math.min(sleeve, 0.985);
        const ring = kit.mesh(
          new THREE.TorusGeometry(0.187 - 0.045 * sleeve - 0.02, 0.036, 14, 36),
          cuff,
        );
        ring.position.copy(curve.getPointAt(cut));
        ring.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          curve.getTangentAt(cut),
        );
        arm.add(ring);
      }
    }
    const wrist = new THREE.Group();
    wrist.position.set(end[0] * side, end[1], end[2]);
    arm.add(wrist);
    if (reach !== 'pocket')
      wrist.add(kit.ball(hand, [0, 0, -0.03], [0.135, 0.13, 0.12]));
    if (hand !== this.skin) {
      // A glove: its rolled edge, where the bare arm goes in.
      const curve = new THREE.CatmullRomCurve3(way.map(vec));
      const edge = kit.mesh(
        new THREE.TorusGeometry(0.1, 0.034, kit.cut(14), kit.cut(36, 14)),
        hand,
      );
      edge.position.copy(curve.getPointAt(0.97));
      edge.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        curve.getTangentAt(0.97),
      );
      arm.add(edge);
    }
    const hold = { arm, grip: wrist };
    this.arms.push({ side, reach, hold });
    if (options.still) this.still.add(arm);
    return hold;
  }

  /** A finger, round at its tip. */
  private finger(
    on: THREE.Group,
    points: readonly Point[],
    thick: number,
    skin: THREE.Material,
  ): void {
    const tip = points[points.length - 1] ?? [0, 0, 0];
    on.add(
      this.kit.limb(skin, points, (t) => thick * (1.06 - t * 0.12), 16),
      this.kit.ball(skin, tip, thick * 0.94),
    );
  }

  /**
   * A hand around an upright thing `r` thick: the palm on its outer side, the
   * fingers across its front. Answers the thing's middle.
   */
  wrap(
    { grip }: Hold,
    side: Side,
    r: number,
    skin: THREE.Material = this.skin,
  ): THREE.Group {
    const thing = new THREE.Group();
    thing.position.set(side * (0.03 - r * 0.85), 0.09, 0.07);
    grip.add(thing);
    thing.add(
      this.kit.ball(
        skin,
        [side * (r + 0.02), -0.01, -0.02],
        [0.085, 0.145, 0.125],
      ),
    );
    for (const [y, reach] of [
      [-0.095, 0.1],
      [-0.002, -0.12],
      [0.09, 0],
    ] as const)
      this.finger(
        thing,
        [
          [side * (r + 0.035), y, 0.02],
          [side * (r * 0.86 + 0.03), y, r * 0.62 + 0.03],
          [side * r * 0.42, y, r + 0.026],
          [side * r * reach, y, r + 0.03],
        ],
        0.049,
        skin,
      );
    // The thumb goes round the back, over the top finger.
    this.finger(
      thing,
      [
        [side * (r + 0.02), 0.07, -0.05],
        [side * r * 0.75, 0.13, -r * 0.8],
        [side * r * 0.1, 0.14, -r - 0.03],
      ],
      0.05,
      skin,
    );
    return thing;
  }

  /**
   * A hand with nothing to do, hanging from the wrist: a flat palm turned to
   * the body, fingers side by side and a little bent, the thumb in front.
   */
  relax({ grip }: Hold, side: Side, skin: THREE.Material = this.skin): void {
    // This palm takes the place of the round one every arm ends in.
    grip.clear();
    const hand = new THREE.Group();
    hand.rotation.set(-0.12, side * -0.5, side * 0.1);
    grip.add(hand);
    hand.add(
      this.kit.ball(skin, [0, 0.035, -0.02], [0.095, 0.11, 0.085]),
      this.kit.ball(skin, [0, -0.055, 0], [0.128, 0.13, 0.078]),
    );
    // From the little finger, on the outside, to the index.
    for (const [x, long] of [
      [0.078, 0.255],
      [0, 0.29],
      [-0.078, 0.27],
    ] as const)
      this.finger(
        hand,
        [
          [side * x * 0.8, -0.07, 0.005],
          [side * x, -0.16, 0.018],
          [side * x * 0.97, -long * 0.83, 0.026],
          [side * x * 0.9, -long, 0.012],
        ],
        0.046,
        skin,
      );
    this.finger(
      hand,
      [
        [side * -0.06, 0.0, 0.02],
        [side * -0.125, -0.06, 0.05],
        [side * -0.145, -0.135, 0.062],
      ],
      0.045,
      skin,
    );
  }

  /**
   * A closed hand: a smooth back on the outer side, short fingers folded in on
   * the inner one, the thumb over them, or raised with `up`. It closes on
   * something upright; turn what it answers to close it on anything else.
   */
  fist(
    { grip }: Hold,
    side: Side,
    skin: THREE.Material = this.skin,
    up = false,
  ): THREE.Group {
    // This hand takes the place of the round one every arm ends in.
    grip.clear();
    const hand = new THREE.Group();
    grip.add(hand);
    hand.add(
      this.kit.ball(skin, [side * 0.015, 0, 0.015], [0.142, 0.138, 0.138]),
    );
    for (const [y, out] of [
      [-0.078, -0.01],
      [0, 0.004],
      [0.077, -0.006],
    ] as const)
      this.finger(
        hand,
        [
          [side * 0.05, y * 0.9, 0.095 + out],
          [side * -0.02, y, 0.132 + out],
          [side * -0.09, y, 0.108 + out],
          [side * -0.112, y, 0.045],
        ],
        0.045,
        skin,
      );
    this.finger(
      hand,
      up
        ? [
            [side * -0.04, 0.08, -0.01],
            [side * -0.055, 0.2, 0.01],
            [side * -0.035, 0.29, -0.01],
          ]
        : [
            [side * -0.03, 0.095, 0.03],
            [side * -0.06, 0.112, 0.105],
            [side * -0.05, 0.05, 0.166],
          ],
      up ? 0.056 : 0.045,
      skin,
    );
    return hand;
  }

  /** Fingertips over the edges of a flat thing `half` wide; answers its middle. */
  pinch({ grip }: Hold, side: Side, half: number): THREE.Group {
    const { skin } = this;
    const thing = new THREE.Group();
    thing.position.set(0, 0.13, 0.13);
    thing.rotation.x = -0.25;
    grip.add(thing);
    thing.add(
      this.kit.ball(
        skin,
        [side * half * 0.45, -0.1, -0.075],
        [half * 0.6 + 0.05, 0.14, 0.07],
      ),
    );
    for (const y of [-0.13, -0.035, 0.06])
      this.finger(
        thing,
        [
          [side * half * 0.5, y - 0.03, -0.07],
          [side * (half + 0.045), y, -0.035],
          [side * (half + 0.03), y, 0.045],
          [side * (half - 0.04), y, 0.06],
        ],
        0.045,
        skin,
      );
    this.finger(
      thing,
      [
        [side * -half * 0.3, -0.17, -0.06],
        [side * (-half - 0.04), -0.15, 0.01],
        [side * (-half + 0.05), -0.07, 0.065],
      ],
      0.05,
      skin,
    );
    return thing;
  }

  /** Steam over a hot drink, from `y` up. */
  steam(over: THREE.Group, y: number): void {
    const puff = this.kit.paint(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    const puffs = Array.from({ length: 7 }, () => {
      const sprite = new THREE.Sprite(
        this.shop.own(
          new THREE.SpriteMaterial({
            map: puff,
            transparent: true,
            depthWrite: false,
            opacity: 0,
          }),
        ),
      );
      over.add(sprite);
      return sprite;
    });
    this.habit((t) =>
      puffs.forEach((sprite, i) => {
        const life = (t * 0.32 + i / puffs.length) % 1;
        sprite.position.set(
          Math.sin(life * 5 + i * 2.4) * 0.05 * (0.4 + life),
          y + life * 0.55,
          0,
        );
        sprite.scale.setScalar(0.11 + life * 0.17);
        sprite.material.opacity = Math.sin(life * Math.PI) * 0.2;
      }),
    );
  }

  // ── Life ───────────────────────────────────────────────────────────────

  habit(habit: Habit): void {
    this.habits.push(habit);
  }

  /** The finished figure. */
  done(): Figure3d {
    const { looks, group, body, torso, head } = this;
    const brow = { tilt: 0.1, y: 0.34, uneven: 0, ...looks.brow };
    const lids = looks.lids ?? 0.12;
    let yaw = 0;
    let pitch = 0;
    let blinkAt = 1.8;
    const update: Figure3d['update'] = (time, dt, mood) => {
      const { look, cheer, calm } = mood;
      const t = calm ? 0 : time;
      for (const habit of this.habits) habit(t, mood);
      const nod = calm ? 0 : this.drowsy;
      if (t > blinkAt + 0.16) blinkAt = t + 1.8 + Math.random() * 3;
      const blink =
        calm || t < blinkAt ? 0 : Math.sin(((t - blinkAt) / 0.16) * Math.PI);

      const k = calm ? 1 : 1 - Math.exp(-dt * 5);
      yaw += (look.x * 0.42 - yaw) * k;
      pitch += (-look.y * 0.2 - pitch) * k;
      head.rotation.set(
        pitch - 0.2 + nod * 0.32 - cheer * 0.14,
        yaw,
        Math.sin(t * 0.7) * 0.025 + nod * 0.09,
      );
      const breath = Math.sin(t * 1.9);
      torso.scale.set(1 + breath * 0.008, 1, DEPTH * (1 + breath * 0.02));
      head.position.y = NECK_Y + breath * 0.009 - nod * 0.03;
      body.rotation.z = Math.sin(t * 0.7) * 0.012;

      const shut =
        Math.max(lids + nod * (1 - lids), blink) * (1 - cheer * 0.75);
      for (const eye of this.eyes) {
        eye.close(shut);
        // A little up: the camera is over them.
        eye.look(look.x * 0.9, look.y + 0.35);
      }
      this.brows.forEach((line, i) => {
        const side = i ? 1 : -1;
        line.position.y =
          brow.y + side * brow.uneven + cheer * 0.06 - nod * 0.03;
        line.rotation.z = -side * brow.tilt;
      });

      const step = mood.stride === undefined ? 0 : Math.sin(mood.stride);
      this.hips.forEach((hip, i) => {
        const side = i ? 1 : -1;
        hip.rotation.x = mood.seated ? -0.5 : side * step * 0.75;
        hip.rotation.z = mood.seated ? side * 0.95 : 0;
      });
      for (const { side, reach, hold } of this.arms) {
        const up = this.still.has(hold.arm) ? 0 : cheer;
        if (reach === 'hold') {
          // What it holds goes up level all the way.
          hold.arm.rotation.x = breath * 0.012 - up;
          hold.grip.rotation.x = -hold.arm.rotation.x;
        } else if (reach === 'down') {
          hold.arm.rotation.z = side * (up * 2.25 + breath * 0.015);
          hold.arm.rotation.x = side * step * 0.55 * (1 - up);
        }
      }
      group.position.y =
        Math.sin(cheer * Math.PI) * 0.16 +
        (mood.stride === undefined
          ? 0
          : Math.abs(Math.cos(mood.stride)) * 0.09);
    };
    return { group, update };
  }
}

/** Full cheeks, a chin that comes in. Takes a point of the unit sphere. */
function skull(p: THREE.Vector3): THREE.Vector3 {
  p.x *= 1 + 0.05 * Math.sin((p.y - 0.4) * -2);
  if (p.y < -0.35) p.x *= 1 + (p.y + 0.35) * 0.18;
  return p.multiply(new THREE.Vector3(...HEAD));
}

/** A soft spot of colour. */
export function smudge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** The shadow and dots of a beard two days old. */
export function stubble(ctx: CanvasRenderingContext2D): void {
  for (let i = -5; i <= 5; i++)
    smudge(ctx, 256 + i * 22, 392 - i * i * 2.4, 52, '#6b45332b');
  let n = 7;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = '#4b2a1a70';
  for (let i = 0; i < 520; i++) {
    const a = (random() - 0.5) * 2;
    ctx.beginPath();
    ctx.arc(
      256 + a * 122,
      352 + random() * 74 - a * a * 58,
      1.2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** A hat's thickness: `base` at the rim, taller towards the crown. */
export const crown =
  (base: number, tall: number) =>
  ({ y }: THREE.Vector3) =>
    base + Math.max(0, y - 0.45) * tall;

/** 1 above `line`, 0 below, with a crisp edge: for hats. */
export const above = (y: number, line: number, soft = 0.03) =>
  THREE.MathUtils.smoothstep(y, line - soft, line + soft);
