import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { environment } from '@libs/environment';
import { PingComponent } from '@libs/ui';
import { TranslatePipe } from '@ngx-translate/core';

/** How often the title screen asks who is around, while it is on screen. */
const POLL_MS = 30_000;
/** After a try that failed, one more this soon: a slow first load is not a server that is down. */
export const RETRY_MS = 5_000;
const FETCH_TIMEOUT_MS = 4_000;
/** Round trips timed for the ping; the quickest is the network, the rest is noise. */
const PING_TRIES = 2;

/** The server's `GET /status`, by shape (the protocol's `RoomStatus`). */
export interface RoomPresence {
  online: number;
  phase: 'waiting' | 'countdown' | 'playing' | 'results';
  playing: number;
  queued: number;
}

/**
 * Who is in the online room right now — a live pill under the hero's buttons,
 * read from the game server's `/status` and refreshed while the tab is
 * visible — and how far the server is from here. Shows nothing without a server, or when it cannot be reached.
 */
@Component({
  selector: 'app-presence',
  imports: [PingComponent, TranslatePipe],
  templateUrl: './presence.html',
  styleUrl: './presence.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresenceComponent {
  /** Where the status is read from; `null` shows nothing. Defaults to the build's server. */
  readonly serverUrl = input<string | null>(environment.gameServerUrl);

  readonly presence = signal<RoomPresence | null>(null);
  /** The round trip to the server, in ms; `null` until it is timed. */
  readonly ping = signal<number | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const ask = async (again: boolean) => {
      clearTimeout(retry);
      if (globalThis.document?.visibilityState === 'hidden') return;
      await this.load(controller.signal);
      if (!again || controller.signal.aborted || this.ping() !== null) return;
      clearTimeout(retry);
      retry = setTimeout(() => void ask(false), RETRY_MS);
    };
    const tick = () => void ask(true);
    tick();
    const timer = setInterval(tick, POLL_MS);
    globalThis.document?.addEventListener('visibilitychange', tick);
    destroyRef.onDestroy(() => {
      controller.abort();
      clearInterval(timer);
      clearTimeout(retry);
      globalThis.document?.removeEventListener('visibilitychange', tick);
    });
  }

  /** The second line: what the room is doing. */
  stateKey(p: RoomPresence): string {
    if (p.phase === 'playing' || p.phase === 'results')
      return 'HOME.PRESENCE_PLAYING';
    if (p.phase === 'countdown') return 'HOME.PRESENCE_COUNTDOWN';
    return p.queued > 0 ? 'HOME.PRESENCE_QUEUED' : 'HOME.PRESENCE_WAITING';
  }

  private async load(signal: AbortSignal): Promise<void> {
    const url = this.serverUrl();
    if (!url) return;
    const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(`${url.replace(/\/$/, '')}/status`, {
        signal: AbortSignal.any([signal, timeout]),
      });
      const value: unknown = response.ok ? await response.json() : null;
      this.presence.set(isPresence(value) ? value : null);
      // The request above opened the connection: these are timed on it.
      this.ping.set(await this.time(url, signal));
    } catch {
      // Unreachable: the pill simply is not there until the next try.
      this.presence.set(null);
      this.ping.set(null);
    }
  }

  private async time(url: string, signal: AbortSignal): Promise<number | null> {
    let best = Infinity;
    try {
      for (let i = 0; i < PING_TRIES; i++) {
        const sent = performance.now();
        await fetch(`${url.replace(/\/$/, '')}/status`, {
          method: 'HEAD',
          cache: 'no-store',
          signal: AbortSignal.any([
            signal,
            AbortSignal.timeout(FETCH_TIMEOUT_MS),
          ]),
        });
        best = Math.min(best, performance.now() - sent);
      }
      return Math.round(best);
    } catch {
      return null;
    }
  }
}

function isPresence(value: unknown): value is RoomPresence {
  const v = value as Partial<RoomPresence> | null;
  return (
    !!v &&
    typeof v.online === 'number' &&
    typeof v.phase === 'string' &&
    typeof v.playing === 'number' &&
    typeof v.queued === 'number'
  );
}
