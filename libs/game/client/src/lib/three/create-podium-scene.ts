import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {
  PodiumGuest,
  PodiumScene,
  PodiumStepBox,
} from '../mount-podium-scene';
import { FIGURES } from './figures/figures';
import type { Figure3d } from './figures/kit';
import { roomReflection } from './reflection';
import { runOnScreen } from './run-on-screen';

/** CSS pixels per unit of the scene. */
const PIXELS = 100;
/** How far the camera stands from the steps' fronts. */
const DISTANCE = 11;
/** How far over the winner's step the camera's eye is: it sees every top. */
const EYE_OVER_TOP = 1.5;
/** A step, front to back. */
const DEPTH = 1.7;
/** The metal slab on a step. */
const SLAB = 0.09;
/** A figure's height, in its own units: the winner's has room for the crown. */
const FIGURE_HEIGHT = 3.3;
const CROWNED_HEIGHT = 3.75;
/** Where the crown floats over a figure's feet, in its own units. */
const CROWN_AT = 3.2;
/** How long a cheer lasts, and how often each place has one, in seconds. */
const CHEER = 0.8;
const CHEER_EVERY = [0, 3.4, 7.3, 9.1];

const METAL = ['', '#ffc04a', '#8f9ac4', '#d98146'];
/** Which way each place turns, towards the middle of the page. */
const TURN = [0, 0, 0.22, -0.22];

interface Step {
  place: number;
  group: THREE.Group;
  block: THREE.Mesh;
  slab: THREE.Mesh;
  /** The guest, scaled to the step, their feet on it. */
  stand: THREE.Group;
  figure: Figure3d;
}

/**
 * The podium: three steps and whoever won them. The fronts of the steps lie on
 * the plane where one unit is a fixed number of pixels, whatever the window,
 * so the page's own text stays on them. Reached through `mountPodiumScene`'s
 * dynamic import.
 */
