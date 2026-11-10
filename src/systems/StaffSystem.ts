import type { GameState, RandomSource, StaffMember } from '../core/types';
import { randomBetween } from '../core/GameState';
import { branches } from '../data/branches';
import { peopleNames } from '../data/balance';
import { hireCost, trainCost } from './EconomySystem';

export function hireStaff(state: GameState, branchIndex: number, random: RandomSource): StaffMember | null {
  const branch = state.branches[branchIndex];
  if (!branch || branch.staff.length >= 12) return null;
  const skill = random.next() < .25 ? 2 : 1;
  const pace = random.next() < .3 ? 3 : 2;
  const definition = branches[branchIndex];
  const worker: StaffMember = {
    id: state.id++,
    name: peopleNames[Math.floor(randomBetween(random, 0, peopleNames.length))] ?? 'Barista',
    skill,
    pace,
    wage: (definition?.factor ?? 1) * (.65 + .2 * skill + .11 * pace),
    exp: 0,
  };
  branch.staff.push(worker);
  return worker;
}

export function trainStaff(state: GameState, branchIndex: number, workerId: number): StaffMember | null {
  const worker = state.branches[branchIndex]?.staff.find(item => item.id === workerId);
  if (!worker || worker.skill >= 5) return null;
  worker.skill += 1;
  if (worker.skill % 2 === 0) worker.pace = Math.min(5, worker.pace + 1);
  worker.wage *= 1.13;
  state.trainings += 1;
  return worker;
}

export function dismissalCost(worker: StaffMember): number {
  return Math.round(worker.wage * 45);
}

export function dismissStaff(state: GameState, branchIndex: number, workerId: number): StaffMember | null {
  const branch = state.branches[branchIndex];
  if (!branch) return null;
  const worker = branch.staff.find(item => item.id === workerId);
  if (!worker) return null;
  branch.staff = branch.staff.filter(item => item.id !== workerId);
  for (let index = branch.jobs.length - 1; index >= 0; index -= 1) {
    const job = branch.jobs[index];
    if (job?.wid === workerId) {
      branch.jobs.splice(index, 1);
      if (job) branch.queue.unshift(job.order);
    }
  }
  return worker;
}

export function canHire(state: GameState, branchIndex: number): boolean {
  const branch = state.branches[branchIndex];
  return !!branch && branch.staff.length < 12 && state.money >= hireCost(state, branchIndex);
}

export function canTrain(state: GameState, branchIndex: number, workerId: number): boolean {
  const worker = state.branches[branchIndex]?.staff.find(item => item.id === workerId);
  return !!worker && worker.skill < 5 && state.money >= trainCost(branchIndex, worker);
}
