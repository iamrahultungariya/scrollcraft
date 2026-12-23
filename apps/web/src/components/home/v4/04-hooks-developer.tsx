'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useScrollCraft } from '@scrollcraft/react';
import { Copy, Check, ArrowRight } from 'lucide-react';
import { Eyebrow } from './01-hero';

type HookKey = 'useScroll' | 'useTransform' | 'useSpring' | 'useSignalValue' | 'useScrollProgress' | 'useParallax';

interface HookDoc {
  name: string;
  badge: string;
  howItWorks: string;
  signature: string;
  returns: string;
  code: string;
}

const HOOKS: Record<HookKey, HookDoc> = {
  useScroll: {
    name: 'useScroll()',
    badge: 'v0.5.0 REACTIVE SIGNALS',
    howItWorks:
      'Returns stable reactive signals (scrollY, progress, velocity, direction) directly from ScrollCraftRuntime. Bind them to Motion.* components for 0 React re-renders during continuous scroll.',
    signature: 'useScroll(options?: { target?, offset?, runtime? }): UseScrollReturn',
    returns: '{ scrollY, progress, velocity, direction } (ReadonlySignal instances)',
    code: `'use client';

import { Motion, useScroll, useTransform, useSpring } from '@scrollcraft/react';

export function Hero() {
  const { progress } = useScroll();
  const y = useTransform(progress, [0, 1], [0, 300]);
  const opacity = useTransform(progress, [0, 1], [1, 0]);
  const smoothY = useSpring(y, { stiffness: 120, damping: 20 });

  return (
    <Motion.div style={{ y: smoothY, opacity }}>
      ScrollCraft v0.5.0
    </Motion.div>
  );
}`,
  },
  useTransform: {
    name: 'useTransform()',
    badge: 'DERIVED SIGNAL GRAPH',
    howItWorks:
      'Creates a memoized derived signal backed by the glitch-free push-pull DAG. Supports 2-stop linear ranges, multi-stop piecewise interpolation, clamping, and custom mapper functions.',
    signature: 'useTransform(source, inputRange, outputRange, options?) | useTransform(source, mapper)',
    returns: 'ReadonlySignal<TOutput>',
    code: `'use client';

import { Motion, useScroll, useTransform } from '@scrollcraft/react';

export function MorphCard() {
  const { progress } = useScroll();
  const scale = useTransform(progress, [0, 0.5, 1], [0.85, 1, 0.92]);
  const rotate = useTransform(progress, [0, 1], [-4, 4]);

  return <Motion.div style={{ scale, rotate }}>Derived Signal</Motion.div>;
}`,
  },
  useSpring: {
    name: 'useSpring()',
    badge: 'DEMAND-DRIVEN PHYSICS',
    howItWorks:
      'Wraps FixedStepSpring (120 Hz internal substeps, bounded to 4 substeps/frame) inside the scheduler SIMULATE phase. Wakes automatically on target change and sleeps when settled.',
    signature: 'useSpring(source: ReadonlySignal<number> | number, config?): ReadonlySignal<number>',
    returns: 'ReadonlySignal<number>',
    code: `'use client';

import { Motion, useScroll, useTransform, useSpring } from '@scrollcraft/react';

export function SpringFollower() {
  const { scrollY } = useScroll();
  const rawY = useTransform(scrollY, [0, 1000], [0, 240]);
  const smoothY = useSpring(rawY, { stiffness: 120, damping: 20, mass: 1 });

  return <Motion.div style={{ y: smoothY }}>120 Hz Spring</Motion.div>;
}`,
  },
  useSignalValue: {
    name: 'useSignalValue()',
    badge: 'EXPLICIT REACT SUBSCRIPTION',
    howItWorks:
      'Opt-in subscription via useSyncExternalStore (React 18/19 concurrent & SSR safe). Re-renders only when the signal value actually changes, solving stale readouts.',
    signature: 'useSignalValue<T>(signal: ReadonlySignal<T>, serverValue?: T): T',
    returns: 'T (current signal value)',
    code: `'use client';

import { useScroll, useTransform, useSignalValue } from '@scrollcraft/react';

export function ScrollPercentage() {
  const { progress } = useScroll();
  const pct = useTransform(progress, (p) => Math.round(p * 100));
  const value = useSignalValue(pct);

  return <span>{value}%</span>;
}`,
  },
  useScrollProgress: {
    name: 'useScrollProgress()',
    badge: 'ZERO-RECONCILIATION OBSERVABLE',
    howItWorks:
      'Subscribes to scroll position outside of React Fiber. Returns both direct zero-rerender ScrollValue observables for high-performance DOM binding and an optional reactive bridge when text rendering is required.',
    signature: 'useScrollProgress(targetRef?, options?: { offset?, orientation?, reactive? }): ScrollProgressReturn',
    returns: '{ targetRef, progressValue, scrollYValue, progress, scrollY }',
    code: `'use client';

import { useScrollProgress } from '@scrollcraft/react';

export function ScrollProgressBar() {
  const { progressValue } = useScrollProgress();
  return (
    <div className="fixed top-0 inset-x-0 h-0.5 bg-paper/10 z-50">
      <div className="h-full bg-lime origin-left" style={{ transform: 'scaleX(var(--p))' }} />
    </div>
  );
}`,
  },
  useParallax: {
    name: 'useParallax()',
    badge: 'DIRECT COMPOSITOR MUTATION',
    howItWorks:
      'Computes spatial transformation matrices based on element viewport coordinates and writes translate3d styles directly to the DOM during the COMMIT phase, completely bypassing React reconciliation.',
    signature: 'useParallax(ref: RefObject<HTMLElement>, options: { speed?, direction?, easing? }): void',
    returns: 'void (Mutates target DOM style declarations directly on GPU compositor)',
    code: `'use client';

import { useRef } from 'react';
import { useParallax } from '@scrollcraft/react';

export function DepthSection() {
  const targetRef = useRef<HTMLDivElement>(null);
  useParallax(targetRef, { speed: 0.25, direction: 'vertical' });

  return (
    <div ref={targetRef} className="card">
      <h3>Hardware-Accelerated Depth</h3>
    </div>
  );
}`,
  },
};

