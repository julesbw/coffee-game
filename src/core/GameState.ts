import type { BranchState, GameState, RandomSource, TimeSource } from './types';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';

export const systemRandom: RandomSource = { next: () => Math.random() };
export const systemClock: TimeSource = { now: () => Date.now() };

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function randomBetween(random: RandomSource, min: number, max: number): number {
  return min + random.next() * (max - min);
}

export function money(value: number): string {
  return `${value < 0 ? '−' : ''}$${Math.abs(value).toLocaleString('es-MX', { maximumFractionDigits: Math.abs(value) < 100 ? 1 : 0 })}`;
}

export function createBranchState(index: number, random: RandomSource): BranchState {
  return {
    owned: index === 0,
    staff: [],
    queue: [],
    jobs: [],
    served: 0,
    lost: 0,
    rating: 76,
    machine: 0,
    marketing: 0,
    decor: 0,
    price: 100,
    earned: 0,
    spent: 0,
    arrival: randomBetween(random, 1, 4),
    promo: 0,
    promoCooldown: 0,
    buzz: 0,
    requests: 0,
  };
}

export function createFreshState(random: RandomSource = systemRandom, clock: TimeSource = systemClock): GameState {
  return {
    money: 320,
    totalServed: 0,
    totalLost: 0,
    perfect: 0,
    manualCount: 0,
    trainings: 0,
    selected: 0,
    recipes: [0],
    wishCounts: drinks.map(() => 0),
    mastery: drinks.map(() => 0),
    pourAttempts: drinks.map(() => 0),
    pourHistory: drinks.map(() => []),
    combo: 0,
    bestCombo: 0,
    soundEnabled: false,
    branches: branches.map((_, index) => createBranchState(index, random)),
    id: 1,
    claimed: [],
    finance: [],
    event: { type: 0, end: 0 },
    eventNext: 40,
    helpCooldown: 0,
    last: clock.now(),
    version: 8,
  };
}

export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}
