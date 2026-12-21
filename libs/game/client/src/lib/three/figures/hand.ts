import * as THREE from 'three';
import type { FigureKit, Point } from './kit';
import { blend, Field, sausage, sculpt } from './sculpt';

/** What the thumb does: lies along the handle, closes over the fingers, or approves. */
export type Thumb = 'along' | 'over' | 'up';

type Joint = readonly [number, number, number, number];

/** Knuckle, first bend, second bend and tip, from the index to the little finger. */
const FINGERS: readonly (readonly Joint[])[] = [
  { y: 0.098, r: 0.038, long: 0 },
  { y: 0.03, r: 0.0395, long: 0.008 },
  { y: -0.038, r: 0.037, long: 0.002 },
  { y: -0.099, r: 0.031, long: -0.014 },
].map(({ y, r, long }) => [
  [0.088, y * 0.9, -0.03, r * 1.08],
  [0.094 + long, y, 0.075, r * 1.06],
  [0.03, y, 0.125 + long, r],
  [-0.045, y * 0.98, 0.112 + long, r * 0.96],
  [-0.077, y * 0.96, 0.062, r * 0.88],
]);

/** The same fingers folded short, their tips showing beside the ball of the thumb. */
const FOLDED = FINGERS.map((joints): readonly Joint[] => {
  const [knuckle, bend, middle] = joints as readonly [Joint, Joint, Joint];
  const [, y, z, r] = middle;
  return [
    knuckle,
    [bend[0] + 0.006, bend[1], bend[2], bend[3]],
    [0.052, y, z + 0.004, r * 1.04],
    [0.0, y * 0.94 - 0.004, z - 0.006, r],
  ];
});
/** The ball of the thumb, down to the wrist: only an open side shows it. */
const THENAR: readonly Joint[] = [
  [-0.055, 0.08, 0.03, 0.06],
  [-0.062, 0.0, 0.045, 0.07],
  [-0.035, -0.095, 0.01, 0.068],
];

const THUMBS: Record<Thumb, readonly Joint[]> = {
  along: [
    [0.0, -0.03, -0.055, 0.055],
    [-0.078, 0.045, -0.01, 0.047],
    [-0.075, 0.125, 0.055, 0.041],
    [-0.028, 0.188, 0.108, 0.036],
  ],
  over: [
    [0.0, -0.03, -0.055, 0.055],
    [-0.1, 0.02, 0.005, 0.046],
    [-0.112, 0.055, 0.098, 0.041],
    [-0.035, 0.062, 0.168, 0.037],
  ],
  up: [
    [-0.058, 0.04, 0.03, 0.06],
    [-0.066, 0.13, 0.03, 0.051],
    [-0.056, 0.205, 0.018, 0.046],
    [-0.034, 0.272, -0.014, 0.043],
  ],
};

/** Where the thumb's nail faces: one held up shows its pad to who is in front. */
const THUMBNAIL: Record<Thumb, Point> = {
  along: [-0.25, 0.1, 1],
  over: [-0.25, 0.1, 1],
  up: [-0.25, 0.1, -1],
};

/** Where the handle it closes on goes through it. */
export const HANDLE: Point = [0, 0, 0.045];

/**
 * A hand closed on a handle, in one skin: knuckles on the outer side (+x for
 * `side` 1), fingers across the front, growing out of a wrist at `wrist`.
 */
