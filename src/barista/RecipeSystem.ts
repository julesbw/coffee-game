import { brewIngredients, drinks, pourRecipes } from '../data/recipes';
import type { DrinkCustomization } from '../core/types';
import type { BrewSession, PourStep } from './types';

export function hasPour(drink: number): boolean {
  return drink >= 2;
}

export function makePourPlan(drink: number, custom: DrinkCustomization): PourStep[] {
  const plan = (pourRecipes[drink] ?? []).map(([name, amount]) => ({
    name,
    amount,
    color: brewIngredients[name]?.color ?? '#916746',
  }));
  if (custom === 'extra-shot') {
    const index = plan.findIndex(step => step.name === 'Espresso');
    if (index >= 0) {
      plan.forEach(step => { step.amount *= .78; });
      plan.splice(index + 1, 0, { name: 'Espresso', amount: 22, color: brewIngredients.Espresso?.color ?? '#6f3f28' });
    }
  }
  if (custom === 'no-foam') {
    const removed = plan.filter(step => step.name === 'Espuma').reduce((total, step) => total + step.amount, 0);
    const index = plan.findIndex(step => step.name === 'Espuma');
    if (index >= 0) {
      plan.splice(index, 1);
      const milk = plan.find(step => step.name === 'Leche');
      if (milk) milk.amount += removed;
    }
  }
  return plan;
}

export function limitPourLayers(plan: PourStep[], layerCount: number | null): PourStep[] {
  if (layerCount === null || layerCount >= plan.length || layerCount < 1) return plan;
  const limited = plan.slice(0, layerCount).map(step => ({ ...step }));
  const omittedAmount = plan.slice(layerCount).reduce((total, step) => total + step.amount, 0);
  const last = limited[limited.length - 1];
  if (last) last.amount += omittedAmount;
  return limited;
}

export function currentPour(session: BrewSession | null): PourStep | null {
  return session?.phase === 'pour' ? session.plan[session.pourIndex] ?? null : null;
}

export function customLabel(custom: DrinkCustomization): string {
  return custom === 'extra-shot' ? '⚡ Doble espresso' : custom === 'no-foam' ? '🌬️ Sin espuma' : 'Receta original';
}

export function recipeNames(session: BrewSession): string[] {
  return session.plan.map(step => step.name);
}

export function recipeName(drink: number): string {
  return drinks[drink]?.name ?? 'Bebida';
}
