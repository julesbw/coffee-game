import type { CustomerOrder, FinancialTransaction, GameState, RandomSource } from '../core/types';
import { clamp, randomBetween } from '../core/GameState';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { manualEffortBonus } from '../data/balance';
import { changeRating } from './ReputationSystem';
import { orderCost, priceOf, pushFinance } from './EconomySystem';

export function chooseDrink(state: GameState, branchIndex: number, random: RandomSource): number {
  const available = state.recipes;
  const latest = Math.max(...available);
  const weights = available.map(drink => {
    let weight = 1.6 / (1 + drink * .22);
    if (drink > 0) weight *= 1.15;
    if (drink === latest && drink > 0) weight *= 1.42;
    if (branchIndex === 1 && drink === 0) weight *= 2;
    if (branchIndex === 2 && (drink === 1 || drink === 5)) weight *= 1.8;
    if (branchIndex === 3 && drink === 3) weight *= 1.8;
    if (branchIndex === 4 && drink >= 3) weight *= 1.7;
    return weight;
  });
  let choice = randomBetween(random, 0, weights.reduce((sum, value) => sum + value, 0));
  for (let index = 0; index < available.length; index += 1) {
    choice -= weights[index] ?? 0;
    if (choice <= 0) return available[index] ?? 0;
  }
  return available[0] ?? 0;
}

export function enqueue(state: GameState, branchIndex: number, random: RandomSource): CustomerOrder | null {
  const branch = state.branches[branchIndex];
  const definition = branches[branchIndex];
  if (!branch || !definition) return null;
  const drink = chooseDrink(state, branchIndex, random);
  const patience = clamp(randomBetween(random, 23, 34) + branch.decor * 2 - (definition.factor > 6 ? 4 : 0), 15, 57);
  if (branch.queue.length + branch.jobs.length >= 10) {
    branch.lost += 1;
    state.totalLost += 1;
    changeRating(state, branchIndex, -1.7);
    return null;
  }
  const locked = drinks.findIndex((_, index) => !state.recipes.includes(index));
  const wish = locked > 0 && random.next() < Math.min(.30, .17 + branch.marketing * .022) ? locked : null;
  const custom = state.totalServed >= 6 && random.next() < .30
    ? drink === 2 ? random.next() < .5 ? 'extra-shot' : 'no-foam' : [0, 1, 3].includes(drink) ? 'extra-shot' : 'normal'
    : 'normal';
  const order: CustomerOrder = { id: state.id++, drink, patience, maxPatience: patience, wish, custom };
  if (wish !== null) {
    branch.requests += 1;
    state.wishCounts[wish] = (state.wishCounts[wish] ?? 0) + 1;
  }
  branch.queue.push(order);
  return order;
}

export function deliver(state: GameState, elapsedSim: number, branchIndex: number, order: CustomerOrder, quality: number, manualOrder = false, perfect = false, record?: (transaction: FinancialTransaction) => void): number {
  const branch = state.branches[branchIndex];
  if (!branch) return 0;
  const masteryTip = manualOrder && !hasPour(order.drink) && (state.mastery[order.drink] ?? 0) >= 5 ? 1.06 : 1;
  const sale = priceOf(state, branchIndex, order.drink, quality, order.custom) * (manualOrder ? (perfect ? 1.27 : 1.04) * (manualEffortBonus[order.drink] ?? 1) * masteryTip : 1);
  const ingredientsCost = orderCost(state, branchIndex, order.drink, order.custom);
  const gain = sale - ingredientsCost;
  state.money += gain;
  branch.earned += sale;
  branch.spent += ingredientsCost;
  pushFinance(state, elapsedSim, sale, ingredientsCost, 0);
  record?.({ at: elapsedSim, amount: sale, kind: 'operating-revenue' });
  record?.({ at: elapsedSim, amount: -ingredientsCost, kind: 'ingredient-cost' });
  branch.served += 1;
  state.totalServed += 1;
  if (perfect) state.perfect += 1;
  if (perfect) changeRating(state, branchIndex, 1.25);
  else {
    const waitRatio = 1 - order.patience / order.maxPatience;
    changeRating(state, branchIndex, quality >= .95 ? waitRatio < .65 ? .65 : .2 : quality >= .75 ? .07 : -.7);
  }
  if (Number.isInteger(order.wish) && !state.recipes.includes(order.wish as number)) changeRating(state, branchIndex, -.22);
  if (order.drink >= 2 && quality >= .85) changeRating(state, branchIndex, .18);
  if (manualOrder && order.drink >= 2 && quality >= 1.10) {
    const tier = order.drink - 1;
    branch.rating = clamp(branch.rating + .14 * tier + (perfect ? .13 * tier : 0), 15, 99);
    branch.buzz = clamp(branch.buzz + (perfect ? .007 : .002) * tier, 0, 1);
  }
  return gain;
}

export function hasPour(drink: number): boolean {
  return drink >= 2;
}

export function loseOrder(state: GameState, elapsedSim: number, branchIndex: number, order: CustomerOrder, waste = false, record?: (transaction: FinancialTransaction) => void): number {
  const branch = state.branches[branchIndex];
  if (!branch) return 0;
  branch.lost += 1;
  state.totalLost += 1;
  changeRating(state, branchIndex, -2.2);
  if (!waste) return 0;
  const cost = orderCost(state, branchIndex, order.drink, order.custom) * .7;
  state.money -= cost;
  branch.spent += cost;
  pushFinance(state, elapsedSim, 0, cost, 0);
  record?.({ at: elapsedSim, amount: -cost, kind: 'ingredient-cost' });
  return cost;
}
