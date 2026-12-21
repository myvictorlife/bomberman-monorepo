import type { PowerUpKind } from '@libs/game-core';
import * as THREE from 'three';
import { FigureKit, Point, Workshop } from './kit';

type Build = (kit: FigureKit, stage: number) => THREE.Object3D[];

/** What lights itself: a spark, a flame, a lamp. */
const lit = (kit: FigureKit, color: string, power = 1.4) =>
  kit.material(color, {
    emissive: color,
    emissiveIntensity: power,
    roughness: 0.5,
  });

/** A round bomb of some colour, its fuse burning. */
const bomb = (kit: FigureKit, color: string): THREE.Object3D[] => [
  kit.ball(
    kit.material(color, {
      roughness: 0.22,
      clearcoat: 1,
      envMapIntensity: 0.9,
    }),
    [0, -0.08, 0],
    0.42,
  ),
  kit.mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.14, 24),
    kit.material('#77757a', { roughness: 0.4, metalness: 0.4 }),
    [0, 0.36, 0],
  ),
  kit.limb(
    kit.material('#d9c3a0'),
    [
      [0, 0.4, 0],
      [0.05, 0.55, 0],
      [0.2, 0.6, 0],
    ],
    0.032,
    10,
  ),
  kit.ball(lit(kit, '#ffb63a', 2.4), [0.22, 0.61, 0], 0.075),
];

/** A tongue of fire: round at the foot, a point at the top. */
const tongue = (
  kit: FigureKit,
  material: THREE.Material,
  size: Point,
  at: Point,
  lean = 0,
) => {
  const mesh = kit.turned(material, [
    [0.001, -0.5],
    [0.3, -0.42],
    [0.42, -0.16],
    [0.3, 0.16],
    [0.12, 0.42],
    [0.001, 0.66],
  ]);
  mesh.scale.set(...size);
  mesh.position.set(...at);
  mesh.rotation.z = lean;
  return mesh;
};

/** Footwear shows better from the side. */
const sideways = (...parts: THREE.Object3D[]): THREE.Object3D[] => {
  const turned = new THREE.Group().add(...parts);
  turned.rotation.y = -0.75;
  return [turned];
};

const skate: Build = (kit) => {
  const shoe = kit.boot('#d9a520');
  shoe.scale.setScalar(1.35);
  shoe.position.y = -0.24;
  const steel = kit.material('#8c93a3', { roughness: 0.35, metalness: 0.6 });
  const wheel = kit.material('#e0483a', { roughness: 0.4, clearcoat: 0.6 });
  const hub = kit.material('#f1ede2', { roughness: 0.4 });
  const wheels = [-0.27, 0.36].flatMap((z) =>
    [-0.2, 0.2].flatMap((x) =>
      [
        [wheel, 0.13, 0.12],
        [hub, 0.055, 0.14],
      ].map(([material, radius, wide]) =>
        kit.mesh(
          new THREE.CylinderGeometry(
            radius as number,
            radius as number,
            wide as number,
            28,
          ).rotateZ(Math.PI / 2),
          material as THREE.Material,
          [x, -0.4, z],
        ),
      ),
    ),
  );
  return sideways(
    shoe,
    kit.box(steel, [0.3, 0.07, 0.86], [0, -0.27, 0.04]),
    ...wheels,
  );
};

const spiked: Build = (kit) => {
  const steel = kit.material('#c9ccd6', { roughness: 0.25, metalness: 0.7 });
  const spikes = (
    [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, -1, 0],
      [0.7, 0.5, 0.7],
      [-0.7, 0.5, 0.7],
      [0.7, 0.5, -0.7],
      [-0.7, 0.5, -0.7],
      [0.7, -0.55, 0.7],
      [-0.7, -0.55, 0.7],
      [0.7, -0.55, -0.7],
      [-0.7, -0.55, -0.7],
    ] as const
  ).map((way) => {
    const out = new THREE.Vector3(...way).normalize();
    const spike = kit.mesh(new THREE.ConeGeometry(0.085, 0.26, 18), steel);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    spike.position
      .copy(out)
      .multiplyScalar(0.5)
      .setY(out.y * 0.5 - 0.08);
    return spike;
  });
  return [...bomb(kit, '#b01712'), ...spikes];
};

