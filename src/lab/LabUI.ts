import { currentNeedlePhase, customLabel, hasPour, makeNeedlePlan, makePourPlan } from '../barista/RecipeSystem';
import { drinks, brewIngredients } from '../data/recipes';
import { BrewRenderer } from '../rendering/BrewRenderer';
import { exportCsv, exportJson, makeExportPayload } from './Export';
import { BaristaLabEngine } from './LabEngine';
import { formatGradeDistribution } from './Statistics';
import type { LabAttempt, LabSettings, SimulationOptions } from './types';
import { LAB_TEMPLATE } from './template';

export class BaristaLabUI {
  private readonly engine: BaristaLabEngine;
  private readonly document: Document;
  private brewRenderer: BrewRenderer | null = null;
  private pointerPourHeld = false;
  private spacePourHeld = false;
  private feedback = 'Choose a drink to begin.';

  public constructor(engine: BaristaLabEngine, document: Document) {
    this.engine = engine;
    this.document = document;
  }

  public mount(): void {
    this.document.title = 'Café Imperio — Barista Lab';
    this.document.body.className = 'lab-body';
    this.document.body.innerHTML = LAB_TEMPLATE;
    const canvas = this.element('lab-canvas');
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Barista Lab canvas is missing.');
    this.brewRenderer = new BrewRenderer(canvas);
    this.populateDrinks();
    this.updateLayerOptions();
    this.bind();
    this.engine.subscribe(() => this.render());
    this.render();
    requestAnimationFrame(now => this.frame(now));
  }

