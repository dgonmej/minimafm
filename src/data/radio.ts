/*
 * Tipos y constantes de la programacion. Los datos (emisora, programas...) vienen de la API:
 * ver src/lib/api.ts. La parrilla semanal se calcula a partir de las franjas de cada programa.
 */

import type { Slot, Public } from '../contract/types';

/** Dias de la semana, empezando en lunes (indice 0). */

export const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;

export type { Slot };

/** Un programa tal como lo devuelve la API (ver src/contract) */
export type Program = Omit<Public<'programs'>, 'category'> & { category: string };

/** Programa que suena cuando no hay ninguno en antena. */
export const fallbackProgram = {
  id: 'musica-continua',
  name: 'Música continua',
  host: 'Mínima FM',
  description: 'La mejor música para acompañarte hasta el próximo programa.',
};
