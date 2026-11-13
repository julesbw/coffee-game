import { BaristaMinigame } from '../barista/BaristaMinigame';
import { historyLabel } from '../barista/MasterySystem';
import { customLabel } from '../barista/RecipeSystem';
import type { BrewActionResult, BrewResult, BrewSession } from '../barista/types';
import { branches } from '../data/branches';
import { drinks } from '../data/recipes';
import { MASTER_THRESHOLD, upgrades } from '../data/balance';
import { cloneState, createFreshState, systemClock, systemRandom } from './GameState';
import { EventBus, type GameEvents } from './EventBus';
import type { CustomerOrder, FinancialReport, FinancialTransaction, GameState, RandomSource, TimeSource, UpgradeKey } from './types';
import { adjustBuzz, changeRating } from '../systems/ReputationSystem';
import { demandRate, expectedNet, financials, hireCost, prepSeconds, pushFinance, rentPerSec, staffCapacity, trainCost, upgradeCost, wagesPerSec } from '../systems/EconomySystem';
import { deliver, enqueue, loseOrder } from '../systems/CustomerSystem';
import { updateEvents } from '../systems/EventSystem';
import { dismissalCost, dismissStaff as removeStaff, hireStaff, trainStaff } from '../systems/StaffSystem';
import { buyUpgrade, canUnlockBranch, claimMission, unlockBranch as markBranchOwned, unlockRecipe } from '../systems/ProgressionSystem';
import { FinancialReportingSystem } from '../systems/FinancialReportingSystem';

export class Game {
  public readonly events = new EventBus<GameEvents>();
  private state: GameState;
  private elapsedSim = 0;
  private readonly barista: BaristaMinigame;
  private readonly reporting = new FinancialReportingSystem();
  private readonly recordFinancial = (transaction: FinancialTransaction): void => { this.reporting.record(transaction); };

  public constructor(
    private readonly random: RandomSource = systemRandom,
    private readonly clock: TimeSource = systemClock,
  ) {
    this.state = createFreshState(random, clock);
    this.barista = new BaristaMinigame(random);
  }

  public getState(): GameState {
    return this.state;
  }

  public getElapsedSim(): number {
    return this.elapsedSim;
  }

  public getManual(): BrewSession | null {
    return this.barista.getSession();
  }

  public getManualBranch(): number | null {
    return this.barista.getSession()?.branch ?? null;
  }

  public getStateForSave(): GameState {
    const saved = cloneState(this.state);
    const session = this.barista.getSession();
    if (session) saved.branches[session.branch]?.queue.unshift(session.order);
    return saved;
  }

  public markSaved(): void {
    this.state.last = this.clock.now();
  }

  public setState(next: GameState): void {
    this.barista.cancel();
    this.state = next;
    this.elapsedSim = 0;
    this.reporting.reset();
    this.emitChanged();
  }

  public startNew(): void {
    this.setState(createFreshState(this.random, this.clock));
    this.ensureInitialOrder();
  }

  public ensureInitialOrder(): void {
    const branch = this.state.branches[0];
    if (branch && !branch.queue.length && !branch.jobs.length && this.state.totalServed === 0) enqueue(this.state, 0, this.random);
    this.emitChanged();
  }

  public applyOfflineProgress(): void {
    const seconds = Math.max(0, Math.min((this.clock.now() - (this.state.last || this.clock.now())) / 1000, 3600));
    if (seconds < 20) return;
    let total = 0;
    for (let index = 0; index < branches.length; index += 1) if (this.state.branches[index]?.owned) total += Math.max(0, expectedNet(this.state, index, this.elapsedSim)) * seconds * .3;
    if (total > 1) {
      this.state.money += total;
      this.recordFinancial({ at: this.elapsedSim, amount: total, kind: 'bonus-income' });
      this.toast(`🌙 Tu equipo ganó ${this.formatMoney(total)} durante tu ausencia (30% estimado, máx. 1h).`);
    }
  }

