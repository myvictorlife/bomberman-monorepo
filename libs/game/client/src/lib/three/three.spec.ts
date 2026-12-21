import { createGame, GameEvent, MAPS } from '@libs/game-core';
import { mountBoardScene } from '../mount-board-scene';
import { mountDemoScene } from '../mount-demo-scene';
import { mountOrbitScene } from '../mount-orbit-scene';
import { mountPodiumScene } from '../mount-podium-scene';
import { mountTitleScene } from '../mount-title-scene';
import { LOCAL_SCENE, ModeDemo } from '../preview/demo-scenes';
import { eggStage } from '../skins/egg-stage';
import { TEXTURE } from '../skins/texture-keys';
import { canDraw3d } from '../webgl';
import { playSounds } from './play-sounds';
import { solidLook, WORLD_LOOKS } from './world-looks';

describe('canDraw3d', () => {
  const doc = (getContext: () => unknown) =>
    ({ createElement: () => ({ getContext }) }) as unknown as Document;

  const card = (name: string, loseContext = vi.fn()) => ({
    getExtension: (id: string) =>
      id === 'WEBGL_lose_context' ? { loseContext } : null,
    getParameter: () => name,
  });

  it('says yes with a graphics card, and gives the test context back', () => {
    const loseContext = vi.fn();
    expect(canDraw3d(doc(() => card('Apple M2', loseContext)))).toBe(true);
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('says no to a renderer that runs on the processor', () => {
    for (const name of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)',
    ])
      expect(canDraw3d(doc(() => card(name)))).toBe(false);
  });

  it('says no without one, or when asking throws', () => {
    expect(canDraw3d(doc(() => null))).toBe(false);
    expect(
      canDraw3d(
        doc(() => {
          throw new Error('blocked');
        }),
      ),
    ).toBe(false);
  });
});

describe('mountTitleScene', () => {
  it('answers null where 3D cannot run, for the page to show a flat picture', async () => {
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);
    const host = document.createElement('div');
    expect(await mountTitleScene(host, 'novato')).toBeNull();
    expect(host.childElementCount).toBe(0);
    getContext.mockRestore();
  });
});

describe('the podium and the demo matches in 3D', () => {
  it('answer null where 3D cannot run, leaving the page as it was', async () => {
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);
    const host = document.createElement('div');
    const boxes = vi.fn(() => []);
    const guest = { place: 1, characterId: 'novato', slot: 0 } as const;
    expect(await mountPodiumScene(host, [guest], boxes)).toBeNull();
    expect(await mountDemoScene(host, 'local')).toBeNull();
    expect(await mountDemoScene(host, 'nowhere')).toBeNull();
    expect(await mountOrbitScene(host, ['bomb'])).toBeNull();
    const board = { cols: 3, rows: 3, pillars: [], crates: [] };
    expect(await mountBoardScene(host, board)).toBeNull();
    expect(boxes).not.toHaveBeenCalled();
    expect(host.childElementCount).toBe(0);
    getContext.mockRestore();
  });

  it('hand each thing that happened over once', () => {
    const demo = new ModeDemo(LOCAL_SCENE);
    let events: GameEvent[] = [];
    while (!events.length && !demo.finished) {
      demo.step();
      events = demo.takeEvents();
    }
    expect(events.length).toBeGreaterThan(0);
    expect(demo.takeEvents()).toEqual([]);
  });
});

describe('world looks', () => {
  it('builds every arena', () => {
    for (const { id } of MAPS) expect(WORLD_LOOKS[id]).toBeDefined();
  });

  it('tells walls, crates and the border apart, variants included', () => {
    const look = WORLD_LOOKS.autodromo;
    expect(solidLook(look, TEXTURE.floorShadow)).toBeNull();
    expect(solidLook(look, `${TEXTURE.block}#1`)).toBe(look.block);
    expect(solidLook(look, TEXTURE.wallTop)).toBe(look.border);
    expect(solidLook(look, TEXTURE.wallBorder)).toBe(look.border);
    expect(solidLook(look, TEXTURE.feature)).toBe(look.border);
    expect(solidLook(look, `${TEXTURE.wall}#2`)).toBe(look.wall);
  });
});

describe('eggStage', () => {
  it('cracks as someone comes near', () => {
    const { players } = createGame({
      seed: 1,
      players: [{ id: 'p1', name: 'P1' }],
    });
    const at = (distance: number) =>
      eggStage(
        { players },
        (players[0]?.x ?? 0) + distance,
        players[0]?.y ?? 0,
      );
    expect([5, 2.5, 1.5, 1].map(at)).toEqual([0, 1, 2, 3]);
    for (const player of players) player.alive = false;
    expect(at(0)).toBe(0);
  });
});

describe('playSounds', () => {
  const played = (...events: object[]) => {
    const sfx = { play: vi.fn() };
    const voice = { say: vi.fn() };
    playSounds(events as GameEvent[], sfx, voice);
    return { sfx: sfx.play.mock.calls, voice: voice.say.mock.calls.flat() };
  };

  it('plays one blast for a chain, louder the longer it is', () => {
    const { sfx } = played({ type: 'explosion' }, { type: 'explosion' });
    expect(sfx).toEqual([['explode', 1.3]]);
  });

  it('gives a mount its own sound and line', () => {
    const { sfx, voice } = played({
      type: 'mount-gained',
      playerId: 'p1',
      mountId: 'pato',
    });
    expect(sfx).toEqual([['hatch', 1], ['mount-pato']]);
    expect(voice).toHaveLength(1);
  });

  it('clucks when the hen jolts, and only then', () => {
    const jolt = (mountId: string) =>
      played({ type: 'ability-used', playerId: 'p1', mountId }).sfx.length;
    expect([jolt('galinha'), jolt('tatu')]).toEqual([2, 1]);
  });

  it('comments on the turns of a round', () => {
    const { voice } = played(
      { type: 'block-destroyed' },
      { type: 'power-up-collected', kind: 'fire' },
      { type: 'mount-lost' },
      { type: 'player-died' },
      { type: 'player-grabbed' },
      { type: 'arena-closing' },
      { type: 'round-over', winnerId: 'p1' },
      { type: 'round-over', winnerId: null },
    );
    expect(voice).toEqual(
      expect.arrayContaining(['block', 'died', 'grab', 'hurry', 'win', 'draw']),
    );
  });
});
