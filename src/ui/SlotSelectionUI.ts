import { Game } from '../core/Game';
import { money } from '../core/GameState';
import { SLOT_COUNT } from '../data/balance';
import { SaveManager } from '../persistence/SaveManager';
import type { GameState } from '../core/types';
import { UIManager } from './UIManager';

export class SlotSelectionUI {
  private pendingImportSlot: number | null = null;
  private pendingAction: (() => void) | null = null;

  public constructor(private readonly game: Game, private readonly save: SaveManager, private readonly ui: UIManager, private readonly document: Document) {}

  public bind(): void {
    this.element('slot-list').addEventListener('click', event => { const target = (event.target as HTMLElement).closest('button'); if (!target) return; if (target.dataset.slotPlay) { this.startSlot(Number(target.dataset.slotPlay)); return; } if (target.dataset.slotImport) { this.startImport(Number(target.dataset.slotImport)); return; } if (target.dataset.slotExport) { this.downloadSlot(Number(target.dataset.slotExport)); return; } if (target.dataset.slotDelete) this.deleteSlot(Number(target.dataset.slotDelete)); });
    this.element('slot-file').addEventListener('change', event => { const input = event.target as HTMLInputElement; const file = input.files?.[0]; const slot = this.pendingImportSlot; this.pendingImportSlot = null; if (file && slot) void this.importFile(file, slot); });
    this.element('slot-confirm-cancel').addEventListener('click', () => this.closeConfirm()); this.element('slot-confirm-accept').addEventListener('click', () => { const action = this.pendingAction; this.closeConfirm(); action?.(); }); this.element('slot-confirm').addEventListener('click', event => { if (event.target === this.element('slot-confirm')) this.closeConfirm(); }); this.element('resume-game').addEventListener('click', () => this.closeSlots()); this.element('open-slots').addEventListener('click', () => this.openSlots()); this.element('export-current').addEventListener('click', () => { const slot = this.ui.getActiveSlot(); if (slot !== null) { this.downloadSlot(slot); this.ui.showToast(`💾 Respaldo JSON del Slot ${slot} descargado.`); } });
  }

  public initialize(): void { this.renderSlots(); this.ui.setSlotting(true); }

  public openSlots(): void { this.ui.workshop.setDesktopFocus(false, false); if (this.ui.isGameStarted()) this.saveCurrent(); this.ui.setSlotting(true); this.renderSlots(); this.text('slot-feedback', 'Puedes continuar, importar o empezar una partida distinta.'); }
  public closeSlots(): void { if (!this.ui.isGameStarted()) return; this.ui.setSlotting(false); this.ui.render(); }

  public saveCurrent(): boolean {
    const slot = this.ui.getActiveSlot(); if (slot === null) return false;
    this.game.markSaved(); const ok = this.save.save(slot, this.game.getStateForSave()); this.text('save-status', ok ? `✓ Guardado automáticamente · Slot ${slot}` : '⚠️ No se pudo guardar. Descarga un respaldo JSON.'); return ok;
  }

  private startSlot(slot: number): void {
    const status = this.save.readStatus(slot); if (status && 'invalid' in status) { this.text('slot-feedback', 'No se puede abrir esta partida: el guardado está dañado.'); return; }
    if (this.ui.isGameStarted()) { if (this.game.getManual()) this.game.cancelManual(); this.saveCurrent(); }
    const stored = status ? this.save.load(slot) : null;
    if (status && !('invalid' in status) && !stored) { this.text('slot-feedback', 'No se pudo leer esta partida sin modificarla.'); return; }
    if (stored) { this.game.setState(stored); this.game.applyOfflineProgress(); } else this.game.startNew();
    this.game.ensureInitialOrder(); this.ui.setActiveSlot(slot); this.ui.setGameStarted(true); this.saveCurrent(); this.closeSlots(); this.ui.showToast(stored ? '🌿 Bienvenido de vuelta a tu cafetería.' : `☕ ¡Nueva cafetería! Tu progreso se guardará en el Slot ${slot}.`); this.ui.render();
  }

  private startImport(slot: number): void { this.pendingImportSlot = slot; const input = this.element('slot-file') as HTMLInputElement; input.value = ''; input.click(); }

