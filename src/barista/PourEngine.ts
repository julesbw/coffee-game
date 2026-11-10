import { brewConfig, manualEffortBonus } from '../data/balance';
import { clamp } from '../core/GameState';
import { currentPour } from './RecipeSystem';
import { pourScore } from './GradingSystem';
import type { BrewSession, BrewActionResult } from './types';

export function configFor(session: BrewSession) {
  const base = brewConfig[session.order.drink] ?? brewConfig[0];
  const tuned = {
    ...base,
    band: base.band * session.tuning.bandMultiplier,
    drift: base.drift * session.tuning.driftMultiplier,
    finishBand: base.finishBand * session.tuning.bandMultiplier,
    penalty: base.penalty * session.tuning.penaltyMultiplier,
  };
  return session.introPour
    ? { ...tuned, band: tuned.band + 3.5, drift: tuned.drift * .65, penalty: tuned.penalty * .8 }
    : tuned;
}

export function beginPour(session: BrewSession, now: number): BrewActionResult {
  if (session.phase !== 'pour' || session.pouring) return { message: session.message };
  if (!session.bottle) {
    session.message = 'Primero selecciona una botella.';
    return { message: session.message };
  }
  session.pouring = true;
  session.lastPourFrame = now;
  return { message: session.message };
}

export function updatePourFrame(session: BrewSession, now: number): void {
  if (session.phase !== 'pour') return;
  const dt = clamp((now - (session.lastPourFrame || now)) / 1000, 0, .09);
  session.lastPourFrame = now;
  const config = configFor(session);
  const pour = currentPour(session);
  if (!pour) return;
  if (session.pouring) {
    const wave = Math.sin(now / 1000 * (2.1 + config.drift) + session.seed) * .7 + Math.sin(now / 1000 * (3.7 + config.drift * .6) + session.seed * 1.7) * .3;
    session.stability = clamp(session.stability - dt * (8 + config.drift * 8 + Math.abs(wave) * 7), 20, 100);
    session.wobble = (100 - session.stability) * wave / 100;
    session.currentPour = clamp(session.currentPour + dt * config.flow * (1 + session.wobble * .22), 0, 100 - session.totalFill);
    session.wobbleTime += Math.abs(session.wobble) * dt;
    session.pourDuration += dt;
    if (session.totalFill + session.currentPour >= 99.8) endPour(session, now, true);
  } else {
    session.stability = clamp(session.stability + dt * 26, 0, 100);
    session.wobble *= Math.max(0, 1 - dt * 4);
  }
}

export function endPour(session: BrewSession, now: number, skipUpdate = false): BrewActionResult {
  if (session.phase !== 'pour' || !session.pouring) return { message: session.message };
  if (!skipUpdate) updatePourFrame(session, now);
  if (session.phase !== 'pour') return { message: session.message };
  session.pouring = false;
  const pour = currentPour(session);
  if (!pour) return { message: session.message };
  if (session.currentPour < Math.min(pour.amount * .60, 99)) {
    session.message = '⏸ Pausa · Pulso recuperándose. Mantén de nuevo para seguir sirviendo.';
    return { message: session.message };
  }
  const config = configFor(session);
  const error = Math.abs(session.currentPour - pour.amount);
  const stabilityScore = session.pourDuration ? Math.max(.52, 1 - session.wobbleTime / session.pourDuration) : 1;
  const score = pourScore(error, config.band, stabilityScore, config.penalty);
  session.quality += score.points;
  session.accuracyTotal += clamp(1 - error / Math.max(1, pour.amount), 0, 1);
  session.accuracySamples += 1;
  session.layers.push({ name: pour.name, color: pour.color, amount: session.currentPour });
  session.totalFill += session.currentPour;
  session.pourIndex += 1;
  session.currentPour = 0;
  session.bottle = null;
  session.wobbleTime = 0;
  session.pourDuration = 0;
  session.stability = 100;
  session.wobble = 0;
  session.perfectPhases += score.perfect ? 1 : 0;
  session.message = `${score.grade} · ${score.perfect ? 'Excelente precisión.' : `Margen: ${error.toFixed(1)} ml.`}`;
  if (session.pourIndex >= session.plan.length) {
    session.phase = 'finish';
    session.phaseAt = now;
    session.message = `${score.grade} · ¡Último paso: el acabado con aguja!`;
  }
  return { message: session.message, sound: score.perfect ? 'perfect' : score.points < 0 ? 'bad' : 'good' };
}

export function quickPrep(session: BrewSession): BrewActionResult {
  if (session.phase !== 'pour' || session.pourIndex !== 0 || session.quickUsed) return { message: session.message };
  const pour = currentPour(session);
  if (!pour) return { message: session.message };
  session.quickUsed = true;
  session.quality -= .045;
  session.layers.push({ name: pour.name, color: pour.color, amount: pour.amount });
  session.totalFill += pour.amount;
  session.pourIndex += 1;
  session.stability = 100;
  session.currentPour = 0;
  session.bottle = null;
  session.message = '⚡ Capa inicial preparada automáticamente (−4.5% de calidad). Aún debes terminar la bebida.';
  return { message: session.message, sound: 'good' };
}

export function manualBonus(drink: number): number {
  return manualEffortBonus[drink] ?? 1;
}
