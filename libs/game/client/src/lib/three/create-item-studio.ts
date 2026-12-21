import type { PowerUpKind } from '@libs/game-core';
import * as THREE from 'three';
import { ITEM_YAW, ItemStudio } from '../open-item-studio';
import { buildItem } from './figures/items';
import { photograph } from './photograph';
import { roomReflection } from './reflection';

const EYE = new THREE.Vector3(0, 1.5, 5.4);
const AIM = new THREE.Vector3(0, -0.03, 0);
const FLOOR = -0.68;

/** Reached through `openItemStudio`'s dynamic import. */
export function createItemStudio(): ItemStudio {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  gl.setPixelRatio(1);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.setScissorTest(true);
  const environment = roomReflection(gl, own);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 20);
  camera.position.copy(EYE);
  camera.lookAt(AIM);
  const sun = new THREE.DirectionalLight('#fff0da', 2.7);
  sun.position.set(-1.6, 5, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.01;
  Object.assign(sun.shadow.camera, {
    left: -1.5,
    right: 1.5,
    top: 1.5,
    bottom: -1.5,
    near: 1,
    far: 10,
  });
  const rim = new THREE.DirectionalLight('#8fb4ff', 2);
  rim.position.set(2, 2, -4);
  const floor = new THREE.Mesh(
    own(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2)),
    own(new THREE.ShadowMaterial({ opacity: 0.4 })),
  );
  floor.position.y = FLOOR;
  floor.receiveShadow = true;
  scene.add(
    new THREE.HemisphereLight('#eef2ff', '#5a4632', 0.8),
    sun,
    rim,
    floor,
  );

  const items = new Map<string, THREE.Group>();
  const item = (kind: PowerUpKind, stage = 0) => {
    const key = `${kind}:${stage}`;
    const built =
      items.get(key) ?? buildItem(kind, { own, environment }, stage);
    if (!items.has(key)) {
      built.visible = false;
      scene.add(built);
      items.set(key, built);
    }
    return built;
  };

  // One at a time, a frame apart, whoever asks: the page stays alive.
  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;
  return {
    prepare: (kind) => {
      const turn = queue.then(async () => {
        if (closed || items.has(`${kind}:0`)) return;
        await gl.compileAsync(item(kind), camera, scene);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
      queue = turn;
      return turn;
    },
    shoot: (canvas, size, { kind, stage, yaw = ITEM_YAW, tilt = 0 }) => {
      if (closed) return;
      const shown = item(kind, stage);
      for (const other of items.values()) other.visible = other === shown;
      shown.rotation.set(0, yaw, 0);
      shown.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), tilt);
      photograph(gl, scene, camera, canvas, size);
    },
    dispose: () => {
      closed = true;
      for (const thing of owned) thing.dispose();
      gl.dispose();
      // Browsers keep only a handful of contexts: give this one back now.
      gl.forceContextLoss();
    },
  };
}
