import { MOUNTS } from '@libs/game-core';
import * as THREE from 'three';
import { FRAME_SCARED } from '../../characters/cartoon/ink';
import { Cast, CastPose } from './cast';

const pose: CastPose = {
  characterId: 'novato',
  facing: 'down',
  frame: 0,
  team: 0,
  at: [2, 0, 3],
};

describe('Cast', () => {
  let scene: THREE.Scene;
  let cast: Cast;
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    scene = new THREE.Scene();
    cast = new Cast(scene, false);
  });
  afterEach(() => vi.restoreAllMocks());

  let time = 0;
  const frame = (...poses: [string, CastPose][]) => {
    cast.begin((time += 1), 1);
    for (const [id, p] of poses) cast.place(id, p, 0);
    cast.end();
  };
  const shapes = () => {
    const all = new Set<THREE.BufferGeometry>();
    scene.traverse((part) => {
      if (part instanceof THREE.Mesh) all.add(part.geometry);
    });
    return all;
  };
  const box = () => new THREE.Box3().setFromObject(scene, true);
  const meshes = () => {
    let n = 0;
    scene.traverse((part) => (n += part instanceof THREE.Mesh ? 1 : 0));
    return n;
  };

  it('stands a player on its cell, a little over a cell tall', () => {
    frame(['a', pose]);
    const { min, max } = box();
    expect((min.x + max.x) / 2).toBeCloseTo(2, 0);
    expect(min.y).toBeGreaterThan(-0.05);
    expect(max.y).toBeGreaterThan(1.1);
    expect(max.y).toBeLessThan(1.6);
  });

  it('welds a figure into few pieces, and builds it only once', () => {
    frame(['a', pose]);
    expect(meshes()).toBeLessThan(40);
    const built = shapes();
    frame(['a', { ...pose, facing: 'left', walking: true }]);
    frame(['a', { ...pose, frame: FRAME_SCARED }]);
    expect(shapes()).toEqual(built);
    expect([...shapes()].every((s) => built.has(s))).toBe(true);
  });

  it('turns to where the player faces', () => {
    frame(['a', { ...pose, facing: 'right' }]);
    const turned = scene.children[0]?.children[0];
    expect(turned?.rotation.y).toBeCloseTo(Math.PI / 2, 3);
  });

  it('hides whoever left', () => {
    frame(['a', pose], ['b', { ...pose, characterId: 'faisca', team: 1 }]);
    frame(['b', { ...pose, characterId: 'faisca', team: 1 }]);
    expect(scene.children.map((spot) => spot.visible)).toEqual([false, true]);
  });

  it('frees the model of whoever has been away for long, and all of them at the end', () => {
    frame(['a', pose], ['b', pose]);
    const freed = vi.fn();
    for (const shape of shapes()) shape.addEventListener('dispose', freed);
    const each = shapes().size / 2;
    for (let i = 0; i < 25; i++) frame(['b', pose]);
    expect(scene.children).toHaveLength(1);
    expect(freed).toHaveBeenCalledTimes(each);
    cast.dispose();
    expect(scene.children).toHaveLength(0);
    expect(freed).toHaveBeenCalledTimes(each * 2);
  });

  it.each(MOUNTS.map(({ id }) => id))(
    'rides the %s, and gets off',
    (mountId) => {
      frame(['a', pose]);
      const onFoot = box().max.y;
      const parts = meshes();
      frame(['a', { ...pose, mountId, walking: true }]);
      expect(box().max.y).toBeGreaterThan(onFoot + 0.1);
      expect(box().min.y).toBeGreaterThan(-0.08);
      frame(['a', pose]);
      expect(meshes()).toBe(parts);
    },
  );
});