export function graspingHand(
  kit: FigureKit,
  skin: THREE.MeshPhysicalMaterial,
  side: 1 | -1,
  thumb: Thumb,
  wrist: Point,
): THREE.Group {
  const up = thumb === 'up';
  const fingers = (up ? FOLDED : FINGERS).map((joints) => sausage(joints));
  const joints = THUMBS[thumb];
  const thenar = sausage(THENAR);
  const thumbField = sausage(joints);
  const palm = sausage([
    [0.05, 0.072, -0.03, 0.068],
    [0.035, -0.075, -0.03, 0.066],
  ]);
  const heel = sausage([
    [0.0, 0.03, -0.045, 0.06],
    [0.0, -0.07, -0.045, 0.058],
  ]);
  const arm = sausage([
    [0.02, 0, -0.04, 0.085],
    [wrist[0] * side, wrist[1], wrist[2], 0.09],
  ]);
  const field: Field = (px, y, z) => {
    const x = px * side;
    let row = Infinity;
    for (const finger of fingers) {
      const d = finger(x, y, z);
      row = row === Infinity ? d : blend(row, d, 0.01);
    }
    const back = blend(
      blend(palm(x, y, z), heel(x, y, z), 0.05),
      arm(x, y, z),
      0.06,
    );
    if (!up) return blend(blend(back, row, 0.035), thumbField(x, y, z), 0.014);
    const ball = blend(thenar(x, y, z), thumbField(x, y, z), 0.05);
    return blend(blend(back, ball, 0.05), row, 0.012);
  };
  return modelled(kit, skin, side, field, [[joints, THUMBNAIL[thumb]]]);
}

/** Wider than this, a thumb does not get round to the other edge. */
const SPAN = 0.15;

/**
 * A hand behind a flat upright thing `half` wide, facing +z in the middle of
 * it all: four fingers come over its outer edge (+x for `side` 1). The thumb
 * closes over the other edge, or stays on the outer one when that is too far.
 */
export function pinchingHand(
  kit: FigureKit,
  skin: THREE.MeshPhysicalMaterial,
  side: 1 | -1,
  half: number,
  wrist: Point,
): THREE.Group {
  const small = half < SPAN;
  // Behind something wide the hand moves out, to where its fingers reach.
  const palmX = small ? 0 : half - 0.12;
  const joints = [
    { y: 0.088, r: 0.036, long: 0 },
    { y: 0.018, r: 0.0375, long: 0.012 },
    { y: -0.052, r: 0.0355, long: 0.004 },
    { y: -0.115, r: 0.031, long: -0.014 },
  ].map(({ y, r, long }): readonly Joint[] => [
    [palmX + 0.05, y * 0.85 - 0.035, -0.08, r * 1.12],
    [half + 0.006, y - 0.022, -0.066, r * 1.02],
    [half + 0.032, y - 0.004, -0.002, r * 0.95],
    [half + 0.006, y + 0.01, 0.046, r * 0.92],
    [half - (small ? 0.026 : 0.052) - long, y + 0.02, 0.05, r * 0.84],
  ]);
  const thumb: readonly Joint[] = small
    ? [
        // From behind, so it reads as the hand at the back: only its tip shows.
        [0, -0.085, -0.1, 0.056],
        [-half * 0.6, -0.02, -0.088, 0.049],
        [-half - 0.012, 0.022, -0.055, 0.043],
        [-half - 0.03, 0.04, 0.004, 0.039],
        [-half + 0.004, 0.05, 0.046, 0.035],
        [-half + 0.024, 0.054, 0.05, 0.032],
      ]
    : [
        [palmX, -0.02, -0.09, 0.055],
        [palmX + 0.02, 0.08, -0.075, 0.046],
        [palmX + 0.03, 0.15, -0.065, 0.04],
      ];
  const fingers = joints.map((finger) => sausage(finger));
  const thumbField = sausage(thumb);
  const palm = sausage([
    [palmX + 0.035, 0.035, -0.095, 0.07],
    [palmX + 0.01, -0.09, -0.1, 0.076],
  ]);
  const arm = sausage([
    [palmX, -0.09, -0.11, 0.08],
    [wrist[0] * side, wrist[1], wrist[2], 0.09],
  ]);
  const field: Field = (px, y, z) => {
    const x = px * side;
    const row = fingers.reduce(
      (near, finger) => blend(near, finger(x, y, z), 0.016),
      Infinity,
    );
    const back = blend(palm(x, y, z), arm(x, y, z), 0.06);
    return blend(blend(back, row, 0.035), thumbField(x, y, z), 0.03);
  };
  return modelled(
    kit,
    skin,
    side,
    field,
    [
      ...joints.map((finger) => [finger, [0, 0, 1]] as const),
      ...(small ? [[thumb, [-0.2, 0.1, 1]] as const] : []),
    ],
    [
      [-0.29, -0.36, -0.31],
      [0.29, 0.25, 0.13],
    ],
  );
}

