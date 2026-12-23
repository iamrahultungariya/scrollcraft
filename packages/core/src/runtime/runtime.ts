/**
 * ScrollCraft v0.3.0 Runtime Container
 * Owns root reactive scroll signals and deterministic lifecycle cleanup.
 * Supports multiple isolated runtime instances plus a backward-compatible defaultRuntime.
 * Strictly under 650 LOC.
 */

import { ScrollMetrics } from '../types';
import { batch } from '../signals/batch';
import { signal, type WritableSignal } from '../signals/signal';
import { LifecycleScope, type Disposable } from './lifecycle';

export interface ScrollCraftRuntimeConfig {
  id?: string;
}

let runtimeSeq = 0;

export class ScrollCraftRuntime {
  public readonly id: string;
  public readonly scrollY: WritableSignal<number>;
  public readonly scrollProgress: WritableSignal<number>;
  public readonly velocity: WritableSignal<number>;
  public readonly direction: WritableSignal<1 | -1 | 0>;
  public readonly limit: WritableSignal<number>;

  private readonly lifecycle: LifecycleScope = new LifecycleScope();
  private destroyed: boolean = false;

  constructor(config?: ScrollCraftRuntimeConfig) {
    this.id = config?.id ?? `sc-runtime-${++runtimeSeq}`;
    this.scrollY = signal(0);
    this.scrollProgress = signal(0);
    this.velocity = signal(0);
    this.direction = signal<1 | -1 | 0>(0);
    this.limit = signal(0);
  }

  /**
   * Atomically updates all root scroll signals inside a single batch()
   * so downstream computed signals and effects observe a consistent snapshot.
   */
  public updateScrollMetrics(metrics: ScrollMetrics): void {
    if (this.destroyed) return;
    batch(() => {
      this.scrollY.set(metrics.scroll);
      this.scrollProgress.set(metrics.progress);
      this.velocity.set(metrics.velocity);
      this.direction.set(metrics.direction);
      this.limit.set(metrics.limit);
    });
  }

  public registerCleanup(cleanup: Disposable): Disposable {
    return this.lifecycle.register(cleanup);
  }

  public getActiveRegistrations(): number {
    return this.lifecycle.getCount();
  }

  public isDestroyed(): boolean {
    return this.destroyed;
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lifecycle.dispose();
    this.scrollY.destroy();
    this.scrollProgress.destroy();
    this.velocity.destroy();
    this.direction.destroy();
    this.limit.destroy();
  }
}

export function createRuntime(config?: ScrollCraftRuntimeConfig): ScrollCraftRuntime {
  return new ScrollCraftRuntime(config);
}

export const defaultRuntime = /* @__PURE__ */ createRuntime({ id: 'sc-runtime-default' });