  private bind(): void {
    this.element('lab-drink').addEventListener('change', () => { this.updateLayerOptions(); this.render(); });
    this.element('lab-band').addEventListener('input', () => this.renderTuningOutputs());
    this.element('lab-drift').addEventListener('input', () => this.renderTuningOutputs());
    this.element('lab-penalty').addEventListener('input', () => this.renderTuningOutputs());
    this.element('lab-sim-accuracy').addEventListener('input', () => this.renderSimulationAccuracy());
    this.element('lab-reset-tuning').addEventListener('click', () => this.resetTuning());
    this.element('lab-start').addEventListener('click', () => this.startAttempt());
    this.element('lab-simulate').addEventListener('click', () => this.runSimulation());
    this.element('lab-export-json').addEventListener('click', () => this.downloadResults('json'));
    this.element('lab-export-csv').addEventListener('click', () => this.downloadResults('csv'));
    this.element('lab-bottle-list').addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-bottle]');
      if (!button?.dataset.bottle) return;
      const result = this.engine.selectBottle(button.dataset.bottle);
      if (result) this.feedback = result.message;
      this.render();
    });
    this.element('lab-pour-hold').addEventListener('pointerdown', event => {
      const pointer = event as PointerEvent;
      if (pointer.button !== undefined && pointer.button !== 0) return;
      event.preventDefault();
      this.pointerPourHeld = true;
      const result = this.engine.beginPour();
      if (result) this.feedback = result.message;
      this.render();
    });
    this.document.addEventListener('pointerup', () => this.releasePointerPour());
    this.document.addEventListener('pointercancel', () => this.releasePointerPour());
    window.addEventListener('blur', () => {
      if (this.pointerPourHeld || this.spacePourHeld) this.releaseSpaceOrPointerPour();
    });
    this.element('lab-quick-prep').addEventListener('click', () => {
      const result = this.engine.quickPrep();
      if (result) this.feedback = result.message;
      this.render();
    });
    this.element('lab-stop').addEventListener('click', event => { if ((event as MouseEvent).detail > 1) return; this.stopNeedle(); });
    this.element('lab-cancel').addEventListener('click', () => { this.engine.cancel(); this.feedback = 'Attempt cancelled. No result was recorded.'; this.render(); });
    this.element('lab-history').addEventListener('click', event => this.replayFromHistory(event));
    this.document.addEventListener('keydown', event => this.keyDown(event));
    this.document.addEventListener('keyup', event => this.keyUp(event));
  }

  private frame(now: number): void {
    this.engine.tick(now);
    this.renderFrame(now);
    requestAnimationFrame(next => this.frame(next));
  }

  private startAttempt(): void {
    const settings = this.readSettings();
    const seed = this.numberValue('lab-seed', Math.floor(performance.now()) + 1);
    this.engine.start(settings, seed);
    this.feedback = 'Attempt started. Follow the production controls.';
    this.render();
  }

  private runSimulation(): void {
    const options: SimulationOptions = {
      attempts: this.numberValue('lab-sim-attempts', 10),
      seed: this.numberValue('lab-sim-seed', 9001),
      accuracy: this.numberValue('lab-sim-accuracy', 80),
      skill: (this.element('lab-sim-skill') as HTMLSelectElement).value as SimulationOptions['skill'],
    };
    const results = this.engine.simulate(this.readSettings(), options);
    this.feedback = `Automated batch complete: ${results.length} attempts. This is agent data, not human difficulty data.`;
    this.render();
  }

  private stopNeedle(): void {
    const attempt = this.engine.stopNeedle();
    if (attempt) this.feedback = `${this.gradeLabel(attempt.grade)} · ${attempt.status === 'completed' ? 'Attempt recorded.' : 'Attempt ended.'}`;
    this.render();
  }

  private releasePointerPour(): void {
    if (!this.pointerPourHeld) return;
    this.pointerPourHeld = false;
    const result = this.engine.endPour();
    if (result) this.feedback = result.message;
    this.render();
  }

  private releaseSpaceOrPointerPour(): void {
    const wasHeld = this.pointerPourHeld || this.spacePourHeld;
    this.pointerPourHeld = false;
    this.spacePourHeld = false;
    if (!wasHeld || this.engine.getActiveSession()?.phase !== 'pour') return;
    const result = this.engine.endPour();
    if (result) this.feedback = result.message;
    this.render();
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.code === 'Space') {
      if (this.spacePourHeld || this.isEditableTarget(event.target)) { if (this.spacePourHeld) event.preventDefault(); return; }
      const session = this.engine.getActiveSession();
      if (!session) return;
      event.preventDefault();
      this.spacePourHeld = true;
      if (session.phase === 'pour') {
        const result = this.engine.beginPour();
        if (result) this.feedback = result.message;
      } else this.stopNeedle();
      this.render();
      return;
    }
    if (this.isEditableTarget(event.target) || event.repeat) return;
    const session = this.engine.getActiveSession();
    if (event.code === 'KeyN' && !session) { event.preventDefault(); this.startAttempt(); return; }
    if (event.code === 'Escape' && session) { event.preventDefault(); this.engine.cancel(); this.feedback = 'Attempt cancelled. No result was recorded.'; this.render(); return; }
    if (event.code === 'KeyF') { event.preventDefault(); this.document.body.classList.toggle('lab-focus'); return; }
    if (!session) return;
    if (session.phase === 'pour' && event.code.startsWith('Digit') && event.code.length === 6) {
      const index = Number(event.code.slice(-1));
      const button = this.element('lab-bottle-list').querySelectorAll<HTMLElement>('[data-bottle]')[index - 1];
      if (button?.dataset.bottle) { event.preventDefault(); const result = this.engine.selectBottle(button.dataset.bottle); if (result) this.feedback = result.message; this.render(); }
      return;
    }
    if (event.code === 'KeyQ' && session.phase === 'pour') { event.preventDefault(); const result = this.engine.quickPrep(); if (result) this.feedback = result.message; this.render(); return; }
    if (event.code === 'Enter' && session.phase === 'finish') { event.preventDefault(); this.stopNeedle(); }
  }

  private keyUp(event: KeyboardEvent): void {
    if (event.code !== 'Space' || !this.spacePourHeld) return;
    event.preventDefault();
    this.spacePourHeld = false;
    if (this.engine.getActiveSession()?.phase === 'pour') {
      const result = this.engine.endPour();
      if (result) this.feedback = result.message;
      this.render();
    }
  }

  private replayFromHistory(event: Event): void {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-replay]');
    if (!button?.dataset.replay) return;
    const id = Number(button.dataset.replay);
    const attempt = this.engine.getManualAttempts().find(item => item.id === id);
    if (!attempt) return;
    const replay = this.engine.replay(attempt);
    const matched = replay.grade === attempt.grade && replay.status === attempt.status && Math.abs(replay.quality - attempt.quality) < .000001 && Math.abs(replay.durationMs - attempt.durationMs) < .000001;
    this.text('lab-replay-message', matched ? `✓ Deterministic replay matched seed ${attempt.seed}: ${this.gradeLabel(replay.grade)} · ${replay.durationMs.toFixed(0)} ms.` : `⚠ Replay differed for seed ${attempt.seed}. Compare the recorded action timeline.`);
    this.feedback = matched ? 'Replay matched the original attempt.' : 'Replay completed with different output.';
    this.render();
  }

  private render(): void {
    this.renderTuningOutputs();
    this.renderSimulationAccuracy();
    this.renderStage();
    this.renderResults();
  }

  private renderFrame(now: number): void {
    const session = this.engine.getActiveSession();
    if (!session || !this.brewRenderer) return;
    if (session.phase === 'finish') this.element('lab-needle').style.left = `${this.engine.needlePosition(now)}%`;
    const stability = this.element('lab-stability-fill'); stability.style.width = `${session.stability}%`; stability.style.background = session.stability > 65 ? '#729b74' : session.stability > 38 ? '#d9ac61' : '#c56956';
    this.text('lab-stability-number', `${Math.round(session.stability)}%`);
    const needle = currentNeedlePhase(session); this.text('lab-cup-status', session.phase === 'pour' ? `${Math.min(100, session.totalFill + session.currentPour).toFixed(0)} / 100 ml` : needle ? `🎯 ${needle.label} · ${session.needleIndex + 1}/${session.needlePhases.length}` : '☕ Ready for finish');
    this.text('lab-clock', `${Math.max(0, Math.ceil(session.timer))}s`);
    this.brewRenderer.render(session, now);
  }

  private renderStage(): void {
    const session = this.engine.getActiveSession();
    const settings = this.engine.getActiveSettings();
    const empty = this.element('lab-stage-empty');
    empty.hidden = !!session;
    this.element('lab-pour-part').hidden = !session || session.phase !== 'pour';
    this.element('lab-gauge-part').hidden = !session || session.phase === 'pour';
    (this.element('lab-stop') as HTMLButtonElement).hidden = !session || session.phase === 'pour';
    (this.element('lab-cancel') as HTMLButtonElement).disabled = !session;
    if (!session || !settings) {
      this.text('lab-ticket', 'Select a drink and start an attempt.');
      this.text('lab-mode', 'No active attempt');
      this.text('lab-seed-readout', 'Seed —');
      this.text('lab-tuning-readout', 'Production defaults');
      this.text('lab-clock', '—');
      this.text('lab-cup-status', 'No active ticket');
      this.text('lab-stability-number', '—');
      this.element('lab-stability-fill').style.width = '0%';
      this.element('lab-steps').innerHTML = '';
      this.text('lab-feedback', this.feedback);
      return;
    }
    const drink = drinks[session.order.drink] ?? drinks[0];
    this.text('lab-ticket', `${drink?.icon ?? '☕'} ${drink?.name ?? 'Drink'} · Ticket #${session.order.id} · ${customLabel(session.order.custom)}`);
    this.text('lab-mode', 'Manual player attempt');
    this.text('lab-seed-readout', `Seed ${this.engine.getActiveSeed() ?? '—'}`);
    this.text('lab-tuning-readout', `Band ×${settings.tuning.bandMultiplier.toFixed(2)} · Drift ×${settings.tuning.driftMultiplier.toFixed(2)} · Penalty ×${settings.tuning.penaltyMultiplier.toFixed(2)}`);
    const pourSteps = hasPour(session.order.drink) ? `<span class="lab-step lab-step-summary ${session.phase === 'pour' ? 'active' : 'done'}">🫗 Pouring (${session.plan.length} layers)</span>${session.plan.map((step, index) => `<span class="lab-step ${index < session.pourIndex ? 'done' : session.phase === 'pour' && index === session.pourIndex ? 'active' : ''}">${index < session.pourIndex ? '✓ ' : ''}Layer ${index + 1} · ${step.name}</span>`).join('')}` : '';
    const needleSteps = session.needlePhases.map((phase, index) => `<span class="lab-step ${index < session.needleIndex ? 'done' : session.phase === 'finish' && index === session.needleIndex ? 'active' : ''}">${index < session.needleIndex ? '✓ ' : session.phase === 'finish' && index === session.needleIndex ? '🎯 ' : ''}${phase.label} (${index + 1}/${session.needlePhases.length})</span>`).join('');
    this.element('lab-steps').innerHTML = pourSteps + needleSteps;
    if (session.phase === 'pour') this.renderPour(session);
    else this.renderGauge(session);
    this.text('lab-feedback', session.message || this.feedback);
    this.renderFrame(performance.now());
  }

  private renderPour(session: NonNullable<ReturnType<BaristaLabEngine['getActiveSession']>>): void {
    const current = session.plan[session.pourIndex];
    if (!current) return;
    this.text('lab-pour-instruction', `Layer ${session.pourIndex + 1} of ${session.plan.length} · ${current.name}`);
    const config = this.engine.getActiveSession() ? this.engine.getActiveSession()!.tuning : null;
    this.text('lab-pour-caption', `Target ${current.amount.toFixed(0)} ml · band ×${config?.bandMultiplier.toFixed(2) ?? '1.00'}`);
    const options = [...new Set([...session.plan.map(step => step.name), ...Object.keys(brewIngredients).slice(0, 4)])].slice(0, 6);
    this.element('lab-bottle-list').innerHTML = options.map((name, index) => `<button type="button" class="lab-bottle ${session.bottle === name ? 'active' : ''}" data-bottle="${name}" aria-pressed="${session.bottle === name}"><kbd class="hotkey">${index + 1}</kbd><span>${brewIngredients[name]?.icon ?? '☕'}</span>${name}</button>`).join('');
    const pourButton = this.element('lab-pour-hold') as HTMLButtonElement;
    pourButton.disabled = !session.bottle;
    pourButton.classList.toggle('pouring', session.pouring || this.pointerPourHeld || this.spacePourHeld);
    (this.element('lab-quick-prep') as HTMLButtonElement).hidden = session.pourIndex !== 0;
    this.text('lab-pour-tip', session.order.drink >= 2 ? 'Use pauses to recover stability. The target and penalty are controlled above.' : 'This recipe uses preset layers followed by its configured needle phases.');
  }

  private renderGauge(session: NonNullable<ReturnType<BaristaLabEngine['getActiveSession']>>): void {
    const center = session.gaugeCenter; const span = session.gaugeSpan;
    const phase = currentNeedlePhase(session); this.text('lab-gauge-instruction', `${phase?.label ?? drinks[session.order.drink]?.name ?? 'Drink'} · ${session.needleIndex + 1}/${session.needlePhases.length}`);
    this.text('lab-gauge-help', `${phase?.instruction ?? 'Stop the needle in the target zone.'} Stop the needle in the yellow zone.`);
    this.element('lab-good-zone').setAttribute('style', `left:${center - span}%;width:${span * 2}%`);
    this.element('lab-sweet-zone').setAttribute('style', `left:${center - span * .32}%;width:${span * .64}%`);
  }

  private renderResults(): void {
    const drink = this.selectedDrink();
    const manual = this.engine.getManualAttempts(drink);
    const stats = this.engine.getManualStats(drink);
    this.renderStats('manual', stats);
    this.text('lab-manual-label', `${manual.length} saved for ${drinks[drink]?.name ?? 'drink'}`);
    this.element('lab-history').innerHTML = manual.length ? manual.slice().reverse().map(attempt => this.historyRow(attempt)).join('') : '<tr><td colspan="8" class="lab-muted">No manual attempts for this recipe yet.</td></tr>';
    const simulations = this.engine.getLatestSimulationBatch();
    const simulationStats = this.engine.getSimulationStats();
    this.renderStats('sim', simulationStats);
    this.element('lab-sim-history').innerHTML = simulations.length ? simulations.slice().reverse().slice(0, 20).map(attempt => `<tr><td class="lab-grade">${this.gradeLabel(attempt.grade)}</td><td>${attempt.quality.toFixed(2)}</td><td>${(attempt.accuracy * 100).toFixed(0)}%</td><td>${attempt.needleAccuracies.map(value => `${(value * 100).toFixed(0)}%`).join(' / ') || '—'}</td><td>${(attempt.durationMs / 1000).toFixed(2)}s</td><td>${this.money(attempt.payout)}</td><td>${attempt.seed}</td></tr>`).join('') : '<tr><td colspan="7" class="lab-muted">Run a batch to populate automated results.</td></tr>';
  }

  private renderStats(prefix: 'manual' | 'sim', stats: ReturnType<BaristaLabEngine['getManualStats']>): void {
    this.text(`lab-${prefix}-total`, String(stats.total));
    this.text(`lab-${prefix}-quality`, stats.total ? stats.averageQuality.toFixed(2) : '—');
    this.text(`lab-${prefix}-time`, stats.total ? `${(stats.averageDurationMs / 1000).toFixed(2)}s` : '—');
    this.text(`lab-${prefix}-payout`, stats.total ? this.money(stats.payoutPerSecond) : '—');
    this.text(`lab-${prefix}-grades`, formatGradeDistribution(stats));
  }

  private historyRow(attempt: LabAttempt): string {
    const replay = attempt.status === 'timeout' || attempt.grade <= 1;
    return `<tr><td class="lab-grade">${this.gradeLabel(attempt.grade)}</td><td>${attempt.quality.toFixed(2)}</td><td>${(attempt.accuracy * 100).toFixed(0)}%</td><td>${attempt.needleAccuracies.map(value => `${(value * 100).toFixed(0)}%`).join(' / ') || '—'}</td><td>${(attempt.durationMs / 1000).toFixed(2)}s</td><td>${this.money(attempt.payout)}</td><td>${attempt.seed}</td><td>${replay ? `<button type="button" class="lab-replay" data-replay="${attempt.id}">Replay</button>` : ''}</td></tr>`;
  }

  private populateDrinks(): void {
    this.element('lab-drink').innerHTML = drinks.map((drink, index) => `<option value="${index}">${drink.icon} ${drink.name} · ${hasPour(index) ? `${drink.steps.length} layers + ${makeNeedlePlan(index).length} needles` : `${makeNeedlePlan(index).length} needle ${makeNeedlePlan(index).length === 1 ? 'phase' : 'phases'}`}</option>`).join('');
  }

  private updateLayerOptions(): void {
    const drink = this.selectedDrink();
    const select = this.element('lab-layers') as HTMLSelectElement;
    const natural = makePourPlan(drink, 'normal').length;
    if (!natural) {
      select.innerHTML = '<option value="">Needle only</option>';
      select.disabled = true;
      return;
    }
    select.disabled = false;
    select.innerHTML = `<option value="">Original (${natural})</option>${Array.from({ length: natural }, (_, index) => `<option value="${index + 1}">${index + 1} layer${index ? 's' : ''}</option>`).join('')}`;
  }

  private resetTuning(): void {
    (this.element('lab-band') as HTMLInputElement).value = '1';
    (this.element('lab-drift') as HTMLInputElement).value = '1';
    (this.element('lab-penalty') as HTMLInputElement).value = '1';
    (this.element('lab-time') as HTMLInputElement).value = '';
    (this.element('lab-layers') as HTMLSelectElement).value = '';
    this.render();
  }

  private renderTuningOutputs(): void {
    this.text('lab-band-value', `×${this.numberValue('lab-band', 1).toFixed(2)}`);
    this.text('lab-drift-value', `×${this.numberValue('lab-drift', 1).toFixed(2)}`);
    this.text('lab-penalty-value', `×${this.numberValue('lab-penalty', 1).toFixed(2)}`);
  }

  private renderSimulationAccuracy(): void {
    this.text('lab-sim-accuracy-value', `${this.numberValue('lab-sim-accuracy', 80).toFixed(0)}%`);
  }

  private readSettings(): LabSettings {
    const layerValue = (this.element('lab-layers') as HTMLSelectElement).value;
    const timeValue = (this.element('lab-time') as HTMLInputElement).value;
    return {
      drink: this.selectedDrink(),
      customization: (this.element('lab-customization') as HTMLSelectElement).value as LabSettings['customization'],
      tuning: {
        bandMultiplier: this.numberValue('lab-band', 1),
        driftMultiplier: this.numberValue('lab-drift', 1),
        layerCount: layerValue ? Number(layerValue) : null,
        timeLimit: timeValue ? Number(timeValue) : null,
        penaltyMultiplier: this.numberValue('lab-penalty', 1),
      },
    };
  }

  private downloadResults(format: 'json' | 'csv'): void {
    const payload = makeExportPayload(this.engine.getManualAttempts(), this.engine.getLatestSimulationBatch());
    const body = format === 'json' ? exportJson(payload) : exportCsv([...payload.manual, ...payload.simulations]);
    const blob = new Blob([body], { type: format === 'json' ? 'application/json' : 'text/csv' });
    const url = URL.createObjectURL(blob); const anchor = this.document.createElement('a'); anchor.href = url; anchor.download = `cafe-imperio-barista-lab.${format}`; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 0);
    this.feedback = `${format.toUpperCase()} export prepared.`;
    this.render();
  }

  private selectedDrink(): number {
    return Number((this.element('lab-drink') as HTMLSelectElement).value || 0);
  }

  private numberValue(id: string, fallback: number): number {
    const value = Number((this.element(id) as HTMLInputElement).value);
    return Number.isFinite(value) ? value : fallback;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName ?? '') || !!element?.isContentEditable;
  }

  private gradeLabel(grade: number): string {
    return `G${grade}`;
  }

  private money(value: number): string {
    return `${value < 0 ? '−' : ''}$${Math.abs(value).toFixed(2)}`;
  }

  private element(id: string): HTMLElement {
    const element = this.document.getElementById(id);
    if (!element) throw new Error(`Barista Lab is missing #${id}.`);
    return element;
  }

  private text(id: string, value: string): void { this.element(id).textContent = value; }
}
