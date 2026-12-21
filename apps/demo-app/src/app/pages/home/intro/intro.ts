import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ANALYTICS } from '@libs/analytics';
import { CharacterSelectionService } from '@libs/character-select';
import {
  DemoVideos,
  mountTitleScene,
  paintCharacterFrame,
  TitleScene,
} from '@libs/game-client';
import { CHARACTERS } from '@libs/game-core';
import { TranslatePipe } from '@ngx-translate/core';
import { PresenceComponent } from '../presence/presence';

/** Side of the character painted for the flat picture, in pixels. */
const FIGURE_SIZE = 640;

/**
 * The first screen: the arena at night, filling the window, with a match the
 * bots play in it and the player's own character up front. The arrows change
 * the character everywhere, not only here. Where 3D cannot run, the same
 * layout sits on the 2D demo match.
 */
@Component({
  selector: 'app-intro',
  imports: [RouterLink, TranslatePipe, PresenceComponent],
  templateUrl: './intro.html',
  styleUrl: './intro.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IntroComponent {
  private readonly analytics = inject(ANALYTICS);
  private readonly selection = inject(CharacterSelectionService);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly flat = viewChild<ElementRef<HTMLCanvasElement>>('flat');
  private readonly figure = viewChild<ElementRef<HTMLCanvasElement>>('figure');

  /** What is behind the text: nothing yet, the 3D arena, or the flat picture. */
  readonly scene = signal<'loading' | '3d' | 'flat'>('loading');

  constructor() {
    const destroyRef = inject(DestroyRef);
    let title: TitleScene | null = null;
    let gone = false;
    afterNextRender(() => {
      void mountTitleScene(
        this.stage().nativeElement,
        this.selection.selectedId(),
      ).then((scene) => {
        // Left the page while the 3D library was downloading.
        if (gone) return scene?.destroy();
        title = scene;
        // The arrows may have been used meanwhile.
        title?.choose(this.selection.selectedId());
        this.scene.set(scene ? '3d' : 'flat');
      });
    });

    afterRenderEffect(() => {
      const characterId = this.selection.selectedId();
      title?.choose(characterId);
      const canvas = this.figure()?.nativeElement;
      if (!canvas) return;
      const painted = paintCharacterFrame(canvas.ownerDocument, {
        characterId,
        facing: 'down',
        frame: 0,
        size: FIGURE_SIZE,
      });
      canvas.width = painted.width;
      canvas.height = painted.height;
      canvas.getContext('2d')?.drawImage(painted, 0, 0);
    });
    afterRenderEffect((onCleanup) => {
      const canvas = this.flat()?.nativeElement;
      if (!canvas) return;
      const video = new DemoVideos([canvas]);
      onCleanup(() => video.stop());
    });

    destroyRef.onDestroy(() => {
      gone = true;
      title?.destroy();
    });
  }

  /** The next character in the roster, or the one before, round and round. */
  turn(step: 1 | -1): void {
    const at = CHARACTERS.findIndex(
      (c) => c.id === this.selection.selectedId(),
    );
    const next =
      CHARACTERS[(at + step + CHARACTERS.length) % CHARACTERS.length];
    if (next) this.selection.select(next.id);
  }

  textKey(part: 'NAME' | 'JOB'): string {
    return `CHARACTERS.${this.selection.selectedId().toUpperCase()}.${part}`;
  }

  trackPlay(mode: 'online' | 'local' | 'campaign'): void {
    this.analytics.logEvent('play_click', { mode, from: 'intro' });
  }
}
