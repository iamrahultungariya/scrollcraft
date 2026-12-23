'use client';

/**
 * Signal-based useTransform() hook for ScrollCraft v0.5.0-beta.
 * Creates a derived ReadonlySignal<T> backed by core derive() + mapRange() / clamp().
 * Strictly under 650 LOC.
 */

import { useEffect, useRef } from 'react';
import {
  clamp,
  derive,
  mapRange,
  type ReadonlySignal,
} from '@scrollcraft/core';

export interface UseTransformOptions {
  /** Clamp output to the outputRange bounds. Default: true. */
  clamp?: boolean;
}

export function interpolateStops(
  value: number,
  inputRange: readonly number[],
  outputRange: readonly number[],
  shouldClamp: boolean
): number {
  const len = Math.min(inputRange.length, outputRange.length);
  if (len === 0) return value;
  if (len === 1) return outputRange[0];

  if (len === 2) {
    return mapRange(
      inputRange[0],
      inputRange[1],
      outputRange[0],
      outputRange[1],
      value,
      shouldClamp
    );
  }

  // Multi-stop piecewise linear interpolation
  if (value <= inputRange[0]) {
    return shouldClamp
      ? outputRange[0]
      : mapRange(inputRange[0], inputRange[1], outputRange[0], outputRange[1], value, false);
  }

  const last = len - 1;
  if (value >= inputRange[last]) {
    return shouldClamp
      ? outputRange[last]
      : mapRange(
          inputRange[last - 1],
          inputRange[last],
          outputRange[last - 1],
          outputRange[last],
          value,
          false
        );
  }

  for (let i = 0; i < last; i++) {
    const a = inputRange[i];
    const b = inputRange[i + 1];
    if (value >= a && value <= b) {
      return mapRange(a, b, outputRange[i], outputRange[i + 1], value, false);
    }
  }

  return shouldClamp
    ? clamp(outputRange[last], Math.min(...outputRange), Math.max(...outputRange))
    : outputRange[last];
}

export function useTransform<TInput, TOutput>(
  source: ReadonlySignal<TInput>,
  mapper: (value: TInput) => TOutput
): ReadonlySignal<TOutput>;

export function useTransform(
  source: ReadonlySignal<number>,
  inputRange: readonly number[],
  outputRange: readonly number[],
  options?: UseTransformOptions
): ReadonlySignal<number>;

export function useTransform<TInput, TOutput>(
  source: ReadonlySignal<TInput>,
  inputRangeOrMapper: readonly number[] | ((value: TInput) => TOutput),
  outputRange?: readonly number[],
  options?: UseTransformOptions
): ReadonlySignal<TOutput> {
  const modeRef = useRef<'mapper' | 'range'>(
    typeof inputRangeOrMapper === 'function' ? 'mapper' : 'range'
  );
  const mapperRef = useRef<((value: TInput) => TOutput) | null>(
    typeof inputRangeOrMapper === 'function' ? inputRangeOrMapper : null
  );
  const inputRangeRef = useRef<readonly number[]>(
    Array.isArray(inputRangeOrMapper) ? inputRangeOrMapper : []
  );
  const outputRangeRef = useRef<readonly number[]>(outputRange ?? []);
  const shouldClampRef = useRef<boolean>(options?.clamp ?? true);

  if (typeof inputRangeOrMapper === 'function') {
    modeRef.current = 'mapper';
    mapperRef.current = inputRangeOrMapper;
  } else {
    modeRef.current = 'range';
    inputRangeRef.current = inputRangeOrMapper;
    outputRangeRef.current = outputRange ?? [];
    shouldClampRef.current = options?.clamp ?? true;
  }

  const derivedRef = useRef<{
    source: ReadonlySignal<TInput>;
    signal: ReadonlySignal<TOutput>;
  } | null>(null);

  if (!derivedRef.current || derivedRef.current.source !== source) {
    if (derivedRef.current) {
      derivedRef.current.signal.destroy?.();
    }
    const nextSignal = derive(source, (val) => {
      if (modeRef.current === 'mapper' && mapperRef.current) {
        return mapperRef.current(val);
      }
      return interpolateStops(
        val as unknown as number,
        inputRangeRef.current,
        outputRangeRef.current,
        shouldClampRef.current
      ) as unknown as TOutput;
    });
    derivedRef.current = { source, signal: nextSignal };
  }

  useEffect(() => {
    return () => {
      if (derivedRef.current) {
        derivedRef.current.signal.destroy?.();
        derivedRef.current = null;
      }
    };
  }, []);

  return derivedRef.current.signal;
}
