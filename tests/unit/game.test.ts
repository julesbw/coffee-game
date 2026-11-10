import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/Game';
import type { CustomerOrder, RandomSource, TimeSource } from '../../src/core/types';

const random: RandomSource = { next: () => .5 };
const clock: TimeSource = { now: () => 1_700_000_000_000 };
const order = (id: number, patience = 30): CustomerOrder => ({ id, drink: 0, patience, maxPatience: patience, wish: null, custom: 'normal' });

describe('game orchestration', () => {
  it('preserves the first three manual tutorial deliveries', () => {
    const game = new Game(random, clock);
    const state = game.getState();
    state.branches[0]!.queue.push(order(1), order(2), order(3));
    game.beginManual(); game.beginManual(); game.beginManual();
    expect(state.manualCount).toBe(3);
    expect(state.totalServed).toBe(3);
    expect(game.getManual()).toBeNull();
  });

  it('abandons waiting orders and reduces reputation after patience expires', () => {
    const game = new Game(random, clock);
    const state = game.getState();
    state.branches[0]!.queue.push(order(1, 1));
    game.update(2);
    expect(state.totalLost).toBe(1);
    expect(state.branches[0]!.rating).toBeCloseTo(73.8);
  });
});
