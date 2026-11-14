import { currentNeedlePhase, hasPour, customLabel } from '../barista/RecipeSystem';
import { masteryLabel } from '../barista/MasterySystem';
import { brewIngredients, drinks } from '../data/recipes';
import { MASTER_THRESHOLD, manualEffortBonus } from '../data/balance';
import { Game } from '../core/Game';
import { BrewRenderer } from '../rendering/BrewRenderer';
import { configFor } from '../barista/PourEngine';

export class WorkshopUI {
  private readonly station: HTMLElement;
  private readonly brewRenderer: BrewRenderer;
  private desktopFocusPreferred = true;
  private audioContext: AudioContext | null = null;

  public constructor(private readonly game: Game, private readonly document: Document) {
    const station = document.getElementById('station');
    const canvas = document.getElementById('brew-canvas');
    if (!station || !(canvas instanceof HTMLCanvasElement)) throw new Error('Falta el taller de barista en el documento.');
    this.station = station;
    this.brewRenderer = new BrewRenderer(canvas);
  }

  public render(): void {
    const session = this.game.getManual();
    if (!session) {
      this.station.hidden = true;
      this.setDesktopFocus(false, false);
      return;
    }
    this.station.hidden = false;
    const state = this.game.getState();
    const drink = session.order.drink;
    this.text('ticket', `${this.drinkIcon(drink)} ${this.drinkName(drink)} · Pedido #${session.order.id} · ${customLabel(session.order.custom)}${Number.isInteger(session.order.wish) && !state.recipes.includes(session.order.wish as number) ? ` · 💭 Quería ${this.drinkName(session.order.wish as number)}` : ''}`);
    this.text('mastery-badge', masteryLabel(state, drink, hasPour(drink)));
    this.text('tier-payout', `💰 Bono manual ×${(manualEffortBonus[drink] ?? 1).toFixed(2)}`);
    this.text('combo-badge', `🔥 Racha ${state.combo} · Mejor ${state.bestCombo}`);
    const sound = this.element('sound-toggle'); sound.textContent = state.soundEnabled ? '🔊 Sonido' : '🔇 Sonido'; sound.setAttribute('aria-pressed', String(state.soundEnabled));
    this.renderSteps(session, drink);
    this.element('pour-part').hidden = session.phase !== 'pour'; this.element('gauge-part').hidden = session.phase === 'pour'; this.element('stop').hidden = session.phase === 'pour';
    if (session.phase === 'pour') this.renderPour(session);
    else this.renderGauge(session);
    this.text('feedback', session.message || 'Busca un vertido preciso y estable para mantener tu racha.');
    this.text('clock', `${Math.max(0, Math.ceil(session.timer))}s`);
    const clock = this.element('clock'); clock.style.color = session.timer < 6 ? '#ff9180' : '#ffe6bc';
    this.brewRenderer.render(session, performance.now());
    this.renderDesk(session);
    if (this.desktopFocusPreferred && this.desktopCapable() && !this.isDesktopFocus()) this.setDesktopFocus(true, false);
  }

  public updateFrame(now: number): void {
    if (!this.game.getManual()) return;
    this.game.updateFrame(now);
    const session = this.game.getManual();
    if (!session) return;
    if (session.phase === 'finish') this.element('needle').style.left = `${this.game.needlePosition(now)}%`;
    const fill = this.element('stability-fill'); fill.style.width = `${session.stability}%`; fill.style.background = session.stability > 65 ? '#729b74' : session.stability > 38 ? '#d9ac61' : '#c56956';
    this.text('stability-number', `${Math.round(session.stability)}%`);
    const needle = currentNeedlePhase(session); this.text('cup-status', session.phase === 'pour' ? `${Math.min(100, session.totalFill + session.currentPour).toFixed(0)} / 100 ml` : needle ? `🎯 ${needle.label} · ${session.needleIndex + 1}/${session.needlePhases.length}` : '☕ Lista para el acabado');
    this.brewRenderer.render(session, now);
  }

