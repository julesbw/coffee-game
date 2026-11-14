import { hasPour, makeNeedlePlan } from '../barista/RecipeSystem';
import { historyLabel } from '../barista/MasterySystem';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { MASTER_THRESHOLD, manualEffortBonus, missions, upgrades, upgradeKeys } from '../data/balance';
import { Game } from '../core/Game';
import { money } from '../core/GameState';
import { hireCost, trainCost, upgradeCost } from '../systems/EconomySystem';
import { WorkshopUI } from './WorkshopUI';
import { buildLabel } from '../config/build';

export class UIManager {
  public readonly workshop: WorkshopUI;
  private gameStarted = false;
  private activeSlot: number | null = null;
  private slotScreenOpen = true;
  private toastTimeout: number | undefined;

  public constructor(private readonly game: Game, private readonly document: Document) {
    this.workshop = new WorkshopUI(game, document);
    game.events.on('toast', message => this.showToast(message));
    game.events.on('sound', sound => this.workshop.playSound(sound));
  }

  public setGameStarted(started: boolean): void { this.gameStarted = started; }
  public isGameStarted(): boolean { return this.gameStarted; }
  public setActiveSlot(slot: number | null): void { this.activeSlot = slot; this.text('active-slot-label', slot === null ? 'Slot sin seleccionar' : `💾 Slot ${slot}`); }
  public getActiveSlot(): number | null { return this.activeSlot; }

  public render(): void {
    const state = this.game.getState();
    const branch = state.branches[state.selected];
    const definition = branches[state.selected] ?? branches[0];
    if (!branch || !definition) return;
    this.text('build-version', buildLabel());
    const report = this.game.getFinancialReport();
    const owned = state.branches.filter(item => item.owned);
    this.text('cash', money(state.money)); this.element('cash').className = state.money < 0 ? 'negative' : '';
    this.text('flow', report ? this.formatSigned(report.operatingNet) : '—'); this.element('flow').className = report && report.operatingNet < 0 ? 'negative' : '';
    this.text('rating', `${Math.round(owned.reduce((sum, item) => sum + item.rating, 0) / Math.max(1, owned.length))} / 100`); this.text('total-served', state.totalServed.toLocaleString('es-MX'));
    this.text('branch-title', definition.name); this.text('branch-desc', definition.desc); this.text('branch-tag', `SUCURSAL 0${state.selected + 1} · ${definition.area.toUpperCase()}`);
    const manual = this.game.getManual(); this.text('manual-btn', manual ? '👩‍🍳 Pedido en curso…' : state.manualCount < 3 ? '☕ Preparar café sencillo' : '☕ Atender pedido (minijuego)'); (this.element('manual-btn') as HTMLButtonElement).disabled = !!manual || branch.queue.length === 0;
    this.text('hero-hint', state.manualCount < 3 ? `Tutorial: ${state.manualCount}/3 cafés sencillos. Después usarás la aguja o el vertido según la receta.` : `${state.perfect} preparaciones perfectas · Si nadie está en fila, espera un nuevo pedido.`);
    this.text('queue-count', String(branch.queue.length)); this.text('busy-count', String(branch.jobs.length + (manual && this.game.getManualBranch() === state.selected ? 1 : 0))); this.text('lost-count', String(branch.lost)); this.text('open-state', branch.rating < 50 ? '● EN RIESGO' : '● ABIERTO');
    this.renderDesktopStatus();
    this.element('queue').innerHTML = branch.queue.length ? branch.queue.slice(0, 8).map(order => `<div class="order"><div class="rowline"><span>${drinks[order.drink]?.icon ?? '☕'} ${drinks[order.drink]?.name ?? 'Bebida'}</span><span>#${order.id}</span></div><small>${Math.ceil(order.patience)}s restantes</small>${order.custom !== 'normal' ? `<small class="customization">${this.game.customLabel(order.custom)}</small>` : ''}${Number.isInteger(order.wish) && !state.recipes.includes(order.wish as number) ? `<small class="wish-text">💭 Le gustaría ${drinks[order.wish as number]?.name ?? 'otra bebida'}</small>` : ''}<div class="bar"><span class="${order.patience / order.maxPatience < .32 ? 'danger' : ''}" style="width:${Math.max(0, Math.min(100, order.patience / order.maxPatience * 100))}%"></span></div></div>`).join('') : '<div class="empty">Todo al día. No hay clientes esperando un barista.</div>';
    this.renderBranches(); this.renderStaff(); this.renderOps(); this.renderRecipes(); this.renderFinances(); this.renderMilestones(); this.renderEvent(); this.workshop.render();
  }

  public setSlotting(open: boolean): void {
    this.slotScreenOpen = open;
    this.document.body.classList.toggle('slotting', open);
    const screen = this.element('slot-screen'); screen.hidden = !open;
  }

