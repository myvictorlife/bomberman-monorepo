import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { DemoVideos, mountDemoScene, mountWhenNear } from '@libs/game-client';
import type { ArenaView } from '@libs/view-settings';

/**
 * The picture of a mode's card: its little match, flat or in 3D as the player
 * likes the arena. The flat one stays up until the 3D one is ready, and for
 * good where 3D cannot run.
 */
@Component({
  selector: 'app-mode-screen',
  template: `
    @if (!modelled()) {
      <canvas
        #flat
        [attr.data-video]="video()"
        data-testid="home-mode-video"
      ></canvas>
    }
    <div #stage class="stage" data-testid="home-mode-stage"></div>
  `,
  styles: `
    :host {
      display: block;
    }
    canvas,
    .stage {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
    canvas {
      object-fit: var(--screen-fit, cover);
    }
  `,
  host: { role: 'img', '[attr.aria-label]': 'label()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModeScreenComponent {
  /** The match to play: a key of `demoScene`. */
  readonly video = input.required<string>();
  readonly view = input.required<ArenaView>();
  /** What the picture shows, already translated. */
  readonly label = input.required<string>();

  /** The 3D arena is up. */
  readonly modelled = signal(false);

  private readonly flat = viewChild<ElementRef<HTMLCanvasElement>>('flat');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const canvas = this.flat()?.nativeElement;
      if (!canvas) return;
      const video = new DemoVideos([canvas]);
      onCleanup(() => video.stop());
    });

    afterRenderEffect((onCleanup) => {
      const host = this.stage().nativeElement;
      const key = this.video();
      if (this.view() !== '3d') return;
      const stop = mountWhenNear(
        host,
        () => mountDemoScene(host, key),
        (scene) => this.modelled.set(!!scene),
      );
      onCleanup(() => {
        stop();
        this.modelled.set(false);
      });
    });
  }
}
