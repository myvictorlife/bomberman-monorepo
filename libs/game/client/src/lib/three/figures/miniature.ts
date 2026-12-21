import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Workshop } from './kit';

/** Finer than this nobody sees, at the size of a player in the arena. */
const DETAIL = 0.3;

export interface Miniature<T> {
  readonly model: T;
  /** Tints it all, and lights it from inside: a shield, a hit, a blackout. */
  shade(tint: THREE.ColorRepresentation, glow: number): void;
}

/**
 * Builds a figure for the arena: coarser, and with every piece that moves
 * together welded into one mesh, its colours on the vertices. Dozens of draws
 * become a handful, for five players twice a frame (theirs and their shadow's).
 */
export function miniature<T extends { readonly group: THREE.Group }>(
  build: (shop: Workshop) => T,
  own: Workshop['own'],
  team: number,
): Miniature<T> {
  // The pieces themselves never reach the graphics card: nothing to free.
  const model = build({
    own: (thing) => thing,
    environment: null,
    team,
    detail: DETAIL,
  });
  const paint = own(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const materials = new Set<THREE.MeshStandardMaterial>([paint]);
  weld(model.group, paint, own, materials);
  return {
    model,
    shade: (tint, glow) => {
      for (const material of materials) {
        material.color.set(tint);
        material.emissive.set(tint);
        material.emissiveIntensity = glow;
      }
    },
  };
}

function weld(
  node: THREE.Object3D,
  paint: THREE.MeshStandardMaterial,
  own: Workshop['own'],
  materials: Set<THREE.MeshStandardMaterial>,
): void {
  const plain: THREE.BufferGeometry[] = [];
  for (const child of [...node.children]) {
    if (child instanceof THREE.Sprite) {
      node.remove(child);
      continue;
    }
    if (!(child instanceof THREE.Mesh)) {
      weld(child, paint, own, materials);
      continue;
    }
    const { material, geometry } = child as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshPhysicalMaterial
    >;
    if (material.map) {
      // A print or a face keeps its picture.
      const { map, transparent, polygonOffset, polygonOffsetFactor } = material;
      child.material = own(
        new THREE.MeshStandardMaterial({
          map,
          transparent,
          polygonOffset,
          polygonOffsetFactor,
          roughness: 0.7,
        }),
      );
      own(map);
      own(geometry);
      materials.add(child.material as THREE.MeshStandardMaterial);
      continue;
    }
    if (material.transparent) {
      // Glass: at this size it only greys what is behind it.
      node.remove(child);
      continue;
    }
    const coloured = colour(geometry, material.color);
    if (child.children.length || child.userData['moves']) {
      child.geometry = own(coloured);
      child.material = paint;
      weld(child, paint, own, materials);
      continue;
    }
    child.updateMatrix();
    plain.push(coloured.applyMatrix4(child.matrix));
    node.remove(child);
  }
  if (!plain.length) return;
  const mesh = new THREE.Mesh(own(mergeGeometries(plain)), paint);
  mesh.castShadow = mesh.receiveShadow = true;
  node.add(mesh);
}

/** The geometry with `color` on every vertex, ready to be welded to others. */
function colour(
  geometry: THREE.BufferGeometry,
  color: THREE.Color,
): THREE.BufferGeometry {
  const copy = geometry.clone();
  for (const name of Object.keys(copy.attributes))
    if (name !== 'position' && name !== 'normal') copy.deleteAttribute(name);
  copy.clearGroups();
  const { count } = copy.getAttribute('position');
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  copy.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!copy.index) copy.setIndex(Array.from({ length: count }, (_, i) => i));
  return copy;
}
