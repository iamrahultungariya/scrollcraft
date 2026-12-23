/**
 * @scrollcraft/core/runtime — Public Exports
 * Strictly under 650 LOC.
 */

export { LifecycleScope, type Disposable } from './lifecycle';
export {
  ScrollCraftRuntime,
  createRuntime,
  defaultRuntime,
  type ScrollCraftRuntimeConfig,
} from './runtime';
export {
  FrameScheduler,
  createScheduler,
  defaultScheduler,
  mapLegacyTickerPhase,
  SCHEDULER_PHASES,
  SCHEDULER_MIN_DT,
  SCHEDULER_MAX_DT,
  type SchedulerPhase,
  type SchedulerCallback,
  type SchedulerErrorHandler,
} from './scheduler';
export { PluginRegistry, type ScrollCraftPlugin } from './plugins';
