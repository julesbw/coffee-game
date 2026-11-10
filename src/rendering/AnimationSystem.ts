export class AnimationSystem {
  private elapsed = 0;

  public update(deltaTime: number): void {
    this.elapsed += deltaTime;
  }

  public time(): number {
    return this.elapsed;
  }
}
