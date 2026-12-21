import type { Direction } from '@libs/game-core';
import * as THREE from 'three';
import {
  CHARACTER_HEADROOM,
  FRAME_CHEER,
  FRAME_PLACE,
  FRAME_SCARED,
  MOUNTED_HEADROOM,
  rimLight,
} from '../characters/cartoon/ink';
import {
  CastLook,
  CastPhotographer,
  CastPhotos,
  photoKey,
} from '../skins/hd/cast-photos';
import { FACINGS, PLAYER_FRAMES } from '../skins/texture-keys';
import { SEAT } from './figures/cast';
import { FIGURES } from './figures/figures';
import type { Figure3d } from './figures/kit';
import { Mount3d, MOUNTS_3D } from './figures/mounts';
import { roomReflection } from './reflection';

/** Side of a cell in the art's units, and how far up it feet stand. */
const CELL = 64;
const FEET = 8;
/** Units of the models per art unit: on foot, and riding. */
const ON_FOOT = 0.0455;
const RIDING = 0.0475;
/** How far down the camera looks, in radians: the flat arena's three-quarter view. */
const PITCH = 0.42;
/** At a cell's size nobody sees the finest work. */
const DETAIL = 0.45;
/** Short of a full profile, so the face still shows. */
const SIDE = 1.12;
const YAW: Record<Direction, number> = {
  down: 0,
  right: SIDE,
  up: Math.PI,
  left: -SIDE,
};
/** Where in the step each frame is: standing, one leg, the other. */
const STRIDE = [undefined, Math.PI / 2, -Math.PI / 2];

/**
 * Photographs the 3D cast as the flat arena's sprites: same size, same feet,
 * same frames as the drawn ones. Reached through `castPhotos`'s dynamic import.
 */
export function createCastPhotographer(): CastPhotographer {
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
  gl.toneMappingExposure = 1.35;
  gl.setScissorTest(true);
  const environment = roomReflection(gl, own);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
  camera.position.set(0, Math.sin(PITCH) * 15, Math.cos(PITCH) * 15);
  camera.lookAt(0, 0, 0);
  const sun = new THREE.DirectionalLight('#fff0da', 2.9);
  sun.position.set(-4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, {
    left: -3,
    right: 3,
    top: 5,
    bottom: -3,
    near: 0.5,
    far: 20,
  });
  const rim = new THREE.DirectionalLight('#8fb4ff', 2.2);
  rim.position.set(3, 4, -6);
  const stage = new THREE.Group();
  scene.add(
    new THREE.HemisphereLight('#eef2ff', '#5a4a44', 1.8),
    sun,
    rim,
    stage,
  );

  const people = new Map<string, Figure3d>();
  const mounts = new Map<string, Mount3d>();
  const cast = async <T extends { readonly group: THREE.Group }>(
    known: Map<string, T>,
    key: string,
    build: () => T,
  ): Promise<T> => {
    let model = known.get(key);
    if (!model) {
      model = build();
      known.set(key, model);
      stage.add(model.group);
      await gl.compileAsync(model.group, camera, scene);
      model.group.visible = false;
    }
    return model;
  };

  const take = async (look: CastLook): Promise<CastPhotos> => {
    const { characterId, team, mountId, resolution } = look;
    const shop = { own, environment, team, detail: DETAIL };
    const person = await cast(people, `${characterId}:${team}`, () =>
      FIGURES[characterId](shop),
    );
    const mount = mountId
      ? await cast(mounts, `${mountId}:${team}`, () => MOUNTS_3D[mountId](shop))
      : null;

    const tall = CELL + (mount ? MOUNTED_HEADROOM : CHARACTER_HEADROOM);
    const unit = mount ? RIDING : ON_FOOT;
    camera.left = (-CELL / 2) * unit;
    camera.right = (CELL / 2) * unit;
    camera.bottom = -FEET * unit;
    camera.top = (tall - FEET) * unit;
    camera.updateProjectionMatrix();

    // One side at a time on a strip, so the page keeps moving in between.
    const width = CELL * resolution;
    const height = tall * resolution;
    const photos = new Map<string, HTMLCanvasElement>();
    for (const facing of FACINGS) {
      // Not a frame: a tab in the background has none.
      await new Promise((resolve) => setTimeout(resolve));
      if (closed) return photos;
      const sheet = gl.domElement;
      if (sheet.width < width * PLAYER_FRAMES || sheet.height < height)
        gl.setSize(
          Math.max(sheet.width, width * PLAYER_FRAMES),
          Math.max(sheet.height, height),
          false,
        );
      person.group.visible = true;
      if (mount) mount.group.visible = true;
      for (let frame = 0; frame < PLAYER_FRAMES; frame++) {
        pose(person, mount, frame);
        stage.rotation.y = YAW[facing];
        gl.setViewport(frame * width, 0, width, height);
        gl.setScissor(frame * width, 0, width, height);
        gl.render(scene, camera);
      }
      person.group.visible = false;
      if (mount) mount.group.visible = false;
      for (let frame = 0; frame < PLAYER_FRAMES; frame++) {
        const photo = document.createElement('canvas');
        photo.width = width;
        photo.height = height;
        const ctx = photo.getContext('2d');
        ctx?.drawImage(
          sheet,
          frame * width,
          sheet.height - height,
          width,
          height,
          0,
          0,
          width,
          height,
        );
        // The same edge the drawn cast has, to stand out from any floor.
        if (ctx) rimLight(ctx, resolution);
        photos.set(photoKey(facing, frame), photo);
      }
    }
    return photos;
  };

  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;
  return {
    shoot: (look) => {
      const turn = queue.then(() => take(look));
      queue = turn.catch(() => undefined);
      return turn;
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

function pose(person: Figure3d, mount: Mount3d | null, frame: number): void {
  const stride = STRIDE[frame];
  const { group } = person;
  person.update(0, 0, {
    look: { x: 0, y: 0 },
    cheer: mount
      ? 0
      : frame === FRAME_CHEER
        ? 1
        : frame === FRAME_SCARED
          ? 0.7
          : 0,
    calm: true,
    seated: !!mount,
    stride: mount ? undefined : stride,
  });
  group.position.z = 0;
  group.rotation.x = 0;
  if (mount) {
    // A mount waiting: its body between two breaths.
    mount.update(frame >= FRAME_CHEER ? 0.8 : 0, stride);
    group.position.y += mount.seat - SEAT;
    group.position.z = -0.08;
    return;
  }
  // Bent over the bomb; leaning away from one about to go.
  // Shifted back to the middle: the picture is one cell wide.
  if (frame === FRAME_PLACE) {
    group.rotation.x = 0.32;
    group.position.z = -0.35;
  }
  if (frame === FRAME_SCARED) {
    group.rotation.x = -0.14;
    group.position.z = 0.15;
  }
}
