import type { GameState, UpgradeKey } from '../core/types';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { missions } from '../data/balance';
import { changeRating } from './ReputationSystem';

export function buyUpgrade(state: GameState, branchIndex: number, key: UpgradeKey): void {
  const branch = state.branches[branchIndex];
  if (branch) branch[key] += 1;
}

export function unlockRecipe(state: GameState, drinkIndex: number): number {
  if (!drinks[drinkIndex] || state.recipes.includes(drinkIndex)) return 0;
  const interest = state.wishCounts[drinkIndex] ?? 0;
  state.recipes.push(drinkIndex);
  if (interest) for (const branch of state.branches) if (branch.owned) changeRating(state, state.branches.indexOf(branch), Math.min(1.5, interest * .05));
  return interest;
}

export function canUnlockBranch(state: GameState, branchIndex: number): boolean {
  const definition = branches[branchIndex];
  const previous = state.branches[branchIndex - 1];
  return !!definition && branchIndex > 0 && !!previous?.owned && previous.served >= definition.gate && previous.rating >= definition.rep && state.money >= definition.cost;
}

export function unlockBranch(state: GameState, branchIndex: number): void {
  const branch = state.branches[branchIndex];
  if (branch) branch.owned = true;
}

export function claimMission(state: GameState, index: number): number {
  const mission = missions[index];
  if (!mission || state.claimed.includes(index) || !mission.test(state)) return 0;
  state.claimed.push(index);
  state.money += mission.reward;
  return mission.reward;
}