const remote: Build = (kit) => {
  const shell = kit.material('#3b4a7a', { roughness: 0.4, clearcoat: 0.6 });
  const dark = kit.material('#1a1f2e', { roughness: 0.5 });
  const steel = kit.material('#c9ccd6', { roughness: 0.25, metalness: 0.7 });
  const button = kit.mesh(
    new THREE.CylinderGeometry(0.15, 0.16, 0.12, 36).rotateX(Math.PI / 2),
    kit.material('#e8332c', {
      emissive: '#e8332c',
      emissiveIntensity: 0.5,
      roughness: 0.25,
      clearcoat: 1,
    }),
    [0, 0.08, 0.2],
  );
  return [
    kit.box(shell, [0.56, 0.86, 0.28], [0, -0.08, 0], 0.09),
    kit.box(dark, [0.44, 0.72, 0.06], [0, -0.08, 0.13], 0.03),
    button,
    ...[-0.22, -0.34].map((y) =>
      kit.box(steel, [0.26, 0.05, 0.04], [0, y, 0.17]),
    ),
    kit.limb(
      steel,
      [
        [0.17, 0.32, 0],
        [0.24, 0.52, 0],
        [0.31, 0.72, 0],
      ],
      0.022,
      10,
    ),
    kit.ball(lit(kit, '#5fd4ff', 2), [0.32, 0.75, 0], 0.06),
  ];
};

