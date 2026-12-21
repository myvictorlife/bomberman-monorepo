import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** A soft-lit room for glossy things to reflect; `own` gets what to free. */
export function roomReflection(
  gl: THREE.WebGLRenderer,
  own: <T extends { dispose(): void }>(thing: T) => T,
): THREE.Texture {
  const maker = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const { texture } = own(maker.fromScene(room, 0.04));
  room.dispose();
  maker.dispose();
  return texture;
}
