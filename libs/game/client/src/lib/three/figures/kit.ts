import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * A character built in 3D, for where it is seen up close. Stands on its own
 * origin, about three units tall, facing +z.
 */
export interface Figure3d {
  readonly group: THREE.Group;
  /** Moves it to `time`; called once per drawn frame. */
  update(time: number, dt: number, mood: FigureMood): void;
}

export interface FigureMood {
  /** Where it looks: -1…1 to its left and right (as seen), and down and up. */
  look: { x: number; y: number };
  /** 0 standing … 1 mid-cheer. */
  cheer: number;
  /** Stands still: someone asked for less motion. */
  calm: boolean;
  /** Mid-stride: where in the step it is, in radians. */
  stride?: number;
  /** On a mount: the legs hang to the sides. */
  seated?: boolean;
}

/** What a figure is built with: everything handed to `own` is freed with the scene. */
export interface Workshop {
  own<T extends { dispose(): void }>(thing: T): T;
  /** What glossy things reflect. */
  environment: THREE.Texture | null;
  /** Which of the team colours it wears; the first when absent. */
  team?: number;
  /** How finely it is made, 0…1: small on screen, a third is plenty. */
  detail?: number;
}

export type Point = readonly [number, number, number];

export const vec = ([x, y, z]: Point) => new THREE.Vector3(x, y, z);

/** The pieces every figure shares; each call answers a mesh ready to place. */
export class FigureKit {
  constructor(private readonly shop: Workshop) {}

  /** Has `thing` freed with the scene. */
  keep<T extends { dispose(): void }>(thing: T): T {
    return this.shop.own(thing);
  }

  /** `count` segments, or as many as this figure's size on screen deserves. */
  cut(count: number, least = 5): number {
    return Math.max(least, Math.round(count * (this.shop.detail ?? 1)));
  }

