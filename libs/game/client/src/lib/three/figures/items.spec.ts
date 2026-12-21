import type { PowerUpKind } from '@libs/game-core';
import * as THREE from 'three';
import { ItemProps, joined } from './item-props';
import { buildItem } from './items';

describe('buildItem', () => {
  const owned: unknown[] = [];
  const shop = {
    own: <T>(thing: T): T => {
      owned.push(thing);
      return thing;
    },
    environment: null,
  };
  const kinds: PowerUpKind[] = [
    'bomb',
    'fire',
    'speed',
    'pierce',
    'remote',
    'vest',
    'glove',
    'kick',
    'egg',
    'wallpass',
    'fullfire',
    'powerbomb',
    'skull',
    'clock',
    'oneup',
  ];

  it.each(kinds)('makes the %s about one unit big, all of it freed', (kind) => {
    const item = buildItem(kind, shop);
    const box = new THREE.Box3().setFromObject(item, true);
    const size = box.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.9);
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(1.7);
    expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(0.1);
    item.traverse((part) => {
      if (part instanceof THREE.Mesh) {
        expect(owned).toContain(part.geometry);
        expect(owned).toContain(part.material);
      }
    });
  });

  it('joins its parts into one mesh per material, the same size', () => {
    const item = buildItem('clock', shop);
    const before = new THREE.Box3().setFromObject(item, true);
    const whole = joined(item, shop);
    const materials = whole.children.map((c) => (c as THREE.Mesh).material);
    expect(new Set(materials).size).toBe(whole.children.length);
    expect(whole.children.length).toBeLessThan(6);
    const after = new THREE.Box3().setFromObject(whole, true);
    expect(after.min.distanceTo(before.min)).toBeLessThan(0.01);
    expect(after.max.distanceTo(before.max)).toBeLessThan(0.01);
  });
});

describe('ItemProps', () => {
  it('shows a copy for each one placed, and takes away what is gone', () => {
    const scene = new THREE.Scene();
    const props = new ItemProps(
      scene,
      { own: (thing) => thing, environment: null },
      new THREE.Texture(),
    );
    const round = (...cols: number[]) => {
      props.begin(0);
      for (const col of cols)
        props.place({ kind: 'fire', at: [col, 0.4, 0], size: 0.6, pad: 0 });
      props.end();
      return scene.children.filter((c) => c.visible).map((c) => c.position.x);
    };
    expect(round(1, 3)).toEqual([1, 3]);
    expect(round(3)).toEqual([3]);
    expect(round()).toEqual([]);
    expect(round(5, 6, 7)).toEqual([5, 6, 7]);
    expect(scene.children).toHaveLength(3);
  });
});
