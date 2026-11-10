import { describe, expect, it } from 'vitest';
import { createFreshState } from '../../src/core/GameState';
import type { RandomSource, TimeSource } from '../../src/core/types';
import { demandRate, financials, orderCost, prepSeconds, priceOf, rentPerSec, staffCapacity, wagesPerSec } from '../../src/systems/EconomySystem';

const random: RandomSource = { next: () => .5 };
const clock: TimeSource = { now: () => 1_700_000_000_000 };

describe('economy formulas', () => {
  it('keeps preparation, ingredient, and price calculations deterministic', () => {
    const state = createFreshState(random, clock);
    const worker = { id: 1, name: 'Mila', skill: 1, pace: 2, wage: .99, exp: 0 };
    expect(prepSeconds(state, 0, 0, worker)).toBeCloseTo(5.3);
    expect(orderCost(state, 0, 0)).toBe(4);
    expect(orderCost(state, 0, 0, 'extra-shot')).toBe(7.5);
    expect(orderCost(state, 0, 0, 'no-foam')).toBe(3);
    expect(priceOf(state, 0, 0, 1)).toBeCloseTo(18);
    expect(priceOf(state, 0, 0, 1, 'extra-shot')).toBeCloseTo(22.86);
  });

  it('calculates demand, capacity, wages, rent, and financial windows from state', () => {
    const state = createFreshState(random, clock);
    state.branches[0]!.staff.push({ id: 1, name: 'Mila', skill: 1, pace: 2, wage: .99, exp: 0 });
    state.finance.push({ t: 1, v: 100, c: 20, h: 12 });
    expect(demandRate(state, 0, 0)).toBeGreaterThan(0);
    expect(staffCapacity(state, 0)).toBeCloseTo(1 / 5.3);
    expect(wagesPerSec(state, 0)).toBeCloseTo(.99);
    expect(rentPerSec(0)).toBe(.35);
    expect(financials(state)).toEqual({ sales: 100, ingredients: 20, overhead: 12 });
  });
});
