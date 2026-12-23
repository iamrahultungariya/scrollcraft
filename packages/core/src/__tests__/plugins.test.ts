import { describe, it, expect, vi } from 'vitest';
import { createRuntime, PluginRegistry, type ScrollCraftPlugin } from '../runtime';

describe('PluginRegistry (v0.5.0-beta)', () => {
  it('runs onInit, onPhase, and onDestroy lifecycle hooks and deduplicates by name', () => {
    const runtime = createRuntime({ id: 'plugin-test-1' });
    const registry = new PluginRegistry(runtime);
    const events: string[] = [];

    const p1: ScrollCraftPlugin = {
      name: 'telemetry',
      onInit: () => events.push('p1:init'),
      onPhase: (phase) => events.push(`p1:${phase}`),
      onDestroy: () => events.push('p1:destroy'),
    };

    const p2: ScrollCraftPlugin = {
      name: 'telemetry',
      onInit: () => events.push('p2:init'),
      onPhase: (phase) => events.push(`p2:${phase}`),
      onDestroy: () => events.push('p2:destroy'),
    };

    const unreg1 = registry.register(p1);
    expect(registry.getCount()).toBe(1);
    expect(registry.getNames()).toEqual(['telemetry']);

    registry.notifyPhase('derive', 0.016, 0.016);
    registry.register(p2);
    expect(registry.getCount()).toBe(1);

    // Old unregister should be a no-op since p2 replaced p1
    unreg1();
    expect(registry.has('telemetry')).toBe(true);

    registry.notifyPhase('commit', 0.016, 0.032);
    registry.destroy();
    expect(registry.getCount()).toBe(0);

    expect(events).toEqual([
      'p1:init',
      'p1:derive',
      'p1:destroy',
      'p2:init',
      'p2:commit',
      'p2:destroy',
    ]);
    runtime.destroy();
  });

  it('isolates plugin errors so other plugins keep running', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const runtime = createRuntime({ id: 'plugin-test-2' });
    const registry = new PluginRegistry(runtime);
    const survived = vi.fn();

    registry.register({
      name: 'broken',
      onInit: () => {
        throw new Error('init boom');
      },
      onPhase: () => {
        throw new Error('phase boom');
      },
      onDestroy: () => {
        throw new Error('destroy boom');
      },
    });

    registry.register({
      name: 'healthy',
      onPhase: survived,
    });

    registry.notifyPhase('simulate', 0.016, 0.016);
    expect(survived).toHaveBeenCalledTimes(1);

    registry.destroy();
    runtime.destroy();
    errSpy.mockRestore();
  });
});
