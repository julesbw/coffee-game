import type { GameState, RandomSource, SlotStatus, TimeSource } from '../core/types';
import { cloneState, systemClock, systemRandom } from '../core/GameState';
import { SLOT_COUNT, SLOT_PREFIX } from '../data/balance';
import { migrateLegacy, safeGet, safeSet, type StorageLike } from './SaveMigration';
import { normalizeState, packageSave, parseSaveText } from './SaveValidator';

interface StoredSlot {
  raw: Record<string, unknown>;
  state: GameState;
}

export class SaveManager {
  public constructor(
    private readonly storage: StorageLike | null,
    private readonly random: RandomSource = systemRandom,
    private readonly clock: TimeSource = systemClock,
  ) {}

  public migrateLegacy(): void {
    migrateLegacy(this.storage, this.random, this.clock);
  }

  public save(slot: number, state: GameState): boolean {
    const payload = JSON.stringify(packageSave(cloneState(state), slot, new Date(this.clock.now()).toISOString()));
    return safeSet(this.storage, `${SLOT_PREFIX}${slot}`, payload);
  }

  public load(slot: number): GameState | null {
    const stored = this.read(slot);
    return stored ? normalizeState(stored.state, this.random, this.clock) : null;
  }

  public readStatus(slot: number): SlotStatus {
    const raw = safeGet(this.storage, `${SLOT_PREFIX}${slot}`);
    if (!raw) return null;
    try {
      const stored = this.read(slot);
      if (!stored) return { invalid: true };
      return { money: stored.state.money, served: stored.state.totalServed, shops: stored.state.branches.filter(branch => branch.owned).length, date: raw ? this.exportDate(raw) : null };
    } catch {
      return { invalid: true };
    }
  }

  public listStatuses(): SlotStatus[] {
    return Array.from({ length: SLOT_COUNT }, (_, index) => this.readStatus(index + 1));
  }

  public parseImport(text: string): GameState {
    return normalizeState(parseSaveText(text), this.random, this.clock);
  }

  public export(slot: number, state?: GameState): string | null {
    const source = state ?? this.load(slot);
    if (!source) return null;
    return JSON.stringify(packageSave(source, slot, new Date(this.clock.now()).toISOString()), null, 2);
  }

  public hasValidSave(slot: number): boolean {
    return this.readStatus(slot) !== null && !(this.readStatus(slot) as { invalid?: boolean }).invalid;
  }

  public delete(slot: number): boolean {
    try {
      this.storage?.removeItem(`${SLOT_PREFIX}${slot}`);
      return !!this.storage;
    } catch {
      return false;
    }
  }

  private read(slot: number): StoredSlot | null {
    const rawText = safeGet(this.storage, `${SLOT_PREFIX}${slot}`);
    if (!rawText) return null;
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    return { raw: parsed, state: normalizeState(parseSaveText(rawText), this.random, this.clock) };
  }

  private exportDate(raw: string): Date | null {
    const parsed = JSON.parse(raw) as { exportedAt?: unknown };
    const date = typeof parsed.exportedAt === 'string' ? new Date(parsed.exportedAt) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
  }
}
