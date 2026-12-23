# ScrollCraft v0.3.0 — Phase 1 Specification (Runtime Foundation)

> **Milestone**: `v0.3.0` (Phase 1 of the incremental ScrollCraft architecture upgrade)  
> **Scope**: Runtime Foundation only. Demand-driven 6-phase scheduler, dirty-bitmask renderer, and selective ECS are intentionally deferred to later phases.  
> **Baseline Version**: `0.2.0` (`@scrollcraft/core`, `@scrollcraft/react`)

---

## 1. Objectives & Hard Invariants

| # | Objective | Verifiable Metric / Invariant |
|---|---|---|
| 1 | Reactive Signal Graph (`signal`, `computed`, `derive`, `effect`, `batch`) | Diamond DAG notifies downstream `effect` **1** time per batched source update (0 glitches). |
| 2 | Zero-allocation subscribe/unsubscribe on hot path | `Set`-based subscriber storage (`O(1)` add/delete); **0** array spreads (`[...subs, cb]`). |
| 3 | Backward-compatible `ScrollValue<T>` | All existing `scroll-value.test.ts` assertions pass unchanged; `subscribe()` emits initial value synchronously. |
| 4 | Scoped `ScrollCraftRuntime` + `LifecycleScope` | `runtime.destroy()` disposes registrations LIFO; `getActiveRegistrations() === 0` after destroy; idempotent double-destroy. |
| 5 | Fix mutated `ScrollMetrics` in `InertiaEngine` | Each metrics change produces a **new** object reference (`prev !== next`); unchanged values preserve reference (`prev === next`). |
| 6 | Native scroll mode when `smooth={false}` | `InertiaEngine.init({ nativeOnly: true })` binds passive `scroll` listener without instantiating Lenis or touching `history.scrollRestoration`. |
| 7 | `useScrollState()` correctness | No stale reads when using `useScrollState()` with or without a selector, in both `smooth={true}` and `smooth={false}` modes. |
| 8 | StrictMode & unmount safety | React 18/19 StrictMode double-mount recreates destroyed runtime/engine cleanly and leaves **0** retained registrations on unmount. |
| 9 | Codebase conventions | Strict TS (`strict`, `noUnusedLocals`, `noUnusedParameters`), `sideEffects: false`, each file strictly `< 650 LOC`. |

---

## 2. Exact File Plan

### New Files (8)

| File | Purpose | Exports |
|---|---|---|
| `packages/core/src/signals/graph.ts` | Push-pull DAG coordinator, batch depth, effect queue, dependency tracking | `MAX_FLUSH_ITERATIONS`, `SignalNode`, `ComputationNode`, `EffectNode`, `getBatchDepth`, `beginBatch`, `endBatch`, `scheduleEffect`, `flushEffects`, `trackDependency`, `runWithObserver` |
| `packages/core/src/signals/batch.ts` | Coalescing batch helper | `batch<T>(fn: () => T): T` |
| `packages/core/src/signals/signal.ts` | Writable reactive signal implementing `IScrollValue<T>` | `SignalEquals<T>`, `SignalOptions<T>`, `ReadonlySignal<T>`, `WritableSignal<T>`, `SignalImpl<T>`, `signal<T>` |
| `packages/core/src/signals/computed.ts` | Lazy memoized derived signals & reactive effects | `computed<T>`, `derive` (single-source & multi-source overloads), `effect` |
| `packages/core/src/signals/index.ts` | Barrel export | All signal module exports |
| `packages/core/src/runtime/lifecycle.ts` | LIFO error-isolated disposal scope | `Disposable`, `LifecycleScope` |
| `packages/core/src/runtime/runtime.ts` | Scoped runtime container owning root scroll signals & lifecycle | `ScrollCraftRuntimeConfig`, `ScrollCraftRuntime`, `createRuntime`, `defaultRuntime` |
| `packages/core/src/runtime/index.ts` | Barrel export | All runtime module exports |

### Modified Files (6)

| File | Change Summary |
|---|---|
| `packages/core/src/scroll-value.ts` | Upgrade `ScrollValue<T>` internals to use `SignalImpl<T>` (`Set`-based, zero array spread). Keep exact public API + add `peek()`, `update()`, `derive()`. |
| `packages/core/src/inertia.ts` | (1) Emit immutable `ScrollMetrics` snapshots on change. (2) Add `init(options?: { nativeOnly?: boolean })` separating native scroll tracking from Lenis inertia. (3) Add `connectRuntime(runtime: ScrollCraftRuntime): () => void`. |
| `packages/core/src/index.ts` | Add `export * from './signals';` and `export * from './runtime';`. |
| `packages/core/package.json` | Add `"./signals"` and `"./runtime"` subpath exports. |
| `packages/react/src/types.ts` | Add optional `runtime?: ScrollCraftRuntime` to `ScrollContextValue`. |
| `packages/react/src/context.tsx` | (1) Hold scoped `ScrollCraftRuntime` ref (StrictMode safe). (2) Always call `engine.init({ nativeOnly: !activeSmooth || isMotionReduced })`. (3) Connect engine to runtime signals. (4) Rely on immutable `ScrollMetrics` snapshots in `useScrollState()`. (5) Export `ScrollCraft` alias of `ScrollProvider`. |

### New Test Files (3)

| File | What It Verifies |
|---|---|
| `packages/core/src/__tests__/signals.test.ts` | `signal`, `peek`, `update`, `computed`, `derive` (single + tuple), diamond DAG glitch-freedom, `batch`, `effect` cleanup, unchanged-value skip, `destroy`, cycle/error isolation |
| `packages/core/src/__tests__/runtime.test.ts` | `LifecycleScope` LIFO order & idempotency, `ScrollCraftRuntime` atomic `updateScrollMetrics`, `getActiveRegistrations() === 0` after destroy, `InertiaEngine` immutable snapshots & `nativeOnly` mode |
| `packages/react/src/__tests__/v030-context.test.tsx` | `smooth={false}` live `useScrollState()` updates without selector, `ScrollCraft` alias, `runtime` exposed in `useScrollCraft()`, StrictMode double-mount cleanup |

---

## 3. Verification Commands

```powershell
pnpm lint
pnpm build
pnpm test
```

Every single new and existing test must pass with exit code `0` before Phase 1 is marked complete.
