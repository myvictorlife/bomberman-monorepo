import { CharacterId, CHARACTERS } from '@libs/game-core';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FRAME_CHEER } from '../characters/cartoon/ink';
import { LocalSession } from '../session/local-session';
import type { TitleScene } from '../mount-title-scene';
import { ArenaWorld } from './arena-world';

/** Ticks played before the curtain rises, so the first frame is mid-match. */
const HEAD_START_MS = 8500;
/** How long a decided round stays up, in ms. */
const RESULT_MS = 2000;
/** How long the character cheers when picked, in ms. */
const CHEER_MS = 700;
/** Pixels the character up front is painted at. */
const STAR_PIXELS = 1024;
/** Narrower than this, width over height, the character stands in the middle. */
const UPRIGHT = 0.9;

/**
 * The title screen: the arena at night, a match the bots play behind, and
 * the player's character on a crate up front. Reached through
 * `mountTitleScene`'s dynamic import.
 */
export function createTitleScene(
  host: HTMLElement,
  characterId: CharacterId,
): TitleScene {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const world = new ArenaWorld(canvas, { world: 'crates', calm });
  host.append(canvas);

  const cast = CHARACTERS.slice(0, 5).map((c) => c.id);
  let seed = 21;
  const newMatch = () => {
    seed = (seed * 48271) % 2147483647;
    const match = new LocalSession(
      {
        seed,
        mapId: 'subestacao',
        players: cast.map((id, i) => ({
          id: `b${i}`,
          name: id,
          characterId: id,
        })),
      },
      cast.map((_, i) => ({ id: `b${i}`, level: 'medium' })),
    );
    // A session plays at most a quarter of a second per call.
    for (let ms = 0; ms < HEAD_START_MS; ms += 250) match.advance(250, {});
    return match;
  };
  let match = newMatch();

  // ── Up front ──
  const wood = world.crateMaterial();
  const crate = new THREE.Mesh(
    world.own(new RoundedBoxGeometry(2.3, 1.5, 1.9, 4, 0.1)),
    wood,
  );
  crate.castShadow = crate.receiveShadow = true;
  crate.rotation.y = 0.16;
  const star = new THREE.Mesh(
    world.own(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)),
    world.own(
      new THREE.MeshBasicMaterial({
        color: '#d6d2cc',
        transparent: true,
        alphaTest: 0.02,
      }),
    ),
  );
  const bomb = world.makeBomb();
  bomb.group.scale.setScalar(1.9);
  const fireLight = new THREE.PointLight('#ff8a3c', 34, 13, 1.8);
  const backLight = new THREE.PointLight('#ff6a24', 170, 20, 1.7);
  backLight.position.set(3, 3.5, -10.5);
  world.scene.add(crate, star, fireLight, backLight, stacks(world, wood));

  let chosen = characterId;
  let cheerUntil = 0;
  let upright = false;
  const place = () => {
    world.resize(host.clientWidth, host.clientHeight);
    const aspect = world.width / world.height;
    upright = aspect < UPRIGHT;
    const x = upright ? 0.9 : Math.max(1.2, Math.min(3.05, aspect * 2 - 1.3));
    const z = upright ? 7.3 : 7.6;
    crate.position.set(x, 0.25, z);
    star.position.set(x - 0.1, 0.99, z + 0.35);
    bomb.group.position.set(x + 2.2, 0, z - 0.1);
    fireLight.position.set(x + 2.3, 2.9, z + 1.6);
  };

  const eye = new THREE.Vector3();
  const target = new THREE.Vector3();
  let overSince = 0;
  const draw = (now: number, delta: number) => {
    const t = now / 1000;
    const dt = Math.min(0.1, delta / 1000);
    const events = calm ? [] : match.advance(delta, {});
    if (match.state.phase === 'over') {
      overSince ||= now;
      if (now - overSince > RESULT_MS) {
        match = newMatch();
        overSince = 0;
      }
    }
    if (upright) {
      eye.set(Math.sin(t * 0.2) * 0.3, 9.4, 17.2);
      target.set(0.2, -3.1, 2);
    } else {
      eye.set(
        -1.4 + Math.sin(t * 0.16) * 0.55,
        6 + Math.sin(t * 0.21) * 0.2,
        13.9,
      );
      target.set(-0.9, 0.35, 1.2);
    }
    world.look(eye, target, dt);

    const map = world.figureTexture({
      characterId: chosen,
      facing: 'down',
      frame: now < cheerUntil && !calm ? FRAME_CHEER : 0,
      team: 0,
      pixels: STAR_PIXELS,
    });
    if (star.material.map !== map) {
      star.material.needsUpdate = !star.material.map;
      star.material.map = map;
    }
    const breath = calm ? 0 : Math.sin(t * 3.4) * 0.012;
    star.scale.set(3.1, 3.1 * (1 + breath), 1);
    world.burnFuse(bomb, 1000, t);
    if (!calm) {
      const { x, z } = bomb.group.position;
      fireLight.intensity = 34 + Math.sin(t * 27) * 4 + Math.sin(t * 13) * 3;
      if (Math.random() < 0.5) world.ember(x + 0.53, 1.9, z, 1.4, 0.5);
      if (Math.random() < 0.35)
        world.ember(
          (Math.random() - 0.5) * 18,
          0,
          3 + Math.random() * 5,
          0.7,
          3.5,
        );
    }
    world.sync(match.state, events, t, dt);
    world.render(dt);
  };

  let raf = 0;
  let last = performance.now();
  let onScreen = false;
  const frame = (now: number) => {
    raf = onScreen ? requestAnimationFrame(frame) : 0;
    draw(now, now - last);
    last = now;
  };
  const still = () => draw(performance.now(), 16);
  const sized = new ResizeObserver(() => {
    place();
    still();
  });
  sized.observe(host);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = !calm && (entry?.isIntersecting ?? false);
    if (onScreen && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
  seen.observe(host);
  place();
  still();

  return {
    choose: (id) => {
      chosen = id;
      cheerUntil = performance.now() + CHEER_MS;
      if (calm) still();
    },
    destroy: () => {
      cancelAnimationFrame(raf);
      sized.disconnect();
      seen.disconnect();
      world.dispose();
      canvas.remove();
    },
  };
}

/** Crates piled around the arena, fading into the dark. */
function stacks(world: ArenaWorld, wood: THREE.Material): THREE.InstancedMesh {
  let n = 77;
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const spots: [number, number, number, number][] = [];
  for (let i = 0; i < 46; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 11.5 + random() * 9;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance * 0.8 - 3;
    const size = 1 + random() * 1.1;
    const second = random() > 0.5;
    if (z > 4 || (Math.abs(x) < 9 && z > -8.2)) continue;
    spots.push([x, size * 0.42, z, size]);
    if (second) spots.push([x + 0.1, size * 1.26, z, size * 0.95]);
  }
  const mesh = new THREE.InstancedMesh(
    world.own(new RoundedBoxGeometry(0.9, 0.84, 0.9, 3, 0.05)),
    wood,
    spots.length,
  );
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, y, z, size], i) =>
    mesh.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(up, random() * 3),
        new THREE.Vector3(size, size, size),
      ),
    ),
  );
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  world.own(mesh);
  return mesh;
}
