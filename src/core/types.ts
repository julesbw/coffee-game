export type DrinkCustomization = 'normal' | 'extra-shot' | 'no-foam';

export interface BranchDefinition {
  name: string;
  area: string;
  icon: string;
  desc: string;
  cost: number;
  factor: number;
  demand: number;
  rent: number;
  gate: number;
  rep: number;
  palette: readonly [string, string, string];
}

export interface DrinkDefinition {
  name: string;
  icon: string;
  letter: string;
  price: number;
  cost: number;
  secs: number;
  unlock: number;
  steps: readonly string[];
}

export interface IngredientDefinition {
  icon: string;
  color: string;
}

export interface UpgradeDefinition {
  label: string;
  icon: string;
  detail: string;
  base: number;
  growth: number;
}

export type UpgradeKey = 'machine' | 'marketing' | 'decor';

export interface StaffMember {
  id: number;
  name: string;
  skill: number;
  pace: number;
  wage: number;
  exp: number;
}

export interface CustomerOrder {
  id: number;
  drink: number;
  patience: number;
  maxPatience: number;
  wish: number | null;
  custom: DrinkCustomization;
}

export interface StaffJob {
  wid: number;
  order: CustomerOrder;
  remaining: number;
}

export interface BranchState {
  owned: boolean;
  staff: StaffMember[];
  queue: CustomerOrder[];
  jobs: StaffJob[];
  served: number;
  lost: number;
  rating: number;
  machine: number;
  marketing: number;
  decor: number;
  price: number;
  earned: number;
  spent: number;
  arrival: number;
  promo: number;
  promoCooldown: number;
  buzz: number;
  requests: number;
}

export interface FinanceEntry {
  t: number;
  v: number;
  c: number;
  h: number;
}

export interface GameEventState {
  type: 0 | 1 | 2;
  end: number;
}

export interface GameState {
  money: number;
  totalServed: number;
  totalLost: number;
  perfect: number;
  manualCount: number;
  trainings: number;
  selected: number;
  recipes: number[];
  wishCounts: number[];
  mastery: number[];
  pourAttempts: number[];
  pourHistory: number[][];
  combo: number;
  bestCombo: number;
  soundEnabled: boolean;
  branches: BranchState[];
  id: number;
  claimed: number[];
  finance: FinanceEntry[];
  event: GameEventState;
  eventNext: number;
  helpCooldown: number;
  last: number;
  version: number;
}

export interface MissionDefinition {
  name: string;
  reward: number;
  test: (state: GameState) => boolean;
}

export interface FinancialSummary {
  sales: number;
  ingredients: number;
  overhead: number;
}

export type FinancialTransactionKind =
  | 'operating-revenue'
  | 'ingredient-cost'
  | 'wages'
  | 'rent'
  | 'marketing'
  | 'capital-expense'
  | 'extraordinary-expense'
  | 'bonus-income';

export interface FinancialTransaction {
  at: number;
  amount: number;
  kind: FinancialTransactionKind;
}

export interface FinancialReport {
  period: number;
  start: number;
  end: number;
  sales: number;
  ingredients: number;
  wages: number;
  rent: number;
  marketing: number;
  operatingNet: number;
  bonusIncome: number;
  capitalExpenses: number;
  extraordinaryExpenses: number;
  nonOperatingNet: number;
  cashMovement: number;
  transactionCount: number;
}

export interface SaveEnvelope {
  format: 'cafe-imperio-save';
  schemaVersion: 1;
  gameVersion: '0.8.3';
  exportedAt: string;
  slot: { number: number; name: string };
  state: GameState;
}

export interface SlotStat {
  money: number;
  served: number;
  shops: number;
  date: Date | null;
}

export interface InvalidSlotStat {
  invalid: true;
}

export type SlotStatus = SlotStat | InvalidSlotStat | null;

export interface RandomSource {
  next(): number;
}

export interface TimeSource {
  now(): number;
}