  material(
    color: string,
    options: THREE.MeshPhysicalMaterialParameters = {},
  ): THREE.MeshPhysicalMaterial {
    return this.shop.own(
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.7,
        envMap: this.shop.environment,
        envMapIntensity: 0.3,
        ...options,
      }),
    );
  }

  /** Woven cloth: a soft sheen and a fine bump that only shows up close. */
  cloth(color: string, repeat = 9): THREE.MeshPhysicalMaterial {
    if ((this.shop.detail ?? 1) < 1)
      return this.material(color, { roughness: 0.92 });
    const weave = this.paint(128, 128, (ctx) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 4)
        for (let x = 0; x < 128; x += 4) {
          ctx.fillStyle = (x + y) % 8 ? '#6d6d6d' : '#989898';
          ctx.fillRect(x, y, 3, 3);
        }
    });
    weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
    weave.repeat.set(repeat, repeat);
    weave.colorSpace = THREE.NoColorSpace;
    return this.material(color, {
      roughness: 0.92,
      bumpMap: weave,
      bumpScale: 0.6,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.35),
    });
  }

  /** A picture painted on a canvas; blank where the page has no 2D canvas. */
  paint(
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    const k = (this.shop.detail ?? 1) < 1 ? 0.25 : 1;
    canvas.width = Math.ceil(width * k);
    canvas.height = Math.ceil(height * k);
    const ctx = canvas.getContext('2d');
    ctx?.scale(k, k);
    if (ctx) draw(ctx);
    const texture = this.shop.own(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: Point = [0, 0, 0],
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.shop.own(geometry), material);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  ball(material: THREE.Material, at: Point, size: Point | number): THREE.Mesh {
    const mesh = this.mesh(
      new THREE.SphereGeometry(1, this.cut(40, 10), this.cut(28, 8)),
      material,
      at,
    );
    if (typeof size === 'number') mesh.scale.setScalar(size);
    else mesh.scale.set(...size);
    return mesh;
  }

  /** A tube through `points`, as thick as `radius` says along the way (0…1). */
  limb(
    material: THREE.Material,
    points: readonly Point[],
    radius: number | ((along: number) => number),
    sides = 20,
  ): THREE.Mesh {
    const curve = new THREE.CatmullRomCurve3(points.map(vec));
    const steps = this.cut(Math.max(12, points.length * 10), 6);
    sides = this.cut(sides);
    const geometry = new THREE.TubeGeometry(curve, steps, 1, sides);
    const at = geometry.attributes['position'] as THREE.BufferAttribute;
    const p = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const along = i / steps;
      const centre = curve.getPointAt(along);
      const r = typeof radius === 'number' ? radius : radius(along);
      for (let j = 0; j <= sides; j++) {
        const n = i * (sides + 1) + j;
        p.fromBufferAttribute(at, n).sub(centre).multiplyScalar(r).add(centre);
        at.setXYZ(n, p.x, p.y, p.z);
      }
    }
    return this.mesh(geometry, material);
  }

  /** A ring standing around the y axis. */
  ring(
    material: THREE.Material,
    at: Point,
    radius: number,
    thick: number,
  ): THREE.Mesh {
    return this.mesh(
      new THREE.TorusGeometry(
        radius,
        thick,
        this.cut(16),
        this.cut(48, 14),
      ).rotateX(Math.PI / 2),
      material,
      at,
    );
  }

  /** A surface of revolution, whole or (centred on +z) `arc` of it. */
  turned(
    material: THREE.Material,
    profile: readonly (readonly [radius: number, y: number])[],
    arc = Math.PI * 2,
  ): THREE.Mesh {
    const curve = new THREE.SplineCurve(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
    );
    return this.mesh(
      new THREE.LatheGeometry(
        curve.getPoints(this.cut(40, 10)),
        this.cut(56, 14),
        -arc / 2,
        arc,
      ),
      material,
    );
  }

  eye({ iris, lid: skin, size, lash = 0.045, veins }: EyeLook): Eye {
    const group = new THREE.Group();
    const white = this.material(veins ? '#ffffff' : '#cfcac0', {
      roughness: 0.25,
      clearcoat: 0.6,
      ...(veins && { map: this.paint(512, 256, paintVeins) }),
    });
    const ink = this.material('#120c0a', { roughness: 0.2, clearcoat: 1 });
    const shine = this.shop.own(new THREE.MeshBasicMaterial({ color: '#fff' }));
    const gaze = new THREE.Group();
    gaze.add(
      this.ball(
        this.material(iris, { roughness: 0.3 }),
        [0, 0, 0.86],
        [0.5, 0.5, 0.2],
      ),
      this.ball(ink, [0, 0, 0.94], [0.32, 0.32, 0.16]),
      this.ball(shine, [-0.17, 0.2, 1.08], 0.1),
      this.ball(shine, [0.16, -0.15, 1.08], 0.05),
    );
    const lid = this.mesh(
      new THREE.SphereGeometry(
        1.12,
        this.cut(40, 12),
        this.cut(20, 6),
        0,
        Math.PI * 2,
        0,
        Math.PI / 2,
      ),
      skin,
    );
    if (lash)
      lid.add(
        this.mesh(
          new THREE.TorusGeometry(
            1.12,
            lash,
            this.cut(10),
            this.cut(40, 10),
            Math.PI,
          ).rotateX(Math.PI / 2),
          ink,
        ),
      );
    const eyeball = this.ball(white, [0, 0, 0], 1);
    for (const part of [eyeball, ...gaze.children, ...lid.children])
      part.castShadow = false;
    group.add(eyeball, gaze, lid);
    group.scale.set(size, size * 1.08, size * 0.55);
    return {
      group,
      look: (x, y) => gaze.rotation.set(-y * 0.38, x * 0.42, 0),
      // Half a shell turning on the eye's axis: back over the head, or down.
      close: (amount) => (lid.rotation.x = -1 + amount * 2.35),
    };
  }

  /** A sole's outline, toes to +z, `deep` thick under `top`. */
  sole(
    material: THREE.Material,
    top: number,
    deep: number,
    grow: number,
  ): THREE.Mesh {
    const outline = new THREE.Shape();
    outline.absellipse(0, 0.2, 0.235, 0.24, 0, Math.PI, false);
    outline.absellipse(0, -0.2, 0.195, 0.2, Math.PI, Math.PI * 2, false);
    return this.mesh(
      new THREE.ExtrudeGeometry(outline, {
        depth: deep,
        bevelSize: grow,
        bevelThickness: 0.025,
        bevelSegments: this.cut(4, 1),
        curveSegments: this.cut(28, 8),
      }).rotateX(Math.PI / 2),
      material,
      [0, top, 0],
    );
  }

  /** Laces, or straps, across the instep. */
  private laces(material: THREE.Material, thick: number): THREE.Mesh[] {
    return (
      [
        [0.2, 0.275],
        [0.12, 0.305],
        [0.04, 0.33],
      ] as const
    ).map(([z, y]) =>
      this.limb(
        material,
        [
          [-0.1, y - 0.03, z],
          [0, y, z + 0.01],
          [0.1, y - 0.03, z],
        ],
        thick,
        8,
      ),
    );
  }

  /** A canvas shoe, its sole on the ground. */
  sneaker(accent: string, upper = '#bdbab2'): THREE.Group {
    const canvas = this.cloth(upper, 5);
    const rubber = this.material('#cbc8c0', { roughness: 0.45 });
    return new THREE.Group().add(
      this.sole(rubber, 0.1, 0.07, 0.03),
      this.sole(this.material(accent, { roughness: 0.5 }), 0.11, 0.012, 0.037),
      this.ball(canvas, [0, 0.165, 0.13], [0.215, 0.135, 0.3]),
      this.ball(canvas, [0, 0.215, -0.16], [0.195, 0.195, 0.22]),
      this.ball(rubber, [0, 0.125, 0.3], [0.205, 0.105, 0.155]),
      ...this.laces(this.material('#dedbd4', { roughness: 0.8 }), 0.017),
    );
  }

  /** A work boot, up to the shin. */
  boot(leather: string): THREE.Group {
    const hide = this.material(leather, {
      roughness: 0.62,
      envMapIntensity: 0.12,
    });
    const rubber = this.material('#231b16', { roughness: 0.85 });
    return new THREE.Group().add(
      this.sole(rubber, 0.1, 0.07, 0.035),
      this.ball(hide, [0, 0.175, 0.17], [0.225, 0.155, 0.28]),
      this.ball(hide, [0, 0.215, -0.14], [0.2, 0.19, 0.22]),
      this.turned(hide, [
        [0.18, 0.2],
        [0.19, 0.32],
        [0.205, 0.46],
        [0.19, 0.47],
      ]).translateZ(-0.05),
      this.ring(hide, [0, 0.46, -0.05], 0.2, 0.036),
      ...this.laces(this.material('#c9a964', { roughness: 0.8 }), 0.018),
    );
  }

  /** Sandals over socks: a choice, defended. */
  sandal(strap: string, cross = false): THREE.Group {
    const sock = this.cloth('#c4c1b8', 6);
    const rubber = this.material(strap, { roughness: 0.6 });
    const over = (from: Point, to: Point) =>
      this.limb(
        rubber,
        [from, [(from[0] + to[0]) / 2, 0.325, (from[2] + to[2]) / 2], to],
        0.036,
        10,
      );
    return new THREE.Group().add(
      this.sole(rubber, 0.09, 0.055, 0.03),
      this.ball(sock, [0, 0.175, 0.13], [0.195, 0.125, 0.27]),
      this.ball(sock, [0, 0.215, -0.14], [0.175, 0.18, 0.2]),
      over([-0.2, 0.13, 0.26], [0.2, 0.13, cross ? 0.04 : 0.24]),
      over([-0.2, 0.13, cross ? 0.04 : 0.02], [0.2, 0.13, cross ? 0.26 : 0.02]),
    );
  }

  /** The doctor's clog: one smooth piece. */
  clog(color: string): THREE.Group {
    const rubber = this.material(color, { roughness: 0.4, clearcoat: 0.3 });
    return new THREE.Group().add(
      this.sole(rubber, 0.11, 0.08, 0.03),
      this.ball(rubber, [0, 0.18, 0.13], [0.23, 0.155, 0.31]),
      this.ball(rubber, [0, 0.18, -0.16], [0.2, 0.14, 0.21]),
    );
  }

  /** A box with soft edges. */
  box(
    material: THREE.Material | THREE.Material[],
    size: Point,
    at: Point = [0, 0, 0],
    round = 0.02,
  ): THREE.Mesh {
    return this.mesh(
      new RoundedBoxGeometry(...size, this.cut(4, 1), round),
      material as THREE.Material,
      at,
    );
  }

  /** A picture on a flat card, seen from +z. */
  card(
    width: number,
    height: number,
    at: Point,
    draw: (ctx: CanvasRenderingContext2D) => void,
    pixels = 256,
  ): THREE.Mesh {
    const card = this.mesh(
      new THREE.PlaneGeometry(width, height),
      this.material('#ffffff', {
        map: this.paint(pixels, Math.round((pixels * height) / width), draw),
        transparent: true,
        roughness: 0.4,
      }),
      at,
    );
    card.castShadow = false;
    return card;
  }
}

