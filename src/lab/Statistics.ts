import type { LabAttempt, LabStats } from './types';

export function summarizeAttempts(attempts: readonly LabAttempt[]): LabStats {
  const gradeDistribution: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  if (!attempts.length) {
    return {
      total: 0,
      completed: 0,
      timedOut: 0,
      averageQuality: 0,
      averageAccuracy: 0,
      averageDurationMs: 0,
      totalPayout: 0,
      payoutPerSecond: 0,
      gradeDistribution,
    };
  }

  let quality = 0;
  let accuracy = 0;
  let duration = 0;
  let payout = 0;
  let completed = 0;
  let timedOut = 0;
  for (const attempt of attempts) {
    quality += attempt.quality;
    accuracy += attempt.accuracy;
    duration += attempt.durationMs;
    payout += attempt.payout;
    if (attempt.status === 'completed') completed += 1;
    if (attempt.status === 'timeout') timedOut += 1;
    gradeDistribution[attempt.grade] = (gradeDistribution[attempt.grade] ?? 0) + 1;
  }
  return {
    total: attempts.length,
    completed,
    timedOut,
    averageQuality: quality / attempts.length,
    averageAccuracy: accuracy / attempts.length,
    averageDurationMs: duration / attempts.length,
    totalPayout: payout,
    payoutPerSecond: duration > 0 ? payout / (duration / 1000) : 0,
    gradeDistribution,
  };
}

export function formatGradeDistribution(stats: LabStats): string {
  return [0, 1, 2, 3, 4].map(grade => `G${grade}: ${stats.gradeDistribution[grade] ?? 0}`).join(' · ');
}
