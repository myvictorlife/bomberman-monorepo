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
  let owned: number;
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    scene = new THREE.Scene();
    owned = 0;
    cast = new Cast(
      scene,
      (thing) => {
        owned++;
        return thing;
      },
      false,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const frame = (...poses: [string, CastPose][]) => {
    cast.begin(1, 1);
    for (const [id, p] of poses) cast.place(id, p, 0);
    cast.end();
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
    const built = owned;
    frame(['a', { ...pose, facing: 'left', walking: true }]);
    frame(['a', { ...pose, frame: FRAME_SCARED }]);
    expect(owned).toBe(built);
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