  private async importFile(file: File, slot: number): Promise<void> {
    if (file.size > 2 * 1024 * 1024) { this.text('slot-feedback', 'El archivo supera el límite de 2 MB.'); return; }
    let state: GameState;
    try { state = this.save.parseImport(await file.text()); } catch (error) { this.text('slot-feedback', `⚠️ ${error instanceof Error ? error.message : 'No se pudo leer la partida.'}`); return; }
    const apply = (): void => { if (!this.save.save(slot, state)) { this.text('slot-feedback', 'No se pudo guardar el JSON en este navegador.'); return; } this.text('slot-feedback', `✓ Partida importada al Slot ${slot}. Ya puedes continuarla.`); this.renderSlots(); if (this.ui.getActiveSlot() === slot) { this.ui.setGameStarted(false); this.ui.setActiveSlot(null); this.game.cancelManual(); } };
    if (this.save.readStatus(slot)) this.askConfirm('¿Reemplazar el Slot ' + slot + '?', 'Ya existe una partida en ese slot. Importar el JSON la reemplazará. Descarga un respaldo antes de continuar.', apply); else apply();
  }

  private downloadSlot(slot: number): void {
    if (this.ui.getActiveSlot() === slot) this.saveCurrent();
    const json = this.ui.getActiveSlot() === slot ? this.save.export(slot, this.game.getStateForSave()) : this.save.export(slot);
    if (!json) { this.text('slot-feedback', 'No se encontró una partida válida que exportar.'); return; }
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' }); const url = URL.createObjectURL(blob); const link = this.document.createElement('a'); link.href = url; link.download = `cafe-imperio-slot-${slot}-${new Date().toISOString().slice(0, 10)}.json`; this.document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 3000); this.text('slot-feedback', `✓ Descarga iniciada para el Slot ${slot}. Guarda el archivo JSON en un lugar seguro.`);
  }

  private deleteSlot(slot: number): void { this.askConfirm(`¿Borrar el Slot ${slot}?`, 'Esta operación elimina el guardado local de ese slot. Primero exporta un JSON si quieres conservarlo.', () => { if (!this.save.delete(slot)) { this.text('slot-feedback', 'No pude eliminar el slot del navegador.'); return; } if (this.ui.getActiveSlot() === slot) { this.ui.setActiveSlot(null); this.ui.setGameStarted(false); } this.renderSlots(); this.text('slot-feedback', `Slot ${slot} borrado de este navegador.`); }); }

  private renderSlots(): void {
    this.element('slot-list').innerHTML = Array.from({ length: SLOT_COUNT }, (_, index) => { const slot = index + 1; const status = this.save.readStatus(slot); const exists = !!status && !('invalid' in status); const description = status && 'invalid' in status ? '⚠️ Este slot contiene datos dañados. Puedes reemplazarlo importando un respaldo.' : exists ? `${money((status as { money: number }).money)} · ${(status as { shops: number }).shops}/5 sucursales · ${(status as { served: number }).served} pedidos atendidos` : 'Tu nueva cafetería comienza aquí. Sin progreso todavía.'; const date = exists ? (status as { date: Date | null }).date : null; const dateText = date ? date.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : ''; return `<div class="slot-card ${exists ? 'filled' : ''}"><div class="slot-info"><b>${exists ? '🌿' : '🫘'} Slot ${slot}${this.ui.getActiveSlot() === slot ? ' · ACTIVO' : ''}</b><small>${description}</small>${dateText ? `<small>Último guardado: ${dateText}</small>` : ''}</div><div class="slot-actions"><button class="btn ${exists ? 'dark' : ''}" data-slot-play="${slot}" ${status && 'invalid' in status ? 'disabled' : ''}>${exists ? '▶ Continuar' : '＋ Nueva partida'}</button><button class="btn subtle" data-slot-import="${slot}">⬆ Importar</button>${exists ? `<button class="btn subtle" data-slot-export="${slot}">⬇ Exportar</button><button class="btn warning" data-slot-delete="${slot}">Borrar</button>` : ''}</div></div>`; }).join(''); (this.element('resume-game') as HTMLButtonElement).hidden = !this.ui.isGameStarted();
  }

  private askConfirm(title: string, message: string, action: () => void): void { this.pendingAction = action; this.text('slot-confirm-title', title); this.text('slot-confirm-text', message); this.element('slot-confirm').hidden = false; (this.element('slot-confirm-cancel') as HTMLButtonElement).focus(); }
  private closeConfirm(): void { this.pendingAction = null; this.element('slot-confirm').hidden = true; }
  private element(id: string): HTMLElement { const element = this.document.getElementById(id); if (!element) throw new Error(`Falta el elemento #${id}.`); return element; }
  private text(id: string, value: string): void { this.element(id).textContent = value; }
}
