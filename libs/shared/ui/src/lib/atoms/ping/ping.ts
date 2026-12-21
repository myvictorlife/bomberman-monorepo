import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export type PingQuality = 'good' | 'fair' | 'poor';

/** Up to this many ms a round feels immediate. */
export const GOOD_PING_MS = 80;
/** Up to this many it still plays well; past it, late bombs show. */
export const FAIR_PING_MS = 150;

export function pingQuality(ms: number): PingQuality {
  if (ms <= GOOD_PING_MS) return 'good';
  return ms <= FAIR_PING_MS ? 'fair' : 'poor';
}

/**
 * How long a message takes to the game server and back: signal bars and the
 * number. The bars say it without the colour.
 */
@Component({
  selector: 'lib-ping',
  imports: [TranslatePipe],
  templateUrl: './ping.html',
  styleUrl: './ping.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PingComponent {
  readonly ms = input.required<number>();

  readonly quality = computed(() => pingQuality(this.ms()));
  readonly labelKey = computed(() => `PING.${this.quality().toUpperCase()}`);
}
