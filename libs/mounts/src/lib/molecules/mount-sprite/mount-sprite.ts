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
import {
  holdPicture,
  performRider,
  RiderMotion,
  riderPose,
  RiderStudio,
} from '@libs/game-client';
import { CharacterId, Direction, MountId } from '@libs/game-core';
import { MOUNT_SPRITE_PAINTER } from '../../services/mount-painter';

/**
 * A character riding a mount, `size` CSS pixels wide where there is room.
 * With a `studio` it is their 3D models, and `live` has them breathe, walk and
 * turn; without one it is a frame of the game's own painter. Repaints whenever
 * an input changes.
 */
@Component({
  selector: 'lib-mount-sprite',
  template: '<div #host class="sprite" [style.width.px]="size()"></div>',
  styles: `
    :host {
      display: inline-block;
      max-width: 100%;
      line-height: 0;
    }
    .sprite {
      max-width: 100%;
      aspect-ratio: 1;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.modelled]': '!!studio()' },
})
export class MountSprite {
  private readonly document = inject(DOCUMENT);
  private readonly paint = inject(MOUNT_SPRITE_PAINTER);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');

  readonly mountId = input.required<MountId>();
  readonly riderId = input.required<CharacterId>();
  /** Whether the rider is on it, or the mount is alone. */
  readonly ridden = input(true);
  readonly facing = input<Direction>('down');
  readonly frame = input(0);
  /** Rendered side, in CSS pixels. */
  readonly size = input(64);
  readonly studio = input<RiderStudio | null>(null);
  /** With a `studio`: moves, instead of holding `frame`. */
  readonly live = input(false);
  /** With `live`: walks on the spot. */
  readonly walking = input(false);

  /** Where the live one is in its turn and its step, kept from pose to pose. */
  private readonly motion: RiderMotion = { yaw: 0, stride: 0 };

  constructor() {
    afterRenderEffect((onCleanup) => {
      const studio = this.studio();
      if (studio) {
        const canvas = this.document.createElement('canvas');
        holdPicture(canvas, this.host().nativeElement.firstElementChild);
        this.show(canvas);
        const who = {
          mountId: this.mountId(),
          riderId: this.ridden() ? this.riderId() : null,
        };
        if (this.live())
          onCleanup(
            performRider(
              studio,
              canvas,
              this.size(),
              who,
              { facing: this.facing(), walking: this.walking() },
              this.motion,
            ),
          );
        else
          studio.shoot(canvas, this.size(), {
            ...who,
            ...riderPose(this.facing(), this.frame()),
          });
        return;
      }
      const canvas = this.paint(this.document, {
        characterId: this.riderId(),
        facing: this.facing(),
        frame: this.frame(),
        mountId: this.mountId(),
        rider: this.ridden(),
        slot: 0,
        size: this.size(),
      });
      this.show(canvas);
    });
  }

  private show(canvas: HTMLCanvasElement): void {
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset['mount'] = this.mountId();
    canvas.dataset['character'] = this.ridden() ? this.riderId() : 'none';
    canvas.dataset['facing'] = this.facing();
    canvas.dataset['frame'] = String(this.frame());
    // Inserted at runtime, so the component's scoped styles never reach it.
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.host().nativeElement.replaceChildren(canvas);
  }
}
