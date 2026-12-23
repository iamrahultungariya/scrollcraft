# ScrollCraft v0.4.0 — Phase 2 Specification (Performance Engine)

> **Milestone**: `v0.4.0` (Phase 2 of the incremental ScrollCraft architecture upgrade)  
> **Prerequisite**: Phase 1 (`v0.3.0`) verified — 42/42 test files, 283/283 tests passing.  
> **Scope**: 6-phase demand-driven frame scheduler, property-level dirty rendering, frame-rate-independent physics standardization, and selective SoA ECS for Parallax. Declarative React DX (`Motion.div`, `useScroll`, `useTransform`, `useSpring`, `useSignalValue`) is deferred to Phase 3.

---

## 1. Objectives & Hard Invariants

| # | Objective | Verifiable Metric / Invariant |
|---|---|---|
| 1 | 6-Phase Demand-Driven Scheduler | Strict phase execution order: `input` → `measure` → `simulate` → `derive` → `commit` → `sleep`. |
| 2 | Zero idle RAF callbacks | `scheduler.isRunning() === false` and `rafId === null` when no active tasks or queued one-shots exist. |
| 3 | Consolidated RAF scheduling | `spatial-registry.ts` and `visibility.ts` route deferred drains through `defaultScheduler.scheduleMeasure()` instead of calling standalone `requestAnimationFrame()`. |
| 4 | Property-level dirty bitmasks | `DIRTY_POSITION = 1`, `DIRTY_SCALE = 2`, `DIRTY_ROTATION = 4`, `DIRTY_OPACITY = 8`; updating only `y` NEVER writes `element.style.opacity`; identical values trigger **0** DOM writes. |
| 5 | Zero per-flush array allocation on numeric path | `FastTransformBuffer.flush()` lazily allocates `rawStrings` only when an owner provides `rawString`. |
| 6 | Fixed-timestep bounded spring physics | `FIXED_SPRING_DT = 1 / 120`, `MAX_SPRING_SUBSTEPS = 4`, `MAX_SPRING_FRAME_DT = 0.05`; 60Hz vs 120Hz step parity within tolerance. |
| 7 | Unified physics presets | 6 presets: `precise`, `smooth`, `cinematic`, `snappy`, `elastic`, `inertial`. |
| 8 | Selective SoA ECS for Parallax | Contiguous `Float32Array` / `Uint8Array` / `Uint32Array` buffers (`DEFAULT_ECS_CAPACITY = 256`, doubles on overflow), `O(1)` swap-remove active set, free-list ID recycling, **0** retained entities after `destroy()`. |
| 9 | Backward compatibility | All 42 existing test files and 283 tests continue passing unchanged. |

---

## 2. Exact File Plan

### New Files (11)

| File | Purpose |
|---|---|
| `packages/core/src/runtime/scheduler.ts` | 6-phase demand-driven `FrameScheduler`, `SchedulerPhase`, `defaultScheduler`, `mapLegacyTickerPhase()` |
| `packages/core/src/renderers/dom.ts` | Dirty bitmask constants (`DIRTY_*`), `DirtyDomRenderer`, `dirtyDomRenderer` |
| `packages/core/src/renderers/index.ts` | Barrel export |
| `packages/core/src/physics/damping.ts` | Frame-rate-independent damping utilities re-exporting/extending `../math` |
| `packages/core/src/physics/spring.ts` | `FIXED_SPRING_DT`, `MAX_SPRING_SUBSTEPS`, `MAX_SPRING_FRAME_DT`, `stepSpringFixed()`, `FixedStepSpring` |
| `packages/core/src/physics/presets.ts` | `PhysicsPresetName`, `PhysicsPresetConfig`, `PHYSICS_PRESETS`, `resolvePhysicsPreset()` |
| `packages/core/src/physics/index.ts` | Barrel export |
| `packages/core/src/ecs/buffers.ts` | `DEFAULT_ECS_CAPACITY`, `TransformSoABuffers`, `createTransformBuffers()`, `growTransformBuffers()` |
| `packages/core/src/ecs/entities.ts` | `EntityPool` (free-list ID recycling + `O(1)` active-set swap-remove) |
| `packages/core/src/ecs/systems.ts` | `updateParallaxSystem()`, `commitDirtyParallaxSystem()`, `ECSWorld` |
| `packages/core/src/ecs/index.ts` | Barrel export |

### Modified Files (6)

| File | Change Summary |
|---|---|
| `packages/core/src/runtime/index.ts` | Export scheduler symbols |
| `packages/core/src/fast-transform.ts` | Avoid allocating `rawStrings: string[]` per dirty element unless an owner has `rawString` |
| `packages/core/src/spatial-registry.ts` | Route `scheduleRefresh()` through `defaultScheduler.scheduleMeasure()` + skip `onUpdate` when progress unchanged |
| `packages/core/src/visibility.ts` | Route `drainPendingEntries()` through `defaultScheduler.scheduleMeasure()` |
| `packages/core/src/index.ts` | Export `./renderers`, `./physics`, `./ecs` |
| `packages/core/package.json` | Add `./renderers`, `./physics`, `./ecs` subpath exports |

### New Test Files (4)

| File | What It Verifies |
|---|---|
| `packages/core/src/__tests__/scheduler.test.ts` | 6-phase strict ordering, idle sleep (`isRunning() === false`), wake on task/one-shot, `scheduleMeasure` coalescing, error isolation, legacy phase mapping |
| `packages/core/src/__tests__/dirty-renderer.test.ts` | Bitmask skips unchanged properties, 0 writes on identical values, transform & opacity write counts, clean inline style restore on `dispose()` |
| `packages/core/src/__tests__/physics.test.ts` | 60Hz vs 120Hz `damp()` parity, `FixedStepSpring` bounded substeps on long frame, settling, all 6 `PHYSICS_PRESETS` |
| `packages/core/src/__tests__/ecs-parallax.test.ts` | Entity alloc/free recycling, auto-grow capacity (>256), `O(1)` active-set removal, dirty flag skipping, `updateParallax` math parity, clean `destroy()` |

---

## 3. Verification Commands

```powershell
pnpm build
pnpm lint
pnpm test
```
