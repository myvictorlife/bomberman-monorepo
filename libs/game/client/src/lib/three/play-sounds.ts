import type { GameEvent } from '@libs/game-core';
import { mountMoment, powerUpMoment } from '../audio/quips';
import type { Sfx, SoundEffect } from '../audio/sfx';
import type { Voice } from '../audio/voice';

/** The versus events that are one plain effect, with its volume. */
const PLAIN: Partial<Record<GameEvent['type'], [SoundEffect, number?]>> = {
  'bomb-placed': ['place'],
  'power-up-collected': ['power-up'],
  'mount-gained': ['hatch'],
  'ability-used': ['ability'],
  'mount-lost': ['mount-lost'],
  'player-died': ['die'],
  'bomb-thrown': ['throw'],
  'pizza-thrown': ['throw', 0.8],
  'pizza-landed': ['place', 0.7],
  'bomb-picked-up': ['place', 0.6],
  'bomb-kicked': ['kick'],
  'player-grabbed': ['ability'],
  'player-thrown': ['throw'],
  'player-landed': ['wall', 0.5],
  'player-bonked': ['kick', 0.8],
  'power-up-dropped': ['place', 0.5],
  'arena-closing': ['alarm'],
  'wall-dropped': ['wall', 0.8],
  'outsider-entered': ['hatch'],
  'round-over': ['round-over'],
  cursed: ['mount-lost'],
  'curse-passed': ['kick', 0.7],
  'time-added': ['power-up'],
};

/** What a versus round sounds like: the same effects and voices as the 2D arena. */
export function playSounds(
  events: readonly GameEvent[],
  sfx: Pick<Sfx, 'play'>,
  voice: Pick<Voice, 'say'>,
): void {
  const explosions = events.filter((e) => e.type === 'explosion').length;
  if (explosions > 0) sfx.play('explode', 1 + (explosions - 1) * 0.3);
  for (const event of events) {
    const plain = PLAIN[event.type];
    if (plain) sfx.play(plain[0], plain[1] ?? 1);
    switch (event.type) {
      case 'block-destroyed':
        voice.say('block');
        break;
      case 'power-up-collected': {
        const moment = powerUpMoment(event.kind);
        if (moment) voice.say(moment);
        break;
      }
      case 'mount-gained':
        sfx.play(`mount-${event.mountId}`);
        voice.say(mountMoment(event.mountId));
        break;
      case 'ability-used':
        if (event.mountId === 'galinha') sfx.play('mount-galinha');
        break;
      case 'mount-lost':
        voice.say('mount-lost');
        break;
      case 'player-died':
        voice.say('died');
        break;
      case 'player-grabbed':
        voice.say('grab');
        break;
      case 'arena-closing':
        voice.say('hurry');
        break;
      case 'round-over':
        voice.say(event.winnerId ? 'win' : 'draw');
        break;
    }
  }
}
