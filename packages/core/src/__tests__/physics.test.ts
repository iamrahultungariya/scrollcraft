import { describe, it, expect } from 'vitest';
import {
  damp,
  FixedStepSpring,
  PHYSICS_PRESETS,
  resolvePhysicsPreset,
} from '../physics';

describe('v0.4.0 Physics Standardization', () => {
  it('produces identical decay across 60Hz and 120Hz via damp()', () => {
    let val60 = 0;
    for (let i = 0; i < 60; i++) {
      val60 = damp(val60, 100, 8.5, 1 / 60);
    }

    let val120 = 0;
    for (let i = 0; i < 120; i++) {
      val120 = damp(val120, 100, 8.5, 1 / 120);
    }

    expect(Math.abs(val60 - val120)).toBeLessThan(0.01);
  });

  it('bounds substeps on long frames and settles cleanly', () => {
    const spring = new FixedStepSpring(0, PHYSICS_PRESETS.smooth.spring);
    spring.setTarget(100);
    expect(spring.isSettled()).toBe(false);

    // Simulate a huge 5-second tab-resume hitch — must NOT explode or NaN
    const afterHitch = spring.update(5);
    expect(Number.isFinite(afterHitch)).toBe(true);
    expect(afterHitch).toBeGreaterThan(0);
    expect(afterHitch).toBeLessThan(150);

    for (let i = 0; i < 300; i++) {
      spring.update(1 / 60);
      if (spring.isSettled()) break;
    }

    expect(spring.isSettled()).toBe(true);
    expect(spring.getPosition()).toBe(100);
  });

  it('resolves all 6 canonical physics presets', () => {
    const names = ['precise', 'smooth', 'cinematic', 'snappy', 'elastic', 'inertial'] as const;
    for (const name of names) {
      const preset = resolvePhysicsPreset(name);
      expect(preset.name).toBe(name);
      expect(preset.lambda).toBeGreaterThan(0);
      expect(preset.spring.stiffness).toBeGreaterThan(0);
    }
    expect(resolvePhysicsPreset(undefined).name).toBe('smooth');
  });
});
