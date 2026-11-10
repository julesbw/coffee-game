export type Unsubscribe = () => void;

export class EventBus<Events extends object> {
  private readonly listeners = new Map<keyof Events, Set<(payload: never) => void>>();

  on<Key extends keyof Events>(event: Key, listener: (payload: Events[Key]) => void): Unsubscribe {
    let eventListeners = this.listeners.get(event) as Set<(payload: Events[Key]) => void> | undefined;
    if (!eventListeners) {
      eventListeners = new Set<(payload: Events[Key]) => void>();
      this.listeners.set(event, eventListeners as Set<(payload: never) => void>);
    }
    eventListeners.add(listener);
    return () => eventListeners?.delete(listener);
  }

  emit<Key extends keyof Events>(event: Key, payload: Events[Key]): void {
    const eventListeners = this.listeners.get(event) as Set<(payload: Events[Key]) => void> | undefined;
    eventListeners?.forEach(listener => listener(payload));
  }
}

export interface GameEvents {
  toast: string;
  changed: void;
  sound: 'good' | 'bad' | 'perfect';
  sessionEnded: { reason: 'completed' | 'cancelled' | 'timeout' };
  visual: { type: 'leaving' | 'angry'; x: number; y: number; seed: number; letter?: string };
}
