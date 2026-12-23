'use client';

/**
 * Declarative Motion.* Component Suite for ScrollCraft v0.5.0-beta.
 *
 * Binds reactive signals and scroll ranges directly to DOM properties via
 * DirtyDomRenderer and FrameScheduler — zero React commits during scroll.
 * Strictly under 650 LOC.
 */

import React, { useEffect, useRef } from 'react';
import {
  clamp,
  compileTrigger,
  defaultRuntime,
  defaultScheduler,
  mapRange,
  dirtyDomRenderer,
  type ReadonlySignal,
} from '@scrollcraft/core';
import { useScrollCraft } from '../context';
import {
  MOTION_STYLE_KEYS,
  bindElementSignals,
  isReadonlySignal,
  type MotionStyleProps,
} from '../bindings/bindings';

export type ScrollRangeSpec = Partial<Record<keyof MotionStyleProps, [number, number]>>;

export type MotionStyle = Omit<React.CSSProperties, keyof MotionStyleProps> & MotionStyleProps;

export interface MotionExtraProps {
  /** Declarative scroll-driven property ranges, e.g. { y: [100, 0], opacity: [0, 1] }. */
  scroll?: ScrollRangeSpec;
  /** Scroll trigger start expression. Default: 'top bottom'. */
  start?: string;
  /** Scroll trigger end expression. Default: 'bottom top'. */
  end?: string;
  /** Clamp scroll-driven range values. Default: true. */
  clamp?: boolean;
  /** Style object accepting standard CSSProperties plus signal-bound transform/opacity keys. */
  style?: MotionStyle;
}

export type MotionProps<T extends keyof React.JSX.IntrinsicElements> = Omit<
  React.ComponentPropsWithoutRef<T>,
  'style'
> &
  MotionExtraProps;

const MOTION_KEY_SET = new Set<string>(MOTION_STYLE_KEYS);

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null): void {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
  } else {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

function splitStyleProps(style: MotionStyle | undefined): {
  domStyle: React.CSSProperties | undefined;
  motionStyle: MotionStyleProps;
} {
  if (!style) {
    return { domStyle: undefined, motionStyle: {} };
  }

  const domStyle: Record<string, unknown> = {};
  const motionStyle: MotionStyleProps = {};
  let hasDomStyle = false;

  const keys = Object.keys(style);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = (style as Record<string, unknown>)[key];
    if (MOTION_KEY_SET.has(key)) {
      if (key === 'opacity' && !isReadonlySignal(value) && typeof value === 'string') {
        domStyle.opacity = value;
        hasDomStyle = true;
      } else {
        (motionStyle as Record<string, unknown>)[key] = value;
      }
    } else {
      domStyle[key] = value;
      hasDomStyle = true;
    }
  }

  return {
    domStyle: hasDomStyle ? (domStyle as React.CSSProperties) : undefined,
    motionStyle,
  };
}

function applyScrollSpec(
  element: HTMLElement,
  spec: ScrollRangeSpec,
  progress: number,
  shouldClamp: boolean
): void {
  const hasPos = spec.x !== undefined || spec.y !== undefined || spec.z !== undefined;
  if (hasPos) {
    const x = spec.x ? mapRange(0, 1, spec.x[0], spec.x[1], progress, shouldClamp) : 0;
    const y = spec.y ? mapRange(0, 1, spec.y[0], spec.y[1], progress, shouldClamp) : 0;
    const z = spec.z ? mapRange(0, 1, spec.z[0], spec.z[1], progress, shouldClamp) : 0;
    dirtyDomRenderer.setPosition(element, x, y, z);
  }

  const hasScale =
    spec.scale !== undefined || spec.scaleX !== undefined || spec.scaleY !== undefined;
  if (hasScale) {
    const base = spec.scale ? mapRange(0, 1, spec.scale[0], spec.scale[1], progress, shouldClamp) : 1;
    const sx = spec.scaleX
      ? mapRange(0, 1, spec.scaleX[0], spec.scaleX[1], progress, shouldClamp)
      : base;
    const sy = spec.scaleY
      ? mapRange(0, 1, spec.scaleY[0], spec.scaleY[1], progress, shouldClamp)
      : base;
    dirtyDomRenderer.setScale(element, sx, sy);
  }

  if (spec.rotate !== undefined) {
    const rot = mapRange(0, 1, spec.rotate[0], spec.rotate[1], progress, shouldClamp);
    dirtyDomRenderer.setRotation(element, rot);
  }

  if (spec.opacity !== undefined) {
    const op = mapRange(0, 1, spec.opacity[0], spec.opacity[1], progress, shouldClamp);
    dirtyDomRenderer.setOpacity(element, op);
  }
}

