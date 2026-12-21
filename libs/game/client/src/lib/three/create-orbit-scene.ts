import type { PowerUpKind } from '@libs/game-core';
import * as THREE from 'three';
import type { OrbitScene } from '../mount-orbit-scene';
import { paintWood } from './arena-world';
import { buildItem } from './figures/items';
import { roomReflection } from './reflection';
import { runOnScreen } from './run-on-screen';

const TAU = Math.PI * 2;
/** Radians per second the ring turns while nobody is pointed at. */
const SPIN = 0.3;
/** The angle nearest the camera. */
const FRONT = Math.PI / 2;
const EYE = new THREE.Vector3(0, 5, 11.6);
const AIM = new THREE.Vector3(0, 0.75, 0);
/** The widest the ring gets, and the room its items need at the sides. */
const RADIUS = 4.1;
const MARGIN = 0.9;
/** How high the ring floats. */
const HEIGHT = 1.05;
const CRATE = 1.7;
const PLANK = 0.12;

/** Reached through `mountOrbitScene`'s dynamic import. */
export function createOrbitScene(
  host: HTMLElement,
  kinds: readonly PowerUpKind[],
): OrbitScene {
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1;
  const dispose = () => {
    for (const thing of owned) thing.dispose();
    gl.dispose();
    // Browsers keep only a handful of contexts: give this one back now.
    gl.forceContextLoss();
  };
  const environment = roomReflection(gl, own);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  const sun = new THREE.DirectionalLight('#fff0da', 2.6);
  sun.position.set(-4, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, {
    left: -6,
    right: 6,
    top: 6,
    bottom: -6,
    near: 1,
    far: 24,
  });
  const rim = new THREE.DirectionalLight('#8fb4ff', 1.8);
  rim.position.set(4, 4, -7);
  const floor = new THREE.Mesh(
    own(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2)),
    own(new THREE.ShadowMaterial({ opacity: 0.35 })),
  );
  floor.receiveShadow = true;
  scene.add(
    new THREE.HemisphereLight('#eef2ff', '#5a4632', 0.7),
    sun,
    rim,
    floor,
  );

  const { crate, glow, beam } = openCrate(own);
  scene.add(crate);

  const items = kinds.map((kind) => ({
    kind,
    group: buildItem(kind, { own, environment }),
    size: 1,
  }));
  for (const { group } of items) scene.add(group);

  // The path they follow, drawn thin.
  const path = new THREE.Mesh(
    own(new THREE.TorusGeometry(1, 0.0035, 6, 160).rotateX(Math.PI / 2)),
    own(
      new THREE.MeshBasicMaterial({
        color: '#ffb43a',
        transparent: true,
        opacity: 0.45,
      }),
    ),
  );
  path.position.y = HEIGHT - 0.62;
  scene.add(path);

  let radius = RADIUS;
  const resize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    gl.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    gl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.position.copy(EYE);
    camera.lookAt(AIM);
    // As wide as the picture allows, where the ring is widest.
    const across =
      EYE.distanceTo(AIM) *
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) *
      camera.aspect;
    radius = Math.min(RADIUS, across - MARGIN);
    path.scale.set(radius, 1, radius);
  };

  let chosen: PowerUpKind | null = null;
  let turn = 0.2;
  const draw = (now: number, delta: number) => {
    const t = calm ? 0 : now / 1000;
    const dt = Math.min(0.05, delta / 1000);
    const at = chosen ? kinds.indexOf(chosen) : -1;
    if (at >= 0) {
      // The short way round until it is up front.
      const to = FRONT - (at / kinds.length) * TAU - turn;
      const away = Math.atan2(Math.sin(to), Math.cos(to));
      turn += calm ? away : away * (1 - Math.exp(-dt * 6));
    } else if (!calm) turn += dt * SPIN;

    items.forEach((item, i) => {
      const { group } = item;
      const angle = turn + (i / items.length) * TAU;
      const picked = i === at;
      const size = picked ? 1.3 : at >= 0 ? 0.9 : 1.1;
      item.size += (size - item.size) * (calm ? 1 : 1 - Math.exp(-dt * 8));
      group.scale.setScalar(item.size);
      group.position.set(
        Math.cos(angle) * radius,
        HEIGHT + Math.sin(t * 1.8 + i * 1.7) * 0.08 + (picked ? 0.1 : 0),
        Math.sin(angle) * radius,
      );
      // Three quarters to the camera, swaying: every side but never its back.
      group.rotation.y = -0.45 + Math.sin(t * 0.9 + i) * 0.55;
    });
    const pulse = calm ? 1 : 1 + Math.sin(t * 2.3) * 0.12;
    glow.intensity = 14 * pulse;
    beam.opacity = 0.5 * pulse;
    gl.render(scene, camera);
  };

  host.append(canvas);
  const stop = runOnScreen(host, calm, resize, draw);
  return {
    choose: (kind) => {
      chosen = kind;
      if (calm) draw(0, 0);
    },
    destroy: () => {
      stop();
      dispose();
      canvas.remove();
    },
  };
}

