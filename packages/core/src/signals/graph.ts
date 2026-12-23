/**
 * Glitch-Free Push-Pull Reactive Signal Graph Coordinator
 * Manages dependency tracking, batching, and coalesced effect flushing.
 * Strictly under 650 LOC.
 */

export const MAX_FLUSH_ITERATIONS = 1000;

export interface SignalNode {
  readonly version: number;
  readonly _addDependent: (dep: ComputationNode | EffectNode) => void;
  readonly _removeDependent: (dep: ComputationNode | EffectNode) => void;
}

export interface ComputationNode extends SignalNode {
  readonly _markDirty: () => void;
  readonly _hasChanged: () => boolean;
}

export interface EffectNode {
  readonly _markDirty: () => void;
  readonly _run: () => void;
  readonly _isDisposed: () => boolean;
}

let batchDepth = 0;
let currentObserver: ComputationNode | EffectNode | null = null;
let isFlushing = false;
const pendingEffects: Set<EffectNode> = new Set();

export function getBatchDepth(): number {
  return batchDepth;
}

export function beginBatch(): void {
  batchDepth++;
}

export function endBatch(): void {
  if (batchDepth > 0) {
    batchDepth--;
  }
  if (batchDepth === 0 && !isFlushing && pendingEffects.size > 0) {
    flushEffects();
  }
}

export function scheduleEffect(node: EffectNode): void {
  if (node._isDisposed()) return;
  pendingEffects.add(node);
  if (batchDepth === 0 && !isFlushing) {
    flushEffects();
  }
}

export function flushEffects(): void {
  if (isFlushing) return;
  isFlushing = true;

  try {
    let iterations = 0;
    while (pendingEffects.size > 0) {
      if (++iterations > MAX_FLUSH_ITERATIONS) {
        pendingEffects.clear();
        if (typeof console !== 'undefined') {
          console.error(
            `[ScrollCraft] Signal effect flush exceeded MAX_FLUSH_ITERATIONS (${MAX_FLUSH_ITERATIONS}). Possible infinite update loop.`
          );
        }
        break;
      }

      const snapshot = Array.from(pendingEffects);
      pendingEffects.clear();

      for (let i = 0; i < snapshot.length; i++) {
        const effectNode = snapshot[i];
        if (!effectNode._isDisposed()) {
          try {
            effectNode._run();
          } catch (err) {
            if (typeof console !== 'undefined') {
              console.error('[ScrollCraft] Error in reactive effect:', err);
            }
          }
        }
      }
    }
  } finally {
    isFlushing = false;
  }
}

export function trackDependency(
  source: SignalNode,
  recordSource: (source: SignalNode, observer: ComputationNode | EffectNode) => void
): void {
  if (currentObserver !== null) {
    recordSource(source, currentObserver);
  }
}

export function getCurrentObserver(): ComputationNode | EffectNode | null {
  return currentObserver;
}

export function runWithObserver<T>(
  observer: ComputationNode | EffectNode | null,
  fn: () => T
): T {
  const prev = currentObserver;
  currentObserver = observer;
  try {
    return fn();
  } finally {
    currentObserver = prev;
  }
}
