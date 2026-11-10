import type { CustomerOrder } from '../core/types';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { Game } from '../core/Game';
import { AnimationSystem } from './AnimationSystem';
import { CharacterRenderer } from './CharacterRenderer';

interface Visitor {
  id: number;
  x: number;
  y: number;
}

interface VisualEffect {
  type: 'leaving' | 'angry';
  x: number;
  y: number;
  seed: number;
  age: number;
  letter?: string;
}

export class CafeRenderer {
  private readonly context: CanvasRenderingContext2D;
  private readonly characters: CharacterRenderer;
  private readonly animation = new AnimationSystem();
  private readonly visitors = new Map<number, Visitor>();
  private readonly effects: VisualEffect[] = [];

  public constructor(canvas: HTMLCanvasElement, private readonly game: Game) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('No se pudo obtener el contexto Canvas de la cafetería.');
    this.context = context;
    this.context.imageSmoothingEnabled = false;
    this.characters = new CharacterRenderer(context);
    game.events.on('visual', effect => this.effects.push({ ...effect, age: 0 }));
  }

  public update(deltaTime: number): void {
    this.animation.update(deltaTime);
    for (const effect of this.effects) effect.age += deltaTime;
    while (this.effects.length && (this.effects[0]?.age ?? 0) >= 3.5) this.effects.shift();
  }

  public render(): void {
    const state = this.game.getState();
    const branch = state.branches[state.selected];
    const definition = branches[state.selected] ?? branches[0];
    if (!branch || !definition) return;
    const context = this.context;
    const time = this.animation.time();
    const [wall, floor, accent] = definition.palette;
    context.clearRect(0, 0, 480, 240);
    this.rect(0, 0, 480, 240, floor);
    this.rect(0, 0, 480, 94, wall);
    for (let x = 0; x < 480; x += 16) this.rect(x, 0, 1, 91, '#ffffff25');
    this.rect(0, 88, 480, 8, '#a77a55');
    this.rect(0, 96, 480, 5, '#f0daba');
    for (let y = 103; y < 240; y += 20) for (let x = (Math.floor(y / 20) % 2 ? -12 : 0); x < 490; x += 36) {
      this.rect(x, y, 34, 18, (Math.floor(x / 36) + Math.floor(y / 20)) % 2 === 0 ? '#f0dfc6' : '#e8d2b6');
      this.rect(x, y, 34, 1, '#b99e7b25');
    }
    const night = Math.sin(time / 120) > .65;
    this.rect(16, 12, 125, 71, '#8f6448'); this.rect(21, 17, 115, 61, night ? '#526d83' : accent);
    this.rect(26, 22, 105, 45, night ? '#657b91' : '#bcded7'); this.rect(30, 49, 25, 18, '#789a84'); this.rect(52, 54, 41, 13, '#6a957e'); this.rect(94, 48, 30, 19, '#759b80');
    this.rect(77, 19, 5, 57, '#f9e7cc'); this.rect(21, 44, 115, 4, '#f9e7cc'); this.rect(15, 80, 128, 5, '#bd9068');
    if (night) { this.rect(107, 27, 10, 10, '#f6e4a8'); for (let index = 0; index < 6; index += 1) this.rect(34 + index * 13, 25 + (index % 3) * 9, 2, 2, '#fff5ce'); }
    if (state.event.end > this.game.getElapsedSim() && state.event.type === 2) for (let index = 0; index < 22; index += 1) this.rect(25 + (index * 47 + time * 19) % 100, 20 + (index * 31 + time * 35) % 44, 1, 6, '#d5edf1');
    this.rect(157, 15, 169, 65, '#ad7e53'); this.rect(161, 19, 161, 57, '#302d2b'); this.rect(165, 23, 153, 49, '#3e3931'); this.text('C A F É   I M P E R I O', 242, 35, 10, '#f6d9a8', 'center'); this.rect(181, 44, 122, 1, '#a97c53'); this.text('E S P R E S S O    •    L A T T E', 242, 55, 7, '#f7edda', 'center'); this.text('HECHO CON CARIÑO', 242, 66, 7, '#d1b793', 'center');
    for (const x of [153, 330]) { this.rect(x, 0, 3, 22, '#765d4b'); this.rect(x - 9, 22, 21, 5, '#b68b5e'); this.rect(x - 13, 27, 29, 7, '#e4bc7e'); this.rect(x - 10, 34, 23, 4, '#f1d39966'); }
    this.rect(182, 85, 184, 8, '#b08a64'); for (let index = 0; index < 7; index += 1) { this.rect(188 + index * 24, 75, 10, 11, index % 3 === 0 ? '#a4aa86' : index % 3 === 1 ? '#d29d78' : '#8eaaa4'); this.rect(190 + index * 24, 72, 6, 4, '#e2c9aa'); }
    this.rect(45, 183, 92, 10, '#d2b18e'); this.rect(50, 177, 82, 11, '#9a694a'); this.rect(54, 193, 7, 23, '#6a4a3c'); this.rect(120, 193, 7, 23, '#6a4a3c'); this.rect(54, 171, 24, 6, '#efe4c2'); this.rect(61, 166, 11, 6, '#fff4e0'); this.rect(102, 170, 9, 7, '#bdb18e'); this.rect(105, 164, 3, 8, '#557e58'); this.rect(100, 160, 13, 7, '#749669'); this.rect(66, 219, 75, 9, '#dbbc91'); this.rect(78, 211, 53, 9, '#a47959');
    this.characters.drawPlant(21, 171, 1.1); this.characters.drawPlant(416, 142, .8); if (branch.decor >= 1) this.characters.drawPlant(151, 207, .65); if (branch.decor >= 2) { this.characters.drawPlant(445, 213, 1); this.rect(22, 91, 125, 3, '#d7a56f'); }
    this.rect(433, 113, 38, 115, '#855c41'); this.rect(438, 117, 28, 105, '#a7c7bd'); this.rect(442, 127, 20, 86, '#dce8d2'); this.rect(460, 172, 3, 3, '#916c4f'); this.rect(435, 114, 35, 5, '#c68b61'); this.text('OPEN', 453, 140, 8, '#6d8a61', 'center');
    for (let index = 0; index < Math.min(4, 1 + Math.floor(branch.machine / 2)); index += 1) { const x = 218 + index * 31; this.rect(x, 89, 26, 31, '#5a5854'); this.rect(x + 3, 93, 20, 9, '#87a09b'); this.rect(x + 9, 105, 9, 3, '#dec3a1'); this.rect(x + 8, 117, 12, 3, '#7e4c38'); }
    for (let index = 0; index < Math.min(5, branch.staff.length); index += 1) this.characters.drawPerson(202 + index * 31 + Math.sin(time * 2.5 + index) * 3, 133, index + 11, true, false, index === 0 && branch.jobs.length ? '☕' : '', time);
    this.characters.drawPerson(173, 131, 2, true, false, '', time);
    this.rect(163, 130, 218, 7, '#dfb48b'); this.rect(157, 136, 226, 58, '#9b6b4b'); this.rect(162, 140, 216, 45, '#b98561'); for (let x = 170; x < 377; x += 13) this.rect(x, 141, 4, 43, '#e2ae83'); this.rect(230, 151, 85, 27, '#f5e5c9'); this.rect(233, 154, 79, 21, '#f1dbc0'); this.text('CAFÉ IMPERIO', 272, 165, 10, '#775039', 'center'); this.rect(353, 121, 10, 9, '#f8ecd9'); this.rect(356, 117, 5, 4, '#fff4e3'); for (let index = 0; index < 3; index += 1) this.rect(357 + index * 2, 111 + Math.sin(time * 2 + index) * 2, 1, 5, '#fff4e1');
    this.drawQueue(branch.queue, time);
    branch.jobs.slice(0, 5).forEach((job, index) => this.characters.drawPerson(205 + index * 30, 217 + index % 2 * 2, job.order.id, false, false, '...', time));
    const session = this.game.getManual(); if (session && session.branch === state.selected) this.characters.drawPerson(295, 214, session.order.id, false, false, '☕', time);
    for (const effect of this.effects) {
      const x = effect.x + effect.age * 43;
      const y = effect.y + Math.sin(effect.age * 3) * 3;
      context.globalAlpha = Math.max(0, 1 - effect.age / 3.5);
      this.characters.drawPerson(x, y, effect.seed, false, true, effect.type === 'angry' ? '!' : effect.letter ?? '♥', time);
      context.globalAlpha = 1;
    }
    if (branch.staff.length > 5) { this.rect(334, 185, 35, 13, '#5c8164'); this.text(`+${branch.staff.length - 5}`, 351, 192, 8, '#fff7e5', 'center'); }
  }

  private drawQueue(orders: CustomerOrder[], time: number): void {
    orders.slice(0, 6).forEach((order, index) => {
      const existing = this.visitors.get(order.id) ?? { id: order.id, x: 465, y: 193 };
      this.visitors.set(order.id, existing);
      const targetX = 323 + index * 24;
      const targetY = 213 + index % 2 * 4;
      existing.x += (targetX - existing.x) * .045;
      existing.y += (targetY - existing.y) * .06;
      this.characters.drawPerson(existing.x, existing.y, order.id, false, Math.abs(existing.x - targetX) > 2, drinks[order.drink]?.letter ?? '?', time);
      const ratio = Math.max(0, Math.min(1, order.patience / order.maxPatience));
      this.rect(existing.x - 9, existing.y - 63, 18, 3, '#ecd8ba'); this.rect(existing.x - 9, existing.y - 63, Math.round(18 * ratio), 3, ratio < .33 ? '#c35e4e' : '#7eae79');
    });
    const ids = new Set(orders.map(order => order.id));
    for (const id of this.visitors.keys()) if (!ids.has(id)) this.visitors.delete(id);
  }

  private rect(x: number, y: number, width: number, height: number, color: string): void {
    this.context.fillStyle = color;
    this.context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
  }

  private text(value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign): void {
    this.context.fillStyle = color;
    this.context.font = `bold ${size}px monospace`;
    this.context.textAlign = align;
    this.context.textBaseline = 'middle';
    this.context.fillText(value, Math.round(x), Math.round(y));
  }
}