  public update(dt: number): void {
    this.elapsedSim += dt;
    const eventMessage = updateEvents(this.state, this.elapsedSim, this.random);
    if (eventMessage) this.toast(eventMessage);
    for (let index = 0; index < branches.length; index += 1) {
      const branch = this.state.branches[index];
      if (!branch?.owned) continue;
      adjustBuzz(this.state, index, dt);
      const wages = wagesPerSec(this.state, index) * dt;
      const rent = rentPerSec(index) * dt;
      const overhead = wages + rent;
      this.state.money -= overhead;
      branch.spent += overhead;
      pushFinance(this.state, this.elapsedSim, 0, 0, overhead);
      this.recordFinancial({ at: this.elapsedSim, amount: -wages, kind: 'wages' });
      this.recordFinancial({ at: this.elapsedSim, amount: -rent, kind: 'rent' });
      branch.arrival -= dt;
      let arrivals = 0;
      while (branch.arrival <= 0 && arrivals < 3) {
        const arrival = enqueue(this.state, index, this.random);
        if (arrival && index === this.state.selected) this.emitChanged();
        branch.arrival += -Math.log(Math.max(.02, this.random.next())) / Math.max(.01, demandRate(this.state, index, this.elapsedSim));
        arrivals += 1;
      }
      for (let queueIndex = branch.queue.length - 1; queueIndex >= 0; queueIndex -= 1) {
        const order = branch.queue[queueIndex];
        if (!order) continue;
        order.patience -= dt;
        if (order.patience <= 0) {
          branch.queue.splice(queueIndex, 1);
          loseOrder(this.state, this.elapsedSim, index, order, false, this.recordFinancial);
          if (index === this.state.selected) this.events.emit('visual', { type: 'angry', x: 318, y: 177, seed: order.id });
        }
      }
      for (let jobIndex = branch.jobs.length - 1; jobIndex >= 0; jobIndex -= 1) {
        const job = branch.jobs[jobIndex];
        if (!job) continue;
        job.remaining -= dt;
        job.order.patience -= dt;
        if (job.order.patience <= 0) {
          branch.jobs.splice(jobIndex, 1);
          loseOrder(this.state, this.elapsedSim, index, job.order, true, this.recordFinancial);
          if (index === this.state.selected) this.events.emit('visual', { type: 'angry', x: 318, y: 177, seed: job.order.id });
        } else if (job.remaining <= 0) {
          branch.jobs.splice(jobIndex, 1);
          const worker = branch.staff.find(item => item.id === job.wid);
          if (worker) {
            worker.exp += 1;
            deliver(this.state, this.elapsedSim, index, job.order, Math.max(.4, Math.min(1.22, .65 + worker.skill * .105 + branch.machine * .025 + this.random.next() * .24 - .12)), false, false, this.recordFinancial);
            if (index === this.state.selected) this.events.emit('visual', { type: 'leaving', x: 310, y: 184, seed: job.order.id, letter: drinks[job.order.drink]?.letter });
          }
        }
      }
      const busy = new Set(branch.jobs.map(job => job.wid));
      for (const worker of branch.staff) {
        if (!busy.has(worker.id) && branch.queue.length) {
          const order = branch.queue.shift();
          if (!order) continue;
          branch.jobs.push({ wid: worker.id, order, remaining: prepSeconds(this.state, index, order.drink, worker) });
          busy.add(worker.id);
        }
      }
    }
    const session = this.barista.getSession();
    if (session) {
      session.order.patience -= dt;
      session.timer -= dt;
      if (session.timer <= 0 || session.order.patience <= 0) this.timeoutManual();
    }
    this.reporting.advance(this.elapsedSim);
    this.emitChanged();
  }

  public updateFrame(now: number): void {
    this.barista.updateFrame(now);
  }

  public beginManual(now = performance.now()): BrewSession | null {
    const existing = this.barista.getSession();
    if (existing) return existing;
    const branch = this.state.branches[this.state.selected];
    const order = branch?.queue.shift();
    if (!order) {
      this.toast('No hay pedidos esperando. Tu equipo podría estar atendiendo todos.');
      return null;
    }
    if (this.state.manualCount < 3) {
      this.state.manualCount += 1;
      const gain = deliver(this.state, this.elapsedSim, this.state.selected, order, 1, true, true, this.recordFinancial);
      this.events.emit('visual', { type: 'leaving', x: 310, y: 184, seed: order.id, letter: drinks[order.drink]?.letter });
      if (this.state.manualCount === 3) this.toast('🏅 ¡Tutorial completado! Espresso y Latte: aguja. Cappuccino en adelante: capas + aguja.');
      else this.toast(`☕ Pedido entregado · +${this.formatMoney(gain)}`);
      this.emitChanged();
      return null;
    }
    const session = this.barista.begin(order, this.state.selected, this.state.pourAttempts, now);
    this.emitChanged();
    return session;
  }

