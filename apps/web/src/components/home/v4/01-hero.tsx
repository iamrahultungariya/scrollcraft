'use client';

import React, { useState, useRef, type MouseEvent } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowRight, Check, Copy, FlaskConical } from 'lucide-react';
import { HeroFeatureShowcase } from './hero-feature-showcase';

export function Eyebrow({ number, children }: { number: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 font-mono text-[0.64rem] font-medium uppercase tracking-[0.2em] text-paper/45">
      <span className="text-lime">{number}</span>
      <span>{children}</span>
      <span className="h-px flex-1 bg-paper/10" />
    </div>
  );
}

function MagneticDocsButton({ className }: { className?: string }) {
  const buttonRef = useRef<HTMLAnchorElement>(null);

  function handleMove(event: MouseEvent<HTMLAnchorElement>) {
    const el = buttonRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2) * 0.14;
    const y = (event.clientY - box.top - box.height / 2) * 0.18;
    el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  }

  function handleLeave() {
    const el = buttonRef.current;
    if (!el) return;
    el.style.transform = 'translate3d(0, 0, 0)';
  }

  return (
    <Link
      ref={buttonRef}
      href="/docs"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`group inline-flex h-11 items-center justify-center gap-2 rounded-md bg-lime px-6 font-display text-xs font-bold uppercase tracking-wide text-ink transition-transform duration-150 hover:bg-lime/90 active:scale-[0.98] ${className || ''}`}
    >
      <span>Get started</span>
      <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

function InstallCommand() {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [activePm, setActivePm] = useState<'npm' | 'pnpm' | 'bun'>('npm');

  const commands = {
    npm: 'npm i @scrollcraft/react @scrollcraft/core',
    pnpm: 'pnpm add @scrollcraft/react @scrollcraft/core',
    bun: 'bun add @scrollcraft/react @scrollcraft/core',
  };

  const currentCmd = commands[activePm];

  async function copyCommand() {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentCmd);
      } else {
        const input = document.createElement('textarea');
        input.value = currentCmd;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      setStatus('copied');
    } catch {
      setStatus('error');
    }
    window.setTimeout(() => setStatus('idle'), 2000);
  }

  const label =
    status === 'copied' ? 'Copied to clipboard' : status === 'error' ? 'Copy failed' : currentCmd;

  return (
    <div className="flex h-11 w-full max-w-[460px] min-w-0 items-center justify-between rounded-md border border-paper/15 bg-panel px-2.5 font-mono text-xs text-paper/90 sm:px-3">
      <div className="flex items-center gap-2 min-w-0 overflow-hidden pr-2">
        <div className="flex items-center gap-0.5 border-r border-paper/10 pr-2">
          {(['npm', 'pnpm', 'bun'] as const).map((pm) => (
            <button
              key={pm}
              type="button"
              onClick={() => setActivePm(pm)}
              className={`rounded px-1.5 py-0.5 text-[10px] uppercase font-mono tracking-wider transition-colors cursor-pointer ${
                activePm === pm
                  ? 'bg-lime text-ink font-bold'
                  : 'text-paper/45 hover:text-paper'
              }`}
            >
              {pm}
            </button>
          ))}
        </div>
        <span className="text-lime select-none font-bold">$</span>
        <span className="truncate select-all text-[11px] font-mono text-paper/85">{label}</span>
      </div>

      <button
        type="button"
        onClick={copyCommand}
        aria-label={status === 'copied' ? 'Install command copied' : 'Copy install command'}
        className="shrink-0 p-1.5 rounded hover:bg-paper/10 text-paper/55 hover:text-paper transition-colors cursor-pointer"
        title="Copy command"
      >
        {status === 'copied' ? (
          <Check className="size-3.5 text-lime" />
        ) : (
          <Copy className="size-3.5" />
        )}
      </button>
    </div>
  );
}

export function HeroSection() {
  return (
    <section className="hero-shell relative w-full border-b border-paper/10 bg-ink overflow-x-clip">
      {/* Subtle architectural hairline grid & soft ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:radial-gradient(ellipse_75%_55%_at_50%_0%,#000_35%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 h-[420px] w-[720px] rounded-full bg-lime/[0.045] blur-[120px]"
      />

      {/* Editorial Hero Container */}
      <div className="relative z-10 mx-auto max-w-[1280px] px-5 pt-14 pb-12 sm:px-10 sm:pt-20 lg:pt-24 lg:pb-16">
        {/* Top Centered Editorial Block */}
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Minimal Version Eyebrow */}
          <Link
            href="/docs#three-phase-ticker"
            className="inline-flex items-center gap-2.5 rounded-full border border-paper/12 bg-panel/80 px-3.5 py-1 font-mono text-[11px] tracking-wider text-paper/75 transition-colors hover:border-lime/40 hover:text-paper"
          >
            <span className="size-1.5 rounded-full bg-lime" />
            <span className="font-semibold text-lime">v0.5.0</span>
            <span className="text-paper/25">/</span>
            <span>6-Phase Signal-Driven Architecture</span>
          </Link>

          {/* Headline */}
          <h1 className="mt-7 font-display text-[clamp(2.7rem,6.8vw,5.4rem)] font-extrabold leading-[0.94] tracking-[-0.035em] text-paper">
            Motion, decoupled
            <br />
            <span className="text-lime">from React.</span>
          </h1>

          {/* Honest, Professional Subtitle */}
          <p className="mt-6 max-w-[54ch] text-base leading-[1.65] text-paper/68 sm:text-[1.1rem] font-body">
            A signal-driven scroll engine powered by a 6-phase demand-driven scheduler and dirty DOM rendering—keeping scroll updates off React Fiber so your components stay quiet.
          </p>

          {/* Actions Row */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <MagneticDocsButton />
            <Link
              href="/test"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-paper/15 bg-panel/80 px-5 font-mono text-xs font-semibold uppercase tracking-wide text-paper/85 transition-colors hover:border-lime/45 hover:text-paper"
            >
              <FlaskConical className="size-3.5 text-lime" aria-hidden="true" />
              <span>Interactive Lab</span>
            </Link>
          </div>

          {/* Install Command Bar */}
          <div className="mt-6 w-full flex justify-center">
            <InstallCommand />
          </div>

          {/* Clean Meta Strip */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.16em] text-paper/45">
            <span>React 18 / 19</span>
            <span className="text-paper/20">&bull;</span>
            <span>Next.js App Router</span>
            <span className="text-paper/20">&bull;</span>
            <span>Signals DAG</span>
            <span className="text-paper/20">&bull;</span>
            <span>Dirty DOM Commits</span>
          </div>
        </div>

        {/* Full-Width Interactive Showcase Stage */}
        <div className="mx-auto mt-14 max-w-[1040px]">
          <HeroFeatureShowcase />
        </div>
      </div>

      {/* Bottom Scroll Cue */}
      <a
        href="#primitives"
        className="mx-auto flex max-w-[1280px] items-center justify-between border-t border-paper/10 px-5 py-4 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-paper/40 transition-colors hover:text-paper sm:px-10"
      >
        <span>Explore architecture &amp; primitives</span>
        <ArrowDown className="size-3.5 text-lime" aria-hidden="true" />
      </a>
    </section>
  );
}
