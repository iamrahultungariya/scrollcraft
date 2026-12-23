import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { ScrollCraft, ScrollProvider, useScrollCraft, useScrollState } from '../context';

describe('v0.3.0 React Context & ScrollCraft Alias', () => {
  it('exports ScrollCraft as an alias of ScrollProvider', () => {
    expect(ScrollCraft).toBe(ScrollProvider);
  });

  it('renders SSR markup cleanly with ScrollCraft and useScrollState', () => {
    let sawRuntimeField = false;

    function Readout() {
      const ctx = useScrollCraft();
      sawRuntimeField = 'runtime' in ctx;
      const metrics = useScrollState();
      return <span data-scroll={metrics.scroll}>{metrics.progress}</span>;
    }

    const html = renderToStaticMarkup(
      <ScrollCraft smooth={false}>
        <Readout />
      </ScrollCraft>
    );

    expect(html).toContain('data-scroll="0"');
    expect(sawRuntimeField).toBe(true);
  });
});
