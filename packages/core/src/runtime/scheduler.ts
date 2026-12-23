/**
 * 6-Phase Demand-Driven Frame Scheduler for ScrollCraft v0.4.0
 *
 * Phase order per frame:
 *   1. INPUT    — wheel, touch, pointer, actual scroll position reads
 *   2. MEASURE  — invalidated layout measurements (one-shot or registered)
 *   3. SIMULATE — springs, damping, inertia (fixed-timestep substeps)
 *   4. DERIVE   — reactive signal graph & animation calculations
 *   5. COMMIT   — dirty DOM property writes
 *   6. SLEEP    — cancel RAF immediately when no active work remains
 *
 * Strictly under 650 LOC.
 */

import type { TickerPhase } from '../types';

export type SchedulerPhase = 'input' | 'measure' | 'simulate' | 'derive' | 'commit';

export type SchedulerCallback = (dt: number, elapsed: number, currentTime: number) => void;

export type SchedulerErrorHandler = (event: {
  id: string;
  phase: SchedulerPhase;
  error: unknown;
}) => void;

export const SCHEDULER_PHASES: readonly SchedulerPhase[] = [
  'input',
  'measure',
  'simulate',
  'derive',
  'commit',
] as const;

export const SCHEDULER_MIN_DT = 0.001;
export const SCHEDULER_MAX_DT = 0.033;

export function mapLegacyTickerPhase(phase: TickerPhase): SchedulerPhase {
  switch (phase) {
    case 'measure':
      return 'measure';
    case 'driver':
      return 'input';
    case 'update':
      return 'derive';
    case 'render':
      return 'commit';
  }
}

export class FrameScheduler {
  private readonly phases: Record<SchedulerPhase, Map<string, SchedulerCallback>> = {
    input: new Map(),
    measure: new Map(),
    simulate: new Map(),
    derive: new Map(),
    commit: new Map(),
  };

  private readonly pausedTasks: Set<string> = new Set();
  private readonly oneShotMeasureQueue: Set<() => void> = new Set();
  private readonly oneShotCommitQueue: Set<() => void> = new Set();

  private errorHandler: SchedulerErrorHandler | null = null;
  private running: boolean = false;
  private rafId: number | null = null;
  private lastTime: number = 0;
  private elapsedTime: number = 0;
  private frameCount: number = 0;

  public setErrorHandler(handler: SchedulerErrorHandler | null): void {
    this.errorHandler = handler;
  }

  public add(id: string, phase: SchedulerPhase, callback: SchedulerCallback): () => void {
    this.phases[phase].set(id, callback);
    this.pausedTasks.delete(id);
    this.wake();
    return () => this.remove(id, phase);
  }

  public remove(id: string, phase?: SchedulerPhase): void {
    if (phase) {
      this.phases[phase].delete(id);
      if (!this.hasTaskWithId(id)) {
        this.pausedTasks.delete(id);
      }
    } else {
      for (let i = 0; i < SCHEDULER_PHASES.length; i++) {
        this.phases[SCHEDULER_PHASES[i]].delete(id);
      }
      this.pausedTasks.delete(id);
    }

    if (!this.hasActiveWork()) {
      this.sleep();
    }
  }

  public pause(id: string): void {
    this.pausedTasks.add(id);
    if (!this.hasActiveWork()) {
      this.sleep();
    }
  }

  public resume(id: string): void {
    if (this.pausedTasks.delete(id)) {
      this.wake();
    }
  }

  /**
   * Queues a single coalesced layout read/measurement callback for the next MEASURE phase.
   * Returns a cancel function.
   */
  public scheduleMeasure(fn: () => void): () => void {
    this.oneShotMeasureQueue.add(fn);
    this.wake();
    return () => {
      this.oneShotMeasureQueue.delete(fn);
    };
  }

  /**
   * Queues a single coalesced DOM commit callback for the next COMMIT phase.
   * Returns a cancel function.
   */
  public scheduleCommit(fn: () => void): () => void {
    this.oneShotCommitQueue.add(fn);
    this.wake();
    return () => {
      this.oneShotCommitQueue.delete(fn);
    };
  }

  private hasTaskWithId(id: string): boolean {
    for (let i = 0; i < SCHEDULER_PHASES.length; i++) {
      if (this.phases[SCHEDULER_PHASES[i]].has(id)) return true;
    }
    return false;
  }

