import type { RandomSource, TimeSource } from '../core/types';
import { LEGACY_KEY, OLDER_SLOT_PREFIX, OLDEST_SLOT_PREFIX, PREVIOUS_SLOT_PREFIX, SLOT_COUNT, SLOT_PREFIX } from '../data/balance';
import { packageSave, normalizeState, parseSaveText } from './SaveValidator';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function safeGet(storage: StorageLike | null, key: string): string | null {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

export function safeSet(storage: StorageLike | null, key: string, value: string): boolean {
  try { storage?.setItem(key, value); return !!storage; } catch { return false; }
}

export function migrateLegacy(storage: StorageLike | null, random: RandomSource, clock: TimeSource): void {
  for (let slot = 1; slot <= SLOT_COUNT; slot += 1) {
    const currentKey = `${SLOT_PREFIX}${slot}`;
    if (safeGet(storage, currentKey)) continue;
    const previous = safeGet(storage, `${PREVIOUS_SLOT_PREFIX}${slot}`) ?? safeGet(storage, `${OLDER_SLOT_PREFIX}${slot}`) ?? safeGet(storage, `${OLDEST_SLOT_PREFIX}${slot}`);
    if (!previous) continue;
    try {
      safeSet(storage, currentKey, JSON.stringify(packageSave(normalizeState(parseSaveText(previous), random, clock), slot, new Date(clock.now()).toISOString())));
    } catch {
      // Invalid legacy data is left untouched and shown as unavailable by the slot UI.
    }
  }
  if (safeGet(storage, `${SLOT_PREFIX}1`)) return;
  const legacy = safeGet(storage, LEGACY_KEY);
  if (!legacy) return;
  try {
    safeSet(storage, `${SLOT_PREFIX}1`, JSON.stringify(packageSave(normalizeState(parseSaveText(legacy), random, clock), 1, new Date(clock.now()).toISOString())));
  } catch {
    // Invalid legacy data is never deleted or overwritten.
  }
}
