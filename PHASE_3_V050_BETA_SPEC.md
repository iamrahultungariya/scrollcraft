# ScrollCraft Phase 3 Spec (`v0.5.0-beta` — Declarative React DX)

> **Status**: Specification written prior to implementation. Every file, export, constant, invariant, and test listed below is verified against the actual Phase 1 (`v0.3.0`) and Phase 2 (`v0.4.0`) modules in `d:\scrollcraft`.

## 1. Goals & Scope

Phase 3 delivers the declarative, plug-and-play React developer experience backed directly by the Phase 1 reactive signal graph and Phase 2 demand-driven scheduler, property-level dirty DOM renderer, and fixed-timestep spring physics — with **zero React commits during continuous scrolling** for imperative bindings.

### In Scope
1. **Incremental runtime plugin interface** (`@scrollcraft/core/runtime`): lightweight `ScrollCraftPlugin` lifecycle hooks (`onInit`, `onPhase`, `onDestroy`) so custom behaviors can attach cleanly to `ScrollCraftRuntime` without modifying core.
2. **Signal-first React hooks** (`@scrollcraft/react`):
   - `useSignalValue(sig, serverValue?)` — explicit opt-in React subscription via `useSyncExternalStore` (React 18/19 concurrent & SSR safe).
   - `useScroll(options?)` — returns stable reactive signals `{ scrollY, progress, velocity, direction }` (global runtime signals or element-scoped viewport progress using `compileTrigger` + `defaultScheduler.scheduleMeasure()`). Zero React re-renders during scroll.
   - `useTransform(source, inputRange, outputRange, options?)` / `useTransform(source, mapper)` — returns a derived `ReadonlySignal<number>` backed by `derive()` + `mapRange()` / `clamp()`.
   - `useSpring(source, config?)` — smooths a `ReadonlySignal<number>` (or numeric target) via `FixedStepSpring` inside `defaultScheduler`'s `simulate` phase, waking on target change and sleeping when settled.
3. **Imperative signal-to-DOM binding engine** (`packages/react/src/bindings/bindings.ts`): binds signal maps (`x`, `y`, `z`, `scale`, `scaleX`, `scaleY`, `rotate`, `opacity`) to an `HTMLElement` via `effect()` + `dirtyDomRenderer` + `defaultScheduler.scheduleCommit()`, restoring initial inline styles cleanly on unmount/dispose.
4. **Declarative `Motion` component suite** (`packages/react/src/motion/motion.tsx`): `Motion.div`, `Motion.section`, `Motion.span`, `Motion.img`, `Motion.article`, `Motion.header`, `Motion.main`, `Motion.footer`, `Motion.nav`, `Motion.p`, `Motion.h1`, `Motion.h2`, `Motion.button`, `Motion.a` supporting:
   - Signal-bound `style` properties (`x`, `y`, `z`, `scale`, `scaleX`, `scaleY`, `rotate`, `opacity` accepting either static numbers/strings or `ReadonlySignal<number>`).
   - Declarative `scroll` shorthand (`scroll={{ y: [100, 0], opacity: [0, 1], scale: [0.8, 1] }}`, `start`, `end`, `clamp`).
   - Non-DOM prop stripping, `ref` forwarding (callback or ref object), and clean StrictMode double-mount disposal.
5. **Optional `preset` prop** on `<ScrollCraft>` / `<ScrollProvider>` mapping `PHYSICS_PRESETS` names (`'precise' | 'smooth' | 'cinematic' | 'snappy' | 'elastic' | 'inertial'`) when `smooth` is not explicitly configured.

### Out of Scope (Deferred to Phase 4 / `v0.5.0-rc`)
- Bumping `package.json` versions from `0.2.0` (keep package versions unchanged until release).
- Full benchmark suite, 30-minute memory soak, real Android/iOS runs, external npm tarball tests.
- Replacing existing `v0.2.0` primitives (`<Parallax>`, `<Reveal>`, `<Pin>`, `useScrollState`, etc.). All existing exports stay 100% backward compatible.

---

## 2. Exact Reuse from Phase 1 & Phase 2