  public selectBottle(name: string): void {
    this.applyBrewAction(this.barista.selectBottle(name));
  }

  public beginPour(): void {
    this.applyBrewAction(this.barista.beginPour());
  }

  public endPour(now = performance.now()): void {
    this.applyBrewAction(this.barista.endPour(now));
  }

  public quickPrep(): void {
    const session = this.barista.getSession();
    if (!session || (this.state.mastery[session.order.drink] ?? 0) < MASTER_THRESHOLD) return;
    this.applyBrewAction(this.barista.quickPrep());
  }

  public stopNeedle(now = performance.now()): void {
    const action = this.barista.stopNeedle(now);
    this.applyBrewAction(action);
    const result = this.barista.finish(this.state.combo);
    if (result) this.applyBrewResult(result);
  }

  public needlePosition(now = performance.now()): number {
    return this.barista.needlePosition(now);
  }

  public cancelManual(): void {
    const session = this.barista.getSession();
    const order = this.barista.cancel();
    if (!session || !order) return;
    order.patience = Math.max(3, order.patience - 4);
    this.state.branches[session.branch]?.queue.unshift(order);
    this.state.combo = 0;
    this.toast('↩️ Pedido devuelto a la fila; el cliente sigue esperando. La racha se reinició.');
    this.events.emit('sessionEnded', { reason: 'cancelled' });
    this.emitChanged();
  }

  public selectBranch(index: number): void {
    if (!this.state.branches[index]?.owned) return;
    if (this.barista.getSession()) this.cancelManual();
    this.state.selected = index;
    this.emitChanged();
  }

  public setPrice(value: number): void {
    const branch = this.state.branches[this.state.selected];
    if (branch) branch.price = value;
    this.emitChanged();
  }

