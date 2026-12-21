import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { mountWhenNear } from '@libs/game-client';
import { MapId } from '@libs/game-core';
import { ViewSettingsService } from '@libs/view-settings';
import {
  ARENA_DEMO_SCENE,
  ARENA_DEMO_VIDEOS,
} from '../../services/arena-preview-painter';

/**
 * A little match on an arena, by the rules: flat, or in 3D when that is how
 * the player likes the arena. The flat one stays up until the 3D one is ready,
 * and for good where 3D cannot run.
 */
@Component({
  selector: 'lib-arena-screen',
  template: `
    @if (!modelled()) {
      <canvas #flat [attr.data-video]="'arena:' + map()"></canvas>
    }
    <div #stage class="stage"></div>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 15 / 13;
      overflow: hidden;
    }
    canvas,
    .stage {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArenaScreen {
  readonly map = input.required<MapId>();

  /** The 3D arena is up. */
  readonly modelled = signal(false);

  private readonly play = inject(ARENA_DEMO_VIDEOS);
  private readonly mount = inject(ARENA_DEMO_SCENE);
  private readonly view = inject(ViewSettingsService).view;
  private readonly flat = viewChild<ElementRef<HTMLCanvasElement>>('flat');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

  constructor() {
    afterRenderEffect((onCleanup) => {
      const canvas = this.flat()?.nativeElement;
      if (!canvas) return;
      const video = this.play([canvas]);
      onCleanup(() => video.stop());
    });

    afterRenderEffect((onCleanup) => {
      const host = this.stage().nativeElement;
      const key = `arena:${this.map()}`;
      if (this.view() !== '3d') return;
      const stop = mountWhenNear(
        host,
        () => this.mount(host, key),
        (scene) => this.modelled.set(!!scene),
      );
      onCleanup(() => {
        stop();
        this.modelled.set(false);
      });
    });
  }
}
