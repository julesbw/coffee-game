import type { CustomerOrder, DrinkCustomization } from '../core/types';
import type { BaristaMinigame } from '../barista/BaristaMinigame';
import type { BaristaTuning } from '../barista/types';

export type LabMode = 'manual' | 'simulation' | 'replay';
export type LabAttemptStatus = 'completed' | 'timeout' | 'cancelled';
export type LabActionType = 'frame' | 'select-bottle' | 'begin-pour' | 'end-pour' | 'quick-prep' | 'stop-needle';
export type SimulationSkill = 'novice' | 'trained' | 'expert';

export interface LabAction {
  type: LabActionType;
  at: number;
  timestamp: number;
  value?: string;
}

export interface LabSettings {
  drink: number;
  customization: DrinkCustomization;
  tuning: BaristaTuning;
}

export interface SimulationOptions {
  attempts: number;
  seed: number;
  accuracy: number;
  skill: SimulationSkill;
}

export interface LabAttempt {
  id: number;
  mode: LabMode;
  status: LabAttemptStatus;
  drink: number;
  customization: DrinkCustomization;
  seed: number;
  settings: LabSettings;
  simulation?: SimulationOptions;
  startedAt: number;
  endedAt: number;
  recordedAt: string;
  durationMs: number;
  grade: number;
  quality: number;
  accuracy: number;
  perfect: boolean;
  needleAccuracies: number[];
  payout: number;
  payoutPerSecond: number;
  actions: LabAction[];
}

export interface LabStats {
  total: number;
  completed: number;
  timedOut: number;
  averageQuality: number;
  averageAccuracy: number;
  averageDurationMs: number;
  totalPayout: number;
  payoutPerSecond: number;
  gradeDistribution: Record<number, number>;
}

export interface ActiveLabAttempt {
  id: number;
  mode: LabMode;
  seed: number;
  settings: LabSettings;
  simulation?: SimulationOptions;
  order: CustomerOrder;
  minigame: BaristaMinigame;
  startedAt: number;
  lastAt: number;
  actions: LabAction[];
}

export type LabListener = () => void;
