import { InjectionToken } from '@angular/core';
import { openRiderStudio, RiderStudio } from '@libs/game-client';

/** Opens the 3D studio of the page's pictures; a token so unit tests can hand in a fake. */
export const RIDER_STUDIO = new InjectionToken<
  () => Promise<RiderStudio | null>
>('RIDER_STUDIO', { factory: () => openRiderStudio });
