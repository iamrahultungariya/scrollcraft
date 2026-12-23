/**
 * Lightweight Zero-Allocation Observable ScrollValue
 * Backed by the v0.3.0 reactive Signal graph for glitch-free derived motion values.
 * Strictly under 650 LOC.
 */

import { IScrollValue } from './types';
import { SignalImpl, type ReadonlySignal, type SignalOptions } from './signals/signal';
import { derive } from './signals/computed';

export class ScrollValue<T = number> implements IScrollValue<T>, ReadonlySignal<T> {
  private readonly inner: SignalImpl<T>;

  constructor(initialValue: T, options?: SignalOptions<T>) {
    this.inner = new SignalImpl<T>(initialValue, options);
  }

  public get version(): number {
    return this.inner.version;
  }

  public get(): T {
    return this.inner.get();
  }

  public peek(): T {
    return this.inner.peek();
  }

  public set(nextValue: T): void {
    this.inner.set(nextValue);
  }

  public update(updater: (prev: T) => T): void {
    this.inner.update(updater);
  }

  public derive<R>(transform: (value: T) => R, options?: SignalOptions<R>): ReadonlySignal<R> {
    return derive(this.inner, transform, options);
  }

  public subscribe(callback: (value: T) => void): () => void {
    return this.inner.subscribe(callback);
  }

  public destroy(): void {
    this.inner.destroy();
  }
}

export function createScrollValue<T = number>(
  initialValue: T,
  options?: SignalOptions<T>
): ScrollValue<T> {
  return new ScrollValue<T>(initialValue, options);
}
