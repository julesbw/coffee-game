export class CharacterRenderer {
  public constructor(private readonly context: CanvasRenderingContext2D) {}

  public drawPlant(x: number, y: number, scale = 1): void {
    this.rect(x - 10 * scale, y - 2 * scale, 20 * scale, 3 * scale, '#76533f');
    this.rect(x - 7 * scale, y, 14 * scale, 18 * scale, '#bd8257');
    this.rect(x - 9 * scale, y + 12 * scale, 18 * scale, 4 * scale, '#8f5c40');
    this.rect(x - scale, y - 35 * scale, 3 * scale, 36 * scale, '#55734e');
    for (const [dx, dy, color] of [[-11, -28, '#5f8b5d'], [5, -33, '#7caa6f'], [-15, -17, '#4f7853'], [9, -19, '#7fa96d'], [2, -43, '#719c60']] as const) {
      this.rect(x + dx * scale, y + dy * scale, 13 * scale, 7 * scale, color);
      this.rect(x + (dx + 3) * scale, y + (dy - 4) * scale, 7 * scale, 12 * scale, color);
    }
  }

  public drawPerson(x: number, y: number, id: number, staff: boolean, walking: boolean, bubble: string, time: number): void {
    const palettes = ['#db9e74', '#9e6d52', '#efbd8e', '#b57d59', '#d8a985', '#8d573e'];
    const tops = ['#a5a4c7', '#b8837d', '#85a7ac', '#c1a375', '#bba0a6', '#8b9d76'];
    const skin = palettes[id % palettes.length] ?? palettes[0] ?? '#db9e74';
    const hair = ['#4b322b', '#312722', '#a4774b', '#563a2d', '#44382f'][id % 5] ?? '#4b322b';
    const top = staff ? '#54745e' : tops[id % tops.length] ?? tops[0] ?? '#a5a4c7';
    const ax = Math.round(x);
    const ay = Math.round(y + (walking ? Math.sin(time * 13 + id) * 1.8 : 0));
    this.rect(ax - 9, ay + 1, 19, 3, '#664b3833');
    this.rect(ax - 7, ay - 6, 5, 8, '#433a34');
    this.rect(ax + 3, ay - 6, 5, 8, '#433a34');
    this.rect(ax - 9, ay - 23, 18, 17, top);
    this.rect(ax - 12, ay - 21, 4, 11, skin);
    this.rect(ax + 8, ay - 21, 4, 11, skin);
    this.rect(ax - 7, ay - 36, 14, 14, skin);
    this.rect(ax - 8, ay - 38, 16, 6, hair);
    this.rect(ax - 7, ay - 35, 4, 3, hair);
    this.rect(ax + 4, ay - 35, 4, 3, hair);
    this.rect(ax - 4, ay - 29, 2, 2, '#3f302b');
    this.rect(ax + 3, ay - 29, 2, 2, '#3f302b');
    this.rect(ax - 1, ay - 26, 3, 1, '#a86d5d');
    if (staff) {
      this.rect(ax - 6, ay - 21, 12, 13, '#efe0c1');
      this.rect(ax - 7, ay - 39, 14, 3, '#f2d9b9');
    }
    if (bubble) {
      this.rect(ax - 9, ay - 53, 18, 12, '#fff8e4');
      this.rect(ax - 8, ay - 51, 16, 8, '#fff8e4');
      this.text(bubble, ax, ay - 45, 9, '#63412f', 'center');
      this.rect(ax - 1, ay - 41, 3, 4, '#fff8e4');
    }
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
