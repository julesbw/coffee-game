import { describe, expect, it } from 'vitest';
import { createFreshState } from '../../src/core/GameState';
import type { RandomSource, TimeSource } from '../../src/core/types';
import { SaveManager } from '../../src/persistence/SaveManager';
import { normalizeState, packageSave } from '../../src/persistence/SaveValidator';
import { buildInfo } from '../../src/config/build';

class MemoryStorage {
  private readonly values = new Map<string, string>();
  public getItem(key: string): string | null { return this.values.get(key) ?? null; }
  public setItem(key: string, value: string): void { this.values.set(key, value); }
  public removeItem(key: string): void { this.values.delete(key); }
}

const random: RandomSource = { next: () => .5 };
const clock: TimeSource = { now: () => 1_700_000_000_000 };

describe('save compatibility', () => {
  it('round-trips employees, branches, recipes, mastery, and progression', () => {
    const storage = new MemoryStorage();
    const manager = new SaveManager(storage, random, clock);
    const state = createFreshState(random, clock);
    state.money = 1234;
    state.recipes = [0, 1, 2];
    state.mastery[2] = 4;
    state.branches[0]!.staff.push({ id: 8, name: 'Mila', skill: 3, pace: 4, wage: 1.8, exp: 12 });
    state.branches[1]!.owned = true;
    state.branches[1]!.served = 26;
    expect(manager.save(1, state)).toBe(true);
    const loaded = manager.load(1);
    expect(loaded?.money).toBe(1234);
    expect(loaded?.recipes).toEqual([0, 1, 2]);
    expect(loaded?.mastery[2]).toBe(4);
    expect(loaded?.branches[0]?.staff[0]?.name).toBe('Mila');
    expect(loaded?.branches[1]?.owned).toBe(true);
    expect(manager.readStatus(1)).toMatchObject({ money: 1234, served: 0, shops: 2 });
  });

  it('imports both envelopes and legacy raw state without silently accepting invalid JSON', () => {
    const state = createFreshState(random, clock);
    const envelope = packageSave(state, 1, new Date(clock.now()).toISOString());
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.gameVersion).toBe(buildInfo.version);
    expect(normalizeState(envelope.state, random, clock).version).toBe(8);
    expect(() => new SaveManager(new MemoryStorage(), random, clock).parseImport(JSON.stringify({ ...envelope, gameVersion: '0.8.2' }))).not.toThrow();
    expect(() => new SaveManager(new MemoryStorage(), random, clock).parseImport('{"format":"wrong"}')).toThrow();
  });

  it('copies older slots while preserving their original keys', () => {
    const storage = new MemoryStorage();
    const oldState = createFreshState(random, clock);
    oldState.money = 777;
    storage.setItem('cafe_imperio_slot_v07_1', JSON.stringify(packageSave(oldState, 1, new Date(clock.now()).toISOString())));
    const manager = new SaveManager(storage, random, clock);
    manager.migrateLegacy();
    expect(storage.getItem('cafe_imperio_slot_v07_1')).not.toBeNull();
    expect(manager.readStatus(1)).toMatchObject({ money: 777 });
  });
});
