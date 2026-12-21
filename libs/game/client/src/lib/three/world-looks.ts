import type { MapId } from '@libs/game-core';
import { TEXTURE } from '../skins/texture-keys';

/** The shape a tile of the 2D art takes when it stands up in 3D. */
export type SolidShape = 'box' | 'barrel' | 'tires' | 'planter';

export interface SolidLook {
  shape: SolidShape;
  /** The plain colour of the sides the painting does not cover. */
  body: string;
  /** Share of the painting's side trimmed off each edge, to lose its outline or its floor. */
  crop?: number;
  /** How much the painting shines on its own: screens and lamps. */
  glow?: number;
}

/** How one arena is built and lit. The paintings are the theme's own tiles. */
export interface WorldLook {
  wall: SolidLook;
  block: SolidLook;
  border: SolidLook;
  /** The ground around the arena, and the air. */
  ground: string;
  air: string;
  /** Light from the sky, and from the one lamp that casts shadows. */
  sky: number;
  sun: number;
}

/** The title screen's own arena: stone and wooden crates, in no theme. */
export type WorldId = MapId | 'crates';

const NIGHT = { ground: '#2b2a2c', air: '#10151d', sky: 1.1, sun: 2.3 };

export const WORLD_LOOKS: Readonly<Record<WorldId, WorldLook>> = {
  crates: {
    wall: { shape: 'box', body: '#a8a196' },
    block: { shape: 'box', body: '#8a4f20' },
    border: { shape: 'box', body: '#5f5c5d' },
    ...NIGHT,
  },
  gramado: {
    wall: { shape: 'planter', body: '#9b9ea3' },
    block: { shape: 'box', body: '#b9a184', crop: 0.13 },
    border: { shape: 'box', body: '#2f5a2c' },
    ground: '#24421f',
    air: '#16261a',
    sky: 1.5,
    sun: 2.9,
  },
  subestacao: {
    wall: { shape: 'box', body: '#3b4353', crop: 0.03 },
    block: { shape: 'box', body: '#b98a1e', crop: 0.07 },
    border: { shape: 'box', body: '#454c5c' },
    ...NIGHT,
    sky: 1.5,
  },
  autodromo: {
    wall: { shape: 'tires', body: '#1c1d21' },
    block: { shape: 'barrel', body: '#c4322c' },
    border: { shape: 'box', body: '#4a4d55' },
    ...NIGHT,
    sky: 1.5,
  },
  nucleo: {
    wall: { shape: 'box', body: '#1b2a3f', crop: 0.03, glow: 0.5 },
    block: { shape: 'box', body: '#8e93a8', crop: 0.07, glow: 0.4 },
    border: { shape: 'box', body: '#223349', glow: 0.5 },
    ground: '#0d1626',
    air: '#08101e',
    sky: 1.6,
    sun: 2,
  },
  programador: {
    wall: { shape: 'box', body: '#8a5a2c', crop: 0.03, glow: 0.35 },
    block: { shape: 'box', body: '#b98a55', crop: 0.03 },
    border: { shape: 'box', body: '#35425a' },
    ground: '#3a4150',
    air: '#1a2030',
    sky: 1.3,
    sun: 2.2,
  },
};

/** The look of a tile key, whatever its variant; `null` for a floor. */
export function solidLook(look: WorldLook, key: string): SolidLook | null {
  if (key.startsWith(TEXTURE.floor)) return null;
  if (key.startsWith(TEXTURE.block)) return look.block;
  if (
    key.startsWith(TEXTURE.wallTop) ||
    key.startsWith(TEXTURE.wallBorder) ||
    key.startsWith(TEXTURE.feature)
  )
    return look.border;
  return look.wall;
}
