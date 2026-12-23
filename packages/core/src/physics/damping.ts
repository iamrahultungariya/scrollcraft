/**
 * Frame-Rate-Independent Damping Utilities
 * Standardizes exponential smoothing across 60Hz / 90Hz / 120Hz / 144Hz displays.
 * Reuses core math primitives with zero allocations.
 * Strictly under 650 LOC.
 */

export {
  damp,
  exponentialLerp,
  lerpToLambda,
  lambdaToLerpFactor,
  lerp,
  clamp,
} from '../math';
