import type { DrinkDefinition, IngredientDefinition } from '../core/types';

export const drinks: DrinkDefinition[] = [
  { name: 'Espresso', icon: '☕', letter: 'E', price: 18, cost: 4, secs: 1, unlock: 0, steps: [] },
  { name: 'Latte', icon: '🥛', letter: 'L', price: 27, cost: 7, secs: 1.4, unlock: 420, steps: [] },
  { name: 'Cappuccino', icon: '🍂', letter: 'C', price: 35, cost: 9, secs: 1.65, unlock: 1600, steps: ['Espresso', 'Leche', 'Espuma'] },
  { name: 'Mocha', icon: '🍫', letter: 'M', price: 48, cost: 13, secs: 1.9, unlock: 6500, steps: ['Chocolate', 'Espresso', 'Leche'] },
  { name: 'Cold Brew', icon: '🧊', letter: 'B', price: 58, cost: 14, secs: 1.85, unlock: 25000, steps: ['Hielo', 'Café', 'Agua'] },
  { name: 'Matcha Latte', icon: '🍵', letter: 'T', price: 68, cost: 21, secs: 2.2, unlock: 95000, steps: ['Matcha', 'Agua', 'Leche'] },
];

export const ingredients = ['Espresso', 'Leche', 'Espuma', 'Chocolate', 'Hielo', 'Café', 'Agua', 'Matcha'];

export const brewIngredients: Record<string, IngredientDefinition> = {
  Espresso: { icon: '☕', color: '#6f3f28' },
  Leche: { icon: '🥛', color: '#f8e6bd' },
  Espuma: { icon: '☁️', color: '#fff4d7' },
  Chocolate: { icon: '🍫', color: '#70442f' },
  Hielo: { icon: '🧊', color: '#b8e3df' },
  Café: { icon: '🫘', color: '#916746' },
  Agua: { icon: '💧', color: '#a3cfde' },
  Matcha: { icon: '🍵', color: '#86a674' },
};

export const pourRecipes: readonly (readonly [string, number][])[] = [
  [['Espresso', 100]],
  [['Espresso', 34], ['Leche', 66]],
  [['Espresso', 34], ['Leche', 35], ['Espuma', 31]],
  [['Chocolate', 27], ['Espresso', 29], ['Leche', 44]],
  [['Hielo', 22], ['Agua', 26], ['Café', 34], ['Agua', 18]],
  [['Matcha', 27], ['Agua', 28], ['Leche', 45]],
];
