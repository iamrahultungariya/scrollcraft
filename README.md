# ScrollCraft

[![@scrollcraft/core](https://img.shields.io/badge/@scrollcraft/core-0.5.0-7C3AED.svg)](https://www.npmjs.com/package/@scrollcraft/core)
[![@scrollcraft/react](https://img.shields.io/badge/@scrollcraft/react-0.5.0-7C3AED.svg)](https://www.npmjs.com/package/@scrollcraft/react)
[![@scrollcraft/r3f](https://img.shields.io/badge/@scrollcraft/r3f-0.5.0-amber.svg)](https://www.npmjs.com/package/@scrollcraft/r3f)
[![Bundle Size](https://img.shields.io/badge/bundle%20size-%3C%205%20KB%20brotli-7C3AED.svg)](#packages-in-this-monorepo)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc.svg)](LICENSE)

**The signal-driven, zero-re-render scroll & motion engine for React.**

ScrollCraft v0.5.0 combines a **glitch-free reactive signal graph**, a **6-phase demand-driven frame scheduler**, **property-level dirty DOM rendering**, **fixed-timestep physics presets**, and **selective SoA ECS batching** behind a declarative React API (`<ScrollCraft>`, `<Motion.div />`, `useScroll`, `useTransform`, `useSpring`, `useSignalValue`).

---

## Packages in This Monorepo

| Package | Version | Size (Brotli) | Description |
|---|---|---|---|
| [`@scrollcraft/core`](./packages/core) | `0.5.0` | `~1.4 – 2.2 KB (per module)` | Signals DAG, 6-phase scheduler, dirty DOM renderer, fixed-step physics, selective SoA ECS, plugin registry & solvers. |
| [`@scrollcraft/react`](./packages/react) | `0.5.0` | `~2.8 – 5.0 KB (per primitive)` | `<ScrollCraft>`, `Motion.*`, signal hooks (`useScroll`, `useTransform`, `useSpring`, `useSignalValue`), primitives & legacy hooks. |
| [`@scrollcraft/r3f`](./packages/r3f) | `0.5.0` | `~1.7 KB` | Pull-based Three.js / React Three Fiber scroll bridge with zero RAF conflicts. |

---

## Architecture (v0.5.0)

```text
REACT DECLARATIVE API   (<ScrollCraft> • <Motion.div /> • <Parallax /> • useScroll / useTransform / useSpring)
         │
         ▼
REACTIVE SIGNAL GRAPH   (signal • computed • derive • effect • batch — glitch-free push-pull DAG)
         │
         ▼
6-PHASE SCHEDULER       (INPUT → MEASURE → SIMULATE → DERIVE → COMMIT → SLEEP)
         │
         ▼
DIRTY DOM RENDERER      (DIRTY_POSITION | DIRTY_SCALE | DIRTY_ROTATION | DIRTY_OPACITY — 0 unchanged writes)
```

---

## Quick Start

```bash
npm install @scrollcraft/core @scrollcraft/react
# or
pnpm add @scrollcraft/core @scrollcraft/react
# or
yarn add @scrollcraft/core @scrollcraft/react
```

Wrap your root layout in Next.js App Router:

```tsx
// app/layout.tsx
import { ScrollCraft } from '@scrollcraft/react';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ScrollCraft smooth={true} respectReducedMotion={true}>
          {children}
        </ScrollCraft>
      </body>
    </html>
  );
}
```

### Level 1 — Declarative Primitives

```tsx
import { Parallax, Reveal, Pin } from '@scrollcraft/react';

export function Scene() {
  return (
    <>
      <Parallax speed={0.4}>
        <img src="/mountain.webp" alt="Mountain" />
      </Parallax>
      <Reveal direction="up" distance={32}>
        <h1>Zero React Re-Renders</h1>
      </Reveal>
      <Pin start="top top" end="+=150%">
        <div className="pinned">Locked in viewport</div>
      </Pin>
    </>
  );
}
```

### Level 2 — `Motion.*` Scroll Shorthand

```tsx
import { Motion } from '@scrollcraft/react';

export function FadeCard() {
  return (
    <Motion.div
      scroll={{
        y: [100, 0],
        opacity: [0, 1],
        scale: [0.9, 1],
      }}
      start="top bottom"
      end="center center"
    >
      Hardware-composited motion with 0 React commits
    </Motion.div>
  );
}
```

### Level 3 — Signal Hooks (`useScroll`, `useTransform`, `useSpring`)

```tsx
'use client';
import { Motion, useScroll, useTransform, useSpring } from '@scrollcraft/react';

export function Hero() {
  const { progress } = useScroll();
  const y = useTransform(progress, [0, 1], [0, 300]);
  const opacity = useTransform(progress, [0, 1], [1, 0]);
  const smoothY = useSpring(y, { stiffness: 120, damping: 20 });

  return <Motion.div style={{ y: smoothY, opacity }}>ScrollCraft v0.5.0</Motion.div>;
}
```

### Level 4 — Explicit React Subscription (`useSignalValue`)

```tsx
'use client';
import { useScroll, useTransform, useSignalValue } from '@scrollcraft/react';

export function ProgressCounter() {
  const { progress } = useScroll();
  const pct = useTransform(progress, (p) => Math.round(p * 100));
  const value = useSignalValue(pct); // Opt-in React re-render only when value changes

  return <span>{value}%</span>;
}
```

---

## Core Engine Highlights

- **Zero React commits during imperative scroll**: Signal-bound `Motion.*` elements mutate DOM properties via `DirtyDomRenderer` inside the scheduler's `COMMIT` phase.
- **Demand-driven idle sleep**: `FrameScheduler` cancels `requestAnimationFrame` automatically when springs settle and queues drain (**0 idle RAF callbacks**).
- **Frame-rate-independent physics**: Standardized `damp()` and `FixedStepSpring` (`FIXED_SPRING_DT = 1/120`, `MAX_SPRING_SUBSTEPS = 4`, `MAX_SPRING_FRAME_DT = 0.05`) with 6 presets: `precise`, `smooth`, `cinematic`, `snappy`, `elastic`, `inertial`.
- **Selective SoA ECS**: Contiguous `Float32Array` / `Uint8Array` buffers in `@scrollcraft/core/ecs` for large parallax scenes (10–1,000+ entities).
- **Plugin API**: Extend `ScrollCraftRuntime` via `PluginRegistry` (`onInit`, `onPhase`, `onDestroy`) with error isolation.
- **100% Backward Compatible**: All `v0.2.0` primitives (`<ScrollProvider>`, `<Parallax>`, `<Reveal>`, `<Pin>`, `<ScrollProgress>`, `<ScrollTransform>`, `<ScrollDraw>`, `<VelocityMarquee>`, `<HorizontalScroll>`, `<ScrollSequence>`, `<TextReveal>`, `<Magnetic>`, `<SkewGallery>`, `<StackedCards>`, `<ScrollInspector>`) and hooks continue to work seamlessly.

---

## Subpath Exports

- `@scrollcraft/core`: `.`, `./signals`, `./runtime`, `./renderers`, `./physics`, `./ecs`, `./ticker`, `./parallax`, `./reveal`, `./pinning`, `./horizontal`, `./transform`, `./draw`, `./marquee`, `./sequence`, `./magnetic`, `./inertia`, `./dom`, `./math`, `./feature-detection`, `./markers`
- `@scrollcraft/react`: `.`, `./hooks`, `./motion`, `./parallax`, `./reveal`, `./pin`, `./progress`, `./transform`, `./draw`, `./marquee`, `./inspector`, `./text-reveal`, `./stacked-cards`, `./sequence`, `./direction`, `./magnetic`, `./horizontal`, `./skew-gallery`

---

## License

MIT &copy; ScrollCraft Team