/** The crate they came out of: its lid off, light pouring from inside. */
function openCrate(own: <T extends { dispose(): void }>(thing: T) => T) {
  const map = own(new THREE.CanvasTexture(paintWood()));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const wood = own(new THREE.MeshStandardMaterial({ map, roughness: 0.75 }));
  const wall = own(new THREE.BoxGeometry(CRATE, CRATE, PLANK));
  const crate = new THREE.Group();
  const add = (at: [number, number, number], turn = 0) => {
    const side = new THREE.Mesh(wall, wood);
    side.position.set(...at);
    side.rotation.y = turn;
    side.castShadow = side.receiveShadow = true;
    crate.add(side);
    return side;
  };
  const out = (CRATE - PLANK) / 2;
  add([0, CRATE / 2, out]);
  add([0, CRATE / 2, -out]);
  add([out, CRATE / 2, 0], Math.PI / 2);
  add([-out, CRATE / 2, 0], Math.PI / 2);
  // The lid leans on the back.
  const lid = add([0.55, CRATE * 0.62, -CRATE * 0.86]);
  lid.rotation.set(-0.3, -0.12, 0.3);
  crate.rotation.y = 0.42;

  const glow = new THREE.PointLight('#ffb648', 14, 6, 1.6);
  glow.position.y = CRATE * 0.8;
  const inside = new THREE.Mesh(
    own(
      new THREE.PlaneGeometry(CRATE - PLANK, CRATE - PLANK).rotateX(
        -Math.PI / 2,
      ),
    ),
    own(new THREE.MeshBasicMaterial({ color: '#ffcf70' })),
  );
  inside.position.y = CRATE * 0.72;

  // Light in the air, facing the camera: thinner the higher and wider it gets.
  const haze = document.createElement('canvas');
  haze.width = haze.height = 128;
  const ctx = haze.getContext('2d');
  for (let y = 0; ctx && y < 128; y++) {
    const up = 1 - y / 127;
    const half = 24 + up * 38;
    const alpha = 0.8 * (1 - up) ** 1.6;
    const fade = ctx.createLinearGradient(64 - half, 0, 64 + half, 0);
    fade.addColorStop(0, 'rgba(255,190,80,0)');
    fade.addColorStop(0.35, `rgba(255,190,80,${alpha})`);
    fade.addColorStop(0.65, `rgba(255,190,80,${alpha})`);
    fade.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(64 - half, y, half * 2, 1);
  }
  const air = own(new THREE.CanvasTexture(haze));
  air.colorSpace = THREE.SRGBColorSpace;
  const beam = own(
    new THREE.MeshBasicMaterial({
      map: air,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  const shaft = new THREE.Mesh(own(new THREE.PlaneGeometry(4.6, 2.3)), beam);
  shaft.position.y = CRATE * 0.72 + 1.15;
  shaft.rotation.y = -crate.rotation.y;
  crate.add(glow, inside, shaft);
  return { crate, glow, beam };
}