  public setDesktopFocus(enabled: boolean, remember: boolean): void {
    const turnOn = !!enabled && this.desktopCapable() && !!this.game.getManual();
    if (remember) this.desktopFocusPreferred = turnOn;
    this.document.body.classList.toggle('desktop-focus', turnOn);
    const backdrop = this.element('focus-backdrop'); backdrop.hidden = !turnOn;
    const toggle = this.element('focus-toggle'); toggle.setAttribute('aria-pressed', String(turnOn)); toggle.innerHTML = turnOn ? '↙ Reducir taller <span class="desk-key">F</span>' : '⛶ Ampliar taller <span class="desk-key">F</span>';
    if (!turnOn && remember && this.game.getManual()) this.station.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  public isDesktopFocus(): boolean { return this.document.body.classList.contains('desktop-focus'); }
  public desktopCapable(): boolean { return window.matchMedia('(min-width:610px)').matches; }

  public playSound(kind: 'good' | 'bad' | 'perfect'): void {
    if (!this.game.getState().soundEnabled) return;
    try {
      const AudioCtor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.audioContext) this.audioContext = new AudioCtor();
      if (this.audioContext.state === 'suspended') void this.audioContext.resume();
      const frequency = kind === 'perfect' ? 740 : kind === 'bad' ? 180 : 490;
      const oscillator = this.audioContext.createOscillator(); const gain = this.audioContext.createGain(); oscillator.type = kind === 'bad' ? 'triangle' : 'sine'; oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime); if (kind === 'perfect') oscillator.frequency.exponentialRampToValueAtTime(988, this.audioContext.currentTime + .13); gain.gain.setValueAtTime(.0001, this.audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.065, this.audioContext.currentTime + .025); gain.gain.exponentialRampToValueAtTime(.0001, this.audioContext.currentTime + .23); oscillator.connect(gain).connect(this.audioContext.destination); oscillator.start(); oscillator.stop(this.audioContext.currentTime + .25);
    } catch { /* Audio is optional and browser-dependent. */ }
  }

  private renderPour(session: NonNullable<ReturnType<Game['getManual']>>): void {
    const current = session.plan[session.pourIndex]; if (!current) return;
    const config = configFor(session);
    const recipeKnown = (this.game.getState().mastery[session.order.drink] ?? 0) < MASTER_THRESHOLD || session.hintReveal;
    this.text('pour-instruction', `Capa ${session.pourIndex + 1} de ${session.plan.length} · ${recipeKnown ? current.name : '¿Qué ingrediente sigue?'}`);
    this.text('pour-caption', `Objetivo: ${current.amount.toFixed(0)} ml · margen ±${config.band.toFixed(1)} ml`);
    this.text('pour-tip', session.introPour ? '🌱 Tu primer Cappuccino tiene una banda más amplia y un vertido más estable. Mantén ESPACIO para servir y suéltalo en la marca dorada.' : session.order.drink === 4 ? '🧊 Cold Brew tiene 4 capas, pero el mismo margen que Mocha. Puedes hacer pausas antes de llegar al 60%.' : '💡 Suelta al acercarte a la línea dorada; hacer pausas tempranas recupera estabilidad.');
    const hint = this.element('recipe-hint'); hint.className = recipeKnown ? 'recipe-memory' : 'recipe-memory memorized'; hint.textContent = recipeKnown ? `📋 Receta: ${session.plan.map(step => step.name).join(' → ')}` : '🧠 Receta memorizada: ahora recuerda los ingredientes. Equivocarte revela la pista.';
    const options = [...new Set([...session.plan.map(step => step.name), ...Object.keys(brewIngredients).slice(0, 4)])].slice(0, 6); if (!options.includes(current.name)) options[options.length - 1] = current.name;
    this.element('bottle-list').innerHTML = options.map((name, index) => `<button type="button" class="bottle ${session.bottle === name ? 'active' : ''}" data-bottle="${name}" aria-pressed="${session.bottle === name}"><kbd class="hotkey">${index + 1}</kbd><span class="bottle-emoji">${brewIngredients[name]?.icon ?? '☕'}</span>${name}</button>`).join('');
    const pourButton = this.element('pour-hold') as HTMLButtonElement; pourButton.disabled = !session.bottle; pourButton.classList.toggle('pouring', session.pouring); this.element('quick-prep').hidden = !((this.game.getState().mastery[session.order.drink] ?? 0) >= MASTER_THRESHOLD && session.pourIndex === 0 && !session.quickUsed);
  }

  private renderGauge(session: NonNullable<ReturnType<Game['getManual']>>): void {
    const phase = currentNeedlePhase(session); const label = phase?.label ?? 'Aguja'; const progress = `${session.needleIndex + 1}/${session.needlePhases.length}`;
    this.text('gauge-instruction', `🎯 ${label} (${progress})`);
    this.text('gauge-help', `${phase?.instruction ?? 'Detén la aguja en la zona amarilla.'} Detén la aguja en la zona amarilla para un acabado preciso.`);
    const center = session.gaugeCenter; const span = session.gaugeSpan; this.element('good-zone').setAttribute('style', `left:${center - span}%;width:${span * 2}%`); this.element('sweet-zone').setAttribute('style', `left:${center - span * .32}%;width:${span * .64}%`); this.element('needle').style.left = `${this.game.needlePosition(performance.now())}%`;
  }

  private renderDesk(session: NonNullable<ReturnType<Game['getManual']>>): void {
    const state = this.game.getState(); const branch = state.branches[state.selected];
    const needle = currentNeedlePhase(session); const stage = session.phase === 'pour' ? `Capa ${session.pourIndex + 1}/${session.plan.length}` : needle ? `${needle.label} · ${session.needleIndex + 1}/${session.needlePhases.length}` : 'Acabado';
    this.text('desk-current', `${this.drinkIcon(session.order.drink)} ${this.drinkName(session.order.drink)} · #${session.order.id}`); this.text('desk-custom', `${customLabel(session.order.custom)} · ${stage}`); this.text('desk-time', `${Math.max(0, Math.ceil(session.timer))}s`); this.text('desk-waiting', `${branch?.queue.length ?? 0} en fila`); this.element('desk-orders').innerHTML = branch?.queue.length ? branch.queue.slice(0, 4).map(order => `<div class="desk-order ${order.patience / order.maxPatience < .33 ? 'danger' : ''}"><strong>${this.drinkIcon(order.drink)} ${this.drinkName(order.drink)}</strong><small>${Math.ceil(order.patience)}s restantes${order.custom !== 'normal' ? ` · ${customLabel(order.custom)}` : ''}</small></div>`).join('') : '<small>¡No hay pedidos esperando!</small>';
  }

  private renderSteps(session: NonNullable<ReturnType<Game['getManual']>>, drink: number): void {
    const pourSteps = hasPour(drink)
      ? `<span class="step step-summary ${session.phase === 'pour' ? 'active' : 'done'}">🫗 Vertido (${session.plan.length} capas)</span>${session.plan.map((_, index) => `<span class="step ${index < session.pourIndex ? 'done' : session.phase === 'pour' && index === session.pourIndex ? 'active' : ''}">${index < session.pourIndex ? '✓ ' : ''}Capa ${index + 1}</span>`).join('')}`
      : '';
    const needleSteps = session.needlePhases.map((phase, index) => `<span class="step ${index < session.needleIndex ? 'done' : session.phase === 'finish' && index === session.needleIndex ? 'active' : ''}">${index < session.needleIndex ? '✓ ' : session.phase === 'finish' && index === session.needleIndex ? '🎯 ' : ''}${phase.label} (${index + 1}/${session.needlePhases.length})</span>`).join('');
    this.element('steps').innerHTML = pourSteps + needleSteps;
  }

  private drinkName(index: number): string { return drinks[index]?.name ?? 'Bebida'; }
  private drinkIcon(index: number): string { return drinks[index]?.icon ?? '☕'; }
  private element(id: string): HTMLElement { const element = this.document.getElementById(id); if (!element) throw new Error(`Falta el elemento #${id}.`); return element; }
  private text(id: string, value: string): void { this.element(id).textContent = value; }
}
