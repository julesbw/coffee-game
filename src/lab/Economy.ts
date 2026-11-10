import { createFreshState } from '../core/GameState';
import type { CustomerOrder, RandomSource, TimeSource } from '../core/types';
import { deliver } from '../systems/CustomerSystem';

const fixedRandom: RandomSource = { next: () => .5 };
const fixedClock: TimeSource = { now: () => 0 };

export function simulatedPayout(order: CustomerOrder, quality: number, perfect: boolean): number {
  const state = createFreshState(fixedRandom, fixedClock);
  return deliver(state, 0, 0, { ...order }, quality, true, perfect);
}