  public hire(): void {
    const branchIndex = this.state.selected;
    const cost = hireCost(this.state, branchIndex);
    if (!this.afford(cost)) return;
    const worker = hireStaff(this.state, branchIndex, this.random);
    if (!worker) return;
    this.state.money -= cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -cost, kind: 'capital-expense' });
    this.toast(`👩‍🍳 ${worker.name} se unió al equipo. Recuerda pagar su salario.`);
    this.emitChanged();
  }

  public train(workerId: number): void {
    const branchIndex = this.state.selected;
    const worker = this.state.branches[branchIndex]?.staff.find(item => item.id === workerId);
    if (!worker) return;
    if (worker.skill >= 5) { this.toast('Este barista ya alcanzó su máximo nivel.'); return; }
    const cost = trainCost(branchIndex, worker);
    if (!this.afford(cost)) return;
    this.state.money -= cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -cost, kind: 'capital-expense' });
    trainStaff(this.state, branchIndex, workerId);
    this.toast(`🎓 ${worker.name} ahora tiene habilidad ${worker.skill} · salario reajustado.`);
    this.emitChanged();
  }

  public dismiss(workerId: number, branchIndex = this.state.selected): void {
    const worker = this.state.branches[branchIndex]?.staff.find(item => item.id === workerId);
    if (!worker) return;
    const severance = dismissalCost(worker);
    removeStaff(this.state, branchIndex, workerId);
    this.state.money -= severance;
    const branch = this.state.branches[branchIndex];
    if (branch) {
      branch.spent += severance;
      pushFinance(this.state, this.elapsedSim, 0, 0, severance);
      this.recordFinancial({ at: this.elapsedSim, amount: -severance, kind: 'extraordinary-expense' });
      changeRating(this.state, branchIndex, -.3);
    }
    this.toast(`📋 ${worker.name} dejó el equipo. Nómina reducida en ${this.formatMoney(worker.wage * 60)}/min.`);
    this.emitChanged();
  }

  public upgrade(key: UpgradeKey): void {
    const branchIndex = this.state.selected;
    const cost = upgradeCost(this.state, branchIndex, key);
    if (!this.afford(cost)) return;
    this.state.money -= cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -cost, kind: 'capital-expense' });
    buyUpgrade(this.state, branchIndex, key);
    this.toast(`✨ Mejoraste ${upgrades[key].label} al nivel ${this.state.branches[branchIndex]?.[key] ?? 0}`);
    this.emitChanged();
  }

  public buyRecipe(index: number): void {
    if (this.state.recipes.includes(index)) { this.toast('Esta bebida ya está disponible para todos los locales.'); return; }
    if (index > 0 && !this.state.recipes.includes(index - 1)) { this.toast('Desbloquea primero la bebida anterior.'); return; }
    const cost = drinks[index]?.unlock ?? 0;
    if (!this.afford(cost)) return;
    this.state.money -= cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -cost, kind: 'capital-expense' });
    const interest = unlockRecipe(this.state, index);
    this.toast(`📖 ${drinks[index]?.name ?? 'Bebida'} desbloqueado · ${interest} personas habían preguntado por él.`);
    this.emitChanged();
  }

  public unlockBranch(index: number): void {
    if (index === 0 || index > 0 && !this.state.branches[index - 1]?.owned) { this.toast('Abre las sucursales en orden.'); return; }
    const definition = branches[index];
    const previous = this.state.branches[index - 1];
    if (!definition || !previous || previous.served < definition.gate || previous.rating < definition.rep) {
      this.toast(`🔒 Para abrir necesitas ${definition?.gate ?? 0} pedidos y reputación ${definition?.rep ?? 0} en ${branches[index - 1]?.name ?? 'la sucursal anterior'}.`);
      return;
    }
    if (!canUnlockBranch(this.state, index)) { this.toast(`Te faltan ${this.formatMoney((definition?.cost ?? 0) - this.state.money)} para esta inversión.`); return; }
    this.state.money -= definition.cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -definition.cost, kind: 'capital-expense' });
    markBranchOwned(this.state, index);
    this.state.selected = index;
    enqueue(this.state, index, this.random);
    this.toast(`🎉 ¡Inauguraste ${definition.name}! Hay nuevos retos que administrar.`);
    this.emitChanged();
  }

  public promotion(): void {
    const branch = this.state.branches[this.state.selected];
    const definition = branches[this.state.selected];
    if (!branch || !definition) return;
    if (branch.promo > this.elapsedSim) { this.toast('La promoción ya está activa.'); return; }
    if (branch.promoCooldown > this.elapsedSim) { this.toast('Espera a que termine el tiempo de recuperación.'); return; }
    const cost = Math.round(90 * definition.factor);
    if (!this.afford(cost)) return;
    this.state.money -= cost;
    this.recordFinancial({ at: this.elapsedSim, amount: -cost, kind: 'marketing' });
    branch.promo = this.elapsedSim + 30;
    branch.promoCooldown = this.elapsedSim + 100;
    this.toast('📣 ¡Promoción activa! +65% de demanda por 30 segundos.');
    this.emitChanged();
  }

  public rescue(): void {
    if (this.state.money >= 100) { this.toast('El apoyo está reservado para negocios con menos de $100.'); return; }
    if (this.state.helpCooldown > this.elapsedSim) { this.toast('Ya usaste tu apoyo reciente.'); return; }
    this.state.money += 250;
    this.recordFinancial({ at: this.elapsedSim, amount: 250, kind: 'bonus-income' });
    this.state.helpCooldown = this.elapsedSim + 180;
    this.toast('🪙 Recibiste $250. Revisa tu nómina antes de invertir.');
    this.emitChanged();
  }

  public claimMission(index: number): void {
    const reward = claimMission(this.state, index);
    if (!reward) return;
    this.recordFinancial({ at: this.elapsedSim, amount: reward, kind: 'bonus-income' });
    this.toast(`🎁 Objetivo completado: +${this.formatMoney(reward)}`);
    this.emitChanged();
  }

  public toggleSound(): void {
    this.state.soundEnabled = !this.state.soundEnabled;
    this.events.emit('sound', 'good');
    this.emitChanged();
  }

  public rate(branchIndex = this.state.selected): number {
    return demandRate(this.state, branchIndex, this.elapsedSim);
  }

  public staffCapacity(branchIndex = this.state.selected): number {
    return staffCapacity(this.state, branchIndex);
  }

  public wages(branchIndex = this.state.selected): number {
    return wagesPerSec(this.state, branchIndex);
  }

  public rent(branchIndex = this.state.selected): number {
    return rentPerSec(branchIndex);
  }

  public financials() {
    return financials(this.state);
  }

  public getFinancialReport(): FinancialReport | null {
    return this.reporting.getLastCompleted();
  }

  public masteryHistory(drink: number): string {
    return historyLabel(this.state, drink);
  }

  public formatMoney(value: number): string {
    return (value < 0 ? '−' : '') + '$' + Math.abs(value).toLocaleString('es-MX', { maximumFractionDigits: Math.abs(value) < 100 ? 1 : 0 });
  }

  public customLabel(custom: CustomerOrder['custom']): string {
    return customLabel(custom);
  }

  private timeoutManual(): void {
    const session = this.barista.getSession();
    const order = this.barista.cancel();
    if (!session || !order) return;
    loseOrder(this.state, this.elapsedSim, session.branch, order, true, this.recordFinancial);
    if (session.branch === this.state.selected) this.events.emit('visual', { type: 'angry', x: 318, y: 177, seed: order.id });
    this.toast('⌛ El cliente se fue: tardaste demasiado.');
    this.events.emit('sessionEnded', { reason: 'timeout' });
  }

  private applyBrewAction(action: BrewActionResult): void {
    if (action.sound) this.events.emit('sound', action.sound);
    this.emitChanged();
  }

  private applyBrewResult(result: BrewResult): void {
    const drink = result.order.drink;
    this.state.mastery[drink] = result.masteryGain ? Math.min(10000, (this.state.mastery[drink] ?? 0) + 1) : this.state.mastery[drink] ?? 0;
    this.state.pourAttempts[drink] = Math.min(1000000, (this.state.pourAttempts[drink] ?? 0) + 1);
    const history = this.state.pourHistory[drink] ?? [];
    history.push(result.grade);
    this.state.pourHistory[drink] = history.slice(-10);
    this.state.combo = result.combo;
    this.state.bestCombo = Math.max(this.state.bestCombo, result.bestCombo);
    const quality = result.quality + (result.perfect ? Math.min(this.state.combo, 10) * .012 : 0);
    const gain = deliver(this.state, this.elapsedSim, result.branch, result.order, quality, true, result.perfect, this.recordFinancial);
    if (result.branch === this.state.selected) this.events.emit('visual', { type: 'leaving', x: 310, y: 184, seed: result.order.id, letter: drinks[result.order.drink]?.letter });
    this.state.manualCount += 1;
    if (this.state.mastery[drink] === MASTER_THRESHOLD) this.toast(`🏅 ¡Dominaste ${drinks[drink]?.name ?? 'la receta'}! ${drink >= 2 ? 'Desbloqueaste una capa rápida.' : 'Ahora recibes +6% de propina manual.'}`);
    else if (result.masteryGain && this.state.combo >= 2) this.toast(`🔥 Racha ${this.state.combo} · Maestría ${Math.min(this.state.mastery[drink] ?? 0, MASTER_THRESHOLD)}/${MASTER_THRESHOLD}`);
    else this.toast(`${result.perfect ? '🌟 ¡Pedido perfecto!' : '☕ Pedido entregado'} · +${this.formatMoney(gain)}`);
    this.events.emit('sessionEnded', { reason: 'completed' });
    this.emitChanged();
  }

  private afford(price: number): boolean {
    if (this.state.money < price) {
      this.toast(`Te faltan ${this.formatMoney(price - this.state.money)} para esta inversión.`);
      return false;
    }
    return true;
  }

  private toast(message: string): void {
    this.events.emit('toast', message);
  }

  private emitChanged(): void {
    this.events.emit('changed', undefined);
  }
}