export function createPodiumScene(
  host: HTMLElement,
  guests: readonly PodiumGuest[],
  boxes: () => readonly PodiumStepBox[],
): PodiumScene {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFSoftShadowMap;
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.2;

  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const environment = roomReflection(gl, own);

  // Warm from the beams above, cool from the dusk behind.
  const sun = new THREE.DirectionalLight('#ffe6c4', 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#ff8f5a', 2.2);
  scene.add(
    new THREE.HemisphereLight('#e6d8ff', '#5a2c40', 1.5),
    sun,
    sun.target,
    rim,
    rim.target,
  );

  const front = own(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
  );
  const steps = guests.map(({ place, characterId, slot }): Step => {
    const metal = own(
      new THREE.MeshStandardMaterial({
        color: METAL[place],
        metalness: 0.55,
        roughness: 0.32,
        envMap: environment,
      }),
    );
    const block = new THREE.Mesh(new THREE.BufferGeometry(), front);
    const slab = new THREE.Mesh(new THREE.BufferGeometry(), metal);
    const figure = FIGURES[characterId]({ own, environment, team: slot });
    const stand = new THREE.Group().add(figure.group);
    stand.rotation.y = TURN[place] ?? 0;
    const group = new THREE.Group().add(block, slab, stand);
    for (const mesh of [block, slab])
      mesh.castShadow = mesh.receiveShadow = true;
    scene.add(group);
    return { place, group, block, slab, stand, figure };
  });
  const crown = buildCrown(own, environment);
  steps.find((step) => step.place === 1)?.stand.add(crown);

  // Everyone keeps an eye on the pointer.
  const pointer = new THREE.Vector2();
  const listening = new AbortController();
  addEventListener(
    'pointermove',
    (event) => {
      if (calm || event.pointerType === 'touch') return;
      const box = host.getBoundingClientRect();
      pointer.set(
        (event.clientX - box.left) / PIXELS,
        (box.bottom - event.clientY) / PIXELS,
      );
      aimed = true;
    },
    { signal: listening.signal, passive: true },
  );
  let aimed = false;

  const resize = () => {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    gl.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    gl.setSize(width, height, false);
    const w = width / PIXELS;
    const h = height / PIXELS;

    let top = 0;
    for (const box of boxes()) {
      const step = steps.find(({ place }) => place === box.place);
      if (!step) continue;
      const wide = box.width / PIXELS;
      const tall = h - box.top / PIXELS;
      top = Math.max(top, tall);
      step.group.position.x = (box.left + box.width / 2) / PIXELS;
      // Its foot is below the picture's edge: the page's ground covers it.
      step.block.geometry.dispose();
      step.block.geometry = stepGeometry(wide, tall + 0.4 - SLAB);
      step.block.position.set(0, (tall - 0.4 - SLAB) / 2, -DEPTH / 2);
      step.slab.geometry.dispose();
      step.slab.geometry = new RoundedBoxGeometry(wide, SLAB, DEPTH, 3, 0.025);
      step.slab.position.set(0, tall - SLAB / 2, -DEPTH / 2);
      step.stand.position.set(0, tall, -DEPTH * 0.52);
      step.stand.scale.setScalar(
        box.figure /
          PIXELS /
          (box.place === 1 ? CROWNED_HEIGHT : FIGURE_HEIGHT),
      );
    }

    // The window is the plane z = 0, seen from the middle and from above.
    const eye = top + EYE_OVER_TOP;
    const near = 1;
    const k = near / DISTANCE;
    camera.position.set(w / 2, eye, DISTANCE);
    camera.projectionMatrix.makePerspective(
      (-w / 2) * k,
      (w / 2) * k,
      (h - eye) * k,
      -eye * k,
      near,
      40,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    sun.position.set(w / 2 - 3, h + 5, 7);
    sun.target.position.set(w / 2, h / 2, -1);
    rim.position.set(w / 2 + 5, h + 1, -6);
    rim.target.position.set(w / 2, h / 2, 0);
    const reach = Math.max(w, h) * 0.62 + 1;
    Object.assign(sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 0.5,
      far: 30,
    });
    sun.shadow.camera.updateProjectionMatrix();
  };

  const draw = (now: number, delta: number) => {
    const t = now / 1000;
    const dt = Math.min(0.1, delta / 1000);
    for (const { place, group, stand, figure } of steps) {
      const every = CHEER_EVERY[place] ?? 8;
      const cheering = calm ? 1 : Math.min(1, (t % every) / CHEER);
      const { x, y } = stand.position;
      const face = y + 2.2 * stand.scale.y;
      const look = (away: number) => THREE.MathUtils.clamp(away * 0.4, -1, 1);
      figure.update(t + place * 2.7, dt, {
        look: aimed
          ? {
              x: look(pointer.x - group.position.x - x),
              y: look(pointer.y - face),
            }
          : { x: 0, y: 0 },
        cheer: Math.sin(cheering * Math.PI),
        calm,
      });
      if (place === 1) {
        // It rides every hop and settles a moment later.
        crown.position.y =
          CROWN_AT +
          figure.group.position.y +
          (calm ? 0 : Math.sin(t * 2.2) * 0.04);
        crown.rotation.y = calm ? 0.3 : t * 0.7;
      }
    }
    gl.render(scene, camera);
  };

  host.append(canvas);
  const stop = runOnScreen(host, calm, resize, draw);

  return {
    destroy: () => {
      stop();
      listening.abort();
      for (const { block, slab } of steps) {
        block.geometry.dispose();
        slab.geometry.dispose();
      }
      for (const thing of owned) thing.dispose();
      gl.dispose();
      // Browsers keep only a handful of contexts: give this one back now.
      gl.forceContextLoss();
      canvas.remove();
    },
  };
}

/** A step's body, plum at the top and sinking into the dark at its foot. */
function stepGeometry(width: number, height: number): THREE.BufferGeometry {
  const geometry = new RoundedBoxGeometry(width, height, DEPTH, 3, 0.03);
  const at = geometry.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  const high = new THREE.Color('#6a3f86');
  const low = new THREE.Color('#2a1838');
  const color = new THREE.Color();
  for (let i = 0; i < at.count; i++)
    color
      .lerpColors(
        low,
        high,
        THREE.MathUtils.clamp(at.getY(i) / height + 0.5, 0, 1),
      )
      .toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

type Own = <T extends { dispose(): void }>(thing: T) => T;

/** The winner's crown: a band, five points with a ball on each, and gems. */
function buildCrown(own: Own, envMap: THREE.Texture): THREE.Group {
  const gold = own(
    new THREE.MeshStandardMaterial({
      color: '#ffb92e',
      metalness: 0.85,
      roughness: 0.24,
      envMap,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    }),
  );
  const POINTS = 5;
  const RADIUS = 0.36;
  const SIDES = POINTS * 12;
  // A wall whose upper edge zigzags, a little wider at the top.
  const wall = own(
    new THREE.CylinderGeometry(RADIUS, RADIUS * 0.86, 1, SIDES, 1, true),
  );
  const at = wall.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const turn = (i % (SIDES + 1)) / 12;
    const peak = 1 - 2 * Math.abs((turn % 1) - 0.5);
    at.setY(i, at.getY(i) > 0 ? 0.32 - peak * 0.19 : 0);
  }
  wall.computeVertexNormals();
  const band = own(
    new THREE.TorusGeometry(RADIUS * 0.88, 0.035, 10, 48).rotateX(Math.PI / 2),
  );
  const ball = own(new THREE.SphereGeometry(0.05, 16, 12));
  const crown = new THREE.Group().add(
    new THREE.Mesh(wall, gold),
    new THREE.Mesh(band, gold),
  );
  const gems = ['#e0355b', '#2f8fe0'].map((color) =>
    own(
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.1,
        clearcoat: 1,
        envMap,
      }),
    ),
  );
  for (let i = 0; i < POINTS; i++) {
    const angle = (i / POINTS) * Math.PI * 2;
    const tip = new THREE.Mesh(ball, gold);
    tip.position.set(Math.sin(angle) * RADIUS, 0.34, Math.cos(angle) * RADIUS);
    const gem = new THREE.Mesh(ball, gems[i % 2]);
    gem.position.set(Math.sin(angle) * 0.33, 0.12, Math.cos(angle) * 0.33);
    gem.scale.setScalar(0.85);
    crown.add(tip, gem);
  }
  for (const part of crown.children) part.castShadow = true;
  crown.rotation.z = -0.08;
  return crown;
}
