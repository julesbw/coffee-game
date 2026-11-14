import { clamp, randomBetween } from '../core/GameState';
import type { RandomSource } from '../core/types';
import { brewConfig } from '../data/balance';
import type { BrewSession, BrewActionResult } from './types';
import { currentNeedlePhase } from './RecipeSystem';
import { finishScore } from './GradingSystem';

export function prepareNeedle(session: BrewSession, random: RandomSource, now: number): void {
  const config = brewConfig[session.order.drink] ?? brewConfig[0];
  session.gaugeCenter = randomBetween(random, 25, 75);
  session.gaugeSpan = clamp(config.finishBand * session.tuning.bandMultiplier + randomBetween(random, -1.4, 1.4), 7, 19);
  session.gaugeSpeed = randomBetween(random, .88, 1.13) * (.75 + session.tuning.driftMultiplier * .25);
  session.phaseAt = now;
}

export function needlePosition(session: BrewSession, now: number): number {
  const speed = 66 * (1 + session.order.drink * .10) * (session.gaugeSpeed || 1);
  const position = ((now - session.phaseAt) / 1000 * speed) % 200;
  return position <= 100 ? position : 200 - position;
}

export function stopNeedle(session: BrewSession, now: number, random: RandomSource): BrewActionResult {
  if (session.phase !== 'finish') return { message: session.message };
  const phase = currentNeedlePhase(session);
  if (!phase) return { message: session.message };
  if (!session.gaugeSpan) prepareNeedle(session, random, now);
  const diff = Math.abs(needlePosition(session, now) - session.gaugeCenter);
  const score = finishScore(diff, session.gaugeSpan);
  session.quality += score.points;
  const accuracy = clamp(1 - diff / 50, 0, 1);
  session.needleQualityTotal += score.points;
  session.needleAccuracies.push(accuracy);
  session.accuracyTotal += accuracy;
  session.accuracySamples += 1;
  session.perfectPhases += score.perfect ? 1 : 0;
  session.needleIndex += 1;
  const next = currentNeedlePhase(session);
  session.message = next ? `${score.label} · Siguiente: ${next.label} (${session.needleIndex + 1}/${session.needlePhases.length}). ${next.instruction}` : `${score.label} · ${phase.label} completado.`;
  if (next) prepareNeedle(session, random, now);
  return { message: score.label, sound: score.perfect ? 'perfect' : score.points < 0 ? 'bad' : 'good' };
}
