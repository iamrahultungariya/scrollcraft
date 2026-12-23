/**
 * Lazy Memoized Computed Signals, Derived Transforms & Reactive Effects
 * Implements glitch-free diamond DAG evaluation with automatic cleanup.
 * Strictly under 650 LOC.
 */

import {
  runWithObserver,
  scheduleEffect,
  trackDependency,
  type ComputationNode,
  type EffectNode,
  type SignalNode,
} from './graph';
import { type ReadonlySignal, type SignalEquals, type SignalOptions } from './signal';

const defaultEquals = Object.is;

const UNSET = Symbol('scrollcraft.signal.unset');

class ComputedImpl<T> implements ReadonlySignal<T>, ComputationNode {
  private value: T | typeof UNSET = UNSET;
  private _version: number = 0;
  private isDirty: boolean = true;
  private isComputing: boolean = false;
  private isDestroyed: boolean = false;

  private readonly computeFn: () => T;
  private readonly equals: SignalEquals<T>;
  private readonly sources: Map<SignalNode, number> = new Map();
  private readonly dependents: Set<ComputationNode | EffectNode> = new Set();
  private readonly subscribers: Set<(value: T) => void> = new Set();
  private readonly subscriberEffect: EffectNode;

  constructor(computeFn: () => T, options?: SignalOptions<T>) {
    this.computeFn = computeFn;
    this.equals = options?.equals ?? defaultEquals;

    this.subscriberEffect = {
      _markDirty: () => {
        if (this.subscribers.size > 0 && !this.isDestroyed) {
          scheduleEffect(this.subscriberEffect);
        }
      },
      _run: () => {
        if (this.isDestroyed || this.subscribers.size === 0) return;
        const prevVersion = this._version;
        const nextVal = this.evaluate();
        if (this._version !== prevVersion) {
          for (const cb of this.subscribers) {
            try {
              cb(nextVal);
            } catch (err) {
              if (typeof console !== 'undefined') {
                console.error('[ScrollCraft] Error in computed signal subscriber:', err);
              }
            }
          }
        }
      },
      _isDisposed: () => this.isDestroyed || this.subscribers.size === 0,
    };
  }

  public get version(): number {
    return this._version;
  }

  public _recordSource(source: SignalNode, version: number): void {
    this.sources.set(source, version);
  }

  public _addDependent(dep: ComputationNode | EffectNode): void {
    if (!this.isDestroyed) {
      this.dependents.add(dep);
    }
  }

  public _removeDependent(dep: ComputationNode | EffectNode): void {
    this.dependents.delete(dep);
  }

  public _markDirty(): void {
    if (this.isDirty) {
      // Still ensure downstream subscriberEffect is scheduled if subscribed
      if (this.subscribers.size > 0 && !this.isDestroyed) {
        scheduleEffect(this.subscriberEffect);
      }
      return;
    }
    this.isDirty = true;

    if (this.dependents.size > 0) {
      const deps = Array.from(this.dependents);
      for (let i = 0; i < deps.length; i++) {
        deps[i]._markDirty();
      }
    }

    if (this.subscribers.size > 0 && !this.isDestroyed) {
      scheduleEffect(this.subscriberEffect);
    }
  }

  public _hasChanged(): boolean {
    if (this.value === UNSET) return true;
    for (const [source, recordedVersion] of this.sources) {
      if (typeof (source as Partial<ComputationNode>)._hasChanged === 'function') {
        if ((source as ComputationNode)._hasChanged()) {
          return true;
        }
      }
      if (source.version !== recordedVersion) {
        return true;
      }
    }
    return false;
  }

  private detachSources(): void {
    for (const source of this.sources.keys()) {
      source._removeDependent(this);
    }
    this.sources.clear();
  }

  private evaluate(): T {
    if (this.isDestroyed) {
      return this.value === UNSET ? (undefined as T) : this.value;
    }

    if (!this.isDirty && this.value !== UNSET) {
      return this.value;
    }

    if (this.value !== UNSET && !this._hasChanged()) {
      this.isDirty = false;
      return this.value;
    }

    if (this.isComputing) {
      throw new Error('[ScrollCraft] Circular dependency detected in computed signal.');
    }

    this.isComputing = true;
    this.detachSources();

    try {
      const nextValue = runWithObserver(this, this.computeFn);
      this.isDirty = false;

      if (this.value === UNSET || !this.equals(this.value, nextValue)) {
        this.value = nextValue;
        this._version++;
      }
      return this.value;
    } finally {
      this.isComputing = false;
    }
  }

