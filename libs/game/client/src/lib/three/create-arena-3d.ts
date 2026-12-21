import { Direction } from '@libs/game-core';
import { Music } from '../audio/music';
import { Sfx } from '../audio/sfx';
import { Voice } from '../audio/voice';
import { DirectionTracker, PlayerController } from '../controls';
import { HudSnapshot, sameHud, toHud } from '../hud';
import type { ArenaHandle, ArenaOptions } from '../mount-arena';
import { LocalSession } from '../session/local-session';
import { ArenaWorld } from './arena-world';
import { isTyping, keyName } from '../key-names';
import { playSounds } from './play-sounds';

/** The hit-stop: how long the arena freezes on an explosion, in ms (two frames). */
const FREEZE_MS = 34;

/**
 * A versus round in the 3D arena: the same session, sounds, keys and handle
 * as the Phaser one. Only reached through `mountArena`'s dynamic import.
 * Throws when WebGL cannot start; the launcher then falls back to 2D.
 */
export function createArena3d(
  host: HTMLElement,
  options: ArenaOptions,
): ArenaHandle {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  canvas.dataset['view'] = '3d';
  const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false;
  const world = new ArenaWorld(canvas, { calm, models: true });
  host.append(canvas);

  const sfx = new Sfx();
  sfx.muted = options.muted ?? false;
  const voice = new Voice();
  voice.muted = sfx.muted;
  const music = new Music();
  if (options.music ?? true) music.start();
  const local = options.session
    ? null
    : new LocalSession(
        {
          seed: options.seed ?? Date.now(),
          players: options.players,
          mapId: options.mapId,
        },
        options.bots,
      );
  const session = options.session ?? (local as LocalSession);

  // ── Hands ──
  const trackers = new Map<string, DirectionTracker>();
  const trackerFor = (playerId: string) => {
    let tracker = trackers.get(playerId);
    if (!tracker) trackers.set(playerId, (tracker = new DirectionTracker()));
    return tracker;
  };
  const letGo = () => trackers.forEach((tracker) => tracker.clear());
  const controller = (playerId: string): PlayerController => {
    const tracker = trackerFor(playerId);
    return {
      press: (direction) => tracker.press(direction),
      release: (direction) => tracker.release(direction),
      clear: () => tracker.clear(),
      bomb: () => session.pressBomb(playerId),
      ability: () => session.pressAbility(playerId),
      detonate: () => session.pressDetonate(playerId),
    };
  };
  const down = new Map<string, () => void>();
  const up = new Map<string, () => void>();
  for (const { playerId, keys } of options.controls) {
    const hands = controller(playerId);
    for (const side of ['up', 'down', 'left', 'right'] as const) {
      down.set(keys[side], () => hands.press(side));
      up.set(keys[side], () => hands.release(side));
    }
    down.set(keys.bomb, hands.bomb);
    down.set(keys.ability, hands.ability);
    down.set(keys.detonate, hands.detonate);
  }
  const listening = new AbortController();
  const { signal } = listening;
  addEventListener(
    'keydown',
    (event) => {
      // The keys are the page's while someone types, in the chat or a form.
      if (isTyping(document.activeElement)) return;
      const act = down.get(keyName(event.key));
      if (!act || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (!event.repeat) act();
    },
    { signal },
  );
  addEventListener('keyup', (event) => up.get(keyName(event.key))?.(), {
    signal,
  });
  // A key released while the tab was hidden never sends its keyup.
  addEventListener('blur', letGo, { signal });
  document.addEventListener(
    'focusin',
    () => isTyping(document.activeElement) && letGo(),
    { signal },
  );
  canvas.addEventListener(
    'pointerdown',
    () => {
      const active = document.activeElement;
      if (isTyping(active)) (active as HTMLElement).blur();
    },
    { signal },
  );

  // ── Picture ──
  let view: ReturnType<ArenaWorld['overview']> | null = null;
  const measure = () => {
    // Layout size, not the bounding box: game mode turns the page with CSS.
    world.resize(host.clientWidth, host.clientHeight);
    view = world.overview(session.state);
  };
  const sized = new ResizeObserver(measure);
  sized.observe(host);
  measure();

  let hud: HudSnapshot | null = null;
  let last = performance.now();
  let frozenUntil = 0;
  let raf = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const delta = now - last;
    last = now;
    if (now < frozenUntil) return;
    const directions: Record<string, Direction | null> = {};
    for (const [id, tracker] of trackers) directions[id] = tracker.current;
    const events = session.advance(delta, directions);
    const { state } = session;
    const dt = Math.min(0.1, delta / 1000);
    if (view) world.look(...view, dt);
    world.sync(state, events, now / 1000, dt);
    world.render(dt);
    const next = toHud(state);
    if (!sameHud(hud, next)) {
      hud = next;
      options.onHud?.(next);
    }
    playSounds(events, sfx, voice);
    if (events.some((e) => e.type === 'explosion'))
      frozenUntil = now + FREEZE_MS;
  };
  raf = requestAnimationFrame(frame);

  return {
    restart: (seed) => local?.restart(seed),
    setMuted: (muted) => {
      sfx.muted = muted;
      voice.muted = muted;
    },
    setMusic: (on) => (on ? music.start() : music.stop()),
    controller,
    destroy: () => {
      cancelAnimationFrame(raf);
      listening.abort();
      sized.disconnect();
      music.close();
      voice.close();
      sfx.close();
      world.dispose();
      canvas.remove();
    },
  };
}
