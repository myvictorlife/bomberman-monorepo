import * as THREE from 'three';
import { blend, sausage, sculpt } from './sculpt';

describe('sculpt', () => {
  const ball = sausage([
    [-0.1, 0, 0, 0.2],
    [0.1, 0, 0, 0.2],
  ]);

  it('melts two shapes into one only where they are near', () => {
    expect(blend(0.1, 0.9, 0.05)).toBe(0.1);
    expect(blend(0.1, 0.1, 0.05)).toBeLessThan(0.1);
  });

  it('follows the surface it is given, with no holes and facing out', () => {
    const geometry = sculpt(ball, [-0.4, -0.3, -0.3], [0.4, 0.3, 0.3], 0.03);
    const at = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const faces = Array.from(geometry.getIndex()?.array ?? []);
    expect(faces.length).toBeGreaterThan(300);

    const p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i);
      expect(Math.abs(ball(p.x, p.y, p.z))).toBeLessThan(0.01);
    }

    // Closed: every edge is walked once each way.
    const edges = new Set<string>();
    for (let i = 0; i < faces.length; i += 3)
      for (let k = 0; k < 3; k++)
        edges.add(`${faces[i + k]}>${faces[i + ((k + 1) % 3)]}`);
    expect(edges.size).toBe(faces.length);
    for (const edge of edges)
      expect(edges.has(edge.split('>').reverse().join('>'))).toBe(true);

    const [a, b, c] = [0, 1, 2].map((k) =>
      new THREE.Vector3().fromBufferAttribute(at, faces[k] as number),
    ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const out = b.sub(a).cross(c.sub(a));
    expect(
      out.dot(p.fromBufferAttribute(normal, faces[0] as number)),
    ).toBeGreaterThan(0);
  });

  it('is darker in a fold than in the open', () => {
    const pair = sausage([
      [0, 0.1, 0, 0.1],
      [0.01, 0.1, 0, 0.1],
    ]);
    const twins = (x: number, y: number, z: number) =>
      Math.min(pair(x, y, z), pair(x, -y, z));
    const color = sculpt(
      twins,
      [-0.2, -0.3, -0.2],
      [0.2, 0.3, 0.2],
      0.02,
    ).getAttribute('color');
    const reds = Array.from({ length: color.count }, (_, i) => color.getX(i));
    expect(Math.max(...reds)).toBeCloseTo(1);
    expect(Math.min(...reds)).toBeLessThan(0.75);
  });
});
