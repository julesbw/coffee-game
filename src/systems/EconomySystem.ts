import type { BranchState, CustomerOrder, FinancialSummary, GameState, StaffMember, UpgradeKey } from '../core/types';
import { clamp } from '../core/GameState';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { upgrades } from '../data/balance';

export function prepSeconds(state: GameState, branchIndex: number, drink: number, worker: StaffMember): number {
  const branch = state.branches[branchIndex];
  const recipe = drinks[drink] ?? drinks[0]!;
  return clamp((6.8 - .75 * worker.pace) * recipe.secs / (1 + (branch?.machine ?? 0) * .19), 1.2, 19);
}

export function staffCapacity(state: GameState, branchIndex: number): number {
  const branch = state.branches[branchIndex];
  return branch?.staff.reduce((sum, worker) => sum + 1 / prepSeconds(state, branchIndex, 0, worker), 0) ?? 0;
}

export function rentPerSec(branchIndex: number): number {
  return branches[branchIndex]?.rent ?? 0;
}

export function wagesPerSec(state: GameState, branchIndex: number): number {
  return state.branches[branchIndex]?.staff.reduce((sum, worker) => sum + worker.wage, 0) ?? 0;
}

export function hireCost(state: GameState, branchIndex: number): number {
  const branch = state.branches[branchIndex];
  return Math.round(125 * (branches[branchIndex]?.factor ?? 1) * Math.pow(1.42, branch?.staff.length ?? 0));
}

export function upgradeCost(state: GameState, branchIndex: number, key: UpgradeKey): number {
  const definition = branches[branchIndex];
  const branch = state.branches[branchIndex];
  return Math.round(upgrades[key].base * (definition?.factor ?? 1) * Math.pow(upgrades[key].growth, branch?.[key] ?? 0));
}

export function trainCost(branchIndex: number, worker: StaffMember): number {
  return Math.round(115 * (branches[branchIndex]?.factor ?? 1) * Math.pow(1.72, worker.skill - 1));
}

export function orderCost(state: GameState, branchIndex: number, drink: number, custom: CustomerOrder['custom'] = 'normal'): number {
  const branch = state.branches[branchIndex];
  const definition = branches[branchIndex];
  const recipe = drinks[drink] ?? drinks[0]!;
  return (recipe.cost + (custom === 'extra-shot' ? 3.5 : 0) - (custom === 'no-foam' ? 1 : 0)) * (definition?.factor ?? 1) * (1 - (branch?.machine ?? 0) * .022);
}

export function priceOf(state: GameState, branchIndex: number, drink: number, quality = 1, custom: CustomerOrder['custom'] = 'normal'): number {
  const branch = state.branches[branchIndex];
  const definition = branches[branchIndex];
  const recipe = drinks[drink] ?? drinks[0]!;
  return recipe.price * (definition?.factor ?? 1) * (branch?.price ?? 100) / 100 * (.78 + .22 * quality) * (custom === 'extra-shot' ? 1.27 : 1);
}

export function buzzMultiplier(state: GameState, branchIndex: number): number {
  return 1 + clamp(state.branches[branchIndex]?.buzz ?? 0, 0, 1) * .45;
}

export function demandRate(state: GameState, branchIndex: number, elapsedSim: number): number {
  const branch = state.branches[branchIndex];
  const definition = branches[branchIndex];
  if (!branch?.owned || !definition) return 0;
  const multiplier = clamp(1.85 - .85 * branch.price / 100, .48, 1.22);
  const reputation = clamp(.55 + branch.rating / 150, .75, 1.18);
  const event = state.event.end > elapsedSim ? state.event.type === 1 ? 1.6 : state.event.type === 2 ? .68 : 1 : 1;
  return definition.demand * (1 + branch.marketing * .22) * multiplier * reputation * event * (branch.promo > elapsedSim ? 1.65 : 1) * buzzMultiplier(state, branchIndex);
}

export function pushFinance(state: GameState, elapsedSim: number, revenue = 0, ingredientsCost = 0, overhead = 0): void {
  const second = Math.floor(elapsedSim);
  let last = state.finance[state.finance.length - 1];
  if (!last || last.t !== second) {
    last = { t: second, v: 0, c: 0, h: 0 };
    state.finance.push(last);
  }
  last.v += revenue;
  last.c += ingredientsCost;
  last.h += overhead;
  while (state.finance.length && (state.finance[0]?.t ?? second) < second - 59) state.finance.shift();
}

export function financials(state: GameState): FinancialSummary {
  return state.finance.reduce((summary, row) => {
    summary.sales += row.v;
    summary.ingredients += row.c;
    summary.overhead += row.h;
    return summary;
  }, { sales: 0, ingredients: 0, overhead: 0 });
}

export function expectedNet(state: GameState, branchIndex: number, elapsedSim: number): number {
  const branch = state.branches[branchIndex];
  const definition = branches[branchIndex];
  if (!branch?.owned || !definition) return 0;
  const revenuePer = drinks[0]!.price * definition.factor * branch.price / 100;
  const costPer = drinks[0]!.cost * definition.factor;
  const actual = Math.min(demandRate(state, branchIndex, elapsedSim), staffCapacity(state, branchIndex));
  return (revenuePer - costPer) * actual - wagesPerSec(state, branchIndex) - rentPerSec(branchIndex);
}

export function branchOf(state: GameState, branchIndex: number): BranchState {
  const branch = state.branches[branchIndex];
  if (!branch) throw new Error(`Sucursal inválida: ${branchIndex}`);
  return branch;
}
