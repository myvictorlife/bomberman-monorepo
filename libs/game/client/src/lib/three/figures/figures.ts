import type { CharacterId } from '@libs/game-core';
import { buildCeo } from './ceo';
import { buildDev } from './dev';
import { buildFaisca } from './faisca';
import { buildGestora } from './gestora';
import { buildInfra } from './infra';
import type { Figure3d, Workshop } from './kit';
import { buildLia } from './lia';
import { buildMotoca } from './motoca';
import { buildNovato } from './novato';
import { buildStaff } from './staff';
import { buildTester } from './tester';
import { buildTiao } from './tiao';

/** Everyone's body in 3D. */
export const FIGURES: Record<CharacterId, (shop: Workshop) => Figure3d> = {
  novato: buildNovato,
  faisca: buildFaisca,
  byte: buildDev,
  gestora: buildGestora,
  ceo: buildCeo,
  tester: buildTester,
  infra: buildInfra,
  staff: buildStaff,
  lia: buildLia,
  motoca: buildMotoca,
  tiao: buildTiao,
};
