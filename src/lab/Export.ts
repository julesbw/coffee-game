import type { LabAttempt, LabStats } from './types';
import { summarizeAttempts } from './Statistics';

export interface LabExportPayload {
  format: 'cafe-imperio-barista-lab';
  version: 1;
  exportedAt: string;
  manual: LabAttempt[];
  simulations: LabAttempt[];
  manualStats: LabStats;
  simulationStats: LabStats;
}

export function makeExportPayload(manual: readonly LabAttempt[], simulations: readonly LabAttempt[], exportedAt = new Date().toISOString()): LabExportPayload {
  return {
    format: 'cafe-imperio-barista-lab',
    version: 1,
    exportedAt,
    manual: manual.map(cloneAttempt),
    simulations: simulations.map(cloneAttempt),
    manualStats: summarizeAttempts(manual),
    simulationStats: summarizeAttempts(simulations),
  };
}

export function exportJson(payload: LabExportPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function exportCsv(attempts: readonly LabAttempt[]): string {
  const header = ['id', 'mode', 'status', 'drink', 'customization', 'seed', 'grade', 'quality', 'accuracy', 'needleAccuracies', 'durationMs', 'payout', 'payoutPerSecond', 'startedAt', 'endedAt', 'actions'].join(',');
  const rows = attempts.map(attempt => [
    attempt.id,
    attempt.mode,
    attempt.status,
    attempt.drink,
    attempt.customization,
    attempt.seed,
    attempt.grade,
    attempt.quality.toFixed(4),
    attempt.accuracy.toFixed(4),
    JSON.stringify(attempt.needleAccuracies),
    Math.round(attempt.durationMs),
    attempt.payout.toFixed(2),
    attempt.payoutPerSecond.toFixed(2),
    Math.round(attempt.startedAt),
    Math.round(attempt.endedAt),
    JSON.stringify(JSON.stringify(attempt.actions)),
  ].map(csvCell).join(','));
  return `${header}\n${rows.join('\n')}`;
}

function cloneAttempt(attempt: LabAttempt): LabAttempt {
  return JSON.parse(JSON.stringify(attempt)) as LabAttempt;
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
