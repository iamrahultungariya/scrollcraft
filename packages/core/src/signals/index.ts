/**
 * @scrollcraft/core/signals — Public Exports
 * Strictly under 650 LOC.
 */

export { batch } from './batch';
export {
  signal,
  SignalImpl,
  type SignalEquals,
  type SignalOptions,
  type ReadonlySignal,
  type WritableSignal,
} from './signal';
export { computed, derive, effect } from './computed';
export { MAX_FLUSH_ITERATIONS } from './graph';
