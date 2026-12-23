'use client';

/**
 * Signal-first useScroll() hook for ScrollCraft v0.5.0-beta.
 * Returns stable reactive signals — zero React re-renders during continuous scroll.
 * Strictly under 650 LOC.
 */

import { useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import {
  clamp,
  compileTrigger,
  defaultRuntime,
  defaultScheduler,
  signal,
  type ReadonlySignal,
  type ScrollCraftRuntime,
} from '@scrollcraft/core';
import { useScrollCraft } from '../context';

export interface UseScrollOptions {
  /** Optional target element ref to compute viewport-relative scroll progress [0..1]. */
  target?: React.RefObject<HTMLElement | null>;
  /** Trigger offsets: [start, end]. Default: ['top bottom', 'bottom top']. */
  offset?: [string, string];
  /** Optional explicit runtime instance. Defaults to nearest <ScrollCraft> or defaultRuntime. */
  runtime?: ScrollCraftRuntime;
}

export interface UseScrollReturn {
  scrollY: ReadonlySignal<number>;
  progress: ReadonlySignal<number>;
  velocity: ReadonlySignal<number>;
  direction: ReadonlySignal<1 | -1 | 0>;
}

export function useScroll(options: UseScrollOptions = {}): UseScrollReturn {
  const { runtime: contextRuntime } = useScrollCraft();
  const activeRuntime = options.runtime ?? contextRuntime ?? defaultRuntime;

  const target = options.target;
  const startOffset = options.offset?.[0] ?? 'top bottom';
  const endOffset = options.offset?.[1] ?? 'bottom top';

  // Local element-scoped progress signal (only allocated when target is provided)
  const localProgressRef = useRef<ReturnType<typeof signal<number>> | null>(null);
  if (target && !localProgressRef.current) {
    localProgressRef.current = signal(0);
  }

  useEffect(() => {
    if (!target || typeof window === 'undefined') return;

    const progressSig = localProgressRef.current ?? signal(0);
    localProgressRef.current = progressSig;

    const startTrigger = compileTrigger(startOffset);
    const endTrigger = compileTrigger(endOffset);

    let startPx = 0;
    let endPx = 1;
    let hasBounds = false;
    let cancelMeasure: (() => void) | null = null;
    let disposed = false;

    const updateProgress = (currentScrollY: number) => {
      if (!hasBounds || disposed) return;
      const span = endPx - startPx;
      const raw = span === 0 ? 0 : (currentScrollY - startPx) / span;
      progressSig.set(clamp(raw, 0, 1));
    };

    const measure = () => {
      if (disposed) return;
      const el = target.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollTop = activeRuntime.scrollY.peek();
      const winH = window.innerHeight || 0;
      startPx = startTrigger.evaluate(rect, winH, scrollTop);
      endPx = endTrigger.evaluate(rect, winH, scrollTop);
      hasBounds = true;
      updateProgress(scrollTop);
    };

    const scheduleMeasure = () => {
      if (disposed || cancelMeasure) return;
      cancelMeasure = defaultScheduler.scheduleMeasure(() => {
        cancelMeasure = null;
        measure();
      });
    };

    // Initial synchronous measure so frame 0 is accurate
    measure();

    const unsubScroll = activeRuntime.scrollY.subscribe((y) => {
      if (!hasBounds) {
        scheduleMeasure();
        return;
      }
      updateProgress(y);
    });

    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      disposed = true;
      unsubScroll();
      window.removeEventListener('resize', scheduleMeasure);
      if (cancelMeasure) {
        cancelMeasure();
        cancelMeasure = null;
      }
    };
  }, [target, startOffset, endOffset, activeRuntime]);

  useEffect(() => {
    return () => {
      if (localProgressRef.current) {
        localProgressRef.current.destroy();
        localProgressRef.current = null;
      }
    };
  }, []);

  return useMemo<UseScrollReturn>(
    () => ({
      scrollY: activeRuntime.scrollY,
      progress: target && localProgressRef.current ? localProgressRef.current : activeRuntime.scrollProgress,
      velocity: activeRuntime.velocity,
      direction: activeRuntime.direction,
    }),
    [activeRuntime, target]
  );
}