| Module | Exact Symbol(s) Reused |
|---|---|
| `packages/core/src/signals/signal.ts` | `signal()`, `ReadonlySignal<T>`, `WritableSignal<T>` |
| `packages/core/src/signals/computed.ts` | `derive()`, `effect()` |
| `packages/core/src/runtime/runtime.ts` | `ScrollCraftRuntime`, `defaultRuntime` |
| `packages/core/src/runtime/scheduler.ts` | `defaultScheduler`, `SchedulerPhase` |
| `packages/core/src/renderers/dom.ts` | `dirtyDomRenderer`, `DIRTY_POSITION`, `DIRTY_SCALE`, `DIRTY_ROTATION`, `DIRTY_OPACITY` |
| `packages/core/src/physics/spring.ts` | `FixedStepSpring`, `FIXED_SPRING_DT`, `MAX_SPRING_SUBSTEPS`, `MAX_SPRING_FRAME_DT` |
| `packages/core/src/physics/presets.ts` | `PHYSICS_PRESETS`, `PhysicsPresetName`, `resolvePhysicsPreset()` |
| `packages/core/src/math.ts` | `clamp()`, `mapRange()` |
| `packages/core/src/trigger-compiler.ts` | `compileTrigger()` |

---

## 3. File-by-File Specification

### 3.1 `packages/core/src/runtime/plugins.ts` (New)
- Export interface `ScrollCraftPlugin`:
  - `readonly name: string`
  - `onInit?(runtime: ScrollCraftRuntime): void`
  - `onPhase?(phase: SchedulerPhase, dt: number, elapsed: number, runtime: ScrollCraftRuntime): void`
  - `onDestroy?(runtime: ScrollCraftRuntime): void`
- Export class `PluginRegistry` (attached optionally to `ScrollCraftRuntime` via `runtime.use(plugin)` / `runtime.removePlugin(name)` or standalone):
  - Deduplicates by `plugin.name` (replacing existing registration calls old `onDestroy`).
  - Isolates errors in plugin hooks so a broken plugin never crashes the frame loop.
  - Exposes `register(plugin)`, `unregister(name)`, `notifyPhase(phase, dt, elapsed)`, `getNames()`, `destroy()`.
- Update `packages/core/src/runtime/index.ts` to re-export `PluginRegistry`, `type ScrollCraftPlugin`.

### 3.2 `packages/react/src/hooks/useSignalValue.ts` (New)
- Signature:
  ```ts
  export function useSignalValue<T>(
    sig: ReadonlySignal<T>,
    serverValue?: T
  ): T
  ```
- Implementation:
  - Uses `useSyncExternalStore(sig.subscribe, () => sig.get(), () => (serverValue !== undefined ? serverValue : sig.peek()))`.
  - Memoizes subscribe callback keyed on `sig` so changing signal identity cleanly re-subscribes.
  - Zero extra state, zero stale closure bugs, SSR/hydration safe, React 18/19 concurrent safe.

### 3.3 `packages/react/src/hooks/useScroll.ts` (New)
- Types:
  ```ts
  export interface UseScrollOptions {
    target?: React.RefObject<HTMLElement | null>;
    offset?: [string, string];
  }

  export interface UseScrollReturn {
    scrollY: ReadonlySignal<number>;
    progress: ReadonlySignal<number>;
    velocity: ReadonlySignal<number>;
    direction: ReadonlySignal<1 | -1 | 0>;
  }
  ```
- Defaults:
  - Default `offset`: `['top bottom', 'bottom top']` (matching `ScrollProgressOptions`).
  - When `options?.target` is omitted: returns `{ scrollY: activeRuntime.scrollY, progress: activeRuntime.scrollProgress, velocity: activeRuntime.velocity, direction: activeRuntime.direction }` directly with **zero** extra signals or effects.
  - When `options?.target` is provided: creates a local `progress` signal, compiles `[startStr, endStr]` using `compileTrigger()`, subscribes to `activeRuntime.scrollY`, and updates `progress` clamped to `[0, 1]` using cached element bounds measured inside `defaultScheduler.scheduleMeasure()` (plus `window` `resize` listener). No `getBoundingClientRect()` during steady scroll.
  - Falls back to `defaultRuntime` if rendered outside `<ScrollCraft>`.