  public peek(): T {
    return this.evaluate();
  }

  public get(): T {
    const val = this.evaluate();
    trackDependency(this, (src, observer) => {
      src._addDependent(observer);
      const recordFn = (observer as { _recordSource?: (s: SignalNode, v: number) => void })._recordSource;
      if (typeof recordFn === 'function') {
        recordFn.call(observer, src, src.version);
      }
    });
    return val;
  }

  public subscribe(callback: (value: T) => void): () => void {
    if (this.isDestroyed) return () => {};
    this.subscribers.add(callback);

    const current = this.evaluate();
    try {
      callback(current);
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error('[ScrollCraft] Error in initial computed subscriber callback:', err);
      }
    }

    return () => {
      this.subscribers.delete(callback);
    };
  }

  public destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.detachSources();
    this.subscribers.clear();
    this.dependents.clear();
  }
}

export function computed<T>(
  computeFn: () => T,
  options?: SignalOptions<T>
): ReadonlySignal<T> {
  return new ComputedImpl<T>(computeFn, options);
}

export function derive<T, R>(
  source: ReadonlySignal<T>,
  transform: (value: T) => R,
  options?: SignalOptions<R>
): ReadonlySignal<R>;
export function derive<const Deps extends readonly ReadonlySignal<any>[], R>(
  sources: Deps,
  transform: (
    ...values: {
      [K in keyof Deps]: Deps[K] extends ReadonlySignal<infer V> ? V : never;
    }
  ) => R,
  options?: SignalOptions<R>
): ReadonlySignal<R>;
export function derive<R>(
  sourceOrSources: ReadonlySignal<any> | readonly ReadonlySignal<any>[],
  transform: (...values: any[]) => R,
  options?: SignalOptions<R>
): ReadonlySignal<R> {
  if (Array.isArray(sourceOrSources)) {
    return computed(() => {
      const values = new Array(sourceOrSources.length);
      for (let i = 0; i < sourceOrSources.length; i++) {
        values[i] = sourceOrSources[i].get();
      }
      return transform(...values);
    }, options);
  }
  const single = sourceOrSources as ReadonlySignal<any>;
  return computed(() => transform(single.get()), options);
}

class EffectImpl implements EffectNode {
  private readonly fn: () => void | (() => void);
  private readonly sources: Map<SignalNode, number> = new Map();
  private cleanup: (() => void) | null = null;
  private disposed: boolean = false;
  private dirty: boolean = true;

  constructor(fn: () => void | (() => void)) {
    this.fn = fn;
    this._run();
  }

  public _recordSource(source: SignalNode, version: number): void {
    this.sources.set(source, version);
  }

  public _markDirty(): void {
    if (this.disposed) return;
    this.dirty = true;
    scheduleEffect(this);
  }

  public _isDisposed(): boolean {
    return this.disposed;
  }

  private detachSources(): void {
    for (const source of this.sources.keys()) {
      source._removeDependent(this);
    }
    this.sources.clear();
  }

  private runCleanup(): void {
    if (this.cleanup) {
      const fn = this.cleanup;
      this.cleanup = null;
      try {
        fn();
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.error('[ScrollCraft] Error in reactive effect cleanup:', err);
        }
      }
    }
  }

  private hasAnySourceChanged(): boolean {
    if (this.sources.size === 0) return true;
    for (const [source, recordedVersion] of this.sources) {
      if (typeof (source as Partial<ComputationNode>)._hasChanged === 'function') {
        if ((source as ComputationNode)._hasChanged()) {
          return true;
        }
      }
      if (source.version !== recordedVersion) {
        return true;
      }
    }
    return false;
  }

  public _run(): void {
    if (this.disposed) return;
    if (!this.dirty) return;
    if (!this.hasAnySourceChanged()) {
      this.dirty = false;
      return;
    }

    this.dirty = false;
    this.runCleanup();
    this.detachSources();

    const maybeCleanup = runWithObserver(this, this.fn);
    if (typeof maybeCleanup === 'function') {
      this.cleanup = maybeCleanup;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.runCleanup();
    this.detachSources();
  }
}

export function effect(fn: () => void | (() => void)): () => void {
  const node = new EffectImpl(fn);
  return () => node.dispose();
}
