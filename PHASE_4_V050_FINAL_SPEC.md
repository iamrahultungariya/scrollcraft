# ScrollCraft Phase 4 Spec (`v0.5.0` — Final Hardening, Release Audit & Website Refresh)

> **Status**: Final phase specification written prior to edits. All numbers, exports, package versions, and documentation code blocks are verified directly against the actual codebase in `d:\scrollcraft`.

## 1. Goals & Scope

1. **Release Audit & Version Bump (`0.2.0` → `0.5.0`)**:
   - Bump `version` to `0.5.0` across:
     - `package.json`
     - `packages/core/package.json`
     - `packages/react/package.json`
     - `packages/r3f/package.json`
     - `apps/web/package.json`
   - Audit exports, subpath entries, `files`, `sideEffects: false`, and strict `< 650 LOC` file budget across new core/react modules.
   - Add `CHANGELOG.md` summarizing the complete `v0.2.0` → `v0.3.0` → `v0.4.0` → `v0.5.0-beta` → `v0.5.0` evolution and migration notes.
   - Update `README.md` with accurate `v0.5.0` architecture, `<ScrollCraft>`, `Motion.div`, signal hooks (`useScroll`, `useTransform`, `useSpring`, `useSignalValue`), 6-phase demand-driven scheduler, dirty DOM renderer, fixed-timestep physics presets, selective SoA ECS, and plugin API.

2. **Benchmarks & Hardening Verification**:
   - Add a deterministic unit benchmark/soak test (`packages/core/src/__tests__/v050-benchmarks.test.ts`) verifying:
     - 10, 100, 500, and 1,000 entity ECS parallax system execution & zero dirty writes when stationary.
     - Signal graph propagation with diamond DAG (glitch-free single evaluation).
     - `FrameScheduler` idle sleep (0 active work when settled).
     - `DirtyDomRenderer` skips unchanged properties across 100 elements.

3. **Entire Website Update (`apps/web`)**:
   - **`apps/web/src/components/home/v4/01-hero.tsx`**: Update copy from "3-phase microtask loop" to the `v0.5.0` signal-based reactive graph + 6-phase demand-driven scheduler + dirty DOM renderer + `Motion.div` DX.
   - **`apps/web/src/components/home/v4/04-hooks-developer.tsx`**: Add tabs & verified code blocks for the new signal-first APIs (`Motion.div`, `useScroll`, `useTransform`, `useSpring`, `useSignalValue`) alongside existing hooks, updating `Phase 3 (Render)` references to `COMMIT` phase.
   - **`apps/web/src/components/home/v4/05-core-principles.tsx`**: Update `SPEC-03` to the 6-phase demand-driven scheduler (`INPUT → MEASURE → SIMULATE → DERIVE → COMMIT → SLEEP`), plus highlight dirty property bitmasks and fixed-timestep damping.
   - **`apps/web/src/components/home/v4/07-final-cta.tsx`** & **`apps/web/src/components/home/v4/11-footer.tsx`**: Update version/architecture references (`6-Phase Demand-Driven Scheduler`, `v0.5.0`).
   - **`apps/web/src/components/docs/docs-data.ts`**: Add `Motion.div` and the 4 new signal hooks (`useScroll`, `useTransform`, `useSpring`, `useSignalValue`) plus `6-Phase Scheduler`, `Signals & Dirty DOM`, and `Physics Presets` to navigation.
   - **`apps/web/src/components/docs/sections/doc-getting-started.tsx`**: Update release badge to `v0.5.0`, update install commands (drop `@beta`), update pipeline strip to the 6-phase demand-driven loop, update `<ScrollCraft preset="smooth">` setup snippet, and add a `Motion.div` + signal hooks quick-start example.
   - **`apps/web/src/components/docs/sections/doc-hooks.tsx`**: Add complete reference entries & code blocks for `useScroll`, `useTransform`, `useSpring`, and `useSignalValue`.
   - **`apps/web/src/components/docs/sections/doc-architecture.tsx`**: Update `three-phase-ticker` section to document the 6-phase demand-driven scheduler (`INPUT`, `MEASURE`, `SIMULATE`, `DERIVE`, `COMMIT`, `SLEEP`), dirty DOM bitmasks (`DIRTY_POSITION`, `DIRTY_SCALE`, `DIRTY_ROTATION`, `DIRTY_OPACITY`), `FixedStepSpring`, `PHYSICS_PRESETS`, and `ECSWorld`, plus updated engine comparison table.
   - **`apps/web/src/components/docs/docs-view.tsx`**: Ensure TOC mappings cover the updated architecture section.

## 2. Release Audit Checklist
- [ ] All 5 `package.json` versions bumped to `0.5.0`
- [ ] `CHANGELOG.md` created with full migration guide
- [ ] `README.md` updated with accurate `v0.5.0` info and code blocks
- [ ] New `v0.5.0` benchmark/soak test added and passing
- [ ] All website pages/docs updated with latest architecture, hooks, `Motion.div`, and verified code blocks
- [ ] Full monorepo `pnpm build` (5/5 packages including Next.js) passes
- [ ] Full monorepo `pnpm lint` (5/5 packages) passes
- [ ] Full monorepo `pnpm test` passes (0 failures)
