import type { GameState, RandomSource } from '../core/types';
import { clamp } from '../core/GameState';

export function changeRating(state: GameState, branchIndex: number, delta: number): void {
  const branch = state.branches[branchIndex];
  if (branch) branch.rating = clamp(branch.rating + delta, 15, 99);
}

export function adjustBuzz(state: GameState, branchIndex: number, dt: number): void {
  const branch = state.branches[branchIndex];
  if (!branch) return;
  if (branch.marketing >= 1 && branch.rating >= 74) {
    const reputationFactor = clamp((branch.rating - 68) / 22, .15, 1.12);
    const speed = (.00062 + Math.min(7, branch.marketing) * .0002) * reputationFactor;
    branch.buzz = clamp(branch.buzz + speed * dt * (branch.buzz > .7 ? .5 : 1), 0, 1);
  } else if (branch.rating < 68) {
    branch.buzz = clamp(branch.buzz - .0015 * dt, 0, 1);
  } else {
    branch.buzz = clamp(branch.buzz - .00023 * dt, 0, 1);
  }
}

export function randomQuality(random: RandomSource, min: number, max: number): number {
  return min + random.next() * (max - min);
}
