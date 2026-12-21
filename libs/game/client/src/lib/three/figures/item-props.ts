import type { PowerUpKind } from '@libs/game-core';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EGG_STAGES } from '../../skins/hd/egg';
import { itemGlow } from '../../skins/hd/hd-painter';
import { buildItem } from './items';
import type { Workshop } from './kit';

/** Small on screen: this much of the fine work is plenty. */
const DETAIL = 0.45;
/** How much an item shines on its own, to be found in a dark arena. */
const SHINE = 0.2;
/** The brightest a colour stays: lighter ones burn out under the arena's lamps. */
const BRIGHTEST = 0.45;
/** The medal behind an item, in the item's own units. */
const MEDAL = 0.7;

interface Model {
  parts: THREE.Group;
  lights: {
    material: THREE.MeshPhysicalMaterial;
    color: THREE.Color;
    power: number;
  }[];
  pad: THREE.MeshBasicMaterial;
  /** The medal's glass and its rim. */
  medal: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  copies: THREE.Group[];
  used: number;
}

export interface ItemPlace {
  kind: PowerUpKind;
  stage?: number;
  at: readonly [number, number, number];
  size: number;
  yaw?: number;
  tilt?: number;
  /** Tipped back to face a camera looking down. */
  lean?: number;
  /**
   * To be picked up: it stands on a medal of its colour, which is how nobody
   * takes a bomb to pick up for one about to go off.
   */
  medal?: boolean;
  /** A pool of its colour on the ground, this high in the world. */
  pad?: number;
}

/**
 * The items lying about an arena: each kind is built once, its parts joined by
 * material, and every one on the floor is a cheap copy.
 */
export class ItemProps {
  private readonly models = new Map<string, Model>();
  private readonly flat: THREE.PlaneGeometry;
  private readonly glass: THREE.CircleGeometry;
  private readonly rim: THREE.TorusGeometry;
  /** What nobody has needed yet, built one a frame so a crate never stutters. */
  private readonly ahead: [PowerUpKind, number][] = [
    ...(
      [
        'bomb',
        'fire',
        'speed',
        'pierce',
        'remote',
        'vest',
        'glove',
        'kick',
        'skull',
        'clock',
      ] as const
    ).map((kind): [PowerUpKind, number] => [kind, 0]),
    ...Array.from({ length: EGG_STAGES }, (_, n): [PowerUpKind, number] => [
      'egg',
      n,
    ]),
  ];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly shop: Workshop,
    private readonly dot: THREE.Texture,
  ) {
    this.flat = shop.own(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    this.glass = shop.own(new THREE.CircleGeometry(MEDAL, 40));
    this.rim = shop.own(new THREE.TorusGeometry(MEDAL, 0.05, 10, 40));
  }

  /** Starts a frame. In a blackout (`dark` up to 1) they go out too. */
  begin(dark: number): void {
    const next = this.ahead.pop();
    if (next) this.model(...next);
    for (const model of this.models.values()) {
      model.used = 0;
      for (const { material, color, power } of model.lights) {
        material.color.copy(color).multiplyScalar(1 - 0.85 * dark);
        material.emissiveIntensity = power * (1 - 0.92 * dark);
      }
      model.pad.opacity = 0.5 * (1 - 0.7 * dark);
      model.medal[0].opacity = 0.5 * (1 - 0.7 * dark);
      model.medal[1].opacity = 1 - 0.7 * dark;
    }
  }

  place(item: ItemPlace): void {
    const model = this.model(item.kind, item.stage ?? 0);
    const copy = (model.copies[model.used++] ??= this.copy(model));
    copy.visible = true;
    copy.position.set(...item.at);
    const [thing, pad] = copy.children as [THREE.Object3D, THREE.Object3D];
    thing.scale.setScalar(item.size);
    thing.rotation.set(item.lean ?? 0, 0, item.tilt ?? 0);
    const [parts, medal] = thing.children;
    if (medal) medal.visible = item.medal ?? false;
    if (parts) parts.rotation.y = item.yaw ?? 0;
    pad.visible = item.pad !== undefined;
    pad.position.y = (item.pad ?? 0) - item.at[1];
  }

  end(): void {
    for (const { copies, used } of this.models.values())
      copies.forEach((copy, i) => {
        if (i >= used) copy.visible = false;
      });
  }

  private copy(model: Model): THREE.Group {
    const pad = new THREE.Mesh(this.flat, model.pad);
    pad.scale.setScalar(1.15);
    const medal = new THREE.Group().add(
      new THREE.Mesh(this.glass, model.medal[0]),
      new THREE.Mesh(this.rim, model.medal[1]),
    );
    medal.position.z = -0.32;
    const copy = new THREE.Group().add(
      new THREE.Group().add(model.parts.clone(), medal),
      pad,
    );
    this.scene.add(copy);
    return copy;
  }

  private model(kind: PowerUpKind, stage: number): Model {
    const key = `${kind}:${stage}`;
    let model = this.models.get(key);
    if (!model) {
      const parts = joined(
        buildItem(kind, { ...this.shop, detail: DETAIL }, stage),
        this.shop,
      );
      const lights = parts.children.map((part) => {
        const material = (part as THREE.Mesh)
          .material as THREE.MeshPhysicalMaterial;
        const { r, g, b } = material.color;
        const light = Math.max(r, g, b);
        if (!material.emissive.getHex()) {
          if (light > BRIGHTEST)
            material.color.multiplyScalar(BRIGHTEST / light);
          material.envMapIntensity = Math.min(0.3, material.envMapIntensity);
          material.emissive.copy(material.color);
          material.emissiveMap = material.map;
          material.emissiveIntensity = SHINE;
        }
        return {
          material,
          color: material.color.clone(),
          power: material.emissiveIntensity,
        };
      });
      const pad = this.shop.own(
        new THREE.MeshBasicMaterial({
          map: this.dot,
          color: itemGlow(kind),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const tint = (dim: number) =>
        this.shop.own(
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(itemGlow(kind)).multiplyScalar(dim),
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
      model = {
        parts,
        lights,
        pad,
        medal: [tint(0.3), tint(0.85)],
        copies: [],
        used: 0,
      };
      this.models.set(key, model);
    }
    return model;
  }
}

/** One mesh per material instead of one per part. */
export function joined(item: THREE.Group, shop: Workshop): THREE.Group {
  item.updateMatrixWorld(true);
  const shapes = new Map<THREE.Material, THREE.BufferGeometry[]>();
  item.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const shape = (
      part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone()
    ) as THREE.BufferGeometry;
    shape.applyMatrix4(part.matrixWorld);
    const material = part.material as THREE.Material;
    shapes.set(material, [...(shapes.get(material) ?? []), shape]);
  });
  const whole = new THREE.Group();
  for (const [material, list] of shapes) {
    const mesh = new THREE.Mesh(shop.own(mergeGeometries(list)), material);
    mesh.castShadow = true;
    whole.add(mesh);
  }
  return whole;
}