### 3.4 `packages/react/src/hooks/useTransform.ts` (New)
- Overloads:
  ```ts
  export interface UseTransformOptions {
    clamp?: boolean;
  }

  export function useTransform<TInput, TOutput>(
    source: ReadonlySignal<TInput>,
    mapper: (value: TInput) => TOutput
  ): ReadonlySignal<TOutput>;

  export function useTransform(
    source: ReadonlySignal<number>,
    inputRange: readonly number[],
    outputRange: readonly number[],
    options?: UseTransformOptions
  ): ReadonlySignal<number>;
  ```
- Numeric constants & rules:
  - Default `options.clamp`: `true`.
  - For 2-element ranges `[inMin, inMax] -> [outMin, outMax]`, delegates directly to `mapRange()` (or guarded linear interpolation when `inMax === inMin`, returning `outMin`).
  - For multi-stop piecewise ranges (`length >= 2`), linearly interpolates between adjacent stops, clamping when `clamp !== false`.
  - Reuses the same derived signal across renders while `source` identity matches; stores latest mapper/ranges in refs to avoid tearing down downstream subscriptions when inline arrays/closures are passed on parent re-renders.
  - Cleans up/destroys owned derived signal on unmount.

### 3.5 `packages/react/src/hooks/useSpring.ts` (New)
- Signature:
  ```ts
  export interface UseSpringOptions {
    stiffness?: number;
    damping?: number;
    mass?: number;
    precision?: number;
  }

  export function useSpring(
    source: ReadonlySignal<number> | number,
    config?: UseSpringOptions
  ): ReadonlySignal<number>;
  ```
- Numeric defaults (matching `FixedStepSpring` in `packages/core/src/physics/spring.ts`):
  - `stiffness`: `120`
  - `damping`: `20`
  - `mass`: `1`
  - `precision`: `0.001`
- Demand-driven scheduler lifecycle:
  - Creates a `WritableSignal<number>` initialized to the source's current value (`isSignal(source) ? source.peek() : source`).
  - Registers a `simulate` task on `defaultScheduler` **only while `!spring.isSettled()`**.
  - When `source` changes (via signal subscription or prop update), calls `spring.setTarget(next)` and registers the `simulate` task (waking scheduler).
  - Once `spring.isSettled()`, emits the exact target value, removes the `simulate` task, and lets the scheduler sleep (**0 idle RAF callbacks**).
  - Cleans up subscription, scheduler task, and output signal on unmount.

### 3.6 `packages/react/src/bindings/bindings.ts` (New)
- Helpers:
  - `isReadonlySignal(value: unknown): value is ReadonlySignal<number>` — checks `typeof value === 'object' && value !== null && typeof (value as any).get === 'function' && typeof (value as any).subscribe === 'function'`.
  - `MotionStyleProps` interface: `x`, `y`, `z`, `scale`, `scaleX`, `scaleY`, `rotate`, `opacity` (each `number | ReadonlySignal<number>`).
  - `bindElementSignals(element: HTMLElement, style: MotionStyleProps): () => void`:
    - Sets up `effect()` tracking any signal-valued properties.
    - Maps `x/y/z` → `dirtyDomRenderer.setPosition(element, x, y, z)`.
    - Maps `scale/scaleX/scaleY` → `dirtyDomRenderer.setScale(element, sx, sy)`.
    - Maps `rotate` → `dirtyDomRenderer.setRotation(element, rot)`.
    - Maps `opacity` → `dirtyDomRenderer.setOpacity(element, op)`.
    - Schedules a single coalesced `defaultScheduler.scheduleCommit(() => dirtyDomRenderer.flush())`.
    - Also performs an initial synchronous flush when attaching so frame 0 matches initial values.
    - Returns idempotent cleanup function that disposes all effects, cancels pending commit callback, and calls `dirtyDomRenderer.dispose(element)` (restoring initial inline styles).

