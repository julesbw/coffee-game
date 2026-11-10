import type { GameState } from '../core/types';
import { MASTER_THRESHOLD } from '../data/balance';

export function historyLabel(state: GameState, drink: number): string {
  const history = state.pourHistory[drink] ?? [];
  if (!history.length) return '🧪 Sin intentos registrados';
  const good = history.filter(value => value >= 2).length;
  return `Últimos ${history.length}: ${good} buenos o mejores`;
}

export function masteryLabel(state: GameState, drink: number, hasPour: boolean): string {
  return (state.mastery[drink] ?? 0) >= MASTER_THRESHOLD
    ? hasPour ? '🏅 Receta dominada · atajo disponible' : '🏅 Precisión dominada · propina extra'
    : `📖 Maestría ${state.mastery[drink] ?? 0}/${MASTER_THRESHOLD}`;
}
