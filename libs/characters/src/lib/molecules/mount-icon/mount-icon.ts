import { DOCUMENT } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { holdPicture, RiderStudio } from '@libs/game-client';
import { MountId } from '@libs/game-core';
import { MOUNT_ICON_PAINTER } from '../../services/character-painter';

/** The portrait of a mount, for its button: in 3D with a `studio`, else painted. */
@Component({
  selector: 'lib-mount-icon',
  template:
    '<div #host class="icon" [style.width.px]="size()" [style.height.px]="size()"></div>',
  styles: `
    :host {
      display: inline-block;
      line-height: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MountIcon {
  private readonly document = inject(DOCUMENT);
  private readonly paint = inject(MOUNT_ICON_PAINTER);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  readonly mountId = input.required<MountId>();
  readonly slot = input(0);
  readonly size = input(40);
  readonly studio = input<RiderStudio | null>(null);

  constructor() {
    afterRenderEffect(() => {
      const studio = this.studio();
      const canvas = studio
        ? this.document.createElement('canvas')
        : this.paint(this.document, this.mountId(), this.slot(), this.size());
      if (studio)
        holdPicture(canvas, this.host().nativeElement.firstElementChild);
      canvas.setAttribute('aria-hidden', 'true');
      canvas.dataset['mount'] = this.mountId();
      // Inserted at runtime, so the component's scoped styles never reach it.
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      this.host().nativeElement.replaceChildren(canvas);
      studio?.shoot(canvas, this.size(), {
        mountId: this.mountId(),
        close: true,
      });
    });
  }
}
