'use client';

/**
 * Imperative Signal-to-DOM Bindings for ScrollCraft v0.5.0-beta
 *
 * Bridges reactive signals directly to DirtyDomRenderer via the demand-driven
 * FrameScheduler commit phase — zero React commits during continuous scrolling.
 * Strictly under 650 LOC.
 */

import {
  dirtyDomRenderer,
  defaultScheduler,
  effect,
  type ReadonlySignal,
} from '@scrollcraft/core';

export type MotionNumericValue = number | ReadonlySignal<number>;

export interface MotionStyleProps {
  x?: MotionNumericValue;
  y?: MotionNumericValue;
  z?: MotionNumericValue;
  scale?: MotionNumericValue;
  scaleX?: MotionNumericValue;
  scaleY?: MotionNumericValue;
  rotate?: MotionNumericValue;
  opacity?: MotionNumericValue;
}

export const MOTION_STYLE_KEYS: readonly (keyof MotionStyleProps)[] = [
  'x',
  'y',
  'z',
  'scale',
  'scaleX',
  'scaleY',
  'rotate',
  'opacity',
] as const;

export function isReadonlySignal<T = number>(value: unknown): value is ReadonlySignal<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ReadonlySignal<T>).get === 'function' &&
    typeof (value as ReadonlySignal<T>).subscribe === 'function'
  );
}

function readMotionValue(value: MotionNumericValue | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  return isReadonlySignal<number>(value) ? value.get() : value;
}

/**
 * Binds static or signal-backed motion properties directly to a DOM element.
 * Returns an idempotent cleanup function that disposes effects, cancels any
 * queued commit, and restores the element's initial inline styles.
 */
export function bindElementSignals(
  element: HTMLElement,
  style: MotionStyleProps
): () => void {
  const hasPosition =
    style.x !== undefined || style.y !== undefined || style.z !== undefined;
  const hasScale =
    style.scale !== undefined || style.scaleX !== undefined || style.scaleY !== undefined;
  const hasRotation = style.rotate !== undefined;
  const hasOpacity = style.opacity !== undefined;

  if (!hasPosition && !hasScale && !hasRotation && !hasOpacity) {
    return () => {};
  }

  let disposed = false;
  let cancelCommit: (() => void) | null = null;
  let isInitialRun = true;

  const scheduleFlush = () => {
    if (disposed) return;
    if (isInitialRun) {
      dirtyDomRenderer.flush();
      return;
    }
    if (cancelCommit) return;
    cancelCommit = defaultScheduler.scheduleCommit(() => {
      cancelCommit = null;
      if (!disposed) {
        dirtyDomRenderer.flush();
      }
    });
  };

  const disposeEffect = effect(() => {
    if (hasPosition) {
      const x = readMotionValue(style.x, 0);
      const y = readMotionValue(style.y, 0);
      const z = readMotionValue(style.z, 0);
      dirtyDomRenderer.setPosition(element, x, y, z);
    }

    if (hasScale) {
      const baseScale = readMotionValue(style.scale, 1);
      const scaleX = style.scaleX !== undefined ? readMotionValue(style.scaleX, 1) : baseScale;
      const scaleY = style.scaleY !== undefined ? readMotionValue(style.scaleY, 1) : baseScale;
      dirtyDomRenderer.setScale(element, scaleX, scaleY);
    }

    if (hasRotation) {
      const rotate = readMotionValue(style.rotate, 0);
      dirtyDomRenderer.setRotation(element, rotate);
    }

    if (hasOpacity) {
      const opacity = readMotionValue(style.opacity, 1);
      dirtyDomRenderer.setOpacity(element, opacity);
    }

    scheduleFlush();
    isInitialRun = false;
  });

  return () => {
    if (disposed) return;
    disposed = true;
    disposeEffect();
    if (cancelCommit) {
      cancelCommit();
      cancelCommit = null;
    }
    dirtyDomRenderer.dispose(element);
  };
}
