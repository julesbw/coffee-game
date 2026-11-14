import { Game } from '../core/Game';
import type { UpgradeKey } from '../core/types';
import { UIManager } from './UIManager';
import { SlotSelectionUI } from './SlotSelectionUI';

export class InputManager {
  private spaceBrewHeld = false;
  private pendingDismiss: { branch: number; id: number } | null = null;

  public constructor(private readonly game: Game, private readonly ui: UIManager, private readonly slots: SlotSelectionUI, private readonly document: Document) {}

  public bind(): void {
    this.element('bottle-list').addEventListener('click', event => { const button = (event.target as HTMLElement).closest<HTMLElement>('[data-bottle]'); if (button?.dataset.bottle) { this.game.selectBottle(button.dataset.bottle); this.ui.render(); } });
    this.element('pour-hold').addEventListener('pointerdown', event => { const pointer = event as PointerEvent; if (pointer.button !== undefined && pointer.button !== 0) return; event.preventDefault(); this.game.beginPour(); this.ui.render(); });
    this.document.addEventListener('pointerup', () => { this.game.endPour(); this.ui.render(); }); this.document.addEventListener('pointercancel', () => { this.game.endPour(); this.ui.render(); }); window.addEventListener('blur', () => { if (this.spaceBrewHeld) { this.spaceBrewHeld = false; this.game.endPour(); } else if (this.game.getManual()?.phase === 'pour') this.game.endPour(); this.ui.render(); });
    this.element('quick-prep').addEventListener('click', () => { this.game.quickPrep(); this.ui.render(); }); this.element('sound-toggle').addEventListener('click', () => { this.game.toggleSound(); this.slots.saveCurrent(); this.ui.render(); });
    this.element('branches').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-branch]'); if (target?.dataset.branch) { const index = Number(target.dataset.branch); if (this.game.getState().branches[index]?.owned) this.game.selectBranch(index); else this.game.unlockBranch(index); this.ui.render(); } });
    this.element('roster').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-dismiss], [data-train]'); if (!target) return; if (target.dataset.dismiss) { this.openDismiss(Number(target.dataset.dismiss)); return; } if (target.dataset.train) { this.game.train(Number(target.dataset.train)); this.ui.render(); } });
    this.element('upgrades').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-upgrade]'); if (target?.dataset.upgrade) { this.game.upgrade(target.dataset.upgrade as UpgradeKey); this.ui.render(); } }); this.element('recipes').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-recipe]'); if (target?.dataset.recipe) { this.game.buyRecipe(Number(target.dataset.recipe)); this.ui.render(); } }); this.element('milestones').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-mission]'); if (target?.dataset.mission) { this.game.claimMission(Number(target.dataset.mission)); this.ui.render(); } });
    this.element('price').addEventListener('input', event => { this.game.setPrice(Number((event.target as HTMLInputElement).value)); this.ui.render(); }); this.element('price').addEventListener('change', () => { this.ui.showToast('🏷️ Nuevos precios aplicados. Observa cómo cambia la demanda.'); this.ui.render(); });
    this.element('hire').addEventListener('click', () => { this.game.hire(); this.ui.render(); }); this.element('manual-btn').addEventListener('click', () => { this.game.beginManual(); this.ui.render(); }); this.element('promo-btn').addEventListener('click', () => { this.game.promotion(); this.ui.render(); }); this.element('rescue').addEventListener('click', () => { this.game.rescue(); this.ui.render(); }); this.element('stop').addEventListener('click', event => { if ((event as MouseEvent).detail > 1) return; this.game.stopNeedle(); this.ui.render(); }); this.element('cancel').addEventListener('click', () => { this.game.cancelManual(); this.ui.render(); }); this.element('desktop-serve').addEventListener('click', () => { this.game.beginManual(); this.ui.render(); });
    this.element('dismiss-cancel').addEventListener('click', () => this.closeDismiss()); this.element('dismiss-modal').addEventListener('click', event => { if (event.target === this.element('dismiss-modal')) this.closeDismiss(); }); this.element('dismiss-confirm').addEventListener('click', () => { const pending = this.pendingDismiss; this.closeDismiss(); if (pending) this.game.dismiss(pending.id, pending.branch); this.ui.render(); });
    this.element('focus-toggle').addEventListener('click', () => this.ui.workshop.setDesktopFocus(!this.ui.workshop.isDesktopFocus(), true)); this.element('desk-minimize').addEventListener('click', () => this.ui.workshop.setDesktopFocus(false, true)); this.element('focus-backdrop').addEventListener('click', () => this.ui.workshop.setDesktopFocus(false, true)); window.addEventListener('resize', () => { if (!this.ui.workshop.desktopCapable() && this.ui.workshop.isDesktopFocus()) this.ui.workshop.setDesktopFocus(false, true); }); this.element('desktop-toolbar').addEventListener('click', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-jump]'); if (target?.dataset.jump) this.document.getElementById(target.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    this.document.addEventListener('keydown', event => this.keyDown(event)); this.document.addEventListener('keyup', event => this.keyUp(event));
  }

  private keyDown(event: KeyboardEvent): void {
    const blocked = this.hotkeysBlocked(event);
    if (event.code === 'Space' && (this.spaceBrewHeld || (!blocked && !!this.game.getManual()))) {
      event.preventDefault(); if (event.repeat || this.spaceBrewHeld) return; this.spaceBrewHeld = true; if (this.game.getManual()?.phase === 'pour') this.game.beginPour(); else this.game.stopNeedle(); this.ui.render(); return;
    }
    if (blocked) return;
    if (event.code === 'Escape' && this.pendingDismiss) { event.preventDefault(); this.closeDismiss(); return; }
    if (event.code === 'Escape' && this.game.getManual()) { event.preventDefault(); if (this.ui.workshop.isDesktopFocus()) this.ui.workshop.setDesktopFocus(false, true); else this.game.cancelManual(); this.ui.render(); return; }
    if (event.repeat) return;
    if (event.code === 'KeyF' && this.game.getManual() && this.ui.workshop.desktopCapable()) { event.preventDefault(); this.ui.workshop.setDesktopFocus(!this.ui.workshop.isDesktopFocus(), true); return; }
    if (event.code === 'KeyN' && !this.game.getManual() && this.ui.isGameStarted()) { event.preventDefault(); this.game.beginManual(); this.ui.render(); return; }
    const session = this.game.getManual(); if (!session) return;
    if (session.phase === 'pour' && event.code.startsWith('Digit') && event.code.length === 6) { const index = Number(event.code.slice(-1)); const button = this.element('bottle-list').querySelectorAll<HTMLElement>('[data-bottle]')[index - 1]; if (button?.dataset.bottle) { event.preventDefault(); this.game.selectBottle(button.dataset.bottle); this.ui.render(); } return; }
    if (event.code === 'KeyQ' && session.phase === 'pour' && !(this.element('quick-prep') as HTMLButtonElement).hidden) { event.preventDefault(); this.game.quickPrep(); this.ui.render(); return; }
    if (event.code === 'Enter' && session.phase === 'finish' && (event.target as HTMLElement).tagName !== 'BUTTON') { event.preventDefault(); this.game.stopNeedle(); this.ui.render(); }
  }

  private keyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space') return;
    if (this.spaceBrewHeld || (!this.hotkeysBlocked(event) && !!this.game.getManual())) { event.preventDefault(); const wasHeld = this.spaceBrewHeld; this.spaceBrewHeld = false; if (wasHeld && this.game.getManual()?.phase === 'pour') { this.game.endPour(); this.ui.render(); } }
  }

  private hotkeysBlocked(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null;
    return event.altKey || event.ctrlKey || event.metaKey || this.ui.isSlotScreenOpen() || !this.element('dismiss-modal').hasAttribute('hidden') || !this.element('slot-confirm').hasAttribute('hidden') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '') || !!target?.isContentEditable;
  }

  private openDismiss(id: number): void { const branch = this.game.getState().selected; const worker = this.game.getState().branches[branch]?.staff.find(item => item.id === id); if (!worker) return; this.pendingDismiss = { branch, id }; this.text('dismiss-heading', `¿Despedir a ${worker.name}?`); this.text('dismiss-description', 'El barista dejará de cobrar su salario. Los pedidos que estuviera preparando volverán a la fila.'); this.text('dismiss-details', `Liquidación: ${this.game.formatMoney(Math.round(worker.wage * 45))} · Ahorras ${this.game.formatMoney(worker.wage * 60)}/min en nómina · La capacidad de atención bajará.`); this.element('dismiss-modal').removeAttribute('hidden'); (this.element('dismiss-cancel') as HTMLButtonElement).focus(); }
  private closeDismiss(): void { this.pendingDismiss = null; this.element('dismiss-modal').setAttribute('hidden', ''); }
  private element(id: string): HTMLElement { const element = this.document.getElementById(id); if (!element) throw new Error(`Falta el elemento #${id}.`); return element; }
  private text(id: string, value: string): void { this.element(id).textContent = value; }
}
