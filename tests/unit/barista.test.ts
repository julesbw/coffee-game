import { describe, expect, it } from 'vitest';
import { brewGrade, finishScore } from '../../src/barista/GradingSystem';
import { makeNeedlePlan, makePourPlan } from '../../src/barista/RecipeSystem';
import { BaristaMinigame } from '../../src/barista/BaristaMinigame';
import { DEFAULT_BARISTA_TUNING } from '../../src/barista/Tuning';
import type { CustomerOrder, RandomSource } from '../../src/core/types';

const random: RandomSource = { next: () => .5 };
const order: CustomerOrder = { id: 1, drink: 2, patience: 30, maxPatience: 30, wish: null, custom: 'normal' };
const espresso: CustomerOrder = { ...order, drink: 0 };
const latte: CustomerOrder = { ...order, drink: 1 };

function alignNeedle(session: ReturnType<BaristaMinigame['begin']>, at: number): void {
  session.gaugeCenter = 0;
  session.gaugeSpan = 15;
  session.gaugeSpeed = 1;
  session.phaseAt = at;
}

describe('barista preparation engine', () => {
  it('preserves the configured layer plans and customizations', () => {
    expect(makePourPlan(2, 'normal').map(step => step.name)).toEqual(['Espresso', 'Leche', 'Espuma']);
    expect(makePourPlan(4, 'normal')).toHaveLength(4);
    expect(makePourPlan(2, 'extra-shot')).toHaveLength(4);
    expect(makePourPlan(2, 'no-foam').map(step => step.name)).toEqual(['Espresso', 'Leche']);
  });

  it('keeps the existing grading thresholds', () => {
    expect(brewGrade(1.5, true, 0)).toBe(4);
    expect(brewGrade(1.32, false, 0)).toBe(3);
    expect(brewGrade(1.02, false, 1)).toBe(2);
    expect(brewGrade(.7, false, 1)).toBe(1);
    expect(brewGrade(.69, false, 1)).toBe(0);
    expect(finishScore(1, 10).perfect).toBe(true);
    expect(finishScore(9, 10).points).toBe(.11);
  });

  it('uses one needle phase for Espresso and finishes after that phase', () => {
    const minigame = new BaristaMinigame(random);
    const session = minigame.begin(espresso, 0, [0, 0, 0, 0, 0, 0], 1000);

    expect(session.needlePhases).toHaveLength(1);
    alignNeedle(session, 1000);
    minigame.stopNeedle(1000);

    expect(session.needleIndex).toBe(1);
    expect(minigame.finish(0)).not.toBeNull();
  });

  it('requires two independent needle phases for Latte and averages their quality', () => {
    const minigame = new BaristaMinigame(random);
    const session = minigame.begin(latte, 0, [0, 0, 0, 0, 0, 0], 1000);

    expect(session.needlePhases.map(phase => phase.label)).toEqual(['Extracción', 'Texturizado de leche']);
    alignNeedle(session, 1000);
    minigame.stopNeedle(1000);
    expect(session.needleIndex).toBe(1);
    expect(minigame.finish(0)).toBeNull();

    alignNeedle(session, 2000);
    minigame.stopNeedle(2000);
    const result = minigame.finish(0);
    expect(result?.perfect).toBe(true);
    expect(result?.needleAccuracies).toHaveLength(2);
    expect(result?.quality).toBeCloseTo(1.28);
  });

  it('uses recipe-specific labels for cold and matcha drinks', () => {
    expect(makeNeedlePlan(4).map(phase => phase.label)).toEqual(['Infusión en frío', 'Equilibrio de dilución']);
    expect(makeNeedlePlan(5).map(phase => phase.label)).toEqual(['Batido de matcha', 'Equilibrio final']);
  });

  it('creates the correct first Cappuccino session and rejects a wrong bottle', () => {
    const minigame = new BaristaMinigame(random);
    const session = minigame.begin(order, 0, [0, 0, 0, 0, 0, 0], 1000);
    expect(session.introPour).toBe(true);
    expect(session.plan.map(step => step.name)).toEqual(['Espresso', 'Leche', 'Espuma']);
    expect(minigame.selectBottle('Leche').sound).toBe('bad');
    expect(session.wrong).toBe(1);
  });

  it('initializes the finish needle after the final multi-layer pour', () => {
    const minigame = new BaristaMinigame(random);
    const session = minigame.begin(order, 0, [1, 0, 0, 0, 0, 0], 1000);

    session.pourIndex = session.plan.length - 1;
    session.bottle = 'Espuma';
    session.pouring = true;
    session.totalFill = 70;
    session.currentPour = 30;

    minigame.endPour(2000, true);

    expect(session.phase).toBe('finish');
    expect(session.needlePhases).toHaveLength(2);
    expect(session.gaugeCenter).toBe(50);
    expect(session.gaugeSpan).toBe(15);

    alignNeedle(session, 2000);
    minigame.stopNeedle(2000);
    expect(minigame.finish(0)).toBeNull();
    alignNeedle(session, 3000);
    minigame.stopNeedle(3000);
    expect(minigame.finish(0)?.needleAccuracies).toHaveLength(2);
  });

  it('preserves production behavior with identity tuning overrides', () => {
    const production = new BaristaMinigame(random);
    const explicitlyDefault = new BaristaMinigame(random);
    const first = production.begin(order, 0, [1, 0, 0, 0, 0, 0], 1000);
    const second = explicitlyDefault.begin(order, 0, [1, 0, 0, 0, 0, 0], 1000, DEFAULT_BARISTA_TUNING);
    expect(second).toEqual(first);
  });
});
