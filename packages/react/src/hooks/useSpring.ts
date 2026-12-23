'use client';

/**
 * Demand-driven Fixed-Timestep Spring Signal Hook for ScrollCraft v0.5.0-beta.
 * Wakes defaultScheduler only while unsettled; sleeps immediately once settled.
 * Strictly under 650 LOC.
 */

import { useEffect, useId, useRef } from 'react';
import {
  FixedStepSpring,
  defaultScheduler,
  signal,
  type ReadonlySignal,
  type WritableSignal,
} from '@scrollcraft/core';
import { isReadonlySignal } from '../bindings/bindings';

export interface UseSpringOptions {
  /** Spring stiffness. Default: 120. */
  stiffness?: number;
  /** Spring damping. Default: 20. */
  damping?: number;
  /** Spring mass. Default: 1. */
  mass?: number;
  /** Settling precision threshold. Default: 0.001. */
  precision?: number;
}

export function useSpring(
  source: ReadonlySignal<number> | number,
  config?: UseSpringOptions
): ReadonlySignal<number> {
  const reactId = useId();
  const taskId = `sc-spring-${reactId}`;

  const initialValue = isReadonlySignal<number>(source) ? source.peek() : source;

  const outputRef = useRef<WritableSignal<number> | null>(null);
  if (!outputRef.current) {
    outputRef.current = signal(initialValue);
  }

  const springRef = useRef<FixedStepSpring | null>(null);
  if (!springRef.current) {
    springRef.current = new FixedStepSpring(initialValue, config);
  }

  const activeTaskRef = useRef<boolean>(false);

  const ensureRunning = () => {
    const spring = springRef.current;
    const output = outputRef.current;
    if (!spring || !output || activeTaskRef.current || spring.isSettled()) return;

    activeTaskRef.current = true;
    defaultScheduler.add(taskId, 'simulate', (dt) => {
      const next = spring.update(dt);
      if (spring.isSettled()) {
        output.set(spring.getTarget());
        defaultScheduler.remove(taskId, 'simulate');
        activeTaskRef.current = false;
      } else {
        output.set(next);
      }
    });
  };

  useEffect(() => {
    const spring = springRef.current;
    const output = outputRef.current;
    if (!spring || !output) return;

    if (isReadonlySignal<number>(source)) {
      const initialTarget = source.peek();
      if (initialTarget !== spring.getTarget()) {
        spring.setTarget(initialTarget);
        ensureRunning();
      }
      const unsub = source.subscribe((nextTarget) => {
        spring.setTarget(nextTarget);
        ensureRunning();
      });
      return () => {
        unsub();
        if (activeTaskRef.current) {
          defaultScheduler.remove(taskId, 'simulate');
          activeTaskRef.current = false;
        }
      };
    } else {
      spring.setTarget(source);
      ensureRunning();
      return () => {
        if (activeTaskRef.current) {
          defaultScheduler.remove(taskId, 'simulate');
          activeTaskRef.current = false;
        }
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, taskId]);

  useEffect(() => {
    return () => {
      if (activeTaskRef.current) {
        defaultScheduler.remove(taskId, 'simulate');
        activeTaskRef.current = false;
      }
      if (outputRef.current) {
        outputRef.current.destroy();
        outputRef.current = null;
      }
    };
  }, [taskId]);

  return outputRef.current;
}
