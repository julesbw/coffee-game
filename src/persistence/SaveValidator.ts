import type { GameState, RandomSource, SaveEnvelope, TimeSource } from '../core/types';
import { clamp, createBranchState, createFreshState, systemClock, systemRandom } from '../core/GameState';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { missions, SAVE_FORMAT } from '../data/balance';
import { buildInfo } from '../config/build';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function numberValue(value: unknown, fallback = 0, min = -1e12, max = 1e12): number {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
}

function integerValue(value: unknown, fallback = 0, min = 0, max = 1e9): number {
  return Math.floor(numberValue(value, fallback, min, max));
}

function validShape(value: unknown): value is UnknownRecord {
  return isRecord(value)
    && Array.isArray(value.branches)
    && value.branches.length === branches.length
    && value.branches.every(item => isRecord(item))
    && Array.isArray(value.recipes)
    && Number.isFinite(value.money);
}

function cleanOrder(value: unknown, maxId: { value: number }): GameState['branches'][number]['queue'][number] | null {
  if (!isRecord(value) || !Number.isInteger(value.drink) || (value.drink as number) < 0 || (value.drink as number) >= drinks.length) return null;
  const id = integerValue(value.id, maxId.value++, 1);
  maxId.value = Math.max(maxId.value, id + 1);
  const maxPatience = numberValue(value.maxPatience, 30, 1, 180);
  const wish = Number.isInteger(value.wish) && (value.wish as number) > 0 && (value.wish as number) < drinks.length ? value.wish as number : null;
  const custom = value.custom === 'extra-shot' || value.custom === 'no-foam' ? value.custom : 'normal';
  return { id, drink: value.drink as number, patience: numberValue(value.patience, maxPatience, .1, maxPatience), maxPatience, wish, custom };
}

export function parseSaveText(text: string): UnknownRecord {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('No es un archivo JSON válido.');
  }
  if (isRecord(parsed) && parsed.format === SAVE_FORMAT) {
    if (parsed.schemaVersion !== 1) throw new Error('Versión de respaldo no compatible.');
    if (!validShape(parsed.state)) throw new Error('No parece una partida válida de Café Imperio v0.5–v0.8.');
    return parsed.state;
  }
  if (!validShape(parsed)) throw new Error('No parece una partida válida de Café Imperio v0.5–v0.8.');
  return parsed;
}

export function normalizeState(raw: unknown, random: RandomSource = systemRandom, clock: TimeSource = systemClock): GameState {
  if (!validShape(raw)) throw new Error('Partida corrupta o incompatible.');
  const base = createFreshState(random, clock);
  for (const key of ['money', 'totalServed', 'totalLost', 'perfect', 'manualCount', 'trainings', 'selected', 'id'] as const) {
    if (key === 'money') base[key] = numberValue(raw[key], base[key]);
    else base[key] = integerValue(raw[key], base[key], 0, 1e9);
  }
  base.selected = integerValue(raw.selected, 0, 0, branches.length - 1);
  base.recipes = [...new Set((raw.recipes as unknown[]).filter(value => Number.isInteger(value) && (value as number) >= 0 && (value as number) < drinks.length) as number[])];
  if (!base.recipes.includes(0)) base.recipes.unshift(0);
  const listAt = (key: string, index: number): unknown => Array.isArray(raw[key]) ? raw[key][index] : undefined;
  base.wishCounts = drinks.map((_, index) => integerValue(listAt('wishCounts', index), 0, 0, 1e9));
  base.mastery = drinks.map((_, index) => integerValue(listAt('mastery', index), 0, 0, 10000));
  base.pourAttempts = drinks.map((_, index) => integerValue(listAt('pourAttempts', index), 0, 0, 1000000));
  base.pourHistory = drinks.map((_, index) => Array.isArray(raw.pourHistory) && Array.isArray(raw.pourHistory[index])
    ? raw.pourHistory[index].filter(value => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 4).slice(-10) as number[]
    : []);
  base.combo = integerValue(raw.combo, 0, 0, 1000);
  base.bestCombo = integerValue(raw.bestCombo, base.combo, 0, 1000);
  base.soundEnabled = raw.soundEnabled === true;
  base.claimed = Array.isArray(raw.claimed) ? [...new Set(raw.claimed.filter(value => Number.isInteger(value) && (value as number) >= 0 && (value as number) < missions.length) as number[])] : [];
  const currentTime = clock.now();
  base.last = numberValue(raw.last, currentTime, 0, currentTime + 60000);
  const maxId = { value: base.id };
  base.branches = (raw.branches as unknown[]).map((source, index) => {
    const src = source as UnknownRecord;
    const branch = createBranchState(index, random);
    branch.owned = index === 0 || src.owned === true;
    for (const key of ['served', 'lost', 'machine', 'marketing', 'decor'] as const) branch[key] = integerValue(src[key], 0, 0, 1e6);
    branch.rating = numberValue(src.rating, 76, 15, 99);
    branch.price = integerValue(src.price, 100, 80, 160);
    branch.earned = numberValue(src.earned, 0, 0);
    branch.spent = numberValue(src.spent, 0, 0);
    branch.buzz = numberValue(src.buzz, 0, 0, 1);
    branch.requests = integerValue(src.requests, 0, 0, 1e9);
    branch.arrival = numberValue(src.arrival, branch.arrival, -10, 120);
    branch.promo = 0;
    branch.promoCooldown = 0;
    branch.queue = Array.isArray(src.queue) ? src.queue.slice(0, 25).map(value => cleanOrder(value, maxId)).filter((value): value is NonNullable<typeof value> => value !== null) : [];
    branch.staff = [];
    if (Array.isArray(src.staff)) {
      for (const value of src.staff.slice(0, 12)) {
        if (!isRecord(value)) continue;
        const id = integerValue(value.id, maxId.value++, 1);
        maxId.value = Math.max(maxId.value, id + 1);
        branch.staff.push({ id, name: typeof value.name === 'string' ? value.name.slice(0, 36).replace(/[<>]/g, '') : `Barista ${id}`, skill: integerValue(value.skill, 1, 1, 5), pace: integerValue(value.pace, 2, 1, 5), wage: numberValue(value.wage, 1, 0, 1e6), exp: integerValue(value.exp, 0, 0, 1e9) });
      }
    }
    branch.jobs = [];
    const used = new Set<number>();
    if (Array.isArray(src.jobs)) {
      for (const value of src.jobs.slice(0, 15)) {
        if (!isRecord(value) || !Number.isInteger(value.wid) || !branch.staff.some(worker => worker.id === value.wid) || used.has(value.wid as number)) continue;
        const order = cleanOrder(value.order, maxId);
        if (!order) continue;
        used.add(value.wid as number);
        branch.jobs.push({ wid: value.wid as number, order, remaining: numberValue(value.remaining, 5, .05, 120) });
      }
    }
    return branch;
  });
  base.id = Math.max(base.id, maxId.value);
  if (!base.branches[base.selected]?.owned) base.selected = 0;
  base.finance = [];
  base.helpCooldown = 0;
  base.event = { type: 0, end: 0 };
  base.eventNext = 45;
  base.version = 8;
  return base;
}

export function packageSave(state: GameState, slot: number, exportedAt: string): SaveEnvelope {
  return { format: SAVE_FORMAT, schemaVersion: 1, gameVersion: buildInfo.version, exportedAt, slot: { number: slot, name: `Slot ${slot}` }, state };
}
