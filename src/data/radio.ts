/*
 * Types and constants of the programming. The data (station, programmes...) come from the API:
 * see src/lib/api.ts. The weekly schedule is worked out from each programme's time slots.
 */

import type { Slot, Public } from '../contract/types';

/** Days of the week, starting on Monday (index 0). */

export const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;

export type { Slot };

/** A programme as the API returns it (see src/contract) */
export type Program = Omit<Public<'programs'>, 'category'> & { category: string };

/** Programme that plays when none is on air. */
export const fallbackProgram = {
  id: 'musica-continua',
  name: 'Música continua',
  host: 'Mínima FM',
  description: 'La mejor música para acompañarte hasta el próximo programa.',
};