function LiveTelemetry() {
  const progressRef = useRef<HTMLSpanElement>(null);
  const scrollRef = useRef<HTMLSpanElement>(null);
  const { subscribe } = useScrollCraft();

  useEffect(() => {
    // Zero-reconciliation live telemetry: updates textContent on scroll with 0 React re-renders!
    return subscribe((m) => {
      if (progressRef.current) {
        progressRef.current.textContent = `${(m.progress * 100).toFixed(1)}%`;
      }
      if (scrollRef.current) {
        scrollRef.current.textContent = `${Math.round(m.scroll)} px`;
      }
    });
  }, [subscribe]);

  return (
    <div className="border-t border-paper/10 bg-ink/80 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs">
      <div>
        <span className="text-[10px] uppercase text-paper/40 block">Scroll Progress</span>
        <span ref={progressRef} className="font-bold text-lime">0.0%</span>
      </div>
      <div>
        <span className="text-[10px] uppercase text-paper/40 block">Scroll Offset</span>
        <span ref={scrollRef} className="font-bold text-paper">0 px</span>
      </div>
      <div>
        <span className="text-[10px] uppercase text-paper/40 block">Motion Pipeline</span>
        <span className="font-bold text-lime">Hardware Accelerated</span>
      </div>
      <div>
        <span className="text-[10px] uppercase text-paper/40 block">Reconciliation</span>
        <span className="font-bold text-lime">0 VDOM Dispatches</span>
      </div>
    </div>
  );
}

