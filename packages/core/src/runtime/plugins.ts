/**
 * Incremental Runtime Plugin Interface for ScrollCraft v0.5.0-beta
 *
 * Allows plugins to hook into runtime lifecycle and scheduler phases
 * without modifying core internals. Errors inside plugin hooks are isolated.
 * Strictly under 650 LOC.
 */

import type { ScrollCraftRuntime } from './runtime';
import type { SchedulerPhase } from './scheduler';

export interface ScrollCraftPlugin {
  readonly name: string;
  onInit?(runtime: ScrollCraftRuntime): void;
  onPhase?(phase: SchedulerPhase, dt: number, elapsed: number, runtime: ScrollCraftRuntime): void;
  onDestroy?(runtime: ScrollCraftRuntime): void;
}

export class PluginRegistry {
  private readonly plugins: Map<string, ScrollCraftPlugin> = new Map();
  private readonly runtime: ScrollCraftRuntime;

  constructor(runtime: ScrollCraftRuntime) {
    this.runtime = runtime;
  }

  public register(plugin: ScrollCraftPlugin): () => void {
    const existing = this.plugins.get(plugin.name);
    if (existing) {
      this.destroyPlugin(existing);
    }

    this.plugins.set(plugin.name, plugin);

    if (plugin.onInit) {
      try {
        plugin.onInit(this.runtime);
      } catch (error) {
        if (typeof console !== 'undefined') {
          console.error(`[ScrollCraft] plugin "${plugin.name}" failed during onInit.`, error);
        }
      }
    }

    return () => {
      if (this.plugins.get(plugin.name) === plugin) {
        this.unregister(plugin.name);
      }
    };
  }

  public unregister(name: string): boolean {
    const plugin = this.plugins.get(name);
    if (!plugin) return false;
    this.plugins.delete(name);
    this.destroyPlugin(plugin);
    return true;
  }

  public notifyPhase(phase: SchedulerPhase, dt: number, elapsed: number): void {
    if (this.plugins.size === 0) return;

    const entries = Array.from(this.plugins.values());
    for (let i = 0; i < entries.length; i++) {
      const plugin = entries[i];
      if (!this.plugins.has(plugin.name) || !plugin.onPhase) continue;
      try {
        plugin.onPhase(phase, dt, elapsed, this.runtime);
      } catch (error) {
        if (typeof console !== 'undefined') {
          console.error(
            `[ScrollCraft] plugin "${plugin.name}" failed during ${phase} phase.`,
            error
          );
        }
      }
    }
  }

  public has(name: string): boolean {
    return this.plugins.has(name);
  }

  public getNames(): string[] {
    return Array.from(this.plugins.keys());
  }

  public getCount(): number {
    return this.plugins.size;
  }

  private destroyPlugin(plugin: ScrollCraftPlugin): void {
    if (!plugin.onDestroy) return;
    try {
      plugin.onDestroy(this.runtime);
    } catch (error) {
      if (typeof console !== 'undefined') {
        console.error(`[ScrollCraft] plugin "${plugin.name}" failed during onDestroy.`, error);
      }
    }
  }

  public destroy(): void {
    const entries = Array.from(this.plugins.values());
    this.plugins.clear();
    for (let i = entries.length - 1; i >= 0; i--) {
      this.destroyPlugin(entries[i]);
    }
  }
}
