import * as THREE from 'three';
import type { Point } from './kit';
import type { Person } from './person';

/** A mug with the team's stripe, full and hot. */
export function mug(p: Person, at: THREE.Group): void {
  const { kit } = p;
  const china = kit.material('#c9c5bb', { roughness: 0.22, clearcoat: 1 });
  at.add(
    kit.turned(china, [
      [0.001, -0.16],
      [0.13, -0.16],
      [0.15, -0.13],
      [0.152, 0.1],
      [0.152, 0.165],
      [0.138, 0.168],
      [0.13, 0.13],
      [0.128, 0.09],
    ]),
    kit.mesh(
      new THREE.CylinderGeometry(0.1555, 0.1555, 0.1, 48, 1, true),
      p.accent,
    ),
    coffee(p, 0.132, 0.115),
    kit.mesh(
      new THREE.TorusGeometry(0.085, 0.026, 14, 32),
      china,
      [-0.17, 0, 0],
    ),
  );
  p.steam(at, 0.17);
}

export const coffee = ({ kit }: Person, radius: number, y: number) =>
  kit.mesh(
    new THREE.CylinderGeometry(radius, radius, 0.01, 40),
    kit.material('#3a1d0f', { roughness: 0.15, clearcoat: 1 }),
    [0, y, 0],
  );

export const lensGlass = ({ kit }: Person) =>
  kit.material('#dbe9ff', {
    transparent: true,
    opacity: 0.07,
    roughness: 0.03,
    clearcoat: 1,
    envMapIntensity: 0.7,
    depthWrite: false,
  });

/** The arms of a pair of glasses and the bridge between the lenses. */
function temples({ kit }: Person, frame: THREE.Material): THREE.Mesh[] {
  return [
    ...[-1, 1].map((side) =>
      kit.limb(
        frame,
        [
          [side * 0.515, 0.07, 0.7],
          [side * 0.68, 0.08, 0.48],
          [side * 0.79, 0.06, 0.1],
        ],
        0.024,
        10,
      ),
    ),
    kit.limb(
      frame,
      [
        [-0.07, 0.05, 0.79],
        [0, 0.085, 0.81],
        [0.07, 0.05, 0.79],
      ],
      0.026,
      10,
    ),
  ];
}

export function roundGlasses(p: Person, frame: THREE.Material): void {
  const { kit, face } = p;
  const glass = lensGlass(p);
  for (const side of [-1, 1]) {
    const at: Point = [side * 0.29, 0.03, 0.75];
    const rim = kit.mesh(
      new THREE.TorusGeometry(0.235, 0.03, 18, 56),
      frame,
      at,
    );
    const lens = kit.ball(glass, at, [0.225, 0.225, 0.045]);
    rim.rotation.y = lens.rotation.y = side * 0.2;
    lens.castShadow = lens.receiveShadow = false;
    face.add(rim, lens);
  }
  face.add(...temples(p, frame));
}

export function squareGlasses(p: Person, frame: THREE.Material): void {
  const { kit, face } = p;
  const glass = lensGlass(p);
  for (const side of [-1, 1]) {
    const rim = new THREE.Shape();
    corners(rim, 0.25, 0.2, 0.07);
    const hole = new THREE.Path();
    corners(hole, 0.212, 0.162, 0.05);
    rim.holes.push(hole);
    const mesh = kit.mesh(
      new THREE.ExtrudeGeometry(rim, {
        depth: 0.03,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 3,
        curveSegments: 10,
      }),
      frame,
      [side * 0.29, 0.03, 0.74],
    );
    const lens = kit.ball(glass, [side * 0.29, 0.03, 0.75], [0.2, 0.15, 0.03]);
    mesh.rotation.y = lens.rotation.y = side * 0.2;
    lens.castShadow = lens.receiveShadow = false;
    face.add(mesh, lens);
  }
  face.add(...temples(p, frame));
}

function corners(path: THREE.Path, w: number, h: number, r: number): void {
  path.moveTo(-w + r, -h);
  path.lineTo(w - r, -h);
  path.quadraticCurveTo(w, -h, w, -h + r);
  path.lineTo(w, h - r);
  path.quadraticCurveTo(w, h, w - r, h);
  path.lineTo(-w + r, h);
  path.quadraticCurveTo(-w, h, -w, h - r);
  path.lineTo(-w, -h + r);
  path.quadraticCurveTo(-w, -h, -w + r, -h);
}

/** Big headphones over the ears of `on`, the head's group. */
export function headphones(
  p: Person,
  on: THREE.Group,
  plastic: THREE.Material,
): void {
  const { kit } = p;
  const band = kit.mesh(
    new THREE.TorusGeometry(0.86, 0.062, 18, 64, Math.PI * 0.94),
    plastic,
    [0, 0.02, -0.04],
  );
  band.rotation.z = Math.PI * 0.03;
  band.scale.set(1.02, 1, 1.5);
  on.add(band);
  for (const side of [-1, 1]) {
    const cup = earCup(p, plastic, 0.26);
    cup.position.set(side * 0.84, -0.02, -0.03);
    cup.rotation.z = -side * (Math.PI / 2);
    on.add(cup);
  }
}

/** One side of a headset, its pad down and its back up. */
export function earCup(
  { kit, accent }: Person,
  plastic: THREE.Material,
  r: number,
): THREE.Group {
  const k = r / 0.26;
  const pad = (wide: number, y: number, m: THREE.Material) =>
    kit.turned(m, [
      [0.001, y - 0.13 * k],
      [wide - 0.03, y - 0.13 * k],
      [wide, y - 0.1 * k],
      [wide, y - 0.03 * k],
      [wide - 0.03, y],
      [0.001, y],
    ]);
  return new THREE.Group().add(
    pad(r, 0.02 * k, kit.material('#15181e', { roughness: 0.85 })),
    pad(r - 0.015, 0.13 * k, plastic),
    kit.ring(accent, [0, 0.128 * k, 0], 0.15 * k, 0.022 * k),
  );
}

/** A phone, its screen to +z. */
export function phone(
  { kit }: Person,
  at: THREE.Group,
  draw: (ctx: CanvasRenderingContext2D) => void,
): void {
  const screen = kit.card(0.2, 0.34, [0, 0.03, 0.021], draw);
  const material = screen.material as THREE.MeshPhysicalMaterial;
  material.emissive.set('#ffffff');
  material.emissiveMap = material.map;
  material.emissiveIntensity = 0.1;
  at.add(
    kit.box(
      kit.material('#1b1d23', { roughness: 0.25, clearcoat: 0.8 }),
      [0.23, 0.39, 0.036],
      [0, 0.03, 0],
      0.016,
    ),
    screen,
  );
}
