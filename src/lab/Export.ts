import type { LabAttempt, LabStats } from './types';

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
    manualStats: summarize(manual),
    simulationStats: summarize(simulations),
  };
}

export function exportJson(payload: LabExportPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function exportCsv(attempts: readonly LabAttempt[]): string {
  const header = ['id', 'mode', 'status', 'drink', 'customization', 'seed', 'grade', 'quality', 'accuracy', 'durationMs', 'payout', 'payoutPerSecond', 'startedAt', 'endedAt', 'actions'].join(',');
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
    Math.round(attempt.durationMs),
    attempt.payout.toFixed(2),
    attempt.payoutPerSecond.toFixed(2),
    Math.round(attempt.startedAt),
    Math.round(attempt.endedAt),
    JSON.stringify(JSON.stringify(attempt.actions)),
  ].map(csvCell).join(','));
  return `${header}\n${rows.join('\n')}`;
}

function summarize(attempts: readonly LabAttempt[]): LabStats {
  const gradeDistribution: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  let quality = 0; let accuracy = 0; let duration = 0; let payout = 0; let completed = 0; let timedOut = 0;
  for (const attempt of attempts) {
    quality += attempt.quality; accuracy += attempt.accuracy; duration += attempt.durationMs; payout += attempt.payout;
    completed += attempt.status === 'completed' ? 1 : 0;
    timedOut += attempt.status === 'timeout' ? 1 : 0;
    gradeDistribution[attempt.grade] = (gradeDistribution[attempt.grade] ?? 0) + 1;
  }
  return {
    total: attempts.length,
    completed,
    timedOut,
    averageQuality: attempts.length ? quality / attempts.length : 0,
    averageAccuracy: attempts.length ? accuracy / attempts.length : 0,
    averageDurationMs: attempts.length ? duration / attempts.length : 0,
    totalPayout: payout,
    payoutPerSecond: duration ? payout / (duration / 1000) : 0,
    gradeDistribution,
  };
}

function cloneAttempt(attempt: LabAttempt): LabAttempt {
  return JSON.parse(JSON.stringify(attempt)) as LabAttempt;
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
