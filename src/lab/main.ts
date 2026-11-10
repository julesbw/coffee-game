import './styles.css';
import { BaristaLabEngine } from './LabEngine';
import { BaristaLabUI } from './LabUI';

const engine = new BaristaLabEngine();
const ui = new BaristaLabUI(engine, document);
ui.mount();

declare global {
  interface Window {
    __cafeLabDebug?: {
      engine: BaristaLabEngine;
      ui: BaristaLabUI;
    };
  }
}

window.__cafeLabDebug = { engine, ui };
