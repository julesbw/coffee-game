import { brewIngredients, drinks, pourRecipes } from '../data/recipes';
import type { DrinkCustomization } from '../core/types';
import type { BrewSession, NeedlePhase, PourStep } from './types';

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

export function makeNeedlePlan(drink: number): NeedlePhase[] {
  const phaseSets: NeedlePhase[][] = [
    [{ id: 'extraction', label: 'Extracción', instruction: 'Detén la aguja para una extracción precisa.' }],
    [
      { id: 'extraction', label: 'Extracción', instruction: 'Detén la aguja para una extracción precisa.' },
      { id: 'texturing', label: 'Texturizado de leche', instruction: 'Ajusta la temperatura y textura de la leche.' },
    ],
    [
      { id: 'extraction', label: 'Extracción', instruction: 'Detén la aguja para una extracción precisa.' },
      { id: 'texturing', label: 'Texturizado de leche', instruction: 'Ajusta la temperatura y textura de la leche.' },
    ],
    [
      { id: 'chocolate', label: 'Integración de chocolate', instruction: 'Mezcla el chocolate con precisión.' },
      { id: 'texturing', label: 'Texturizado de leche', instruction: 'Ajusta la temperatura y textura de la leche.' },
    ],
    [
      { id: 'infusion', label: 'Infusión en frío', instruction: 'Controla el punto de extracción en frío.' },
      { id: 'dilution', label: 'Equilibrio de dilución', instruction: 'Afina la proporción de agua y café.' },
    ],
    [
      { id: 'whisking', label: 'Batido de matcha', instruction: 'Integra el matcha sin grumos.' },
      { id: 'balance', label: 'Equilibrio final', instruction: 'Ajusta el balance final de la bebida.' },
    ],
  ];
  return (phaseSets[drink] ?? phaseSets[0] ?? []).map(phase => ({ ...phase }));
}

export function currentNeedlePhase(session: BrewSession | null): NeedlePhase | null {
  return session?.phase === 'finish' ? session.needlePhases[session.needleIndex] ?? null : null;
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
