import * as THREE from 'three';
import type { RiderShot, RiderStudio } from '../open-rider-studio';
import { SEAT } from './figures/cast';
import { FIGURES } from './figures/figures';
import type { Figure3d } from './figures/kit';
import { Mount3d, MOUNTS_3D } from './figures/mounts';
import { photograph } from './photograph';
import { roomReflection } from './reflection';

/** Up to this many CSS pixels nobody sees the fine work, so it is left out. */
const SMALL = 100;
const SMALL_DETAIL = 0.45;
/** Where the camera of a rider stands and what it aims at. */
const RIDER_EYE = new THREE.Vector3(0, 3.6, 12.6);
const RIDER_AIM = new THREE.Vector3(0, 1.98, 0);
/** The same for someone on foot. */
const FOOT_EYE = new THREE.Vector3(0, 2.7, 10.2);
const FOOT_AIM = new THREE.Vector3(0, 1.5, 0);
/** The same for a mount with nobody on it. */
const MOUNT_EYE = new THREE.Vector3(0, 2.9, 9.4);
const MOUNT_AIM = new THREE.Vector3(0, 1.02, 0);
/** From a mount's face to the camera of its portrait. */
const PORTRAIT_AWAY = new THREE.Vector3(1.3, 0.66, 4.7);

/**
 * One renderer that photographs any rider on any mount, full detail, onto 2D
 * canvases: a page full of them costs a single graphics context. Everybody is
 * built the first time they are asked for, one per frame. Reached through
 * `openRiderStudio`'s dynamic import.
 */
export function createRiderStudio(): RiderStudio {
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
  gl.toneMappingExposure = 1.2;
  gl.setScissorTest(true);
  const environment = roomReflection(gl, own);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 40);
  const sun = new THREE.DirectionalLight('#fff0da', 2.9);
  sun.position.set(-2, 8.5, 4.5);
  sun.target.position.set(0, 1.5, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {
    left: -3,
    right: 3,
    top: 3.5,
    bottom: -3,
    near: 0.5,
    far: 20,
  });
  const rim = new THREE.DirectionalLight('#8fb4ff', 2.4);
  rim.position.set(3, 4, -6);
  const floor = new THREE.Mesh(
    own(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2)),
    own(new THREE.ShadowMaterial({ opacity: 0.42 })),
  );
  floor.receiveShadow = true;
  const turned = new THREE.Group();
  scene.add(
    new THREE.HemisphereLight('#e8eeff', '#4a3b38', 1.5),
    sun,
    sun.target,
    rim,
    floor,
    turned,
  );

  /** Everyone built so far, by who they are and how finely they are made. */
  const people = new Map<string, Figure3d>();
  const mounts = new Map<string, Mount3d>();
  /** The next one missing for a shot, or `null` when everybody is there. */
  const missing = (size: number, { mountId, riderId }: RiderShot) => {
    const fine = size > SMALL;
    const shop = { own, environment, detail: fine ? 1 : SMALL_DETAIL };
    if (mountId && !mounts.has(`${mountId}:${fine}`))
      return () => {
        const mount = MOUNTS_3D[mountId](shop);
        turned.add(mount.group);
        mounts.set(`${mountId}:${fine}`, mount);
        return mount.group;
      };
    if (riderId && !people.has(`${riderId}:${fine}`))
      return () => {
        const rider = FIGURES[riderId](shop);
        turned.add(rider.group);
        people.set(`${riderId}:${fine}`, rider);
        return rider.group;
      };
    return null;
  };

  // Shots waiting for someone: one build a frame, and the graphics card gets
  // its programs ready in the background, so the page stays alive.
  const waiting = new Map<HTMLCanvasElement, [number, RiderShot]>();
  let working = false;
  let closed = false;
  const nextFrame = () =>
    new Promise((resolve) => requestAnimationFrame(resolve));
  const work = async () => {
    working = true;
    while (waiting.size && !closed) {
      // The big picture first: it is what people look at.
      const [canvas, [size, shot]] = [...waiting].reduce((a, b) =>
        b[1][0] > a[1][0] ? b : a,
      );
      const build = canvas.isConnected && missing(size, shot);
      if (build) {
        await gl.compileAsync(build(), camera, scene);
        await nextFrame();
        continue;
      }
      waiting.delete(canvas);
      if (canvas.isConnected) take(canvas, size, shot);
    }
    working = false;
  };

  const take: RiderStudio['shoot'] = (
    canvas,
    size,
    { mountId, riderId, close, yaw = 0, stride, time },
  ) => {
    const fine = size > SMALL;
    const mount = mounts.get(`${mountId}:${fine}`);
    const rider = people.get(`${riderId}:${fine}`);
    for (const { group } of [...people.values(), ...mounts.values()])
      group.visible = false;
    if (mount) {
      mount.group.visible = true;
      mount.update(time ?? 0, stride);
    }
    turned.rotation.y = yaw;
    floor.visible = !close;
    if (rider) {
      rider.group.visible = true;
      rider.update(time ?? 0, 0.016, {
        look: { x: 0, y: 0 },
        cheer: 0,
        calm: time === undefined,
        seated: !!mount,
        stride: mount ? undefined : stride,
      });
      if (mount) rider.group.position.y += mount.seat - SEAT;
      rider.group.position.z = mount ? -0.08 : 0;
      camera.position.copy(mount ? RIDER_EYE : FOOT_EYE);
      camera.lookAt(mount ? RIDER_AIM : FOOT_AIM);
    } else if (mount && close) {
      camera.position.copy(mount.face).add(PORTRAIT_AWAY);
      camera.lookAt(mount.face);
    } else {
      camera.position.copy(MOUNT_EYE);
      camera.lookAt(MOUNT_AIM);
    }

    photograph(gl, scene, camera, canvas, size);
  };

  return {
    shoot: (canvas, size, shot) => {
      if (missing(size, shot)) {
        waiting.set(canvas, [size, shot]);
        if (!working) void work();
      } else {
        waiting.delete(canvas);
        take(canvas, size, shot);
      }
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
