import { Game } from './Game';
import { CafeRenderer } from '../rendering/CafeRenderer';
import { UIManager } from '../ui/UIManager';

export class GameLoop {
  private frameId: number | null = null;
  private lastTime = performance.now();
  private uiAccumulator = 0;
  private saveAccumulator = 0;

  public constructor(private readonly game: Game, private readonly ui: UIManager, private readonly renderer: CafeRenderer, private readonly save: () => void) {}

  public start(): void {
    if (this.frameId !== null) return;
    this.lastTime = performance.now();
    this.frameId = requestAnimationFrame(time => this.frame(time));
  }

  public stop(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
  }

  private frame(now: number): void {
    this.frameId = requestAnimationFrame(time => this.frame(time));
    const deltaTime = Math.max(0, Math.min((now - this.lastTime) / 1000, 1));
    this.lastTime = now;
    if (!this.ui.isGameStarted() || this.ui.isSlotScreenOpen() || document.visibilityState !== 'visible') return;
    this.game.update(deltaTime);
    this.renderer.update(deltaTime);
    this.renderer.render();
    this.ui.workshop.updateFrame(now);
    this.uiAccumulator += deltaTime;
    this.saveAccumulator += deltaTime;
    if (this.uiAccumulator > .35) { this.ui.render(); this.uiAccumulator = 0; }
    if (this.saveAccumulator > 5) { this.save(); this.saveAccumulator = 0; }
  }
}
