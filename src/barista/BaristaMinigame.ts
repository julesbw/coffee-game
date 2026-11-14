import type { CustomerOrder, RandomSource, TimeSource } from '../core/types';
import { clamp, randomBetween, systemRandom } from '../core/GameState';
import { brewConfig, MASTER_THRESHOLD } from '../data/balance';
import { drinks } from '../data/recipes';
import { currentNeedlePhase, hasPour, limitPourLayers, makeNeedlePlan, makePourPlan, currentPour } from './RecipeSystem';
import { brewGrade } from './GradingSystem';
import { beginPour, configFor, endPour, quickPrep, updatePourFrame } from './PourEngine';
import { needlePosition, prepareNeedle, stopNeedle } from './NeedleEngine';
import { DEFAULT_BARISTA_TUNING, mergeBaristaTuning, performanceClock } from './Tuning';
import type { BaristaTuning, BrewActionResult, BrewResult, BrewSession } from './types';

export class BaristaMinigame {
  private session: BrewSession | null = null;

  public constructor(
    private readonly random: RandomSource = systemRandom,
    private readonly clock: TimeSource = performanceClock,
    private readonly defaultTuning: BaristaTuning = DEFAULT_BARISTA_TUNING,
  ) {}

  public getSession(): BrewSession | null {
    return this.session;
  }

  public begin(order: CustomerOrder, branch: number, pourAttempts: number[], now: number, tuning: Partial<BaristaTuning> = {}): BrewSession {
    const resolvedTuning = mergeBaristaTuning(this.defaultTuning, tuning);
    const plan = hasPour(order.drink) ? limitPourLayers(makePourPlan(order.drink, order.custom), resolvedTuning.layerCount) : [];
    const needleOnly = !hasPour(order.drink);
    const needlePhases = makeNeedlePlan(order.drink);
    const firstCapp = order.drink === 2 && (pourAttempts[2] ?? 0) === 0;
    const presetLayers = needleOnly ? makePourPlan(order.drink, order.custom).map(step => ({ ...step })) : [];
    this.session = {
      order,
      branch,
      phase: needleOnly ? 'finish' : 'pour',
      plan,
      pourIndex: 0,
      needlePhases,
      needleIndex: 0,
      needleAccuracies: [],
      needleQualityTotal: 0,
      currentPour: 0,
      totalFill: needleOnly ? 100 : 0,
      layers: presetLayers,
      bottle: null,
      pouring: false,
      stability: 100,
      wobble: 0,
      wobbleTime: 0,
      pourDuration: 0,
      seed: randomBetween(this.random, 0, 20),
      quality: 1,
      perfectPhases: 0,
      wrong: 0,
      introPour: firstCapp,
      timer: Math.min(order.patience, resolvedTuning.timeLimit ?? Math.max(30, plan.length * 9 + 14)),
      message: needleOnly ? this.needleMessage(needlePhases[0], 0, needlePhases.length) : firstCapp ? '🌱 Primer vertido: banda ampliada para aprender. Selecciona Espresso.' : 'Selecciona la primera botella.',
      lastPourFrame: now,
      quickUsed: false,
      hintReveal: false,
      phaseAt: now,
      gaugeCenter: 0,
      gaugeSpan: 0,
      gaugeSpeed: 1,
      tuning: resolvedTuning,
      accuracyTotal: 0,
      accuracySamples: 0,
    };
    if (needleOnly) prepareNeedle(this.session, this.random, now);
    return this.session;
  }

  public updateFrame(now: number): BrewActionResult | null {
    if (!this.session) return null;
    const before = this.session.phase;
    updatePourFrame(this.session, now);
    if (before !== this.session.phase && this.session.phase === 'finish' && !this.session.gaugeSpan) {
      prepareNeedle(this.session, this.random, now);
      this.session.message = this.needleMessage(currentNeedlePhase(this.session));
    }
    if (before !== this.session.phase) return { message: this.session.message };
    return null;
  }

  public selectBottle(name: string): BrewActionResult {
    const session = this.requireSession();
    if (session.phase !== 'pour' || session.pouring) return { message: session.message };
    const pour = currentPour(session);
    if (!pour) return { message: session.message };
    if (name !== pour.name) {
      session.quality -= .16;
      session.wrong += 1;
      session.hintReveal = true;
      session.message = '⚠️ Esa botella no corresponde a esta capa (−16% de calidad). Revisa la receta.';
      return { message: session.message, sound: 'bad' };
    }
    session.bottle = name;
    session.message = `✓ ${name} lista. Mantén presionado y suelta junto a la marca dorada.`;
    return { message: session.message };
  }

  public beginPour(now = this.clock.now()): BrewActionResult {
    return beginPour(this.requireSession(), now);
  }

  public endPour(now: number, skipUpdate = false): BrewActionResult {
    const session = this.requireSession();
    const action = endPour(session, now, skipUpdate);
    if (session.phase === 'finish' && !session.gaugeSpan) {
      prepareNeedle(session, this.random, now);
      session.message = this.needleMessage(currentNeedlePhase(session));
    }
    return action;
  }

  public quickPrep(): BrewActionResult {
    return quickPrep(this.requireSession());
  }

  public needlePosition(now: number): number {
    return this.session?.phase === 'finish' ? needlePosition(this.session, now) : 0;
  }

  public stopNeedle(now = this.clock.now()): BrewActionResult {
    return stopNeedle(this.requireSession(), now, this.random);
  }

  public finish(currentCombo: number): BrewResult | null {
    const session = this.session;
    if (!session) return null;
    if (session.needleIndex < session.needlePhases.length) return null;
    const averagedNeedleQuality = session.needlePhases.length ? session.needleQualityTotal / session.needlePhases.length : 0;
    const quality = clamp(session.quality - session.needleQualityTotal + averagedNeedleQuality, .45, 1.6);
    const perfect = !session.quickUsed && session.wrong === 0 && session.perfectPhases === session.plan.length + session.needlePhases.length && session.timer > 0;
    const grade = brewGrade(quality, perfect, session.wrong);
    const masteryGain = quality >= 1.17 && session.wrong === 0;
    const combo = perfect ? currentCombo + 1 : masteryGain ? Math.max(1, currentCombo) : 0;
    const accuracy = session.accuracySamples ? session.accuracyTotal / session.accuracySamples : 0;
    const result: BrewResult = { order: session.order, branch: session.branch, quality, perfect, grade, masteryGain, combo, bestCombo: Math.max(currentCombo, combo), accuracy, needleAccuracies: [...session.needleAccuracies] };
    this.session = null;
    return result;
  }

  public getCurrentStep(): string | null {
    return currentPour(this.session)?.name ?? null;
  }

  public getConfig() {
    return this.session ? configFor(this.session) : brewConfig[0];
  }

  public cancel(): CustomerOrder | null {
    const order = this.session?.order ?? null;
    this.session = null;
    return order;
  }

  private requireSession(): BrewSession {
    if (!this.session) throw new Error('No hay un pedido manual en curso.');
    return this.session;
  }

  private needleMessage(phase: BrewSession['needlePhases'][number] | null | undefined, index = this.session?.needleIndex ?? 0, total = this.session?.needlePhases.length ?? 1): string {
    return phase ? `🎯 ${phase.label} (${index + 1}/${total}): ${phase.instruction}` : '🎯 Aguja lista.';
  }

  public static masteryThreshold(): number {
    return MASTER_THRESHOLD;
  }

  public static drinkName(drink: number): string {
    return drinks[drink]?.name ?? 'Bebida';
  }
}
