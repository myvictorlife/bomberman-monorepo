import { environment } from '@libs/environment';
import { createComponentFactory } from '@ngneat/spectator/vitest';
import { provideTranslateService } from '@ngx-translate/core';
import { PresenceComponent, RETRY_MS } from './presence';

const status = { online: 2, phase: 'waiting', playing: 0, queued: 0 };

describe('PresenceComponent', () => {
  const create = createComponentFactory({
    component: PresenceComponent,
    providers: [provideTranslateService()],
    detectChanges: false,
  });
  /** Answers after each of `delays` ms in turn, on a clock of its own. */
  const serve = (delays: number[], ok = true) => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const fetched = vi.fn(async (_url: string, init?: RequestInit) => {
      now += delays.shift() ?? 0;
      if (init?.method === 'HEAD' && !ok) throw new Error('offline');
      return { ok: true, json: async () => status } as Response;
    });
    vi.stubGlobal('fetch', fetched);
    return fetched;
  };
  const show = async () => {
    const spectator = create();
    spectator.detectChanges();
    await new Promise((r) => setTimeout(r, 0));
    spectator.detectChanges();
    return spectator;
  };
  const originalUrl = environment.gameServerUrl;
  beforeEach(() => {
    environment.gameServerUrl = 'https://game.test/';
  });
  afterEach(() => {
    environment.gameServerUrl = originalUrl;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the quickest round trip, not the one that opened the connection', async () => {
    const fetched = serve([900, 60, 45]);
    const spectator = await show();

    expect(spectator.query('[data-testid="home-presence"]')).toExist();
    expect(spectator.query('lib-ping')).toHaveText('45 ms');
    expect(fetched).toHaveBeenLastCalledWith(
      'https://game.test/status',
      expect.objectContaining({ method: 'HEAD', cache: 'no-store' }),
    );
  });

  it('asks once more soon after a failure, then waits its turn', async () => {
    vi.useFakeTimers();
    try {
      const fetched = vi.fn(async (): Promise<Response> => {
        throw new Error('timeout');
      });
      vi.stubGlobal('fetch', fetched);
      const spectator = create();
      await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
      expect(fetched).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetched).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(RETRY_MS * 2);
      expect(fetched).toHaveBeenCalledTimes(2);
      spectator.fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('still says who is around when the round trip cannot be timed', async () => {
    serve([10], false);
    const spectator = await show();

    expect(spectator.query('[data-testid="home-presence"]')).toExist();
    expect(spectator.query('lib-ping')).not.toExist();
  });
});
