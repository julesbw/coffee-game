import { describe, expect, it } from 'vitest';
import { Game } from '../../src/core/Game';
import { createFreshState } from '../../src/core/GameState';
import type { RandomSource, TimeSource } from '../../src/core/types';
import { FINANCIAL_REPORT_INTERVAL, FinancialReportingSystem } from '../../src/systems/FinancialReportingSystem';

const random: RandomSource = { next: () => .5 };
const clock: TimeSource = { now: () => 1_700_000_000_000 };

describe('30-second financial reporting', () => {
  it('publishes only completed periods and reconciles operating and non-operating transactions', () => {
    const reporting = new FinancialReportingSystem();
    reporting.record({ at: 1, amount: 100, kind: 'operating-revenue' });
    reporting.record({ at: 2, amount: -20, kind: 'ingredient-cost' });
    reporting.record({ at: 3, amount: -12, kind: 'wages' });
    reporting.record({ at: 4, amount: -5, kind: 'rent' });
    reporting.record({ at: 5, amount: -4, kind: 'marketing' });
    reporting.record({ at: 6, amount: -50, kind: 'capital-expense' });
    reporting.record({ at: 7, amount: -3, kind: 'extraordinary-expense' });
    reporting.record({ at: 8, amount: 10, kind: 'bonus-income' });

    reporting.advance(FINANCIAL_REPORT_INTERVAL - .001);
    expect(reporting.getLastCompleted()).toBeNull();

    reporting.advance(FINANCIAL_REPORT_INTERVAL);
    expect(reporting.getLastCompleted()).toMatchObject({
      period: 0,
      sales: 100,
      ingredients: 20,
      wages: 12,
      rent: 5,
      marketing: 4,
      operatingNet: 59,
      bonusIncome: 10,
      capitalExpenses: 50,
      extraordinaryExpenses: 3,
      nonOperatingNet: -43,
      cashMovement: 16,
      transactionCount: 8,
    });
  });

  it('keeps a completed report stable until the next boundary', () => {
    const reporting = new FinancialReportingSystem();
    reporting.record({ at: 29, amount: 18, kind: 'operating-revenue' });
    reporting.advance(30);
    const first = reporting.getLastCompleted();
    reporting.record({ at: 31, amount: 9, kind: 'operating-revenue' });
    reporting.advance(59.999);
    expect(reporting.getLastCompleted()).toEqual(first);

    reporting.advance(60);
    expect(reporting.getLastCompleted()).toMatchObject({ period: 1, sales: 9, cashMovement: 9 });
  });

  it('accrues rent proportionally while live cash keeps moving between reports', () => {
    const game = new Game(random, clock);
    const initialCash = game.getState().money;

    game.update(29);
    expect(game.getFinancialReport()).toBeNull();
    const cashBeforeBoundary = game.getState().money;

    game.update(1);
    const firstReport = game.getFinancialReport();
    expect(firstReport?.rent).toBeCloseTo(.35 * 29);
    expect(game.getState().money).toBeCloseTo(initialCash - .35 * 30);
    expect(game.getState().money).toBeLessThan(cashBeforeBoundary);

    game.update(29);
    expect(game.getFinancialReport()).toEqual(firstReport);
  });

  it('resets the runtime report when a game is loaded without changing save state data', () => {
    const game = new Game(random, clock);
    game.update(30);
    expect(game.getFinancialReport()).not.toBeNull();

    const replacement = createFreshState(random, clock);
    replacement.money = 777;
    game.setState(replacement);

    expect(game.getFinancialReport()).toBeNull();
    expect(game.getState().money).toBe(777);
    expect(game.getStateForSave().finance).toEqual([]);
  });

  it('keeps the same reporting period when the player changes branch', () => {
    const game = new Game(random, clock);
    game.update(30);
    const firstReport = game.getFinancialReport();
    game.getState().branches[1]!.owned = true;
    game.selectBranch(1);
    expect(game.getFinancialReport()).toEqual(firstReport);
  });
});