### 3.7 `packages/react/src/motion/motion.tsx` (New)
- Types:
  - `ScrollRangeSpec`: `Record<keyof MotionStyleProps, [number, number]>` (partial).
  - `MotionExtraProps`:
    - `scroll?: Partial<Record<keyof MotionStyleProps, [number, number]>>`
    - `start?: string` (default `'top bottom'`)
    - `end?: string` (default `'bottom top'`)
    - `clamp?: boolean` (default `true`)
    - `style?: React.CSSProperties & Partial<Record<keyof MotionStyleProps, number | ReadonlySignal<number>>>`
- `createMotionComponent<T extends keyof React.JSX.IntrinsicElements>(tag: T)`:
  - Wraps `React.forwardRef`.
  - Strips `scroll`, `start`, `end`, `clamp` and separates signal-valued / motion transform keys from regular React `CSSProperties` before passing props to DOM (prevents React unknown-prop warnings and prevents React from fighting imperative `transform`/`opacity` writes).
  - Connects imperative bindings via `bindElementSignals()` inside `useEffect`.
  - When `scroll` prop is supplied, binds element-local scroll progress (`compileTrigger` + `defaultScheduler.scheduleMeasure()` + `activeRuntime.scrollY`) to derived range signals automatically — zero React commits during scroll.
  - Supports both callback refs and `RefObject`s cleanly.
- Export `Motion` object with pre-built tags:
  `div`, `section`, `span`, `img`, `article`, `header`, `main`, `footer`, `nav`, `p`, `h1`, `h2`, `h3`, `button`, `a`, `ul`, `li`, `aside`.

### 3.8 Exports & Subpaths
- `packages/core/src/runtime/index.ts`: export `PluginRegistry`, `type ScrollCraftPlugin`.
- `packages/react/src/index.ts`: export `useSignalValue`, `useScroll`, `useTransform`, `useSpring`, `bindElementSignals`, `isReadonlySignal`, `Motion`, `createMotionComponent`, and associated types.
- `packages/react/package.json`: add subpath exports `./motion` and `./hooks` (optional convenience barrel `packages/react/src/hooks/index.ts`).

---

## 4. Invariants & Verification Checklist

1. **Zero React commits during scroll**: Updating `runtime.scrollY.set(...)` while `Motion.div` is bound via `style={{ y, opacity }}` or `scroll={{ y: [0, 100], opacity: [0, 1] }}` must produce `0` `React.Profiler` `onRender` calls.
2. **Explicit opt-in re-renders**: A component calling `useSignalValue(sig)` must re-render when `sig.set()` changes its value, and skip re-render when set to an equal value.
3. **Demand-driven spring sleep**: `useSpring` must settle and remove its `simulate` task from `defaultScheduler` so `defaultScheduler.hasActiveWork()` returns `false` after settling.
4. **No leaked bindings on StrictMode / unmount**: Unmounting `Motion.div` restores initial inline styles, leaves `0` active listeners on the runtime signal, and leaves `0` pending scheduler tasks.
5. **Backward compatibility**: All existing 46 test files / 293 tests keep passing; `pnpm build`, `pnpm lint`, `pnpm test` all pass (run `pnpm build` before `pnpm lint`).
6. **File length discipline**: Every new and modified source file stays strictly `< 650 LOC`.

## 5. Test Plan (`packages/react/src/__tests__/motion-bindings.test.tsx`)
1. `Motion.div` with `style={{ y, opacity }}` updates DOM via `dirtyDomRenderer` + `defaultScheduler` with **0** React Profiler commits across multiple scroll signal updates.
2. `Motion.div` with `scroll={{ y: [100, 0], opacity: [0, 1] }}` interpolates correctly on runtime scroll updates and strips non-DOM props.
3. `useSignalValue` re-renders only on actual value change (skips equal writes).
4. `useTransform` handles both 2-stop linear, multi-stop piecewise, clamped/unclamped, and custom mapper overloads.
5. `useSpring` converges toward target inside `defaultScheduler.flushFrame()` and unregisters its task upon settling.
6. Unmount / StrictMode cleanup removes signal subscriptions and restores initial inline styles.
7. `PluginRegistry` (`packages/core/src/__tests__/plugins.test.ts` or in `motion-bindings.test.tsx`): verifies `onInit`, `onPhase`, `onDestroy`, deduplication by name, and error isolation.
