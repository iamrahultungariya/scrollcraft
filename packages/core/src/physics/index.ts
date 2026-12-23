/**
 * @scrollcraft/core/physics — Public Exports
 * Strictly under 650 LOC.
 */

export * from './damping';
export {
  FIXED_SPRING_DT,
  MAX_SPRING_SUBSTEPS,
  MAX_SPRING_FRAME_DT,
  stepSpringFixed,
  FixedStepSpring,
  type FixedStepSpringState,
} from './spring';
export {
  PHYSICS_PRESETS,
  resolvePhysicsPreset,
  type PhysicsPresetName,
  type PhysicsPresetConfig,
} from './presets';
