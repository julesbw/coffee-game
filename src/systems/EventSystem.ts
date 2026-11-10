import type { GameState, RandomSource } from '../core/types';
import { randomBetween } from '../core/GameState';

export function updateEvents(state: GameState, elapsedSim: number, random: RandomSource): string | null {
  if (state.event.end > 0 && elapsedSim >= state.event.end) {
    state.event = { type: 0, end: 0 };
    return '🌤️ El barrio volvió a su ritmo habitual.';
  }
  if (elapsedSim < state.eventNext) return null;
  const type = random.next() < .54 ? 1 : 2;
  state.event = { type, end: elapsedSim + 28 };
  state.eventNext = elapsedSim + 95 + randomBetween(random, 0, 32);
  return type === 1 ? '🎪 ¡Mercadito local! Más visitantes por 28 segundos.' : '🌧️ Está lloviendo. Menos visitas por 28 segundos.';
}
