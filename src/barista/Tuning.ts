import { clamp } from '../core/GameState';
import type { RandomSource, TimeSource } from '../core/types';
import type { BaristaTuning } from './types';

export const DEFAULT_BARISTA_TUNING: BaristaTuning = {
  bandMultiplier: 1,
  driftMultiplier: 1,
  layerCount: null,
  timeLimit: null,
  penaltyMultiplier: 1,
};

export const performanceClock: TimeSource = {
  now: () => globalThis.performance?.now() ?? Date.now(),
};

export function normalizeBaristaTuning(tuning: Partial<BaristaTuning> = {}): BaristaTuning {
  const layerCount = tuning.layerCount === null || tuning.layerCount === undefined
    ? null
    : Math.max(1, Math.round(tuning.layerCount));
  const timeLimit = tuning.timeLimit === null || tuning.timeLimit === undefined
    ? null
    : clamp(tuning.timeLimit, 1, 600);
  return {
    bandMultiplier: clamp(finiteOr(tuning.bandMultiplier, 1), .25, 3),
    driftMultiplier: clamp(finiteOr(tuning.driftMultiplier, 1), 0, 3),
    layerCount,
    timeLimit,
    penaltyMultiplier: clamp(finiteOr(tuning.penaltyMultiplier, 1), 0, 4),
  };
}

export function mergeBaristaTuning(base: BaristaTuning, override: Partial<BaristaTuning> = {}): BaristaTuning {
  return normalizeBaristaTuning({ ...base, ...override });
}

export function randomFromSeed(seed: number): RandomSource {
  let value = (Math.floor(seed) >>> 0) || 1;
  return {
    next: () => {
      value += 0x6D2B79F5;
      let result = value;
      result = Math.imul(result ^ result >>> 15, result | 1);
      result ^= result + Math.imul(result ^ result >>> 7, result | 61);
      return ((result ^ result >>> 14) >>> 0) / 4294967296;
    },
  };
}

function finiteOr(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) ? value as number : fallback;
}
