/**
 * @scrollcraft/core/ecs — Public Exports
 * Strictly under 650 LOC.
 */

export {
  DEFAULT_ECS_CAPACITY,
  createTransformBuffers,
  growTransformBuffers,
  type TransformSoABuffers,
} from './buffers';
export { EntityPool, type EntityId } from './entities';
export {
  updateParallaxSystem,
  commitDirtyParallaxSystem,
  ECSWorld,
  type ECSParallaxConfig,
} from './systems';