  public isSlotScreenOpen(): boolean { return this.slotScreenOpen; }

  public showToast(message: string): void {
    const toast = this.element('toast'); toast.textContent = message; toast.classList.add('show'); if (this.toastTimeout !== undefined) window.clearTimeout(this.toastTimeout); this.toastTimeout = window.setTimeout(() => toast.classList.remove('show'), 2500);
  }

  private renderBranches(): void {
    const state = this.game.getState();
    this.element('branches').innerHTML = branches.map((definition, index) => { const branch = state.branches[index]; const status = branch?.owned ? `⭐ ${Math.round(branch.rating)} · ${branch.served} pedidos` : `🔒 ${money(definition.cost)} · ${definition.gate} pedidos · ${definition.rep} rep.`; return `<button class="branch ${index === state.selected ? 'selected' : ''} ${!branch?.owned ? 'locked' : ''}" data-branch="${index}"><span class="bemoji">${definition.icon}</span><span><strong>${definition.name}</strong><small>${status}</small></span></button>`; }).join('');
    const next = branches.findIndex((_, index) => !state.branches[index]?.owned);
    if (next < 0) { this.text('goal', '¡Abriste todas las sucursales!'); this.text('goal-note', 'Ahora mantén una red rentable y bien valorada.'); this.element('goal-fill').setAttribute('style', 'width:100%'); }
    else { const definition = branches[next]; const previous = state.branches[next - 1]; if (!definition) return; this.text('goal', `${definition.icon} ${definition.name}`); this.text('goal-note', `Requiere ${money(definition.cost)}, ${definition.gate} pedidos completados y reputación ${definition.rep} en ${branches[next - 1]?.name ?? 'la sucursal anterior'}. Ahora: ${previous?.served ?? 0} pedidos y ${Math.round(previous?.rating ?? 0)} de reputación.`); this.element('goal-fill').setAttribute('style', `width:${Math.max(0, Math.min(100, state.money / definition.cost * 100))}%`); }
  }

  private renderStaff(): void {
    const state = this.game.getState(); const branch = state.branches[state.selected]; if (!branch) return;
    this.element('roster').innerHTML = branch.staff.length ? branch.staff.map(worker => { const cost = trainCost(state.selected, worker); return `<div class="worker"><span class="avatar">${worker.skill >= 4 ? '👩‍🍳' : '🧑‍🍳'}</span><div class="details"><strong>${worker.name} · Nv.${worker.skill}</strong><small>Velocidad ${worker.pace}/5 · ${money(worker.wage * 60)}/min</small><small>${worker.exp} pedidos preparados</small></div><div class="worker-actions"><button class="btn outline" data-train="${worker.id}" ${worker.skill >= 5 || state.money < cost ? 'disabled' : ''}>${worker.skill >= 5 ? 'Máx.' : `Entrenar ${money(cost)}`}</button><button class="btn outline dismiss" data-dismiss="${worker.id}">Despedir</button></div></div>`; }).join('') : '<p class="empty" style="padding:8px 0">Aún no hay empleados. Los pedidos dependen de ti.</p>';
    this.text('payroll', `${money(this.game.wages())}/min`); this.text('rent', `${money(this.game.rent())}/min`); const cost = hireCost(state, state.selected); const hire = this.element('hire') as HTMLButtonElement; hire.textContent = `+ Contratar barista · ${money(cost)}`; hire.disabled = state.money < cost || branch.staff.length >= 12;
  }

