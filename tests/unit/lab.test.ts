import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/Game';
import type { RandomSource, TimeSource } from '../../src/core/types';
import { BaristaLabEngine } from '../../src/lab/LabEngine';
import { exportCsv, exportJson, makeExportPayload } from '../../src/lab/Export';
import { summarizeAttempts } from '../../src/lab/Statistics';
import type { LabSettings } from '../../src/lab/types';

const random: RandomSource = { next: () => .5 };
const clock: TimeSource = { now: () => 1_000 };
const settings = (drink = 0): LabSettings => ({
  drink,
  customization: 'normal',
  tuning: { bandMultiplier: 1, driftMultiplier: 1, layerCount: null, timeLimit: null, penaltyMultiplier: 1 },
});

function bestNeedleStop(lab: BaristaLabEngine, center: number, start = 0): number {
  let bestAt = start;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let offset = 0; offset <= 3_500; offset += 5) {
    const at = start + offset;
    const diff = Math.abs(lab.needlePosition(at) - center);
    if (diff < bestDiff) { bestAt = at; bestDiff = diff; }
  }
  return bestAt;
}

describe('barista lab engine', () => {
  it('supports tuning overrides without changing the production defaults', () => {
    const lab = new BaristaLabEngine(clock);
    lab.start({ ...settings(5), tuning: { bandMultiplier: 2, driftMultiplier: .5, layerCount: 2, timeLimit: 12, penaltyMultiplier: 2 } }, 42, 0);
    const session = lab.getActiveSession();
    expect(session?.plan).toHaveLength(2);
    expect(session?.plan.reduce((total, step) => total + step.amount, 0)).toBe(100);
    expect(session?.timer).toBe(12);
    expect(session?.tuning).toEqual({ bandMultiplier: 2, driftMultiplier: .5, layerCount: 2, timeLimit: 12, penaltyMultiplier: 2 });
  });

  it('replays a failed or successful attempt deterministically from seed and timeline', () => {
    const lab = new BaristaLabEngine(clock);
    lab.start(settings(), 1234, 0);
    const session = lab.getActiveSession();
    expect(session).not.toBeNull();
    const stopAt = bestNeedleStop(lab, session?.gaugeCenter ?? 0);
    const attempt = lab.stopNeedle(stopAt);
    expect(attempt).not.toBeNull();
    const replay = lab.replay(attempt!);
    expect(replay.seed).toBe(attempt?.seed);
    expect(replay.status).toBe(attempt?.status);
    expect(replay.grade).toBe(attempt?.grade);
    expect(replay.quality).toBe(attempt?.quality);
    expect(replay.accuracy).toBe(attempt?.accuracy);
    expect(replay.durationMs).toBe(attempt?.durationMs);
  });

  it('runs and replays both Latte needle phases as separate actions', () => {
    const lab = new BaristaLabEngine(clock);
    lab.start(settings(1), 5678, 0);
    const first = lab.getActiveSession();
    expect(first?.needlePhases).toHaveLength(2);
    const firstStop = bestNeedleStop(lab, first?.gaugeCenter ?? 0);
    expect(lab.stopNeedle(firstStop)).toBeNull();
    const second = lab.getActiveSession();
    expect(second?.needleIndex).toBe(1);
    const secondStop = bestNeedleStop(lab, second?.gaugeCenter ?? 0, firstStop);
    const attempt = lab.stopNeedle(secondStop);

    expect(attempt?.status).toBe('completed');
    expect(attempt?.needleAccuracies).toHaveLength(2);
    expect(attempt?.actions.filter(action => action.type === 'stop-needle')).toHaveLength(2);
    const replay = lab.replay(attempt!);
    expect(replay.needleAccuracies).toEqual(attempt?.needleAccuracies);
    expect(replay.actions).toEqual(attempt?.actions);
  });

  it('keeps automated simulation data separate and does not touch a real Game state', () => {
    const game = new Game(random, clock);
    const before = JSON.stringify(game.getState());
    const lab = new BaristaLabEngine(clock);
    const results = lab.simulate(settings(5), { attempts: 6, seed: 8080, accuracy: 72, skill: 'trained' });
    expect(results).toHaveLength(6);
    expect(results.every(attempt => attempt.mode === 'simulation')).toBe(true);
    expect(lab.getManualAttempts()).toHaveLength(0);
    expect(lab.getSimulationStats().total).toBe(6);
    expect(JSON.stringify(game.getState())).toBe(before);

    const repeat = lab.simulate(settings(5), { attempts: 6, seed: 8080, accuracy: 72, skill: 'trained' });
    expect(repeat.map(signature)).toEqual(results.map(signature));
  });

  it('keeps only the last ten manual attempts per recipe and exports metrics', () => {
    const lab = new BaristaLabEngine(clock);
    for (let index = 0; index < 12; index += 1) {
      lab.start(settings(), 100 + index, 0);
      const session = lab.getActiveSession();
      const stopAt = bestNeedleStop(lab, session?.gaugeCenter ?? 0);
      lab.stopNeedle(stopAt);
    }
    const manual = lab.getManualAttempts(0);
    expect(manual).toHaveLength(10);
    const stats = summarizeAttempts(manual);
    const payload = makeExportPayload(manual, [], '2026-01-01T00:00:00.000Z');
    expect(stats.total).toBe(10);
    expect(exportJson(payload)).toContain('cafe-imperio-barista-lab');
    expect(exportCsv(manual)).toContain('id,mode,status,drink');
  });
});

function signature(attempt: ReturnType<BaristaLabEngine['getManualAttempts']>[number]): unknown {
  return {
    seed: attempt.seed,
    status: attempt.status,
    grade: attempt.grade,
    quality: attempt.quality,
    accuracy: attempt.accuracy,
    needleAccuracies: attempt.needleAccuracies,
    durationMs: attempt.durationMs,
    actions: attempt.actions,
  };
}
