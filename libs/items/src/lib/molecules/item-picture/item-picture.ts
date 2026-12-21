import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ITEM_YAW, ItemStudio } from '@libs/game-client';
import { PowerUpKind } from '@libs/game-core';
import { SpritePainter, SpriteTileComponent } from '@libs/ui';

/**
 * An item, `size` CSS pixels wide, with a caption under it. With a `studio` it
 * is the 3D model, and `live` has it sway; until that is built, and without
 * one, it is the tile `paint` draws.
 */
@Component({
  selector: 'lib-item-picture',
  imports: [SpriteTileComponent],
  template: `
    @if (!modelled()) {
      <lib-sprite-tile [paint]="paint()" [size]="size()" [label]="label()" />
    }
    <figure class="picture" [hidden]="!modelled()">
      <canvas
        #canvas
        [style.width.px]="size()"
        [style.height.px]="size()"
        aria-hidden="true"
      ></canvas>
      @if (label(); as text) {
        <figcaption>{{ text }}</figcaption>
      }
    </figure>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    .picture {
      display: grid;
      gap: var(--space-1);
      justify-items: center;
      margin: 0;
    }
    .picture[hidden] {
      display: none;
    }
    canvas {
      display: block;
    }
    figcaption {
      font-size: var(--font-size-xs);
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--color-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemPicture {
  readonly kind = input.required<PowerUpKind>();
  /** The flat picture, for while there is no model. */
  readonly paint = input.required<SpritePainter>();
  /** Rendered side, in CSS pixels. */
  readonly size = input(64);
  readonly label = input<string | null>(null);
  /** The egg's: how cracked it is. */
  readonly stage = input(0);
  readonly studio = input<ItemStudio | null>(null);
  /** With a `studio`: sways, and settles back when it is over. */
  readonly live = input(false);

  /** The model is built and on show. */
  readonly modelled = signal(false);

  private readonly canvas =
    viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  /** How far it is into its sway, kept while it settles. */
  private sway = 0;
  private since = 0;

  constructor() {
    effect((onCleanup) => {
      const studio = this.studio();
      if (!studio) return this.modelled.set(false);
      let current = true;
      onCleanup(() => (current = false));
      void studio.prepare(this.kind()).then(() => {
        if (current) this.modelled.set(true);
      });
    });

    afterRenderEffect((onCleanup) => {
      const studio = this.studio();
      if (!studio || !this.modelled()) return;
      const canvas = this.canvas().nativeElement;
      const [kind, size, stage] = [this.kind(), this.size(), this.stage()];
      const live =
        this.live() &&
        !canvas.ownerDocument.defaultView?.matchMedia?.(
          '(prefers-reduced-motion: reduce)',
        ).matches;
      const egg = kind === 'egg';
      const shoot = () =>
        studio.shoot(canvas, size, {
          kind,
          stage,
          // The egg rocks where it stands, more the nearer it is to hatching.
          yaw: egg ? 0 : ITEM_YAW + this.sway * 0.7,
          tilt: egg ? this.sway * (0.08 + stage * 0.03) : 0,
        });
      shoot();
      if (!live && !this.sway) return;

      let frame = 0;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
        last = now;
        this.since = live ? this.since + dt : 0;
        const to = live ? Math.sin(this.since * (egg ? 5.7 : 1.6)) : 0;
        this.sway += (to - this.sway) * (1 - Math.exp(-dt * 10));
        if (!live && Math.abs(this.sway) < 0.01) this.sway = 0;
        shoot();
        if (live || this.sway) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
}
