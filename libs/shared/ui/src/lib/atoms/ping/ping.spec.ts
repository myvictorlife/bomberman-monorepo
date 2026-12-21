import { createComponentFactory } from '@ngneat/spectator/vitest';
import { provideTranslateService } from '@ngx-translate/core';
import { PingComponent, pingQuality } from './ping';

describe('PingComponent', () => {
  const create = createComponentFactory({
    component: PingComponent,
    providers: [provideTranslateService()],
  });

  it('grades the round trip', () => {
    expect([10, 80, 81, 150, 151].map(pingQuality)).toEqual([
      'good',
      'good',
      'fair',
      'fair',
      'poor',
    ]);
  });

  it('shows the number and says in words how good it is', () => {
    const spectator = create({ props: { ms: 45 } });
    const ping = spectator.query('.ping');
    expect(ping).toHaveText('45 ms');
    expect(ping).toHaveAttribute('data-quality', 'good');
    expect(ping).toHaveAttribute('aria-label', 'PING.GOOD');

    spectator.setInput('ms', 400);
    expect(ping).toHaveAttribute('data-quality', 'poor');
    expect(ping).toHaveAttribute('aria-label', 'PING.POOR');
  });
});