/**
 * A hand round an upright thing `r` thick that stands in the middle of it all:
 * the palm on its outer side (+x for `side` 1), four fingers across the front,
 * the thumb round the back.
 */
export function wrappingHand(
  kit: FigureKit,
  skin: THREE.MeshPhysicalMaterial,
  side: 1 | -1,
  r: number,
  wrist: Point,
): THREE.Group {
  // A point `turn` round the thing from its outer side, `out` off its surface.
  const round = (
    turn: number,
    y: number,
    out: number,
    thick: number,
  ): Joint => [
    Math.cos(turn) * (r + out),
    y,
    Math.sin(turn) * (r + out),
    thick,
  ];
  const joints = [
    { y: 0.098, thick: 0.037, long: 1.62 },
    { y: 0.03, thick: 0.0385, long: 1.76 },
    { y: -0.038, thick: 0.0365, long: 1.68 },
    { y: -0.1, thick: 0.032, long: 1.48 },
  ].map(({ y, thick, long }): readonly Joint[] => [
    round(-0.15, y * 0.88, 0.048, thick * 1.1),
    round(long * 0.33, y, 0.04, thick * 1.06),
    round(long * 0.66, y, 0.034, thick),
    round(long * 0.86, y * 0.99, 0.03, thick * 0.96),
    round(long, y * 0.98, 0.024, thick * 0.9),
  ]);
  const fingers = joints.map((finger) => sausage(finger));
  const thumb = sausage([
    round(-0.35, 0.02, 0.05, 0.056),
    round(-0.85, 0.07, 0.04, 0.047),
    round(-1.4, 0.1, 0.034, 0.041),
    round(-1.8, 0.11, 0.03, 0.037),
  ]);
  const palm = sausage([
    [r + 0.045, 0.06, -0.035, 0.066],
    [r + 0.035, -0.075, -0.035, 0.068],
  ]);
  const arm = sausage([
    [r + 0.03, -0.04, -0.04, 0.078],
    [wrist[0] * side, wrist[1], wrist[2], 0.09],
  ]);
  const field: Field = (px, y, z) => {
    const x = px * side;
    const row = fingers.reduce(
      (near, finger) => blend(near, finger(x, y, z), 0.01),
      Infinity,
    );
    const back = blend(palm(x, y, z), arm(x, y, z), 0.06);
    return blend(blend(back, row, 0.04), thumb(x, y, z), 0.035);
  };
  const [inner, outer] = [-r - 0.09, r + 0.16];
  return modelled(
    kit,
    skin,
    side,
    field,
    joints.map((finger) => [finger, [-0.2, 0, 1]] as const),
    [
      [side > 0 ? inner : -outer, -0.3, -r - 0.13],
      [side > 0 ? outer : -inner, 0.2, r + 0.11],
    ],
  );
}

/** Wrist to fingertips of an open hand hanging down, its back to +z. */
const OPEN: readonly (readonly Joint[])[] = [
  { x: -0.07, r: 0.036, long: 0.155 },
  { x: -0.023, r: 0.038, long: 0.178 },
  { x: 0.025, r: 0.036, long: 0.165 },
  { x: 0.069, r: 0.031, long: 0.132 },
].map(({ x, r, long }) => [
  [x, -0.055, 0.012, r * 1.08],
  [x * 1.06, -0.055 - long * 0.5, 0.018, r * 1.02],
  [x * 1.04, -0.055 - long * 0.85, -0.004, r * 0.96],
  [x, -0.055 - long * 1.1, -0.036, r * 0.88],
]);
const OPEN_THUMB: readonly Joint[] = [
  [-0.03, 0.02, -0.01, 0.05],
  [-0.092, -0.025, 0.012, 0.043],
  [-0.128, -0.082, 0.026, 0.038],
  [-0.137, -0.128, 0.022, 0.034],
];

