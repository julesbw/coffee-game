import { BaristaMinigame } from '../barista/BaristaMinigame';
import { performanceClock, normalizeBaristaTuning, randomFromSeed } from '../barista/Tuning';
import type { BrewActionResult, BrewResult, BrewSession } from '../barista/types';
import { clamp } from '../core/GameState';
import type { CustomerOrder, DrinkCustomization, TimeSource } from '../core/types';
import { drinks } from '../data/recipes';
import { simulatedPayout } from './Economy';
import { summarizeAttempts } from './Statistics';
import type { ActiveLabAttempt, LabAction, LabActionType, LabAttempt, LabListener, LabMode, LabSettings, LabStats, SimulationOptions, SimulationSkill } from './types';

const MANUAL_HISTORY_LIMIT = 10;

interface SkillProfile {
  reactionMs: number;
  errorFloor: number;
  errorScale: number;
  needleJitterMs: number;
}

const skillProfiles: Record<SimulationSkill, SkillProfile> = {
  novice: { reactionMs: 180, errorFloor: .08, errorScale: .34, needleJitterMs: 180 },
  trained: { reactionMs: 100, errorFloor: .035, errorScale: .19, needleJitterMs: 90 },
  expert: { reactionMs: 45, errorFloor: .012, errorScale: .08, needleJitterMs: 35 },
};

export class BaristaLabEngine {
  private active: ActiveLabAttempt | null = null;
  private manualHistory: LabAttempt[] = [];
  private simulationHistory: LabAttempt[] = [];
  private lastSimulation: LabAttempt[] = [];
  private lastAttempt: LabAttempt | null = null;
  private nextId = 1;
  private readonly listeners = new Set<LabListener>();

  public constructor(private readonly clock: TimeSource = performanceClock) {}

