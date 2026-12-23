/**
 * Fixed-Timestep Bounded Spring Simulator
 * Prevents physics divergence after long frames or background tab resumes.
 * Reuses springStep() from core math with zero per-substep allocations.
 * Strictly under 650 LOC.
 */

import { springStep } from '../math';
import type { SpringConfig, SpringState } from '../types';

export const FIXED_SPRING_DT = 1 / 120;
export const MAX_SPRING_SUBSTEPS = 4;
export const MAX_SPRING_FRAME_DT = 0.05;

export interface FixedStepSpringState extends SpringState {
  accumulator: number;
}

export function stepSpringFixed(
  state: FixedStepSpringState,
  target: number,
  config: SpringConfig,
  frameDt: number
): FixedStepSpringState {
  const clampedDt = Math.min(Math.max(Number.isFinite(frameDt) ? frameDt : 0, 0), MAX_SPRING_FRAME_DT);
  state.accumulator += clampedDt;

  let substeps = 0;
  while (state.accumulator >= FIXED_SPRING_DT && substeps < MAX_SPRING_SUBSTEPS) {
    springStep(state.position, target, state.velocity, config, FIXED_SPRING_DT, state);
    state.accumulator -= FIXED_SPRING_DT;
    substeps++;
    if (state.settled) {
      state.accumulator = 0;
      break;
    }
  }

  // If frameDt was smaller than FIXED_SPRING_DT, run remainder cleanly when non-zero
  if (substeps === 0 && clampedDt > 0 && !state.settled) {
    springStep(state.position, target, state.velocity, config, clampedDt, state);
    state.accumulator = 0;
  }

  // Bound leftover accumulator so a hitch never creates a backlog of substeps
  if (substeps >= MAX_SPRING_SUBSTEPS) {
    state.accumulator = 0;
  }

  return state;
}

export class FixedStepSpring {
  public readonly state: FixedStepSpringState;
  private config: SpringConfig;
  private target: number;

  constructor(initialValue: number = 0, config?: Partial<SpringConfig>) {
    this.target = initialValue;
    this.config = {
      stiffness: config?.stiffness ?? 120,
      damping: config?.damping ?? 20,
      mass: config?.mass ?? 1,
      precision: config?.precision ?? 0.001,
    };
    this.state = {
      position: initialValue,
      velocity: 0,
      settled: true,
      accumulator: 0,
    };
  }

  public setTarget(nextTarget: number): void {
    if (this.target === nextTarget) return;
    this.target = nextTarget;
    this.state.settled = false;
  }

  public getTarget(): number {
    return this.target;
  }

  public getPosition(): number {
    return this.state.position;
  }

  public isSettled(): boolean {
    return this.state.settled;
  }

  public update(frameDt: number): number {
    stepSpringFixed(this.state, this.target, this.config, frameDt);
    return this.state.position;
  }

  public reset(value: number): void {
    this.target = value;
    this.state.position = value;
    this.state.velocity = 0;
    this.state.settled = true;
    this.state.accumulator = 0;
  }
}
