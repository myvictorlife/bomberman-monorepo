import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ARENA_THEMES } from '@libs/game-client';
import { MapId } from '@libs/game-core';
import { ButtonComponent } from '@libs/ui';
import { TranslatePipe } from '@ngx-translate/core';
import { ArenasStore } from '../../+state/arenas.store';
import { ArenaScreen } from '../../molecules/arena-screen/arena-screen';
import { ViewSwitch } from '../../molecules/view-switch/view-switch';

@Component({
  selector: 'lib-arenas',
  imports: [
    TranslatePipe,
    RouterLink,
    ButtonComponent,
    ArenaScreen,
    ViewSwitch,
  ],
  templateUrl: './arenas.html',
  styleUrls: ['./arenas.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Arenas {
  private readonly store = inject(ArenasStore);

  readonly maps = this.store.maps;
  readonly selected = this.store.selected;
  readonly select = this.store.select;

  accent(id: MapId): string {
    return ARENA_THEMES[id].accent;
  }

  mapKey(
    id: string,
    field: 'NAME' | 'OWNER' | 'DESC' | 'MOMENT' | 'MOMENT_DESC',
  ): string {
    return `MAPS.${id.toUpperCase()}.${field}`;
  }
}
