import type { MissionDefinition, UpgradeDefinition, UpgradeKey } from '../core/types';
import type { GameState } from '../core/types';
import { branches } from './branches';

export const peopleNames = ['Mila', 'Lucas', 'Ren', 'Emma', 'Alma', 'Leo', 'Ana', 'Noah', 'Sofía', 'Kai', 'Dani', 'Luna', 'Hugo', 'Nora', 'Sam'];

export const upgrades: Record<UpgradeKey, UpgradeDefinition> = {
  machine: { label: 'Máquina espresso', icon: '⚙️', detail: 'Preparación más rápida y consistente', base: 150, growth: 1.8 },
  marketing: { label: 'Publicidad', icon: '📣', detail: 'Más pedidos ahora + crecimiento suave con buena reputación', base: 180, growth: 1.95 },
  decor: { label: 'Ambiente cozy', icon: '🪴', detail: 'Paciencia y reputación de clientes', base: 125, growth: 1.8 },
};

export const missions: MissionDefinition[] = [
  { name: 'Entrega 12 pedidos', test: state => state.totalServed >= 12, reward: 160 },
  { name: 'Contrata tu primer barista', test: state => (state.branches[0]?.staff.length ?? 0) >= 1, reward: 110 },
  { name: 'Consigue 5 cafés perfectos', test: state => state.perfect >= 5, reward: 300 },
  { name: 'Entrena a un empleado', test: state => state.trainings >= 1, reward: 260 },
  { name: 'Genera $200 de beneficio neto en 60s', test: state => state.finance.reduce((sum, row) => sum + row.v - row.c - row.h, 0) >= 200, reward: 450 },
  { name: 'Alcanza reputación 85 en Aurora', test: state => (state.branches[0]?.rating ?? 0) >= 85, reward: 650 },
  { name: 'Abre Paseo Central', test: state => state.branches[1]?.owned === true, reward: 750 },
  { name: 'Supera 100 pedidos', test: state => state.totalServed >= 100, reward: 2400 },
];

export const brewConfig = [
  { band: 0, drift: 0, flow: 0, penalty: 0, finishBand: 18 },
  { band: 0, drift: 0, flow: 0, penalty: 0, finishBand: 16 },
  { band: 13.5, drift: .70, flow: 31, penalty: .17, finishBand: 15 },
  { band: 11.0, drift: 1.05, flow: 31, penalty: .19, finishBand: 15 },
  { band: 11.0, drift: 1.05, flow: 31, penalty: .19, finishBand: 15 },
  { band: 8.4, drift: 1.55, flow: 31, penalty: .27, finishBand: 15 },
] as const;

export const manualEffortBonus = [1, 1.0, 4.7, 5.0, 6.1, 6.2];
export const MASTER_THRESHOLD = 5;
export const SLOT_COUNT = 3;
export const SAVE_FORMAT = 'cafe-imperio-save';
export const SLOT_PREFIX = 'cafe_imperio_slot_v082_';
export const PREVIOUS_SLOT_PREFIX = 'cafe_imperio_slot_v08_';
export const OLDER_SLOT_PREFIX = 'cafe_imperio_slot_v07_';
export const OLDEST_SLOT_PREFIX = 'cafe_imperio_slot_v06_';
export const LEGACY_KEY = 'cafe_imperio_cozy_manager_v05';

export function isPourDrink(drink: number): boolean {
  return drink >= 2;
}

export function upgradeKeys(): UpgradeKey[] {
  return Object.keys(upgrades) as UpgradeKey[];
}

export function branchIsOwned(state: GameState, index: number): boolean {
  return state.branches[index]?.owned === true;
}

export { branches };
