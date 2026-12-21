import { FLAME_TICKS } from '@libs/game-core';
import { flameFrame } from './flame-frame';

describe('flameFrame', () => {
  it('flashes, grows in, holds at full size and flickers out', () => {
    const frames = Array.from({ length: FLAME_TICKS }, (_, i) =>
      flameFrame(FLAME_TICKS - i),
    );
    const looks = frames.filter((frame, i) => frame !== frames[i - 1]);
    expect(looks).toEqual([4, 2, 1, 0, 1, 2, 3]);
    // Full size is what a player reads the reach from: it lasts the longest.
    const held = frames.filter((frame) => frame === 0).length;
    expect(held).toBeGreaterThan(FLAME_TICKS * 0.4);
  });
});
