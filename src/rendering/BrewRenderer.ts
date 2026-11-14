import type { BrewSession } from '../barista/types';
import { currentNeedlePhase } from '../barista/RecipeSystem';

export class BrewRenderer {
  private readonly context: CanvasRenderingContext2D;

  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('No se pudo obtener el contexto Canvas de la taza.');
    this.context = context;
    this.context.imageSmoothingEnabled = false;
  }

  public render(session: BrewSession, now: number): void {
    const width = 160; const height = 220; const bottom = 192; const cupHeight = 143; const x = 38; const cupWidth = 84;
    this.rect(0, 0, width, height, '#f3dbb8');
    for (let index = 0; index < 12; index += 1) this.rect((index * 37) % 154, 25 + (index * 17) % 165, 2, 2, '#dfbb91');
    this.rect(22, 200, 116, 8, '#d4b08a'); this.rect(26, 208, 108, 3, '#af8058');
    this.rect(115, 79, 26, 10, '#ac7b5f'); this.rect(133, 86, 10, 63, '#ac7b5f'); this.rect(115, 146, 26, 10, '#ac7b5f'); this.rect(121, 93, 13, 50, '#f3dbb8');
    this.rect(34, 41, 94, 158, '#815840'); this.rect(x, 45, cupWidth, 148, '#fbf0d9');
    let filled = 0;
    for (const layer of session.layers) { const amount = Math.min(layer.amount, Math.max(0, 100 - filled)); const level = cupHeight * amount / 100; filled += amount; this.rect(x + 4, bottom - cupHeight * filled / 100, cupWidth - 8, level, layer.color); this.rect(x + 4, bottom - cupHeight * filled / 100, cupWidth - 8, 2, '#ffffff23'); }
    if (session.phase === 'pour') {
      const current = session.plan[session.pourIndex];
      if (current) {
        const amount = Math.min(session.currentPour, Math.max(0, 100 - filled)); const level = cupHeight * amount / 100; this.rect(x + 4, bottom - cupHeight * (filled + amount) / 100, cupWidth - 8, level, current.color); const target = filled + current.amount; const targetY = bottom - cupHeight * Math.min(100, target) / 100; for (let bottleX = 21; bottleX < 137; bottleX += 7) this.rect(bottleX, targetY, 4, 2, '#edb64d'); this.rect(10, targetY - 6, 14, 13, '#ffebaf'); this.text('▶', 17, targetY + 3, 11, '#8d612c', 'center');
        const nozzleX = 80 + (session.wobble || 0) * 23; this.rect(nozzleX - 11, 13, 22, 7, '#755441'); this.rect(nozzleX - 7, 20, 14, 6, '#4b342a'); if (session.pouring) { const liquidTop = bottom - cupHeight * (filled + amount) / 100; this.rect(nozzleX - 3, 26, 6, Math.max(3, liquidTop - 26), current.color); this.rect(nozzleX - 2, 28, 2, Math.max(2, liquidTop - 29), '#ffffff45'); } else this.rect(nozzleX - 2, 26, 4, 4, current.color);
      }
    } else { this.rect(70, 15, 20, 4, '#7d5942'); for (let index = 0; index < 3; index += 1) { const steamY = 25 + index * 8 - Math.sin(now / 600 + index) * 4; this.rect(67 + index * 9, steamY, 3, 7, '#ead4b8'); } }
    this.rect(34, 41, 94, 4, '#664330'); this.rect(34, 41, 6, 158, '#664330'); this.rect(122, 41, 6, 158, '#664330'); this.rect(34, 195, 94, 5, '#664330'); this.rect(42, 49, 5, 138, '#ffffff85'); this.rect(113, 49, 3, 138, '#dfb890aa'); const needle = currentNeedlePhase(session); this.text(session.phase === 'pour' ? `VERTIDO ${session.pourIndex + 1}/${session.plan.length}` : needle ? `${needle.label.toUpperCase()} ${session.needleIndex + 1}/${session.needlePhases.length}` : 'ACABADO', 80, 219, 9, '#7e5942', 'center');
  }

  private rect(x: number, y: number, width: number, height: number, color: string): void { this.context.fillStyle = color; this.context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height)); }
  private text(value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign): void { this.context.fillStyle = color; this.context.font = `bold ${size}px monospace`; this.context.textAlign = align; this.context.fillText(value, Math.round(x), Math.round(y)); }
}