  public hasActiveWork(): boolean {
    if (this.oneShotMeasureQueue.size > 0 || this.oneShotCommitQueue.size > 0) {
      return true;
    }
    for (let i = 0; i < SCHEDULER_PHASES.length; i++) {
      const map = this.phases[SCHEDULER_PHASES[i]];
      for (const id of map.keys()) {
        if (!this.pausedTasks.has(id)) return true;
      }
    }
    return false;
  }

  public getTaskCount(): number {
    let total = 0;
    for (let i = 0; i < SCHEDULER_PHASES.length; i++) {
      total += this.phases[SCHEDULER_PHASES[i]].size;
    }
    return total;
  }

  public getFrameCount(): number {
    return this.frameCount;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public wake(): void {
    if (typeof requestAnimationFrame === 'undefined') return;
    if (this.running || !this.hasActiveWork()) return;

    this.running = true;
    this.lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public sleep(): void {
    if (!this.running && this.rafId === null) return;
    this.running = false;
    if (this.rafId !== null) {
      if (typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }
  }

  private runPhase(phase: SchedulerPhase, dt: number, currentTime: number): void {
    const map = this.phases[phase];
    if (map.size === 0) return;

    const entries = Array.from(map.entries());
    for (let i = 0; i < entries.length; i++) {
      const [id, callback] = entries[i];
      if (!map.has(id) || this.pausedTasks.has(id)) continue;
      try {
        callback(dt, this.elapsedTime, currentTime);
      } catch (error) {
        if (this.errorHandler) {
          try {
            this.errorHandler({ id, phase, error });
          } catch {
            // Diagnostics must never interrupt the frame loop
          }
        } else if (typeof console !== 'undefined') {
          console.error(`[ScrollCraft] scheduler task "${id}" failed during ${phase}.`, error);
        }
      }
    }
  }

  private drainQueue(queue: Set<() => void>, phase: SchedulerPhase): void {
    if (queue.size === 0) return;
    const list = Array.from(queue);
    queue.clear();

    for (let i = 0; i < list.length; i++) {
      try {
        list[i]();
      } catch (error) {
        if (this.errorHandler) {
          try {
            this.errorHandler({ id: `oneshot-${phase}`, phase, error });
          } catch {
            // Diagnostics must never interrupt the frame loop
          }
        } else if (typeof console !== 'undefined') {
          console.error(`[ScrollCraft] one-shot ${phase} callback failed.`, error);
        }
      }
    }
  }

  /**
   * Executes one deterministic 6-phase frame (useful for RAF loop and unit tests).
   */
  public flushFrame(currentTime?: number): void {
    const now =
      currentTime ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const rawDelta = this.lastTime > 0 ? (now - this.lastTime) / 1000 : 1 / 60;
    this.lastTime = now;

    const dt = Math.min(Math.max(rawDelta, SCHEDULER_MIN_DT), SCHEDULER_MAX_DT);
    this.elapsedTime += dt;
    this.frameCount++;

    // 1. INPUT
    this.runPhase('input', dt, now);

    // 2. MEASURE (registered tasks + coalesced one-shot reads)
    this.runPhase('measure', dt, now);
    this.drainQueue(this.oneShotMeasureQueue, 'measure');

    // 3. SIMULATE
    this.runPhase('simulate', dt, now);

    // 4. DERIVE
    this.runPhase('derive', dt, now);

    // 5. COMMIT (registered tasks + coalesced one-shot writes)
    this.runPhase('commit', dt, now);
    this.drainQueue(this.oneShotCommitQueue, 'commit');

    // 6. SLEEP (managed by tick() if idle)
  }

  private tick = (currentTime: number): void => {
    if (!this.running) return;

    this.flushFrame(currentTime);

    if (this.running && this.hasActiveWork()) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.sleep();
    }
  };

  public destroy(): void {
    this.sleep();
    for (let i = 0; i < SCHEDULER_PHASES.length; i++) {
      this.phases[SCHEDULER_PHASES[i]].clear();
    }
    this.pausedTasks.clear();
    this.oneShotMeasureQueue.clear();
    this.oneShotCommitQueue.clear();
    this.errorHandler = null;
  }
}

export function createScheduler(): FrameScheduler {
  return new FrameScheduler();
}

export const defaultScheduler = /* @__PURE__ */ createScheduler();
