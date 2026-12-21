import * as THREE from 'three';
import { FIGURES } from './figures';
import type { FigureMood } from './kit';

const still: FigureMood = { look: { x: 0, y: 0 }, cheer: 0, calm: false };

describe.each(Object.entries(FIGURES))('the 3D %s', (_, build) => {
  let owned: { dispose(): void }[];
  const make = () => {
    owned = [];
    return build({
      own: (thing) => {
        owned.push(thing);
        return thing;
      },
      environment: null,
    });
  };
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('stands on the ground, about three units tall', () => {
    const { group, update } = make();
    update(0, 0.016, { ...still, calm: true });
    const box = new THREE.Box3().setFromObject(group, true);
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.min.y).toBeLessThan(0.1);
    expect(box.max.y).toBeGreaterThan(2.6);
    expect(box.max.y).toBeLessThan(3.4);
  });

  it('hands over everything the graphics card has to free', () => {
    const { group } = make();
    group.traverse((part) => {
      if (part instanceof THREE.Mesh) {
        expect(owned).toContain(part.geometry);
        expect(owned).toContain(part.material);
      }
    });
  });

  it('hops when cheering, and keeps still when asked for calm', () => {
    const { group, update } = make();
    const pose = () => {
      const all: number[] = [];
      group.traverse((p) =>
        all.push(...p.position, p.rotation.x, p.rotation.y),
      );
      return all;
    };
    update(1, 0.016, { ...still, cheer: 0.5 });
    expect(group.position.y).toBeGreaterThan(0.1);
    update(1, 0.016, { ...still, calm: true });
    const before = pose();
    update(12, 0.016, { ...still, calm: true });
    expect(pose()).toEqual(before);
  });
});