  private renderOps(): void {
    const state = this.game.getState(); const branch = state.branches[state.selected]; if (!branch) return;
    this.element('price').setAttribute('value', String(branch.price)); (this.element('price') as HTMLInputElement).value = String(branch.price); this.text('price-label', `${branch.price}% del precio base`); this.text('demand', `${(this.game.rate() * 60).toFixed(1)}/min`); this.text('capacity', `${(this.game.staffCapacity() * 60).toFixed(1)}/min`); this.text('local-rating', `${Math.round(branch.rating)}/100`); this.text('buzz-label', `+${Math.round((1 + Math.max(0, Math.min(1, branch.buzz)) * .45 - 1) * 100)}% demanda`); this.element('buzz-bar').setAttribute('style', `width:${Math.max(0, Math.min(100, branch.buzz * 100))}%`); this.text('buzz-hint', branch.rating < 68 ? '⚠️ Tu reputación está frenando el boca a boca.' : branch.marketing < 1 ? 'Invierte en publicidad y mantén reputación ≥74.' : branch.rating < 74 ? 'Recupera la reputación a 74 para que crezca el boca a boca.' : branch.buzz >= .999 ? 'Máximo alcanzado (+45%). Cuida la reputación para conservarlo.' : '🌿 Tus reseñas y tu publicidad atraen cada vez más clientes.');
    const demand = this.game.rate(); const capacity = this.game.staffCapacity(); this.text('manager-advice', capacity === 0 ? 'Todavía atiendes tú solo. Contratar permite automatizar los pedidos.' : capacity < demand * .85 ? '⚠️ Tu equipo no alcanza a atender la demanda. Contrata o acelera la máquina.' : capacity > demand * 1.8 ? 'Tienes mucha capacidad ociosa. Considera subir ligeramente los precios o atraer clientes.' : branch.rating < 68 ? 'Las reseñas están cayendo. Entrena a los baristas, mejora el ambiente o reduce los precios.' : 'Tu capacidad está bien alineada con la demanda. Vigila el margen de beneficio.');
    const until = branch.promo - this.game.getElapsedSim(); const cooldown = branch.promoCooldown - this.game.getElapsedSim(); const promoCost = Math.round(90 * (branches[state.selected]?.factor ?? 1)); const promo = this.element('promo-btn') as HTMLButtonElement; promo.disabled = until > 0 || cooldown > 0 || state.money < promoCost; promo.textContent = until > 0 ? `📣 Promoción · ${Math.ceil(until)}s` : cooldown > 0 ? `📣 Disponible en ${Math.ceil(cooldown)}s` : `📣 Promoción · ${money(promoCost)}`;
    this.element('upgrades').innerHTML = upgradeKeys().map(key => { const definition = upgrades[key]; const price = upgradeCost(state, state.selected, key); return `<div class="upgrade"><span class="ico">${definition.icon}</span><strong>${definition.label}</strong><span class="level">NIVEL ${branch[key]}</span><p>${definition.detail}</p><button class="btn dark" data-upgrade="${key}" ${state.money < price ? 'disabled' : ''}>Mejorar · ${money(price)}</button></div>`; }).join('');
  }

  private renderRecipes(): void {
    const state = this.game.getState();
    this.element('recipes').innerHTML = drinks.map((drink, index) => { const known = state.recipes.includes(index); const available = index === 0 || state.recipes.includes(index - 1); const needleCount = makeNeedlePlan(index).length; return `<button class="recipe ${known ? 'active' : ''} ${!known && state.wishCounts[index] ? 'requested' : ''}" data-recipe="${index}" ${!known && (!available || state.money < drink.unlock) ? 'disabled' : ''}><span>${drink.icon}</span><b>${drink.name}</b><small>${known ? '✓ Disponible' : available ? `Desbloquear ${money(drink.unlock)}` : '🔒 Receta anterior'} · ${money(drink.price)} base</small><small class="brew-tier">${hasPour(index) ? `🫗 ${drink.steps.length} capas + ${needleCount} fases de aguja` : `🎯 ${needleCount} ${needleCount === 1 ? 'fase' : 'fases'} de aguja`} · bono ×${(manualEffortBonus[index] ?? 1).toFixed(2)}</small>${known ? `<small class="mastery-progress">${(state.mastery[index] ?? 0) >= MASTER_THRESHOLD ? '🏅 Maestría completa' : `🫗 Maestría ${state.mastery[index] ?? 0}/${MASTER_THRESHOLD}`}</small><span class="mastery-track"><i style="width:${Math.min(100, (state.mastery[index] ?? 0) * 100 / MASTER_THRESHOLD)}%"></i></span><small class="brew-history">${historyLabel(state, index)}</small>` : ''}${!known && state.wishCounts[index] ? `<em>💬 ${state.wishCounts[index]} solicitudes</em>` : ''}</button>`; }).join('');
    const next = drinks.findIndex((_, index) => !state.recipes.includes(index)); this.text('wish-banner', next < 0 ? '✨ ¡Menú completo! Sigue afinando precios, servicio y satisfacción.' : `${state.wishCounts[next] ? `💬 ${state.wishCounts[next]} clientes han preguntado por ${drinks[next]?.name ?? 'una bebida'}.` : `💭 Pronto habrá clientes preguntando por ${drinks[next]?.name ?? 'una bebida'}.`} Aún pueden comprar otras bebidas, pero ampliar el menú mejorará su experiencia.`);
  }

