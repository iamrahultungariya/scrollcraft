/**
 * Signal Batching Utility
 * Coalesces multiple signal writes into a single glitch-free reactive flush.
 * Strictly under 650 LOC.
 */

import { beginBatch, endBatch } from './graph';

export function batch<T>(fn: () => T): T {
  beginBatch();
  try {
    return fn();
  } finally {
    endBatch();
  }
}