/** The points of the way from `from` to `to` (0…1) along a path. */
export function stretch(
  points: readonly Point[],
  from: number,
  to: number,
): Point[] {
  const curve = new THREE.CatmullRomCurve3(points.map(vec));
  return Array.from({ length: 9 }, (_, i) => {
    const { x, y, z } = curve.getPointAt(from + ((to - from) * i) / 8);
    return [x, y, z] as const;
  });
}

/** Bends a geometry point by point, then smooths it again. */
export function shape(
  geometry: THREE.BufferGeometry,
  bend: (point: THREE.Vector3) => void,
): THREE.BufferGeometry {
  const at = geometry.attributes['position'] as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    bend(p.fromBufferAttribute(at, i));
    at.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The white of an eye that has not closed since the funding round. */
function paintVeins(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#d6cdc6';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#c0483f';
  ctx.lineWidth = 2;
  // The front of the sphere is a quarter of the way round.
  for (const [side, y, bend] of [
    [-1, 100, 10],
    [-1, 132, -8],
    [-1, 158, 8],
    [1, 98, -8],
    [1, 128, 9],
    [1, 156, -9],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(128 + side * 104, y);
    ctx.lineTo(128 + side * 82, y + bend);
    ctx.lineTo(128 + side * 66, y - bend * 0.4);
    ctx.lineTo(128 + side * 50, y + bend * 0.6);
    ctx.stroke();
  }
}

export interface EyeLook {
  readonly iris: string;
  readonly lid: THREE.Material;
  readonly size: number;
  /** How heavy the lashes are; 0 for none. */
  readonly lash?: number;
  /** Bloodshot. */
  readonly veins?: boolean;
}

export interface Eye {
  readonly group: THREE.Group;
  look(x: number, y: number): void;
  /** 0 wide open … 1 shut. */
  close(amount: number): void;
}
