import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  FixedStepSpring,
  createRuntime,
  defaultScheduler,
  dirtyDomRenderer,
  signal,
} from '@scrollcraft/core';
import {
  Motion,
  bindElementSignals,
  interpolateStops,
  isReadonlySignal,
  useScroll,
  useSignalValue,
  useSpring,
  useTransform,
} from '../index';

function createMockElement(initialStyle?: Partial<CSSStyleDeclaration>): HTMLElement {
  const style: Record<string, string> = {
    transform: initialStyle?.transform ?? '',
    opacity: initialStyle?.opacity ?? '',
  };
  return { style } as unknown as HTMLElement;
}

describe('Phase 3 (v0.5.0-beta) — Signal Hooks, Bindings & Motion', () => {
  beforeEach(() => {
    defaultScheduler.destroy();
    dirtyDomRenderer.clear();
  });

  afterEach(() => {
    defaultScheduler.destroy();
    dirtyDomRenderer.clear();
  });

  it('isReadonlySignal distinguishes signals from plain values', () => {
    const s = signal(10);
    expect(isReadonlySignal(s)).toBe(true);
    expect(isReadonlySignal(10)).toBe(false);
    expect(isReadonlySignal(null)).toBe(false);
    expect(isReadonlySignal({ get: () => 1 })).toBe(false);
    s.destroy();
  });

  it('bindElementSignals flushes initial frame, batches updates via scheduler, and restores styles on dispose', () => {
    const el = createMockElement({ transform: 'translateX(5px)', opacity: '0.9' });
    const y = signal(0);
    const opacity = signal(1);

    const dispose = bindElementSignals(el, { y, opacity });
    // Unchanged default values (y=0, opacity=1) must NOT trigger redundant DOM writes
    expect(el.style.transform).toBe('translateX(5px)');
    expect(el.style.opacity).toBe('0.9');

    // Update signals multiple times before the frame flushes -> coalesced single commit
    y.set(120);
    y.set(240);
    opacity.set(0.25);

    expect(defaultScheduler.hasActiveWork()).toBe(true);
    defaultScheduler.flushFrame(16);

    expect(el.style.transform).toBe('translate3d(0.00px, 240.00px, 0.00px)');
    expect(el.style.opacity).toBe('0.2500');
    expect(defaultScheduler.hasActiveWork()).toBe(false);

    // Dispose must restore initial inline styles and detach signal listeners
    dispose();
    expect(el.style.transform).toBe('translateX(5px)');
    expect(el.style.opacity).toBe('0.9');

    y.set(500);
    expect(dirtyDomRenderer.getDirtyCount()).toBe(0);
    expect(defaultScheduler.hasActiveWork()).toBe(false);

    // Idempotent second dispose
    dispose();
    y.destroy();
    opacity.destroy();
  });

  it('interpolateStops supports 2-stop, multi-stop piecewise, clamped, and unclamped modes', () => {
    // 2-stop linear clamped
    expect(interpolateStops(50, [0, 100], [0, 50], true)).toBe(25);
    expect(interpolateStops(200, [0, 100], [0, 50], true)).toBe(50);

    // 2-stop unclamped
    expect(interpolateStops(200, [0, 100], [0, 50], false)).toBe(100);

    // Multi-stop piecewise
    expect(interpolateStops(0, [0, 50, 100], [0, 100, 20], true)).toBe(0);
    expect(interpolateStops(25, [0, 50, 100], [0, 100, 20], true)).toBe(50);
    expect(interpolateStops(50, [0, 50, 100], [0, 100, 20], true)).toBe(100);
    expect(interpolateStops(75, [0, 50, 100], [0, 100, 20], true)).toBe(60);
    expect(interpolateStops(100, [0, 50, 100], [0, 100, 20], true)).toBe(20);
    expect(interpolateStops(150, [0, 50, 100], [0, 100, 20], true)).toBe(20);
  });

  it('Motion.div renders SSR cleanly, strips non-DOM props, and preserves regular style props', () => {
    const y = signal(40);
    const opacity = signal(0.8);

    const html = renderToString(
      <Motion.div
        className="hero-card"
        style={{ y, opacity, backgroundColor: 'red' }}
        scroll={{ y: [100, 0], opacity: [0, 1] }}
        start="top bottom"
        end="center center"
        clamp={true}
      >
        ScrollCraft
      </Motion.div>
    );

    expect(html).toContain('class="hero-card"');
    expect(html).toContain('background-color:red');
    expect(html).toContain('ScrollCraft');
    expect(html).not.toContain('scroll=');
    expect(html).not.toContain('start=');
    expect(html).not.toContain('end=');
    expect(html).not.toContain('clamp=');
    y.destroy();
    opacity.destroy();
  });

  it('useSignalValue, useTransform, useSpring, and useScroll compose cleanly in SSR', () => {
    const runtime = createRuntime({ id: 'ssr-compose-rt' });
    runtime.scrollY.set(50);

    function Hero() {
      const { scrollY } = useScroll({ runtime });
      const mapped = useTransform(scrollY, [0, 100], [0, 200]);
      const formatted = useTransform(mapped, (v) => `${v}px`);
      const springY = useSpring(mapped, { stiffness: 120, damping: 20 });
      const text = useSignalValue(formatted);
      const springVal = useSignalValue(springY);
      return (
        <div data-text={text} data-spring={springVal}>
          <Motion.span style={{ y: springY }} />
        </div>
      );
    }

    const html = renderToString(<Hero />);
    expect(html).toContain('data-text="100px"');
    expect(html).toContain('data-spring="100"');
    runtime.destroy();
  });

  it('FixedStepSpring settles cleanly via demand-driven scheduler task removal', () => {
    const spring = new FixedStepSpring(0, { stiffness: 300, damping: 28, mass: 1, precision: 0.01 });
    const out = signal(0);
    spring.setTarget(100);

    defaultScheduler.add('test-spring', 'simulate', (dt) => {
      const next = spring.update(dt);
      if (spring.isSettled()) {
        out.set(spring.getTarget());
        defaultScheduler.remove('test-spring', 'simulate');
      } else {
        out.set(next);
      }
    });

    expect(defaultScheduler.hasActiveWork()).toBe(true);
    let now = 0;
    for (let i = 0; i < 180; i++) {
      now += 16.67;
      defaultScheduler.flushFrame(now);
      if (!defaultScheduler.hasActiveWork()) break;
    }

    expect(out.peek()).toBe(100);
    expect(defaultScheduler.hasActiveWork()).toBe(false);
    out.destroy();
  });
});
