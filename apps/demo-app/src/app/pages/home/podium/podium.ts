import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '@libs/environment';
import {
  colorSlot,
  mountPodiumScene,
  paintCharacterInTile,
  PodiumGuest,
  PodiumStepBox,
  mountWhenNear,
} from '@libs/game-client';
import {
  CharacterId,
  DEFAULT_CHARACTER_ID,
  isCharacterId,
  isPlayerColorId,
} from '@libs/game-core';
import {
  ButtonComponent,
  PodiumComponent as PodiumBoard,
  PodiumLine,
  PodiumPainter,
} from '@libs/ui';
import { TranslatePipe } from '@ngx-translate/core';

/** How long the title screen waits for the leaderboard before giving up quietly. */
const FETCH_TIMEOUT_MS = 4_000;

export type PodiumStatus = 'off' | 'loading' | 'ready' | 'empty';

const characterOf = (id: string | undefined): CharacterId =>
  id && isCharacterId(id) ? id : DEFAULT_CHARACTER_ID;

/** Their own colour, or else the place's. */
const slotOf = (color: string | undefined, place: number): number =>
  isPlayerColorId(color) ? colorSlot(color) : place - 1;

/** The game's own faces on the podium: their character, in their colour or else the place's. */
export const paintPodiumFace: PodiumPainter = (
  ctx,
  characterId,
  place,
  color,
) => {
  paintCharacterInTile(ctx, {
    characterId: characterOf(characterId),
    facing: 'down',
    frame: 0,
    slot: slotOf(color, place),
  });
};

/**
 * The top three of the online ranking, read from the game server's
 * `/ranking` so the title screen never joins the room. The page wraps it in a
 * section and hides that while `status` is `off` (no server, or none
 * reachable); an empty board invites the first win. The steps and whoever is
 * on them are 3D models, built as the page scrolls near; without 3D they are
 * paintings.
 */
@Component({
  selector: 'app-podium',
  imports: [RouterLink, ButtonComponent, TranslatePipe, PodiumBoard],
  templateUrl: './podium.html',
  styleUrl: './podium.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PodiumComponent {
  /** Where the ranking is read from; `null` hides the podium. Defaults to the build's server. */
  readonly serverUrl = input<string | null>(environment.gameServerUrl);

  readonly status = signal<PodiumStatus>('loading');
  readonly entries = signal<PodiumLine[]>([]);
  readonly paint = paintPodiumFace;
  /** The 3D podium is up, so the painted one steps aside. */
  readonly modelled = signal(false);

  private readonly scene = viewChild<ElementRef<HTMLElement>>('scene');

  constructor() {
    const controller = new AbortController();
    inject(DestroyRef).onDestroy(() => controller.abort());
    void this.load(controller.signal);

    afterRenderEffect((onCleanup) => {
      const host = this.scene()?.nativeElement;
      const entries = this.entries();
      if (!host) return;
      const stop = mountWhenNear(
        host,
        () => mountPodiumScene(host, guestsOf(entries), () => stepBoxes(host)),
        (scene) => this.modelled.set(!!scene),
      );
      onCleanup(() => {
        stop();
        this.modelled.set(false);
      });
    });
  }

  private async load(signal: AbortSignal): Promise<void> {
    const url = this.serverUrl();
    if (!url) {
      this.status.set('off');
      return;
    }
    const timeout = setTimeout(
      () => this.status.update((s) => (s === 'loading' ? 'off' : s)),
      FETCH_TIMEOUT_MS,
    );
    try {
      const response = await fetch(`${url.replace(/\/$/, '')}/ranking`, {
        signal,
      });
      const list: unknown = response.ok ? await response.json() : null;
      const entries = Array.isArray(list)
        ? (list as PodiumLine[]).slice(0, 3)
        : [];
      this.entries.set(entries);
      this.status.set(entries.length ? 'ready' : 'empty');
    } catch {
      // No server, or not reachable: the title screen simply has no podium today.
      this.status.set('off');
    } finally {
      clearTimeout(timeout);
    }
  }
}

function guestsOf(entries: readonly PodiumLine[]): PodiumGuest[] {
  return entries.map(({ characterId, color }, i) => ({
    place: i + 1,
    characterId: characterOf(characterId),
    slot: slotOf(color, i + 1),
  }));
}

/** Where the board beside `host` keeps its steps, from the host's corner. */
function stepBoxes(host: HTMLElement): PodiumStepBox[] {
  const from = host.getBoundingClientRect();
  const steps =
    host.parentElement?.querySelectorAll<HTMLElement>('[data-place]') ?? [];
  return [...steps].flatMap((step) => {
    const block = step.querySelector('.podium__block')?.getBoundingClientRect();
    const figure = step.querySelector<HTMLElement>('.podium__figure');
    if (!block || !figure) return [];
    return {
      place: Number(step.dataset['place']),
      left: block.left - from.left,
      top: block.top - from.top,
      width: block.width,
      figure: figure.offsetHeight,
    };
  });
}
