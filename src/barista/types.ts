import type { CustomerOrder } from '../core/types';

export type BaristaPhase = 'pour' | 'finish';

export interface BaristaTuning {
  bandMultiplier: number;
  driftMultiplier: number;
  layerCount: number | null;
  timeLimit: number | null;
  penaltyMultiplier: number;
}

export interface PourStep {
  name: string;
  amount: number;
  color: string;
}

export interface NeedlePhase {
  id: string;
  label: string;
  instruction: string;
}

export interface BrewSession {
  order: CustomerOrder;
  branch: number;
  phase: BaristaPhase;
  plan: PourStep[];
  pourIndex: number;
  needlePhases: NeedlePhase[];
  needleIndex: number;
  needleAccuracies: number[];
  needleQualityTotal: number;
  currentPour: number;
  totalFill: number;
  layers: PourStep[];
  bottle: string | null;
  pouring: boolean;
  stability: number;
  wobble: number;
  wobbleTime: number;
  pourDuration: number;
  seed: number;
  quality: number;
  perfectPhases: number;
  wrong: number;
  introPour: boolean;
  timer: number;
  message: string;
  lastPourFrame: number;
  quickUsed: boolean;
  hintReveal: boolean;
  phaseAt: number;
  gaugeCenter: number;
  gaugeSpan: number;
  gaugeSpeed: number;
  tuning: BaristaTuning;
  accuracyTotal: number;
  accuracySamples: number;
}

export interface BrewActionResult {
  message: string;
  sound?: 'good' | 'bad' | 'perfect';
}

export interface BrewResult {
  order: CustomerOrder;
  branch: number;
  quality: number;
  perfect: boolean;
  grade: number;
  masteryGain: boolean;
  combo: number;
  bestCombo: number;
  accuracy: number;
  needleAccuracies: number[];
}
