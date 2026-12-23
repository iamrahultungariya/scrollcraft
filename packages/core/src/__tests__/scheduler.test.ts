import { describe, it, expect, vi, afterEach } from 'vitest';
import { createScheduler, mapLegacyTickerPhase } from '../runtime/scheduler';

describe('v0.4.0 6-Phase Demand-Driven FrameScheduler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('executes phases in strict order: input -> measure -> simulate -> derive -> commit', () => {
    const scheduler = createScheduler();
    const order: string[] = [];

    scheduler.add('t-commit', 'commit', () => order.push('commit'));
    scheduler.add('t-derive', 'derive', () => order.push('derive'));
    scheduler.add('t-sim', 'simulate', () => order.push('simulate'));
    scheduler.add('t-measure', 'measure', () => order.push('measure'));
    scheduler.add('t-input', 'input', () => order.push('input'));

    scheduler.scheduleMeasure(() => order.push('measure-oneshot'));
    scheduler.scheduleCommit(() => order.push('commit-oneshot'));

    scheduler.flushFrame(16.67);

    expect(order).toEqual([
      'input',
      'measure',
      'measure-oneshot',
      'simulate',
      'derive',
      'commit',
      'commit-oneshot',
    ]);

    scheduler.destroy();
  });

  it('sleeps when no active tasks exist and maps legacy Ticker phases', () => {
    const scheduler = createScheduler();
    expect(scheduler.hasActiveWork()).toBe(false);
    expect(scheduler.isRunning()).toBe(false);

    const remove = scheduler.add('a', 'derive', () => {});
    expect(scheduler.hasActiveWork()).toBe(true);

    scheduler.pause('a');
    expect(scheduler.hasActiveWork()).toBe(false);
    expect(scheduler.isRunning()).toBe(false);

    scheduler.resume('a');
    expect(scheduler.hasActiveWork()).toBe(true);

    remove();
    expect(scheduler.getTaskCount()).toBe(0);
    expect(scheduler.isRunning()).toBe(false);

    expect(mapLegacyTickerPhase('measure')).toBe('measure');
    expect(mapLegacyTickerPhase('driver')).toBe('input');
    expect(mapLegacyTickerPhase('update')).toBe('derive');
    expect(mapLegacyTickerPhase('render')).toBe('commit');
  });

  it('isolates task errors without stopping remaining phases', () => {
    const scheduler = createScheduler();
    const onError = vi.fn();
    let commitRan = false;

    scheduler.setErrorHandler(onError);
    scheduler.add('bad', 'input', () => {
      throw new Error('boom');
    });
    scheduler.add('good', 'commit', () => {
      commitRan = true;
    });

    scheduler.flushFrame(16.67);

    expect(onError).toHaveBeenCalledTimes(1);
    expect(commitRan).toBe(true);
    scheduler.destroy();
  });
});
