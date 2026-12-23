/**
 * High-Performance Inertia Physics Engine for ScrollCraft
 * Adapts Lenis normalization into ScrollCraft's 3-phase Ticker and observable architecture.
 * Strictly under 650 LOC.
 */

import Lenis from 'lenis';
import { ticker } from './ticker';
import { InertiaConfig, ScrollMetrics, LenisScrollEvent, SpringConfig, SpringState } from './types';
import { inputNormalizer } from './input-normalizer';
import { motionStore } from './motion-preference';
import { snapToDevicePixel, springStep } from './math';
import type { ScrollCraftRuntime } from './runtime/runtime';

export interface InertiaInitOptions {
  /** Bind passive native scroll listeners only, skipping Lenis smooth inertia. */
  nativeOnly?: boolean;
}

export class InertiaEngine {
  private lenis: Lenis | null = null;
  private config: InertiaConfig;
  private metrics: ScrollMetrics = {
    scroll: 0,
    limit: 0,
    velocity: 0,
    direction: 0,
    progress: 0,
    current: 0,
    target: 0,
    maxScroll: 0,
  };

  private subscribers: Set<(metrics: ScrollMetrics) => void> = new Set();
  private remeasureListeners: Set<() => void> = new Set();
  private isInitialized: boolean = false;
  private taskId: string = `lenis-ticker-${Math.random().toString(36).slice(2, 8)}`;
  private prevScrollRestoration: string | null = null;
  private unsubMotion: (() => void) | null = null;
  private nativeScrollBound: boolean = false;
  private nativeOnly: boolean = false;

  private springVelocity: number = 0;
  private springStepState: SpringState = { position: 0, velocity: 0, settled: true };
  private springConfig: SpringConfig | null = null;
  private settledFrames: number = 0;

  private onWake = (): void => {
    this.settledFrames = 0;
    ticker.resumeTask(this.taskId);
  };

  private onWheel = (e: WheelEvent): void => {
    this.onWake();
    inputNormalizer.analyzeWheelEvent(e);
  };

  private onNativeScroll = (): void => {
    const prevScroll = this.metrics.scroll;
    this.syncInitialMetrics(prevScroll);
    this.notify();
  };

