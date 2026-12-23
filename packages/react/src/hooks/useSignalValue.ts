'use client';

/**
 * Explicit opt-in React subscription hook for ScrollCraft signals.
 * Safe for React 18/19 concurrent rendering and SSR hydration.
 * Strictly under 650 LOC.
 */

import { useCallback, useSyncExternalStore } from 'react';
import type { ReadonlySignal } from '@scrollcraft/core';

export function useSignalValue<T>(
  sig: ReadonlySignal<T>,
  serverValue?: T
): T {
  const subscribe = useCallback(
    (onStoreChange: () => void) => sig.subscribe(onStoreChange),
    [sig]
  );

  const getSnapshot = useCallback(() => sig.get(), [sig]);

  const getServerSnapshot = useCallback(
    () => (serverValue !== undefined ? serverValue : sig.peek()),
    [sig, serverValue]
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