/** An open hand at rest: fingers down, thumb to the inside, its back to +z. */
export function openHand(
  kit: FigureKit,
  skin: THREE.MeshPhysicalMaterial,
  side: 1 | -1,
  wrist: Point,
  bare = true,
): THREE.Group {
  const fingers = OPEN.map((joints) => sausage(joints));
  // The bones of the back of the hand, fanning out to the knuckles.
  const bones = OPEN.map(([knuckle]) => {
    const [x, y, z] = knuckle as Joint;
    return sausage([
      [x * 0.55, 0.05, 0, 0.05],
      [x * 0.92, y, z - 0.008, 0.042],
    ]);
  });
  const thumb = sausage(OPEN_THUMB);
  // A glove goes over the arm; a bare wrist is the arm.
  const arm = sausage([
    [0, 0.03, 0, bare ? 0.07 : 0.085],
    [wrist[0] * side, wrist[1], wrist[2], bare ? 0.09 : 0.118],
  ]);
  const field: Field = (px, y, z) => {
    const x = px * side;
    const row = Math.min(...fingers.map((finger) => finger(x, y, z)));
    const back = bones.reduce(
      (near, bone) => blend(near, bone(x, y, z), 0.035),
      arm(x, y, z),
    );
    return blend(blend(back, row, 0.03), thumb(x, y, z), 0.035);
  };
  return modelled(
    kit,
    skin,
    side,
    field,
    bare
      ? [
          [OPEN_THUMB, [-0.5, 0, 1]],
          ...OPEN.map((joints) => [joints, [0, 0, 1]] as const),
        ]
      : [],
  );
}

/** The skin of `field`, and a nail at the end of each limb, facing `out`. */
function modelled(
  kit: FigureKit,
  skin: THREE.MeshPhysicalMaterial,
  side: 1 | -1,
  field: Field,
  nails: readonly (readonly [readonly Joint[], Point])[],
  [low, high]: readonly [Point, Point] = [
    [-0.24, -0.31, -0.24],
    [0.24, 0.33, 0.24],
  ],
): THREE.Group {
  const flesh = skin.clone();
  flesh.vertexColors = true;
  const hand = new THREE.Group();
  hand.add(
    kit.mesh(sculpt(field, low, high, 0.6 / kit.cut(56, 24)), kit.keep(flesh)),
  );
  if (!nails.length) return hand;
  const tint = skin.color.clone().lerp(new THREE.Color('#f3b9a4'), 0.45);
  const horn = kit.material(`#${tint.getHexString()}`, {
    roughness: 0.4,
    clearcoat: 0.25,
  });
  for (const [joints, facing] of nails) {
    const [bx, by, bz] = joints[joints.length - 2] as Joint;
    const [tx, ty, tz, r] = joints[joints.length - 1] as Joint;
    const along = new THREE.Vector3(
      (tx - bx) * side,
      ty - by,
      tz - bz,
    ).normalize();
    const out = new THREE.Vector3(facing[0] * side, facing[1], facing[2]);
    out.addScaledVector(along, -out.dot(along)).normalize();
    const nail = kit.ball(horn, [0, 0, 0], [r * 0.57, r * 0.73, 0.008]);
    nail.position
      .set(tx * side, ty, tz)
      .addScaledVector(out, r * 0.93)
      .addScaledVector(along, r * 0.32);
    nail.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3().crossVectors(along, out),
        along,
        out,
      ),
    );
    hand.add(nail);
  }
  return hand;
}