export function HooksDeveloperSection() {
  const [activeHook, setActiveHook] = useState<HookKey>('useScroll');
  const [copied, setCopied] = useState(false);

  const doc = HOOKS[activeHook];

  const handleCopy = () => {
    navigator.clipboard.writeText(doc.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section id="hooks" className="relative w-full border-b border-paper/10 bg-ink py-24 px-5 sm:px-10 lg:py-32">
      <div className="mx-auto max-w-[1280px]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          
          {/* Left Column: API Architecture & Hook Selector */}
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <Eyebrow number="06">Reactive hooks</Eyebrow>

            <h2 className="mt-7 font-display text-4xl font-extrabold uppercase leading-[0.95] text-paper sm:text-6xl">
              Tiny API.<br />
              <span className="text-lime">Clear intent.</span>
            </h2>

            <p className="mt-6 text-sm text-paper/70 leading-relaxed font-body">
              Import only what you need. Each hook operates as a decoupled controller that calculates numeric transform matrices and flushes directly to DOM elements with zero React state overhead.
            </p>

            {/* Architecture points */}
            <ul className="mt-8 grid gap-px border-y border-paper/10 font-mono text-xs uppercase tracking-wider text-paper/60">
              {[
                'Hardware compositor style writes',
                'Native prefers-reduced-motion fallback',
                'Tree-shakeable architecture (<5 KB core)',
                'WeakMap lifecycle automatic garbage collection',
              ].map((item, index) => (
                <li key={item} className="flex items-center gap-3.5 border-b border-paper/10 py-3 last:border-0">
                  <span className="text-lime font-bold">0{index + 1}</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            {/* Hook Selector Buttons */}
            <div className="mt-8 flex flex-wrap gap-2">
              {(Object.keys(HOOKS) as HookKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveHook(key)}
                  className={`px-3 py-1.5 rounded-md font-mono text-xs transition-all cursor-pointer ${
                    activeHook === key
                      ? 'bg-lime text-ink font-bold shadow-sm'
                      : 'border border-paper/15 bg-panel text-paper/70 hover:border-lime/40 hover:text-paper'
                  }`}
                >
                  {key}()
                </button>
              ))}
            </div>
          </div>

          {/* Right Column: Code Window with Live Telemetry */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-xl border-2 border-paper/20 bg-panel shadow-[8px_8px_0px_#0e1210]">
              
              {/* Window Header */}
              <div className="flex items-center justify-between border-b border-paper/10 px-5 py-3.5 bg-ink/60">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[0.68rem] uppercase tracking-widest text-paper/50">
                    {activeHook}.tsx
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-lime/10 text-lime font-bold">
                    {doc.badge}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded bg-paper/10 px-2.5 py-1 text-[11px] font-mono text-paper/70 hover:text-paper hover:bg-paper/20 transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="size-3 text-lime" />
                        <span className="text-lime">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="size-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <span className="size-2 bg-lime" />
                </div>
              </div>

              {/* How it works banner */}
              <div className="px-5 py-3 bg-paper/5 border-b border-paper/10 font-body text-xs text-paper/70 leading-relaxed">
                <span className="font-mono text-[10px] text-lime font-bold uppercase tracking-wider block mb-1">
                  How it works:
                </span>
                {doc.howItWorks}
              </div>

              {/* Code Pre Block */}
              <pre className="overflow-x-auto p-5 font-mono text-xs leading-6 text-paper/85 sm:p-7 sm:text-[0.82rem]">
                <code>{doc.code}</code>
              </pre>

              {/* Live Telemetry Footer (Real-time DOM ref update without React re-renders) */}
              <LiveTelemetry />

            </div>

            <div className="mt-4 flex items-center justify-between text-xs font-mono text-paper/40">
              <span className="text-paper/60 truncate pr-4">{doc.signature}</span>
              <Link href="/docs#hooks" className="text-lime hover:underline shrink-0 inline-flex items-center gap-1">
                Full API Reference <ArrowRight className="size-3" />
              </Link>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