  public subscribe(listener: LabListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public getActiveSession(): BrewSession | null {
    return this.active?.minigame.getSession() ?? null;
  }

  public getActiveSettings(): LabSettings | null {
    return this.active ? cloneSettings(this.active.settings) : null;
  }

  public getActiveSeed(): number | null {
    return this.active?.seed ?? null;
  }

  public needlePosition(now = this.clock.now()): number {
    return this.active?.minigame.needlePosition(now) ?? 0;
  }

  public getLastAttempt(): LabAttempt | null {
    return this.lastAttempt ? cloneAttempt(this.lastAttempt) : null;
  }

  public getManualAttempts(drink?: number): LabAttempt[] {
    return this.manualHistory.filter(attempt => drink === undefined || attempt.drink === drink).map(cloneAttempt);
  }

  public getSimulationAttempts(): LabAttempt[] {
    return this.simulationHistory.map(cloneAttempt);
  }

  public getLatestSimulationBatch(): LabAttempt[] {
    return this.lastSimulation.map(cloneAttempt);
  }

  public getManualStats(drink?: number): LabStats {
    return summarizeAttempts(this.getManualAttempts(drink));
  }

  public getSimulationStats(): LabStats {
    return summarizeAttempts(this.lastSimulation);
  }

  public start(settings: LabSettings, seed = this.nextSeed(), now = this.clock.now()): BrewSession {
    this.cancel();
    const active = this.createActive('manual', settings, seed, now);
    this.active = active;
    this.notify();
    return active.minigame.getSession() as BrewSession;
  }

  public restart(settings: LabSettings, seed = this.nextSeed(), now = this.clock.now()): BrewSession {
    return this.start(settings, seed, now);
  }

  public tick(now = this.clock.now()): void {
    const active = this.active;
    if (!active) return;
    const completed = this.advance(active, now);
    if (this.active === active) this.record(active, 'frame', now);
    if (completed) this.notify();
  }

  public selectBottle(name: string, now = this.clock.now()): BrewActionResult | null {
    const active = this.prepareAction(now);
    if (!active) return null;
    this.record(active, 'select-bottle', now, name);
    const result = active.minigame.selectBottle(name);
    this.notify();
    return result;
  }

  public beginPour(now = this.clock.now()): BrewActionResult | null {
    const active = this.prepareAction(now);
    if (!active) return null;
    this.record(active, 'begin-pour', now);
    const result = active.minigame.beginPour(now);
    this.notify();
    return result;
  }

  public endPour(now = this.clock.now()): BrewActionResult | null {
    const active = this.prepareAction(now);
    if (!active) return null;
    this.record(active, 'end-pour', now);
    const result = active.minigame.endPour(now);
    this.notify();
    return result;
  }

  public quickPrep(now = this.clock.now()): BrewActionResult | null {
    const active = this.prepareAction(now);
    if (!active) return null;
    this.record(active, 'quick-prep', now);
    const result = active.minigame.quickPrep();
    this.notify();
    return result;
  }

  public stopNeedle(now = this.clock.now()): LabAttempt | null {
    const active = this.prepareAction(now);
    if (!active || active.minigame.getSession()?.phase !== 'finish') return null;
    this.record(active, 'stop-needle', now);
    active.minigame.stopNeedle(now);
    const result = active.minigame.finish(0);
    if (!result) {
      this.notify();
      return null;
    }
    return this.finalize(active, now, result, 'completed');
  }

  public cancel(): void {
    if (!this.active) return;
    this.active.minigame.cancel();
    this.active = null;
    this.notify();
  }

  public replay(attempt: LabAttempt): LabAttempt {
    this.cancel();
    const active = this.createActive('replay', attempt.settings, attempt.seed, 0, attempt.simulation, attempt.id);
    active.actions = attempt.actions.map(action => ({ ...action }));
    for (const action of attempt.actions) {
      const timedOut = this.advance(active, Math.max(active.lastAt, action.at));
      if (timedOut) return timedOut;
      const completed = this.applyReplayAction(active, action);
      if (completed) return completed;
    }
    if (attempt.status === 'timeout') {
      const session = active.minigame.getSession();
      if (session) {
        const timedOut = this.advance(active, active.lastAt + session.timer * 1000 + 1);
        if (timedOut) return timedOut;
      }
    }
    return this.finalize(active, active.lastAt, null, 'cancelled');
  }

  public simulate(settings: LabSettings, options: SimulationOptions): LabAttempt[] {
    this.cancel();
    const normalizedOptions = normalizeSimulationOptions(options);
    const results: LabAttempt[] = [];
    for (let index = 0; index < normalizedOptions.attempts; index += 1) {
      const seed = deriveSeed(normalizedOptions.seed, index);
      const active = this.createActive('simulation', settings,  seed, 0, normalizedOptions);
      const result = this.runSimulation(active, normalizedOptions);
      results.push(result);
    }
    this.lastSimulation = results.map(cloneAttempt);
    this.simulationHistory = results.map(cloneAttempt);
    this.lastAttempt = results.at(-1) ? cloneAttempt(results.at(-1) as LabAttempt) : this.lastAttempt;
    this.notify();
    return results.map(cloneAttempt);
  }

  private createActive(mode: LabMode, rawSettings: LabSettings, rawSeed: number, now: number, simulation?: SimulationOptions, id = this.nextId++): ActiveLabAttempt {
    const settings = normalizeSettings(rawSettings);
    const seed = normalizeSeed(rawSeed);
    const patience = Math.max(60, settings.tuning.timeLimit ?? 60);
    const order: CustomerOrder = {
      id,
      drink: settings.drink,
      patience,
      maxPatience: patience,
      wish: null,
      custom: settings.customization,
    };
    const minigame = new BaristaMinigame(randomFromSeed(seed), this.clock);
    minigame.begin(order, 0, [1, 1, 1, 1, 1, 1], now, settings.tuning);
    return { id, mode, seed, settings, simulation, order, minigame, startedAt: now, lastAt: now, actions: [] };
  }

  private prepareAction(now: number): ActiveLabAttempt | null {
    const active = this.active;
    if (!active) return null;
    const completed = this.advance(active, now);
    return completed ? null : this.active === active ? active : null;
  }

  private advance(active: ActiveLabAttempt, rawNow: number): LabAttempt | null {
    const now = Math.max(active.lastAt, rawNow);
    const session = active.minigame.getSession();
    if (!session) return null;
    const elapsed = Math.max(0, now - active.lastAt);
    active.lastAt = now;
    session.timer = Math.max(0, session.timer - elapsed / 1000);
    if (session.timer <= 0) return this.finalize(active, now, null, 'timeout');
    active.minigame.updateFrame(now);
    return null;
  }

  private applyReplayAction(active: ActiveLabAttempt, action: LabAction): LabAttempt | null {
    switch (action.type) {
      case 'frame':
        return null;
      case 'select-bottle':
        active.minigame.selectBottle(action.value ?? '');
        return null;
      case 'begin-pour':
        active.minigame.beginPour(action.at);
        return null;
      case 'end-pour':
        active.minigame.endPour(action.at);
        return null;
      case 'quick-prep':
        active.minigame.quickPrep();
        return null;
      case 'stop-needle':
        active.minigame.stopNeedle(action.at);
        {
          const result = active.minigame.finish(0);
          return result ? this.finalize(active, action.at, result, 'completed') : null;
        }
    }
  }

  private runSimulation(active: ActiveLabAttempt, options: SimulationOptions): LabAttempt {
    const random = randomFromSeed(active.seed ^ 0xA5A5A5A5);
    const profile = skillProfiles[options.skill];
    const accuracy = clamp(options.accuracy, 0, 100) / 100;
    let now = 0;

    while (active.minigame.getSession()?.phase === 'pour') {
      const session = active.minigame.getSession();
      if (!session) break;
      const step = session.plan[session.pourIndex];
      if (!step) break;
      now += profile.reactionMs;
      active.minigame.selectBottle(step.name);
      this.record(active, 'select-bottle', now, step.name);
      now += profile.reactionMs;
      active.minigame.beginPour(now);
      this.record(active, 'begin-pour', now);
      const errorRatio = profile.errorFloor + (1 - accuracy) * profile.errorScale;
      const error = (random.next() * 2 - 1) * errorRatio;
      const target = clamp(step.amount * (1 + error), step.amount * .6, Math.max(step.amount * .6, 100 - session.totalFill));
      let guard = 0;
      while (active.minigame.getSession()?.phase === 'pour' && (active.minigame.getSession()?.currentPour ?? 0) < target && guard < 200) {
        now += 90;
        const timedOut = this.advance(active, now);
        if (timedOut) return timedOut;
        guard += 1;
      }
      if (active.minigame.getSession()?.phase !== 'pour') break;
      active.minigame.endPour(now);
      this.record(active, 'end-pour', now);
      if (active.minigame.getSession()?.pourIndex === session.pourIndex) {
        active.minigame.beginPour(now);
        this.record(active, 'begin-pour', now);
      }
      const stalled = active.minigame.getSession()?.pourIndex === session.pourIndex;
      if (stalled && (active.minigame.getSession()?.currentPour ?? 0) < step.amount * .6) {
        now += 90;
        const timedOut = this.advance(active, now);
        if (timedOut) return timedOut;
        if (active.minigame.getSession()?.phase === 'pour') {
          active.minigame.endPour(now);
          this.record(active, 'end-pour', now);
        }
      }
    }

    let session = active.minigame.getSession();
    if (!session || session.phase !== 'finish') return this.finalize(active, now, null, 'cancelled');
    while (session?.phase === 'finish') {
      now += profile.reactionMs;
      const stopAt = this.findNeedleStop(active, now, accuracy, profile, random);
      const timedOut = this.advance(active, stopAt);
      if (timedOut) return timedOut;
      active.minigame.stopNeedle(stopAt);
      this.record(active, 'stop-needle', stopAt);
      const result = active.minigame.finish(0);
      if (result) return this.finalize(active, stopAt, result, 'completed');
      session = active.minigame.getSession();
    }
    return this.finalize(active, now, null, 'cancelled');
  }

  private findNeedleStop(active: ActiveLabAttempt, now: number, accuracy: number, profile: SkillProfile, random: ReturnType<typeof randomFromSeed>): number {
    const session = active.minigame.getSession();
    if (!session) return now;
    let bestAt = now;
    let bestDiff = Number.POSITIVE_INFINITY;
    for (let offset = 0; offset <= 3500; offset += 5) {
      const candidate = now + offset;
      const diff = Math.abs(active.minigame.needlePosition(candidate) - session.gaugeCenter);
      if (diff < bestDiff) { bestDiff = diff; bestAt = candidate; }
    }
    const jitter = (1 - accuracy) * profile.needleJitterMs * (random.next() * 2 - 1);
    return Math.max(now, bestAt + jitter);
  }

  private record(active: ActiveLabAttempt, type: LabActionType, timestamp: number, value?: string): void {
    active.actions.push({ type, at: Math.max(0, timestamp - active.startedAt), timestamp, ...(value === undefined ? {} : { value }) });
  }

  private finalize(active: ActiveLabAttempt, now: number, result: BrewResult | null, status: 'completed' | 'timeout' | 'cancelled'): LabAttempt {
    const session = active.minigame.getSession();
    const quality = result?.quality ?? clamp(session?.quality ?? .45, .45, 1.6);
    const accuracy = result?.accuracy ?? (session && session.accuracySamples ? session.accuracyTotal / session.accuracySamples : 0);
    const payout = result && status === 'completed' ? simulatedPayout(active.order, quality, result.perfect) : 0;
    const endedAt = Math.max(active.startedAt, now);
    const durationMs = endedAt - active.startedAt;
    const attempt: LabAttempt = {
      id: active.id,
      mode: active.mode,
      status,
      drink: active.settings.drink,
      customization: active.settings.customization,
      seed: active.seed,
      settings: cloneSettings(active.settings),
      ...(active.simulation ? { simulation: { ...active.simulation } } : {}),
      startedAt: active.startedAt,
      endedAt,
      recordedAt: new Date().toISOString(),
      durationMs,
      grade: result?.grade ?? 0,
      quality,
      accuracy,
      perfect: result?.perfect ?? false,
      needleAccuracies: result?.needleAccuracies ?? session?.needleAccuracies.slice() ?? [],
      payout,
      payoutPerSecond: durationMs > 0 ? payout / (durationMs / 1000) : 0,
      actions: active.actions.map(action => ({ ...action })),
    };
    active.minigame.cancel();
    if (active.mode === 'manual' && status !== 'cancelled') this.addManualAttempt(attempt);
    this.lastAttempt = cloneAttempt(attempt);
    if (this.active === active) {
      this.active = null;
      this.notify();
    }
    return attempt;
  }

  private addManualAttempt(attempt: LabAttempt): void {
    this.manualHistory.push(cloneAttempt(attempt));
    const recipeAttempts = this.manualHistory.filter(item => item.drink === attempt.drink);
    if (recipeAttempts.length > MANUAL_HISTORY_LIMIT) {
      const oldest = recipeAttempts[0];
      if (oldest) this.manualHistory = this.manualHistory.filter(item => item.id !== oldest.id);
    }
  }

  private nextSeed(): number {
    return normalizeSeed(Math.floor(this.clock.now()) + this.nextId * 2654435761);
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

function normalizeSettings(settings: LabSettings): LabSettings {
  const drink = clamp(Math.round(settings.drink), 0, drinks.length - 1);
  const customization: DrinkCustomization = ['normal', 'extra-shot', 'no-foam'].includes(settings.customization) ? settings.customization : 'normal';
  return { drink, customization, tuning: normalizeBaristaTuning(settings.tuning) };
}

function normalizeSimulationOptions(options: SimulationOptions): SimulationOptions {
  const skill: SimulationSkill = options.skill in skillProfiles ? options.skill : 'trained';
  return { attempts: clamp(Math.round(options.attempts), 1, 1000), seed: normalizeSeed(options.seed), accuracy: clamp(options.accuracy, 0, 100), skill };
}

function normalizeSeed(seed: number): number {
  const normalized = Math.floor(seed) >>> 0;
  return normalized || 1;
}

function deriveSeed(seed: number, index: number): number {
  return normalizeSeed(seed + Math.imul(index + 1, 0x9E3779B9));
}

function cloneSettings(settings: LabSettings): LabSettings {
  return { ...settings, tuning: { ...settings.tuning } };
}

function cloneAttempt(attempt: LabAttempt): LabAttempt {
  return JSON.parse(JSON.stringify(attempt)) as LabAttempt;
}
