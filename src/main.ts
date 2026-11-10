import { Game } from './core/Game';
import { GameLoop } from './core/GameLoop';
import { SaveManager } from './persistence/SaveManager';
import { CafeRenderer } from './rendering/CafeRenderer';
import { InputManager } from './ui/InputManager';
import { SlotSelectionUI } from './ui/SlotSelectionUI';
import { UIManager } from './ui/UIManager';

function browserStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

const game = new Game();
const save = new SaveManager(browserStorage());
save.migrateLegacy();
const ui = new UIManager(game, document);
const slots = new SlotSelectionUI(game, save, ui, document);
const input = new InputManager(game, ui, slots, document);
const scene = document.getElementById('scene');
if (!(scene instanceof HTMLCanvasElement)) throw new Error('Falta el Canvas principal de la cafetería.');
const renderer = new CafeRenderer(scene, game);
const loop = new GameLoop(game, ui, renderer, () => { slots.saveCurrent(); });

slots.bind();
input.bind();
ui.render();
slots.initialize();
loop.start();

window.addEventListener('beforeunload', () => slots.saveCurrent());
window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') slots.saveCurrent(); });

declare global {
  interface Window {
    __cafeDebug?: {
      game: Game;
      save: SaveManager;
      ui: UIManager;
      slots: SlotSelectionUI;
    };
  }
}

window.__cafeDebug = { game, save, ui, slots };
