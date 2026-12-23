import { describe, it, expect, vi } from 'vitest';
import { signal, computed, derive, effect, batch } from '../signals';
import { createScrollValue } from '../scroll-value';

describe('v0.3.0 Reactive Signal Graph', () => {
  it('reads, updates, peeks, and skips identical values', () => {
    const count = signal(10);
    const sub = vi.fn();

    const unsub = count.subscribe(sub);
    expect(sub).toHaveBeenCalledTimes(1);
    expect(sub).toHaveBeenCalledWith(10);
    expect(count.peek()).toBe(10);

    count.set(10);
    expect(sub).toHaveBeenCalledTimes(1);

    count.update((n) => n + 5);
    expect(count.get()).toBe(15);
    expect(sub).toHaveBeenCalledTimes(2);
    expect(sub).toHaveBeenLastCalledWith(15);

    unsub();
    count.set(20);
    expect(sub).toHaveBeenCalledTimes(2);
  });

  it('derives values lazily and supports multi-source tuple derive', () => {
    const scrollY = signal(0);
    const limit = signal(1000);
    const computeCount = vi.fn();

    const progress = derive([scrollY, limit], (y, max) => {
      computeCount();
      return Math.min(1, Math.max(0, y / max));
    });

    // Lazy: not evaluated before read
    expect(computeCount).toHaveBeenCalledTimes(0);

    expect(progress.get()).toBe(0);
    expect(computeCount).toHaveBeenCalledTimes(1);

    // Cached on repeated read
    expect(progress.get()).toBe(0);
    expect(computeCount).toHaveBeenCalledTimes(1);

    scrollY.set(500);
    expect(progress.get()).toBe(0.5);
    expect(computeCount).toHaveBeenCalledTimes(2);
  });

  it('evaluates diamond DAGs glitch-free (1 effect run per update)', () => {
    const source = signal(1);
    const doubled = derive(source, (n) => n * 2);
    const tripled = derive(source, (n) => n * 3);
    const sum = computed(() => doubled.get() + tripled.get());

    const observed: number[] = [];
    const dispose = effect(() => {
      observed.push(sum.get());
    });

    expect(observed).toEqual([5]);

    source.set(2);
    expect(observed).toEqual([5, 10]);

    source.set(4);
    expect(observed).toEqual([5, 10, 20]);

    dispose();
    source.set(10);
    expect(observed).toEqual([5, 10, 20]);
  });

  it('coalesces multiple writes inside batch()', () => {
    const a = signal(1);
    const b = signal(2);
    const total = computed(() => a.get() + b.get());
    const runs: number[] = [];

    const dispose = effect(() => {
      runs.push(total.get());
    });

    expect(runs).toEqual([3]);

    batch(() => {
      a.set(10);
      b.set(20);
      a.set(100);
    });

    expect(runs).toEqual([3, 120]);
    dispose();
  });

  it('runs effect cleanup before re-run and on dispose', () => {
    const x = signal(0);
    const events: string[] = [];

    const dispose = effect(() => {
      const val = x.get();
      events.push(`run:${val}`);
      return () => {
        events.push(`cleanup:${val}`);
      };
    });

    expect(events).toEqual(['run:0']);
    x.set(1);
    expect(events).toEqual(['run:0', 'cleanup:0', 'run:1']);
    dispose();
    expect(events).toEqual(['run:0', 'cleanup:0', 'run:1', 'cleanup:1']);
  });

  it('stops notifying after destroy and integrates with ScrollValue.derive()', () => {
    const sv = createScrollValue(0);
    const pct = sv.derive((v) => Math.round(v * 100));
    const sub = vi.fn();

    pct.subscribe(sub);
    expect(sub).toHaveBeenLastCalledWith(0);

    sv.set(0.75);
    expect(pct.get()).toBe(75);
    expect(sub).toHaveBeenLastCalledWith(75);

    sv.destroy();
    sv.set(1);
    expect(sv.peek()).toBe(0.75);
    pct.destroy();
  });

  it('detects circular dependencies in computed signals', () => {
    let b: ReturnType<typeof computed<number>>;
    const a: ReturnType<typeof computed<number>> = computed(() => b.get() + 1);
    b = computed(() => a.get() + 1);

    expect(() => a.get()).toThrow(/Circular dependency/);
  });
});
