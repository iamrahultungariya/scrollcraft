/**
 * Unified Motion Physics Presets for ScrollCraft v0.4.0
 * Provides frame-rate-independent damping lambda and spring configs.
 * Strictly under 650 LOC.
 */

import type { SpringConfig } from '../types';

export type PhysicsPresetName =
  | 'precise'
  | 'smooth'
  | 'cinematic'
  | 'snappy'
  | 'elastic'
  | 'inertial';

export interface PhysicsPresetConfig {
  readonly name: PhysicsPresetName;
  readonly lambda: number;
  readonly spring: SpringConfig;
  readonly description: string;
}

export const PHYSICS_PRESETS: Record<PhysicsPresetName, PhysicsPresetConfig> = {
  precise: {
    name: 'precise',
    lambda: 100,
    spring: { stiffness: 450, damping: 42, mass: 1, precision: 0.001 },
    description: 'Direct scroll tracking with minimal lag',
  },
  smooth: {
    name: 'smooth',
    lambda: 8.5,
    spring: { stiffness: 120, damping: 20, mass: 1, precision: 0.001 },
    description: 'Balanced damping across 60/90/120/144 Hz',
  },
  cinematic: {
    name: 'cinematic',
    lambda: 4.5,
    spring: { stiffness: 70, damping: 18, mass: 1.2, precision: 0.001 },
    description: 'Slow, controlled editorial motion',
  },
  snappy: {
    name: 'snappy',
    lambda: 18,
    spring: { stiffness: 260, damping: 26, mass: 1, precision: 0.001 },
    description: 'Fast settling with tight response',
  },
  elastic: {
    name: 'elastic',
    lambda: 12,
    spring: { stiffness: 180, damping: 12, mass: 1, precision: 0.001 },
    description: 'Spring overshoot with harmonic settle',
  },
  inertial: {
    name: 'inertial',
    lambda: 6.2,
    spring: { stiffness: 90, damping: 14, mass: 1.1, precision: 0.001 },
    description: 'Velocity-based momentum continuation',
  },
};

export function resolvePhysicsPreset(preset?: PhysicsPresetName): PhysicsPresetConfig {
  return PHYSICS_PRESETS[preset ?? 'smooth'] ?? PHYSICS_PRESETS.smooth;
}