  private renderFinances(): void {
    const state = this.game.getState(); const branch = state.branches[state.selected]; const report = this.game.getFinancialReport();
    this.text('sales-minute', report ? `+${money(report.sales)}` : '—');
    this.text('ingredients-minute', report ? `−${money(report.ingredients)}` : '—');
    this.text('wages-period', report ? `−${money(report.wages)}` : '—');
    this.text('rent-period', report ? `−${money(report.rent)}` : '—');
    this.text('marketing-period', report ? `−${money(report.marketing)}` : '—');
    this.text('bonus-period', report ? `+${money(report.bonusIncome)}` : '—');
    this.text('capital-period', report ? `−${money(report.capitalExpenses)}` : '—');
    this.text('extraordinary-period', report ? `−${money(report.extraordinaryExpenses)}` : '—');
    this.text('non-operating-period', report ? this.formatSigned(report.nonOperatingNet) : '—');
    this.text('cash-movement-period', report ? this.formatSigned(report.cashMovement) : '—');
    this.text('net-minute', report ? this.formatSigned(report.operatingNet) : '—');
    this.element('sales-minute').className = report ? 'positive' : '';
    for (const id of ['ingredients-minute', 'wages-period', 'rent-period', 'marketing-period', 'capital-period', 'extraordinary-period']) this.element(id).className = report ? 'negative' : '';
    this.element('bonus-period').className = report ? 'positive' : '';
    this.element('non-operating-period').className = report ? report.nonOperatingNet >= 0 ? 'positive' : 'negative' : '';
    this.element('cash-movement-period').className = report ? report.cashMovement >= 0 ? 'positive' : 'negative' : '';
    this.element('net-minute').setAttribute('style', `color:${!report ? '#8c6a53' : report.operatingNet >= 0 ? '#47805b' : '#b96052'}`);
    this.text('finance-advice', !report ? '⏳ El primer informe aparecerá al completar 30 segundos de actividad.' : report.operatingNet < 0 ? '⚠️ El resultado operativo fue negativo. Controla plantilla, precios y demanda.' : (branch?.rating ?? 0) < 65 ? 'Resultado operativo positivo, pero tus clientes salen insatisfechos. Prioriza la experiencia.' : state.totalServed === 0 ? 'Empieza atendiendo pedidos. Los sueldos y la renta se acumulan proporcionalmente.' : 'Resultado operativo positivo. Las compras y bonificaciones se muestran aparte del informe.');
    const rescue = this.element('rescue') as HTMLButtonElement; rescue.disabled = state.money >= 100 || state.helpCooldown > this.game.getElapsedSim(); this.text('rescue-hint', state.helpCooldown > this.game.getElapsedSim() ? `Apoyo disponible en ${Math.ceil(state.helpCooldown - this.game.getElapsedSim())} segundos.` : 'Disponible solo si tu saldo baja de $100.');
  }

  private renderMilestones(): void {
    const state = this.game.getState(); this.element('milestones').innerHTML = missions.map((mission, index) => { const done = state.claimed.includes(index); const ready = mission.test(state); return `<div class="milestone"><b>${done ? '✅' : ready ? '🎁' : '○'} ${mission.name}</b><div class="sub">Recompensa: ${money(mission.reward)}</div><button data-mission="${index}" class="btn outline" ${done || !ready ? 'disabled' : ''}>${done ? 'Reclamada' : ready ? 'Reclamar' : 'Pendiente'}</button></div>`; }).join('');
  }

  private renderEvent(): void {
    const state = this.game.getState(); const active = state.event.end > this.game.getElapsedSim(); if (active) { this.text('event-title', state.event.type === 1 ? '🎪 Feria de barrio' : '🌧️ Tarde lluviosa'); this.text('event-desc', state.event.type === 1 ? 'La demanda crece un 60%. ¡Cuidado con los tiempos de espera!' : 'Los clientes salen menos: demanda reducida un 32%. Aprovecha para reorganizarte.'); this.text('event-time', `Termina en ${Math.ceil(state.event.end - this.game.getElapsedSim())}s`); } else { this.text('event-title', '🌤️ Un día en el barrio'); this.text('event-desc', 'La demanda cambiará con el clima y los eventos. No te confíes.'); this.text('event-time', `Siguiente evento en ${Math.ceil(state.eventNext - this.game.getElapsedSim())}s`); }
  }

  private renderDesktopStatus(): void {
    const state = this.game.getState(); const branch = state.branches[state.selected]; const definition = branches[state.selected]; const session = this.game.getManual(); if (!definition || !branch) return; this.element('desktop-overview').innerHTML = `☕ <b>${definition.name}</b> · ${branch.queue.length} en fila · ${Math.round(branch.rating)}/100 reputación`; const serve = this.element('desktop-serve') as HTMLButtonElement; serve.disabled = !!session || !branch.queue.length; serve.innerHTML = session ? '☕ En preparación…' : '☕ Atender <span class="desk-key">N</span>';
  }

  private formatSigned(value: number): string {
    return value >= 0 ? `+${money(value)}` : money(value);
  }

  private element(id: string): HTMLElement { const element = this.document.getElementById(id); if (!element) throw new Error(`Falta el elemento #${id}.`); return element; }
  private text(id: string, value: string): void { this.element(id).textContent = value; }
}
