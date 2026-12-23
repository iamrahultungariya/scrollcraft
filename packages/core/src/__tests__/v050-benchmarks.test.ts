import { describe, it, expect } from 'vitest';
import {
  ECSWorld,
  FrameScheduler,
  DirtyDomRenderer,
  signal,
  derive,
  effect,
  batch,
} from '../index';

describe('v0.5.0 Benchmarks & Release Audit Invariants', () => {
  it.each([10, 100, 500, 1000])(
    'ECS parallax system handles %i entities cleanly and skips stationary writes',
    (count) => {
      const world = new ECSWorld(Math.max(count, 256));
      for (let i = 0; i < count; i++) {
        const el = { style: { transform: '', opacity: '' } } as unknown as HTMLElement;
        world.addParallax(el, { speed: 0.25 + (i % 5) * 0.1, origin: 'top', elementStart: 0 });
      }

      const start = performance.now();
      const firstDirty = world.updateParallax(500);
      const elapsed = performance.now() - start;

      expect(firstDirty).toBe(count);
      expect(world.commit()).toBe(count);
      expect(elapsed).toBeLessThan(50);

      // Same scrollY must produce 0 dirty entities and 0 DOM commits
      expect(world.updateParallax(500)).toBe(0);
      expect(world.commit()).toBe(0);

      world.destroy();
    }
  );

  it('DirtyDomRenderer skips unchanged writes across 100 elements', () => {
    const renderer = new DirtyDomRenderer();
    const elements: HTMLElement[] = [];
    for (let i = 0; i < 100; i++) {
      elements.push({ style: { transform: '', opacity: '' } } as unknown as HTMLElement);
    }

    for (let i = 0; i < 100; i++) {
      renderer.setPosition(elements[i], 0, i * 2, 0);
    }
    const firstWrites = renderer.flush();
    expect(firstWrites).toBe(99); // i=0 stays at (0,0,0) -> skipped!

    // Repeating identical values must perform 0 DOM writes
    for (let i = 0; i < 100; i++) {
      renderer.setPosition(elements[i], 0, i * 2, 0);
    }
    expect(renderer.flush()).toBe(0);
    renderer.clear();
  });

  it('Signal graph evaluates diamond DAG glitch-free in a single pass', () => {
    const root = signal(1);
    const left = derive(root, (v) => v * 2);
    const right = derive(root, (v) => v * 10);
    let runs = 0;
    const seen: number[] = [];

    const dispose = effect(() => {
      runs++;
      seen.push(left.get() + right.get());
    });

    expect(seen).toEqual([12]);

    batch(() => {
      root.set(2);
      root.set(3);
    });

    expect(runs).toBe(2);
    expect(seen).toEqual([12, 36]);

    dispose();
    root.destroy();
    left.destroy();
    right.destroy();
  });

  it('FrameScheduler enters sleep mode with 0 active work once tasks finish', () => {
    const scheduler = new FrameScheduler();
    let ran = 0;
    scheduler.scheduleMeasure(() => {
      ran++;
    });

    expect(scheduler.hasActiveWork()).toBe(true);
    scheduler.flushFrame(16);
    expect(ran).toBe(1);
    expect(scheduler.hasActiveWork()).toBe(false);
    scheduler.destroy();
  });
});