  constructor(config?: InertiaConfig) {
    let lerp = config?.lerp;
    let duration = config?.duration;
    let easing = config?.easing;

    if (config?.preset === 'cinematic') {
      duration = duration ?? 1.4;
      easing = easing ?? ((t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)));
      lerp = undefined;
    } else if (config?.preset === 'smooth' || (!config?.preset && !config?.lerp && !config?.duration)) {
      // Default Smooth mode: buttery luxury inertia (Lenis gold standard)
      duration = duration ?? 1.2;
      easing = easing ?? ((t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)));
      lerp = undefined;
    } else if (config?.preset === 'snappy') {
      lerp = lerp ?? 0.16;
      duration = undefined;
      easing = undefined;
    } else {
      // Natural / custom mode
      if (!duration && lerp === undefined) {
        lerp = 0.08;
      }
    }

    const resolvedWheelMultiplier =
      config?.wheelMultiplier === 'auto' || config?.wheelMultiplier === undefined
        ? inputNormalizer.getRecommendedMultiplier()
        : config.wheelMultiplier;

    this.config = {
      preset: config?.preset,
      lerp,
      duration,
      easing,
      smoothWheel: config?.smoothWheel ?? true,
      syncTouch: config?.syncTouch ?? false,
      autoResize: config?.autoResize ?? true,
      wheelMultiplier: resolvedWheelMultiplier,
      touchMultiplier: config?.touchMultiplier ?? 1,
      overscroll: config?.overscroll ?? true,
      respectReducedMotion: config?.respectReducedMotion ?? true,
      physicsMode: config?.physicsMode ?? 'lerp',
      spring: config?.spring,
      fpsAware: config?.fpsAware ?? true,
      subpixelSnap: config?.subpixelSnap ?? true,
      allowNestedScroll: config?.allowNestedScroll ?? true,
      prevent: config?.prevent,
      autoToggle: config?.autoToggle ?? true,
    };

    if (this.config.physicsMode === 'spring') {
      this.springConfig = {
        stiffness: config?.spring?.stiffness ?? 120,
        damping: config?.spring?.damping ?? 14,
        mass: config?.spring?.mass ?? 1,
        precision: config?.spring?.precision ?? 0.1,
      };
    }
  }

  public init(options?: InertiaInitOptions): void {
    if (typeof window === 'undefined' || this.isInitialized) return;
    this.isInitialized = true;
    this.nativeOnly = Boolean(options?.nativeOnly);

    // Passive listeners for hardware input classification & autonomous wake
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('touchstart', this.onWake, { passive: true });
    window.addEventListener('touchmove', this.onWake, { passive: true });
    window.addEventListener('scroll', this.onWake, { passive: true });
    window.addEventListener('keydown', this.onWake, { passive: true });

    // Populate initial metrics from DOM
    this.syncInitialMetrics();

    // Native-only mode (smooth={false}) or WCAG 2.1 AAA prefers-reduced-motion:
    // track real browser scroll metrics with zero Lenis hijacking.
    if (this.nativeOnly || (this.config.respectReducedMotion && motionStore.isReduced())) {
      if (!this.nativeScrollBound) {
        window.addEventListener('scroll', this.onNativeScroll, { passive: true });
        this.nativeScrollBound = true;
      }

      if (!this.nativeOnly) {
        this.unsubMotion = motionStore.subscribe((isReduced) => {
          if (!isReduced) {
            this.destroy();
            this.init();
          }
        });
      }
      return;
    }

    // Prevent browser native scrollRestoration from fighting Lenis & router transitions
    if (typeof window !== 'undefined' && window.history && 'scrollRestoration' in window.history) {
      this.prevScrollRestoration = window.history.scrollRestoration;
      window.history.scrollRestoration = 'manual';
    }

    const hasComputedStyle =
      typeof getComputedStyle === 'function' ||
      (typeof window !== 'undefined' && typeof (window as any).getComputedStyle === 'function');

    if (
      typeof globalThis !== 'undefined' &&
      typeof (globalThis as any).getComputedStyle === 'undefined' &&
      typeof window !== 'undefined' &&
      typeof (window as any).getComputedStyle === 'function'
    ) {
      (globalThis as any).getComputedStyle = (window as any).getComputedStyle.bind(window);
    }

    // Instantiate Lenis with normalized cross-browser settings and input profiling
    this.lenis = new Lenis({
      lerp: this.config.lerp,
      duration: this.config.duration,
      easing: this.config.easing,
      smoothWheel: this.config.smoothWheel,
      syncTouch: this.config.syncTouch,
      autoResize: this.config.autoResize,
      wheelMultiplier: this.config.wheelMultiplier as number,
      touchMultiplier: this.config.touchMultiplier,
      overscroll: this.config.overscroll,
      allowNestedScroll: this.config.allowNestedScroll,
      prevent: this.config.prevent,
      autoToggle: hasComputedStyle ? this.config.autoToggle : false,
    });

    // Hook scroll listener to sync metrics & notify external subscribers
    this.lenis.on('scroll', this.onLenisScroll);

    // Drive Lenis tick through ScrollCraft's global 4-phase Ticker (driver phase executes FIRST)
    ticker.add(this.taskId, 'driver', (dt, _el, currentTime) => {
      if (!this.lenis) return;

      // Optional spring mode simulation
      if (this.config.physicsMode === 'spring' && this.springConfig) {
        const target = (this.lenis as any).targetScroll ?? this.metrics.target ?? this.metrics.scroll;
        this.springStepState = springStep(
          this.metrics.scroll,
          target,
          this.springVelocity,
          this.springConfig,
          dt,
          this.springStepState
        );
        this.springVelocity = this.springStepState.velocity;
        if (!this.springStepState.settled) {
          this.lenis.scrollTo(this.springStepState.position, { immediate: true });
        } else {
          this.settledFrames++;
          if (this.settledFrames >= 10) {
            ticker.pauseTask(this.taskId);
            this.settledFrames = 0;
          }
        }
      } else {
        // Use exact RAF timestamp to drive Lenis's built-in frame-rate-independent damping
        this.lenis.raf(currentTime);
        const isScrolling = Boolean((this.lenis as any).isScrolling);
        const vel = Math.abs((this.lenis as any).velocity ?? this.metrics.velocity ?? 0);
        if (!isScrolling && vel < 0.001) {
          this.settledFrames++;
          if (this.settledFrames >= 10) {
            ticker.pauseTask(this.taskId);
            this.settledFrames = 0;
          }
        } else {
          this.settledFrames = 0;
        }
      }
    });

    // Subscribe to motion preference changes to halt Lenis if reduced motion is enabled at runtime
    this.unsubMotion = motionStore.subscribe((isReduced) => {
      if (isReduced && this.config.respectReducedMotion) {
        this.destroy();
        this.init();
      }
    });
  }

  public destroy(): void {
    if (typeof window === 'undefined' || !this.isInitialized) return;
    this.isInitialized = false;

    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('touchstart', this.onWake);
    window.removeEventListener('touchmove', this.onWake);
    window.removeEventListener('scroll', this.onWake);
    window.removeEventListener('keydown', this.onWake);

    if (this.nativeScrollBound) {
      window.removeEventListener('scroll', this.onNativeScroll);
      this.nativeScrollBound = false;
    }

    if (this.unsubMotion) {
      this.unsubMotion();
      this.unsubMotion = null;
    }

    ticker.remove(this.taskId);

    if (this.lenis) {
      this.lenis.off('scroll', this.onLenisScroll);
      this.lenis.destroy();
      this.lenis = null;
    }

    if (typeof window !== 'undefined' && window.history && 'scrollRestoration' in window.history && this.prevScrollRestoration) {
      window.history.scrollRestoration = this.prevScrollRestoration as ScrollRestoration;
      this.prevScrollRestoration = null;
    }

    this.subscribers.clear();
    this.remeasureListeners.clear();
  }

  public subscribe(callback: (metrics: ScrollMetrics) => void): () => void {
    this.subscribers.add(callback);
    try {
      callback(this.metrics);
    } catch (err) {
      if (typeof console !== 'undefined') {
        console.error('[ScrollCraft] Error in initial Inertia subscriber callback:', err);
      }
    }
    return () => this.subscribers.delete(callback);
  }

  public connectRuntime(runtime: ScrollCraftRuntime): () => void {
    return this.subscribe((metrics) => {
      runtime.updateScrollMetrics(metrics);
    });
  }

  public onRemeasure(callback: () => void): () => void {
    this.remeasureListeners.add(callback);
    return () => this.remeasureListeners.delete(callback);
  }

  public getMetrics(): ScrollMetrics {
    return this.metrics;
  }

  public getLenis(): Lenis | null {
    return this.lenis;
  }

  public scrollTo(
    target: number | string | HTMLElement,
    options?: {
      offset?: number;
      immediate?: boolean;
      duration?: number;
      easing?: (t: number) => number;
    }
  ): void {
    this.onWake();
    if (this.lenis) {
      this.lenis.scrollTo(target, options);
    } else if (typeof window !== 'undefined') {
      const top = typeof target === 'number' ? target : 0;
      window.scrollTo({
        top,
        behavior: options?.immediate ? 'auto' : 'smooth',
      });
    }
  }

  public resize(): void {
    if (this.lenis) {
      this.lenis.resize();
    }
    for (const listener of this.remeasureListeners) {
      try {
        listener();
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.error('[ScrollCraft] Error in remeasure listener:', err);
        }
      }
    }
  }

  public stop(): void {
    if (this.lenis) {
      this.lenis.stop();
    }
  }

  public start(): void {
    if (this.lenis) {
      this.lenis.start();
    }
  }

  private syncInitialMetrics(prevScroll?: number): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const rawScrollY = window.scrollY || window.pageYOffset || 0;
    const scrollY = this.config.subpixelSnap ? snapToDevicePixel(rawScrollY) : rawScrollY;
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const progress = maxScroll > 0 ? scrollY / maxScroll : 0;
    const delta = prevScroll !== undefined ? scrollY - prevScroll : 0;
    const direction: 1 | -1 | 0 = delta > 0 ? 1 : delta < 0 ? -1 : 0;

    if (
      this.metrics.scroll === scrollY &&
      this.metrics.limit === maxScroll &&
      this.metrics.velocity === delta &&
      this.metrics.direction === direction &&
      this.metrics.progress === progress &&
      this.metrics.target === scrollY
    ) {
      return;
    }

    this.metrics = {
      scroll: scrollY,
      limit: maxScroll,
      velocity: delta,
      direction,
      progress,
      current: scrollY,
      target: scrollY,
      maxScroll,
    };
  }

  private onLenisScroll = (e: LenisScrollEvent): void => {
    let scroll = e.scroll ?? (typeof window !== 'undefined' ? window.scrollY : 0);
    if (this.config.subpixelSnap) {
      scroll = snapToDevicePixel(scroll);
    }
    const limit = e.limit ?? Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const velocity = e.velocity ?? 0;
    const direction = (e.direction ?? (velocity > 0 ? 1 : velocity < 0 ? -1 : 0)) as 1 | -1 | 0;
    const progress = e.progress ?? (limit > 0 ? scroll / limit : 0);
    const target = e.targetScroll ?? scroll;

    // Emit a new immutable snapshot only when at least one metric changed.
    // Prevents stale reference comparisons in React useSyncExternalStore.
    if (
      this.metrics.scroll === scroll &&
      this.metrics.limit === limit &&
      this.metrics.velocity === velocity &&
      this.metrics.direction === direction &&
      this.metrics.progress === progress &&
      this.metrics.target === target
    ) {
      return;
    }

    this.metrics = {
      scroll,
      limit,
      velocity,
      direction,
      progress,
      current: scroll,
      target,
      maxScroll: limit,
    };

    this.notify();
  };



  private notify(): void {
    for (const sub of this.subscribers) {
      try {
        sub(this.metrics);
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.error('[ScrollCraft] Error in Inertia subscriber:', err);
        }
      }
    }
  }
}
