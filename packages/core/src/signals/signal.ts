/**
 * Reactive Writable Signal Primitive
 * Zero-array-spread Set-based observable implementing IScrollValue<T>.
 * Strictly under 650 LOC.
 */

import { IScrollValue } from '../types';
import {
  beginBatch,
  endBatch,
  trackDependency,
  type ComputationNode,
  type EffectNode,
  type SignalNode,
} from './graph';

export type SignalEquals<T> = (a: T, b: T) => boolean;

export interface SignalOptions<T> {
  equals?: SignalEquals<T>;
}

export interface ReadonlySignal<T = number> {
  get(): T;
  peek(): T;
  subscribe(callback: (value: T) => void): () => void;
  destroy(): void;
}

export interface WritableSignal<T = number> extends ReadonlySignal<T>, IScrollValue<T> {
  set(nextValue: T): void;
  update(updater: (prev: T) => T): void;
}

const defaultEquals = Object.is;

export class SignalImpl<T = number> implements WritableSignal<T>, SignalNode {
  private value: T;
  private _version: number = 0;
  private readonly equals: SignalEquals<T>;
  private readonly subscribers: Set<(value: T) => void> = new Set();
  private readonly dependents: Set<ComputationNode | EffectNode> = new Set();
  private isDestroyed: boolean = false;

  constructor(initialValue: T, options?: SignalOptions<T>) {
    this.value = initialValue;
    this.equals = options?.equals ?? defaultEquals;
  }

  public get version(): number {
    return this._version;
  }

  public _addDependent(dep: ComputationNode | EffectNode): void {
    if (!this.isDestroyed) {
      this.dependents.add(dep);
    }
  }

  public _removeDependent(dep: ComputationNode | EffectNode): void {
    this.dependents.delete(dep);
  }

  public peek(): T {
    return this.value;
  }

  public get(): T {
    trackDependency(this, (src, observer) => {
      src._addDependent(observer);
      const recordFn = (observer as { _recordSource?: (s: SignalNode, v: number) => void })._recordSource;
      if (typeof recordFn === 'function') {
        recordFn.call(observer, src, src.version);
      }
    });
    return this.value;
  }

  public set(nextValue: T): void {
    if (this.isDestroyed || this.equals(this.value, nextValue)) return;
    this.value = nextValue;
    this._version++;

    beginBatch();
    try {
      // Mark all downstream computed & effect nodes dirty before notifying direct subscribers
      if (this.dependents.size > 0) {
        const deps = Array.from(this.dependents);
        for (let i = 0; i < deps.length; i++) {
          deps[i]._markDirty();
        }
      }

      if (this.subscribers.size > 0) {
        for (const callback of this.subscribers) {
          try {
            callback(this.value);
          } catch (err) {
            if (typeof console !== 'undefined') {
              console.error('[ScrollCraft] Error in signal subscriber:', err);
            }
          }
        }
      }
    } finally {
      endBatch();
    }
  }

  public update(updater: (prev: T) => T): void {
    this.set(updater(this.value));
  }

  public subscribe(callback: (value: T) => void): () => void {
    if (this.isDestroyed) return () => {};
    this.subscribers.add(callback);

    // Immediately emit current value on subscription (matches ScrollValue contract)
    try {
      callback(this.value);
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error('[ScrollCraft] Error in initial signal subscriber callback:', err);
      }
    }

    return () => {
      this.subscribers.delete(callback);
    };
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.subscribers.clear();
    this.dependents.clear();
  }
}

export function signal<T = number>(
  initialValue: T,
  options?: SignalOptions<T>
): WritableSignal<T> {
  return new SignalImpl<T>(initialValue, options);
}