const vest: Build = (kit) => {
  const half: readonly Point[] = [
    [0.15, 0.36, 0],
    [0.18, 0.54, 0],
    [0.36, 0.5, 0],
    [0.33, 0.26, 0],
    [0.38, 0.1, 0],
    [0.46, 0.02, 0],
    [0.45, -0.5, 0],
  ];
  const outline = new THREE.Shape();
  outline.moveTo(0, 0.28);
  for (const [x, y] of half) outline.lineTo(x, y);
  for (const [x, y] of [...half].reverse()) outline.lineTo(-x, y);
  outline.closePath();
  const cloth = kit.material('#1fa58a', { roughness: 0.75 });
  const body = kit.mesh(
    new THREE.ExtrudeGeometry(outline, {
      depth: 0.22,
      bevelSize: 0.05,
      bevelThickness: 0.07,
      bevelSegments: 5,
    }).translate(0, 0, -0.11),
    cloth,
  );
  const plate = kit.material('#137763', { roughness: 0.6 });
  const strap = kit.material('#f2d35c', {
    emissive: '#f2d35c',
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  return [
    body,
    ...[-0.2, 0.2].map((x) =>
      kit.box(plate, [0.27, 0.24, 0.1], [x, -0.34, 0.19], 0.035),
    ),
    kit.box(plate, [0.5, 0.2, 0.08], [0, 0.04, 0.19], 0.035),
    kit.box(strap, [0.97, 0.07, 0.4], [0, -0.16, 0], 0.025),
  ];
};

const glove: Build = (kit) => {
  const leather = kit.material('#d9822b', { roughness: 0.6 });
  const cuff = kit.material('#8c3f1a', { roughness: 0.7 });
  return [
    kit.box(leather, [0.56, 0.5, 0.26], [0, -0.08, 0], 0.12),
    ...[-0.2, -0.067, 0.067, 0.2].map((x, i) =>
      kit.limb(
        leather,
        [
          [x, 0.08, 0],
          [x * 1.25, 0.32, 0.02],
          [x * 1.4, (i === 1 || i === 2 ? 0.55 : 0.47) as number, 0.08],
        ],
        0.088,
      ),
    ),
    ...[-0.2, -0.067, 0.067, 0.2].map((x, i) =>
      kit.ball(
        leather,
        [x * 1.4, i === 1 || i === 2 ? 0.55 : 0.47, 0.08],
        0.09,
      ),
    ),
    kit.limb(
      leather,
      [
        [-0.2, -0.16, 0.04],
        [-0.38, -0.04, 0.1],
        [-0.46, 0.14, 0.14],
      ],
      0.1,
    ),
    kit.ball(leather, [-0.46, 0.14, 0.14], 0.1),
    kit.turned(cuff, [
      [0.001, -0.5],
      [0.27, -0.58],
      [0.3, -0.56],
      [0.25, -0.36],
      [0.2, -0.28],
    ]),
    kit.ring(kit.material('#f2d35c'), [0, -0.36, 0], 0.255, 0.028),
  ];
};

const kick: Build = (kit) => {
  const shoe = kit.boot('#8a4bd0');
  shoe.scale.setScalar(1.5);
  shoe.position.set(0, -0.36, -0.12);
  shoe.rotation.x = -0.32;
  const ball = new THREE.Group().add(...bomb(kit, '#1b1e29'));
  ball.scale.setScalar(0.42);
  ball.position.set(0, 0.12, 0.62);
  return sideways(shoe, ball);
};

const flame = (kit: FigureKit): THREE.Object3D[] => {
  const red = lit(kit, '#e23a12', 0.7);
  const orange = lit(kit, '#ff7a1a', 0.8);
  const yellow = lit(kit, '#ffd35a', 1);
  return [
    tongue(kit, orange, [1, 1, 0.8], [0, 0, 0]),
    tongue(kit, red, [0.62, 0.72, 0.55], [-0.27, -0.12, -0.06], 0.32),
    tongue(kit, red, [0.62, 0.64, 0.55], [0.28, -0.16, -0.06], -0.32),
    tongue(kit, yellow, [0.56, 0.58, 0.5], [0, -0.17, 0.2]),
    tongue(kit, yellow, [0.56, 0.58, 0.5], [0, -0.17, -0.2]),
  ];
};

/** All the fire there is: the flame, in a golden bowl. */
const fullfire: Build = (kit) => {
  const gold = kit.material('#e0a526', {
    roughness: 0.25,
    metalness: 0.6,
    envMapIntensity: 0.9,
  });
  const fire = new THREE.Group().add(...flame(kit));
  fire.position.y = 0.2;
  return [
    fire,
    kit.turned(gold, [
      [0.001, -0.62],
      [0.26, -0.6],
      [0.16, -0.48],
      [0.3, -0.36],
      [0.47, -0.16],
      [0.42, -0.15],
      [0.001, -0.24],
    ]),
    kit.ring(gold, [0, -0.16, 0], 0.45, 0.04),
  ];
};

/** A bomb too big for its shell: it glows through the seams. */
const powerbomb: Build = (kit) => {
  const hot = lit(kit, '#ff3a1e', 1.8);
  const seams = [0, Math.PI / 2].map((turn) => {
    const seam = kit.ring(hot, [0, -0.08, 0], 0.475, 0.035);
    seam.rotation.set(Math.PI / 2, 0, turn + Math.PI / 4);
    return seam;
  });
  const ball = new THREE.Group().add(...bomb(kit, '#2a1a22'));
  ball.scale.setScalar(1.13);
  ball.position.y = 0.01;
  return [ball, kit.ring(hot, [0, -0.08, 0], 0.475, 0.035), ...seams];
};

const skull: Build = (kit) => {
  const bone = kit.material('#e6e0ee', { roughness: 0.45, clearcoat: 0.4 });
  const hole = kit.material('#1a1426', { roughness: 0.9 });
  const ember = lit(kit, '#a06bff', 2);
  return [
    kit.ball(bone, [0, 0.12, 0], [0.48, 0.44, 0.46]),
    kit.box(bone, [0.52, 0.34, 0.42], [0, -0.26, 0.1], 0.1),
    ...[-1, 1].flatMap((side) => [
      kit.ball(bone, [side * 0.32, -0.08, 0.22], [0.14, 0.12, 0.16]),
      kit.ball(hole, [side * 0.18, 0.06, 0.38], [0.135, 0.15, 0.1]),
      kit.ball(ember, [side * 0.18, 0.05, 0.47], 0.035),
    ]),
    kit.mesh(new THREE.ConeGeometry(0.06, 0.12, 4), hole, [0, -0.12, 0.44]),
    ...[-0.15, -0.05, 0.05, 0.15].map((x) =>
      kit.box(hole, [0.022, 0.17, 0.05], [x, -0.36, 0.3], 0.008),
    ),
  ];
};

/** An alarm clock. */
const clock: Build = (kit) => {
  const blue = kit.material('#2f86c9', { roughness: 0.3, clearcoat: 0.8 });
  const steel = kit.material('#c9ccd6', { roughness: 0.25, metalness: 0.7 });
  const white = kit.material('#f3f1e8', { roughness: 0.5 });
  const ink = kit.material('#1b2430', { roughness: 0.5 });
  const disc = (radius: number, deep: number) =>
    new THREE.CylinderGeometry(radius, radius, deep, 48).rotateX(Math.PI / 2);
  const hand = (long: number, turn: number) => {
    const bar = kit.box(ink, [0.05, long, 0.025], [0, 0, 0.19], 0.01);
    bar.rotation.z = turn;
    bar.position.set(
      (-Math.sin(turn) * long) / 2,
      -0.06 + (Math.cos(turn) * long) / 2,
      0.19,
    );
    return bar;
  };
  const rim = kit.ring(blue, [0, -0.06, 0.15], 0.42, 0.055);
  rim.rotation.x = Math.PI / 2;
  return [
    kit.mesh(disc(0.44, 0.28), blue, [0, -0.06, 0]),
    kit.mesh(disc(0.4, 0.04), white, [0, -0.06, 0.15]),
    rim,
    ...Array.from({ length: 12 }, (_, i) => {
      const turn = (i / 12) * Math.PI * 2;
      const mark = kit.box(
        ink,
        [0.03, i % 3 ? 0.045 : 0.09, 0.02],
        [Math.sin(turn) * 0.31, -0.06 + Math.cos(turn) * 0.31, 0.175],
        0.006,
      );
      mark.rotation.z = -turn;
      return mark;
    }),
    hand(0.27, 0),
    hand(0.19, -2.1),
    ...[-1, 1].flatMap((side) => {
      const bell = kit.ball(steel, [side * 0.24, 0.4, 0], [0.17, 0.13, 0.15]);
      bell.rotation.z = -side * 0.5;
      return [
        bell,
        kit.limb(
          steel,
          [
            [side * 0.24, -0.4, 0],
            [side * 0.31, -0.5, 0],
            [side * 0.36, -0.6, 0],
          ],
          0.04,
          10,
        ),
      ];
    }),
    kit.box(steel, [0.05, 0.16, 0.05], [0, 0.44, 0]),
  ];
};

const oneup: Build = (kit) => {
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.46);
  heart.bezierCurveTo(-0.62, -0.08, -0.52, 0.42, -0.22, 0.42);
  heart.bezierCurveTo(-0.08, 0.42, 0, 0.32, 0, 0.2);
  heart.bezierCurveTo(0, 0.32, 0.08, 0.42, 0.22, 0.42);
  heart.bezierCurveTo(0.52, 0.42, 0.62, -0.08, 0, -0.46);
  return [
    kit.mesh(
      new THREE.ExtrudeGeometry(heart, {
        depth: 0.12,
        bevelSize: 0.09,
        bevelThickness: 0.14,
        bevelSegments: kit.cut(10, 4),
        curveSegments: kit.cut(24, 8),
      }).translate(0, 0, -0.06),
      kit.material('#c90f42', {
        roughness: 0.2,
        clearcoat: 1,
        envMapIntensity: 0.8,
      }),
    ),
  ];
};

/** A ghost halfway through a brick wall. */
const wallpass: Build = (kit) => {
  const bricks = ['#c0764a', '#ad6238'].map((color) =>
    kit.material(color, { roughness: 0.85 }),
  );
  const mortar = kit.material('#8d8378', { roughness: 0.95 });
  const sheet = kit.material('#eef1ff', {
    emissive: '#aebcff',
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const ink = kit.material('#1b1726', { roughness: 0.3 });
  const wall = [0, 1, 2, 3].flatMap((row) =>
    (row % 2 ? [-0.36, 0, 0.36] : [-0.45, -0.18, 0.18, 0.45]).map((x, i) =>
      kit.box(
        bricks[(row + i) % 2] as THREE.Material,
        [row % 2 || Math.abs(x) < 0.3 ? 0.33 : 0.17, 0.22, 0.24],
        [x, -0.44 + row * 0.25, -0.12],
        0.025,
      ),
    ),
  );
  return [
    kit.box(mortar, [1.0, 0.96, 0.17], [0, -0.07, -0.12]),
    ...wall,
    kit.ball(sheet, [0, 0.08, 0.1], [0.27, 0.3, 0.27]),
    kit
      .turned(sheet, [
        [0.001, -0.42],
        [0.27, -0.5],
        [0.34, -0.46],
        [0.29, -0.18],
        [0.27, 0.08],
      ])
      .translateZ(0.1),
    ...[-1, 1].flatMap((side) => [
      kit.ball(ink, [side * 0.1, 0.1, 0.35], [0.042, 0.062, 0.03]),
      kit.ball(sheet, [side * 0.31, -0.1, 0.28], [0.09, 0.08, 0.12]),
    ]),
    kit.ball(ink, [0, -0.03, 0.365], [0.04, 0.05, 0.025]),
  ];
};

/** Teal patches on cream, and cracks that go further round at every stage. */
const egg: Build = (kit, stage) => [
  kit.turned(
    kit.material('#ffffff', {
      map: kit.paint(1024, 512, (ctx) => paintShell(ctx, stage)),
      roughness: 0.4,
      clearcoat: 0.5,
    }),
    [
      [0.001, -0.56],
      [0.27, -0.5],
      [0.42, -0.2],
      [0.39, 0.12],
      [0.25, 0.41],
      [0.12, 0.54],
      [0.001, 0.57],
    ],
  ),
];

function paintShell(ctx: CanvasRenderingContext2D, stage: number): void {
  ctx.fillStyle = '#efe6cf';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = '#2f9f84';
  for (const [x, y, w, h, turn] of [
    [420, 150, 92, 58, 0.4],
    [610, 290, 98, 62, -0.3],
    [430, 390, 80, 46, 0.2],
    [800, 160, 100, 60, 0.3],
    [900, 380, 90, 56, -0.2],
    [180, 270, 104, 62, 0.2],
    [90, 120, 70, 44, 0],
    [250, 440, 80, 34, 0],
    [620, 80, 60, 28, 0],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, turn, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!stage) return;
  // From the front, both ways round.
  const reach = [0, 130, 270, 512][Math.min(3, stage)] ?? 0;
  ctx.lineJoin = 'round';
  for (const [color, width] of [
    ['#2a1a10', 20],
    ...(stage > 2 ? [['#ffd873', 9]] : []),
  ] as [string, number][]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = 512 - reach, up = false; x <= 512 + reach; x += 43, up = !up)
      ctx.lineTo(x, up ? 190 : 262);
    ctx.stroke();
  }
}

/** The most an item measures, whichever way. */
const WIDEST = 1.3;

const BUILDS: Record<PowerUpKind, Build> = {
  bomb: (kit) => bomb(kit, '#232838'),
  fire: flame,
  speed: skate,
  pierce: spiked,
  remote,
  vest,
  glove,
  kick,
  egg,
  wallpass,
  fullfire,
  powerbomb,
  skull,
  clock,
  oneup,
};

/**
 * An item as an object, about one unit tall around its own middle. The egg
 * comes as cracked as its `stage`.
 */
export function buildItem(
  kind: PowerUpKind,
  shop: Workshop,
  stage = 0,
): THREE.Group {
  const parts = new THREE.Group().add(
    ...BUILDS[kind](new FigureKit(shop), stage),
  );
  const box = new THREE.Box3().setFromObject(parts);
  const { x, y, z } = box.getSize(new THREE.Vector3());
  parts.scale.setScalar(Math.min(1, WIDEST / Math.max(x, y, z)));
  box.getCenter(parts.position).multiplyScalar(-parts.scale.x);
  return new THREE.Group().add(parts);
}
