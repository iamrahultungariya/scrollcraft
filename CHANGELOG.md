# Changelog

All notable changes to ScrollCraft are documented here.

## [0.5.0] - 2026-12-22

### Highlights
- **Signal-based Reactive Architecture (`@scrollcraft/core/signals`)**: Glitch-free push-pull DAG (`signal`, `computed`, `derive`, `effect`, `batch`) powering zero-re-render animations independent of React Fiber.
- **Multi-Runtime Container (`@scrollcraft/core/runtime`)**: `ScrollCraftRuntime`, `createRuntime()`, `LifecycleScope`, and `PluginRegistry` (`ScrollCraftPlugin` with `onInit`, `onPhase`, `onDestroy` hooks and error isolation).
- **6-Phase Demand-Driven Frame Scheduler (`@scrollcraft/core/runtime`)**: `FrameScheduler` (`INPUT → MEASURE → SIMULATE → DERIVE → COMMIT → SLEEP`), idle RAF shutdown, coalesced one-shot `scheduleMeasure()` / `scheduleCommit()`.
- **Property-Level Dirty DOM Renderer (`@scrollcraft/core/renderers`)**: Bitmask-tracked writes (`DIRTY_POSITION`, `DIRTY_SCALE`, `DIRTY_ROTATION`, `DIRTY_OPACITY`) skipping unchanged properties and restoring initial inline styles on dispose.
- **Frame-Rate-Independent Physics (`@scrollcraft/core/physics`)**: Standardized `damp()`, `FixedStepSpring` (`FIXED_SPRING_DT = 1/120`, `MAX_SPRING_SUBSTEPS = 4`, `MAX_SPRING_FRAME_DT = 0.05`), and `PHYSICS_PRESETS` (`precise`, `smooth`, `cinematic`, `snappy`, `elastic`, `inertial`).
- **Selective SoA ECS (`@scrollcraft/core/ecs`)**: Contiguous `Float32Array` / `Uint8Array` buffers, free-list `EntityPool`, O(1) active-set swap-remove, and `updateParallaxSystem()` with `Math.fround()` equality gating.
- **Declarative React DX (`@scrollcraft/react`)**:
  - `Motion.div` (+ 17 intrinsic tags) with signal-bound `style` keys and declarative `scroll` range shorthand.
  - `useScroll()` — stable reactive signals (`scrollY`, `progress`, `velocity`, `direction`).
  - `useTransform()` — 2-stop, multi-stop piecewise, clamped/unclamped, and mapper overloads.
  - `useSpring()` — demand-driven `FixedStepSpring` signal that sleeps when settled.
  - `useSignalValue()` — explicit opt-in React subscription via `useSyncExternalStore` (React 18/19 concurrent & SSR safe).
  - `bindElementSignals()` — imperative signal-to-DOM helper.
  - `<ScrollCraft>` alias for `<ScrollProvider>`.
- **New Subpath Exports**:
  - `@scrollcraft/core`: `./signals`, `./runtime`, `./renderers`, `./physics`, `./ecs`
  - `@scrollcraft/react`: `./hooks`, `./motion`
- **Verification**: 49 test files, 308 unit & benchmark tests passing.

### Migration from v0.2.0
- 100% backward compatible. Existing `<ScrollProvider>`, `<Parallax>`, `<Reveal>`, `<Pin>`, `<ScrollProgress>`, `<ScrollTransform>`, `<ScrollDraw>`, `useScrollState`, and all `v0.2.0` hooks remain supported without breaking changes.
- To adopt the new signal-first API, replace manual ref listeners with `<Motion.div style={{ y, opacity }} />` or `<Motion.div scroll={{ y: [100, 0], opacity: [0, 1] }} />`, and use `useSignalValue(sig)` whenever a component intentionally needs React UI updates.
