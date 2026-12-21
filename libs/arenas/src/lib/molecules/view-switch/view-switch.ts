import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { canDraw3d } from '@libs/game-client';
import { SegmentedControlComponent, SegmentedControlOption } from '@libs/ui';
import { ArenaView, ViewSettingsService } from '@libs/view-settings';
import { TranslatePipe } from '@ngx-translate/core';

/** Flat or 3D, the same choice the matches are drawn by; nothing where 3D cannot run. */
@Component({
  selector: 'lib-view-switch',
  imports: [SegmentedControlComponent, TranslatePipe],
  template: `
    @if (canChoose) {
      <lib-segmented-control
        [options]="options"
        [value]="view()"
        [label]="'ARENAS.VIEW' | translate"
        (valueChange)="set($event)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ViewSwitch {
  private readonly settings = inject(ViewSettingsService);
  readonly view = this.settings.view;
  readonly canChoose = canDraw3d();
  readonly options: readonly SegmentedControlOption<ArenaView>[] = [
    { value: '2d', labelKey: 'ARENAS.VIEW_2D' },
    { value: '3d', labelKey: 'ARENAS.VIEW_3D' },
  ];

  set(view: ArenaView): void {
    this.settings.setView(view);
  }
}