export function createMotionComponent<T extends keyof React.JSX.IntrinsicElements>(tag: T) {
  const MotionComponent = React.forwardRef<HTMLElement, MotionProps<T>>((props, forwardedRef) => {
    const {
      scroll,
      start = 'top bottom',
      end = 'bottom top',
      clamp: shouldClamp = true,
      style,
      ...restProps
    } = props as MotionExtraProps & Record<string, unknown>;

    const { runtime: contextRuntime } = useScrollCraft();
    const activeRuntime = contextRuntime ?? defaultRuntime;
    const localRef = useRef<HTMLElement | null>(null);

    const { domStyle, motionStyle } = splitStyleProps(style);

    const motionStyleRef = useRef<MotionStyleProps>(motionStyle);
    motionStyleRef.current = motionStyle;

    const scrollSpecRef = useRef<ScrollRangeSpec | undefined>(scroll);
    scrollSpecRef.current = scroll;

    // Collect signal identities so we re-bind only if signal references actually change
    const styleDeps: (ReadonlySignal<number> | number | undefined)[] = [
      motionStyle.x,
      motionStyle.y,
      motionStyle.z,
      motionStyle.scale,
      motionStyle.scaleX,
      motionStyle.scaleY,
      motionStyle.rotate,
      motionStyle.opacity,
    ];

    const hasMotionStyle = styleDeps.some((v) => v !== undefined);
    const hasScrollSpec = scroll !== undefined && Object.keys(scroll).length > 0;

    // Imperative signal-to-DOM bindings (zero React re-renders during updates)
    useEffect(() => {
      const el = localRef.current;
      if (!el || !hasMotionStyle) return;
      return bindElementSignals(el, motionStyleRef.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasMotionStyle, ...styleDeps]);

    // Declarative scroll-range binding (zero React re-renders during scroll)
    useEffect(() => {
      const el = localRef.current;
      const spec = scrollSpecRef.current;
      if (!el || !spec || !hasScrollSpec || typeof window === 'undefined') return;

      const startTrigger = compileTrigger(start);
      const endTrigger = compileTrigger(end);

      let startPx = 0;
      let endPx = 1;
      let hasBounds = false;
      let disposed = false;
      let cancelMeasure: (() => void) | null = null;
      let cancelCommit: (() => void) | null = null;

      const scheduleFlush = () => {
        if (disposed || cancelCommit) return;
        cancelCommit = defaultScheduler.scheduleCommit(() => {
          cancelCommit = null;
          if (!disposed) {
            dirtyDomRenderer.flush();
          }
        });
      };

      const applyAtScroll = (scrollY: number, syncFlush: boolean) => {
        if (!hasBounds || disposed) return;
        const span = endPx - startPx;
        const raw = span === 0 ? 0 : (scrollY - startPx) / span;
        const progress = shouldClamp ? clamp(raw, 0, 1) : raw;
        applyScrollSpec(el, spec, progress, shouldClamp);
        if (syncFlush) {
          dirtyDomRenderer.flush();
        } else {
          scheduleFlush();
        }
      };

      const measure = (syncFlush: boolean) => {
        if (disposed) return;
        const rect = el.getBoundingClientRect();
        const scrollTop = activeRuntime.scrollY.peek();
        const winH = window.innerHeight || 0;
        startPx = startTrigger.evaluate(rect, winH, scrollTop);
        endPx = endTrigger.evaluate(rect, winH, scrollTop);
        hasBounds = true;
        applyAtScroll(scrollTop, syncFlush);
      };

      const scheduleMeasure = () => {
        if (disposed || cancelMeasure) return;
        cancelMeasure = defaultScheduler.scheduleMeasure(() => {
          cancelMeasure = null;
          measure(false);
        });
      };

      measure(true);

      const unsubScroll = activeRuntime.scrollY.subscribe((y) => {
        if (!hasBounds) {
          scheduleMeasure();
          return;
        }
        applyAtScroll(y, false);
      });

      window.addEventListener('resize', scheduleMeasure, { passive: true });

      return () => {
        disposed = true;
        unsubScroll();
        window.removeEventListener('resize', scheduleMeasure);
        if (cancelMeasure) {
          cancelMeasure();
          cancelMeasure = null;
        }
        if (cancelCommit) {
          cancelCommit();
          cancelCommit = null;
        }
        dirtyDomRenderer.dispose(el);
      };
    }, [hasScrollSpec, start, end, shouldClamp, activeRuntime]);

    const setRefs = (node: HTMLElement | null) => {
      localRef.current = node;
      assignRef(forwardedRef, node);
    };

    return React.createElement(tag, {
      ...restProps,
      ref: setRefs,
      style: domStyle,
    });
  });

  MotionComponent.displayName = `Motion.${String(tag)}`;
  return MotionComponent;
}

export const Motion = {
  div: /* @__PURE__ */ createMotionComponent('div'),
  section: /* @__PURE__ */ createMotionComponent('section'),
  span: /* @__PURE__ */ createMotionComponent('span'),
  img: /* @__PURE__ */ createMotionComponent('img'),
  article: /* @__PURE__ */ createMotionComponent('article'),
  header: /* @__PURE__ */ createMotionComponent('header'),
  main: /* @__PURE__ */ createMotionComponent('main'),
  footer: /* @__PURE__ */ createMotionComponent('footer'),
  nav: /* @__PURE__ */ createMotionComponent('nav'),
  p: /* @__PURE__ */ createMotionComponent('p'),
  h1: /* @__PURE__ */ createMotionComponent('h1'),
  h2: /* @__PURE__ */ createMotionComponent('h2'),
  h3: /* @__PURE__ */ createMotionComponent('h3'),
  button: /* @__PURE__ */ createMotionComponent('button'),
  a: /* @__PURE__ */ createMotionComponent('a'),
  ul: /* @__PURE__ */ createMotionComponent('ul'),
  li: /* @__PURE__ */ createMotionComponent('li'),
  aside: /* @__PURE__ */ createMotionComponent('aside'),
};
