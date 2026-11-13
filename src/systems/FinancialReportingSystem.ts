import type { FinancialReport, FinancialTransaction } from '../core/types';

export const FINANCIAL_REPORT_INTERVAL = 30;

interface PeriodTotals {
  sales: number;
  ingredients: number;
  wages: number;
  rent: number;
  marketing: number;
  bonusIncome: number;
  capitalExpenses: number;
  extraordinaryExpenses: number;
  cashMovement: number;
  transactionCount: number;
}

function emptyTotals(): PeriodTotals {
  return {
    sales: 0,
    ingredients: 0,
    wages: 0,
    rent: 0,
    marketing: 0,
    bonusIncome: 0,
    capitalExpenses: 0,
    extraordinaryExpenses: 0,
    cashMovement: 0,
    transactionCount: 0,
  };
}

function expenseAmount(amount: number): number {
  return -amount;
}

export class FinancialReportingSystem {
  private readonly periods = new Map<number, PeriodTotals>();
  private lastCompletedPeriod = -1;
  private lastReport: FinancialReport | null = null;

  public reset(): void {
    this.periods.clear();
    this.lastCompletedPeriod = -1;
    this.lastReport = null;
  }

  public record(transaction: FinancialTransaction): void {
    if (!Number.isFinite(transaction.at) || !Number.isFinite(transaction.amount) || transaction.amount === 0) return;
    const period = Math.floor(Math.max(0, transaction.at) / FINANCIAL_REPORT_INTERVAL);
    const totals = this.periods.get(period) ?? emptyTotals();
    totals.cashMovement += transaction.amount;
    totals.transactionCount += 1;

    switch (transaction.kind) {
      case 'operating-revenue': totals.sales += transaction.amount; break;
      case 'ingredient-cost': totals.ingredients += expenseAmount(transaction.amount); break;
      case 'wages': totals.wages += expenseAmount(transaction.amount); break;
      case 'rent': totals.rent += expenseAmount(transaction.amount); break;
      case 'marketing': totals.marketing += expenseAmount(transaction.amount); break;
      case 'capital-expense': totals.capitalExpenses += expenseAmount(transaction.amount); break;
      case 'extraordinary-expense': totals.extraordinaryExpenses += expenseAmount(transaction.amount); break;
      case 'bonus-income': totals.bonusIncome += transaction.amount; break;
      default: this.assertKnownKind(transaction.kind);
    }
    this.periods.set(period, totals);
  }

  public advance(elapsedSim: number): void {
    const completedThrough = Math.floor(Math.max(0, elapsedSim) / FINANCIAL_REPORT_INTERVAL) - 1;
    while (this.lastCompletedPeriod < completedThrough) {
      const period = this.lastCompletedPeriod + 1;
      const totals = this.periods.get(period) ?? emptyTotals();
      const operatingNet = totals.sales - totals.ingredients - totals.wages - totals.rent - totals.marketing;
      const nonOperatingNet = totals.bonusIncome - totals.capitalExpenses - totals.extraordinaryExpenses;
      this.lastReport = {
        period,
        start: period * FINANCIAL_REPORT_INTERVAL,
        end: (period + 1) * FINANCIAL_REPORT_INTERVAL,
        sales: totals.sales,
        ingredients: totals.ingredients,
        wages: totals.wages,
        rent: totals.rent,
        marketing: totals.marketing,
        operatingNet,
        bonusIncome: totals.bonusIncome,
        capitalExpenses: totals.capitalExpenses,
        extraordinaryExpenses: totals.extraordinaryExpenses,
        nonOperatingNet,
        cashMovement: totals.cashMovement,
        transactionCount: totals.transactionCount,
      };
      this.periods.delete(period);
      this.lastCompletedPeriod = period;
    }
  }

  public getLastCompleted(): FinancialReport | null {
    return this.lastReport;
  }

  private assertKnownKind(kind: never): never {
    throw new Error(`Unknown financial transaction kind: ${String(kind)}`);
  }
}
