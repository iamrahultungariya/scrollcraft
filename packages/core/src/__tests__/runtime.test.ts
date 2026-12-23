import { describe, it, expect, vi, afterEach } from 'vitest';
import { LifecycleScope, createRuntime } from '../runtime';
import { effect } from '../signals';
import { InertiaEngine } from '../inertia';
import type { ScrollMetrics } from '../types';

describe('v0.3.0 Runtime Foundation & InertiaEngine Fixes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('disposes LifecycleScope registrations in LIFO order and is idempotent', () => {
    const scope = new LifecycleScope();
    const order: string[] = [];

    scope.register(() => order.push('first'));
    const unregisterSecond = scope.register(() => order.push('second'));
    scope.register(() => {
      throw new Error('boom');
    });
    scope.register(() => order.push('fourth'));

    expect(scope.getCount()).toBe(4);
    unregisterSecond();
    expect(scope.getCount()).toBe(3);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    scope.dispose();
    scope.dispose(); // idempotent

    expect(scope.getCount()).toBe(0);
    expect(scope.isDisposed()).toBe(true);
    expect(order).toEqual(['fourth', 'first']);
    expect(errSpy).toHaveBeenCalledTimes(1);
  });

  it('atomically updates ScrollCraftRuntime signals and clears registrations on destroy', () => {
    const runtime = createRuntime({ id: 'test-rt' });
    const snapshots: string[] = [];

    const disposeEffect = effect(() => {
      snapshots.push(
        `${runtime.scrollY.get()}|${runtime.scrollProgress.get()}|${runtime.direction.get()}`
      );
    });
    runtime.registerCleanup(disposeEffect);

    expect(snapshots).toEqual(['0|0|0']);
    expect(runtime.getActiveRegistrations()).toBe(1);

    runtime.updateScrollMetrics({
      scroll: 500,
      limit: 1000,
      velocity: 120,
      direction: 1,
      progress: 0.5,
      current: 500,
      target: 500,
      maxScroll: 1000,
    });

    // Batched: exactly ONE combined snapshot emitted
    expect(snapshots).toEqual(['0|0|0', '500|0.5|1']);

    runtime.destroy();
    expect(runtime.isDestroyed()).toBe(true);
    expect(runtime.getActiveRegistrations()).toBe(0);

    // Post-destroy updates are safe no-ops
    runtime.updateScrollMetrics({
      scroll: 900,
      limit: 1000,
      velocity: 0,
      direction: 1,
      progress: 0.9,
      current: 900,
      target: 900,
      maxScroll: 1000,
    });
    expect(snapshots).toHaveLength(2);
  });

  it('emits immutable ScrollMetrics snapshots on change in InertiaEngine', () => {
    const engine = new InertiaEngine({ smoothWheel: true, subpixelSnap: false });
    const received: ScrollMetrics[] = [];

    engine.subscribe((m) => received.push(m));
    const initial = received[0];

    // Invoke private onLenisScroll directly to verify snapshot immutability without DOM Lenis dependency
    const onLenisScroll = (engine as unknown as { onLenisScroll: (e: Record<string, unknown>) => void }).onLenisScroll;
    onLenisScroll({ scroll: 250, limit: 1000, velocity: 10, direction: 1, progress: 0.25, targetScroll: 250 });
    const afterFirst = engine.getMetrics();
    expect(afterFirst).not.toBe(initial);
    expect(afterFirst.scroll).toBe(250);
    expect(initial.scroll).toBe(0); // original snapshot untouched

    // Identical update must preserve reference and skip redundant notify
    const countBeforeSame = received.length;
    onLenisScroll({ scroll: 250, limit: 1000, velocity: 10, direction: 1, progress: 0.25, targetScroll: 250 });
    expect(engine.getMetrics()).toBe(afterFirst);
    expect(received.length).toBe(countBeforeSame);

    engine.destroy();
  });

  it('tracks native scroll events without instantiating Lenis when nativeOnly: true', () => {
    const listeners = new Map<string, EventListener>();
    const fakeWindow = {
      scrollY: 0,
      pageYOffset: 0,
      innerHeight: 800,
      addEventListener: vi.fn((name: string, fn: EventListener) => {
        listeners.set(name, fn);
      }),
      removeEventListener: vi.fn((name: string) => {
        listeners.delete(name);
      }),
      matchMedia: vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    };
    const fakeDocument = {
      documentElement: { scrollHeight: 2800 },
    };

    const origWindow = (globalThis as { window?: unknown }).window;
    const origDocument = (globalThis as { document?: unknown }).document;
    (globalThis as { window?: unknown }).window = fakeWindow;
    (globalThis as { document?: unknown }).document = fakeDocument;

    try {
      const engine = new InertiaEngine({ smoothWheel: true, subpixelSnap: false });
      const runtime = createRuntime();
      engine.init({ nativeOnly: true });
      const disconnect = engine.connectRuntime(runtime);

      expect(engine.getLenis()).toBeNull();
      expect(listeners.has('scroll')).toBe(true);

      fakeWindow.scrollY = 400;
      listeners.get('scroll')?.(new Event('scroll'));

      expect(engine.getMetrics().scroll).toBe(400);
      expect(engine.getMetrics().progress).toBeCloseTo(0.2, 5);
      expect(runtime.scrollY.get()).toBe(400);
      expect(runtime.scrollProgress.get()).toBeCloseTo(0.2, 5);

      disconnect();
      engine.destroy();
      runtime.destroy();
    } finally {
      (globalThis as { window?: unknown }).window = origWindow;
      (globalThis as { document?: unknown }).document = origDocument;
    }
  });
});
