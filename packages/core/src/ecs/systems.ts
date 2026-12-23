/**
 * Selective Data-Oriented ECS Systems for Parallax Batch Processing
 * Operates strictly over contiguous TypedArrays with zero per-frame allocations.
 * Strictly under 650 LOC.
 */

import { clamp } from '../math';
import {
  DIRTY_NONE,
  DIRTY_OPACITY,
  DIRTY_POSITION,
  DIRTY_ROTATION,
  DIRTY_SCALE,
  DirtyDomRenderer,
} from '../renderers/dom';
import { DEFAULT_ECS_CAPACITY } from './buffers';
import { EntityPool, type EntityId } from './entities';

export interface ECSParallaxConfig {
  speed: number;
  direction?: 'vertical' | 'horizontal';
  origin?: 'center' | 'auto' | 'top';
  min?: number;
  max?: number;
  elementStart?: number;
  elementSize?: number;
  viewportSize?: number;
  scale?: number;
  rotate?: number;
}

/**
 * Computes parallax offsets for all active entities in contiguous memory.
 * Only sets DIRTY_POSITION when numeric output actually changes.
 */
export function updateParallaxSystem(pool: EntityPool, scrollOffset: number): number {
  const b = pool.buffers;
  const count = b.activeCount;
  const activeIds = b.activeIds;
  let dirtyCount = 0;

  for (let i = 0; i < count; i++) {
    const id = activeIds[i];
    const vpSize = b.viewportSize[id];
    const elStart = b.elementStart[id];
    const elSize = b.elementSize[id];
    const speed = b.speed[id];
    const originMode = b.originMode[id];

    let offset = 0;
    if (originMode === 2) {
      // 'top'
      offset = (scrollOffset - elStart) * speed;
    } else if (vpSize > 0) {
      const vpCenter = scrollOffset + vpSize * 0.5;
      const elCenter = elStart + elSize * 0.5;
      const raw = (vpCenter - elCenter) * speed;
      offset = originMode === 1 && elStart < vpSize ? raw - b.initialOffset[id] : raw;
    } else {
      offset = scrollOffset * speed;
    }

    const nextOffset = Math.fround(clamp(offset, b.minOffset[id], b.maxOffset[id]));

    if (b.axis[id] === 1) {
      if (b.x[id] === nextOffset) continue;
      b.x[id] = nextOffset;
    } else {
      if (b.y[id] === nextOffset) continue;
      b.y[id] = nextOffset;
    }

    b.dirtyFlags[id] |= DIRTY_POSITION;
    dirtyCount++;
  }

  return dirtyCount;
}

/**
 * Commits only dirty entities into the DirtyDomRenderer and clears dirtyFlags.
 * Returns the number of entities committed.
 */
export function commitDirtyParallaxSystem(
  pool: EntityPool,
  elements: Map<EntityId, HTMLElement>,
  renderer: DirtyDomRenderer
): number {
  const b = pool.buffers;
  const count = b.activeCount;
  const activeIds = b.activeIds;
  let committed = 0;

  for (let i = 0; i < count; i++) {
    const id = activeIds[i];
    const mask = b.dirtyFlags[id];
    if (mask === DIRTY_NONE) continue;

    const el = elements.get(id);
    if (!el) {
      b.dirtyFlags[id] = DIRTY_NONE;
      continue;
    }

    if (mask & DIRTY_POSITION) {
      renderer.setPosition(el, b.x[id], b.y[id], b.z[id]);
    }
    if (mask & DIRTY_SCALE) {
      renderer.setScale(el, b.scaleX[id], b.scaleY[id]);
    }
    if (mask & DIRTY_ROTATION) {
      renderer.setRotation(el, b.rotation[id]);
    }
    if (mask & DIRTY_OPACITY) {
      renderer.setOpacity(el, b.opacity[id]);
    }

    b.dirtyFlags[id] = DIRTY_NONE;
    committed++;
  }

  return committed;
}

export class ECSWorld {
  public readonly pool: EntityPool;
  public readonly renderer: DirtyDomRenderer;
  private readonly elements: Map<EntityId, HTMLElement> = new Map();

  constructor(initialCapacity: number = DEFAULT_ECS_CAPACITY, renderer?: DirtyDomRenderer) {
    this.pool = new EntityPool(initialCapacity);
    this.renderer = renderer ?? new DirtyDomRenderer();
  }

  public addParallax(element: HTMLElement, config: ECSParallaxConfig): EntityId {
    const id = this.pool.alloc();
    const b = this.pool.buffers;

    const elStart = config.elementStart ?? 0;
    const elSize = config.elementSize ?? 0;
    const vpSize = config.viewportSize ?? 0;
    const speed = config.speed;
    const originMode = config.origin === 'top' ? 2 : config.origin === 'auto' ? 1 : 0;

    b.speed[id] = speed;
    b.minOffset[id] = config.min ?? -Infinity;
    b.maxOffset[id] = config.max ?? Infinity;
    b.elementStart[id] = elStart;
    b.elementSize[id] = elSize;
    b.viewportSize[id] = vpSize;
    b.axis[id] = config.direction === 'horizontal' ? 1 : 0;
    b.originMode[id] = originMode;

    if (originMode === 1 && vpSize > 0 && elStart < vpSize) {
      const initialDist = vpSize * 0.5 - (elStart + elSize * 0.5);
      b.initialOffset[id] = initialDist * speed;
    } else {
      b.initialOffset[id] = 0;
    }

    if (config.scale !== undefined && config.scale !== 1) {
      b.scaleX[id] = config.scale;
      b.scaleY[id] = config.scale;
      b.dirtyFlags[id] |= DIRTY_SCALE;
    }
    if (config.rotate !== undefined && config.rotate !== 0) {
      b.rotation[id] = config.rotate;
      b.dirtyFlags[id] |= DIRTY_ROTATION;
    }

    this.elements.set(id, element);
    return id;
  }

  public setEntityActive(id: EntityId, active: boolean): void {
    this.pool.setActive(id, active);
  }

  public removeEntity(id: EntityId): void {
    const el = this.elements.get(id);
    if (el) {
      this.renderer.dispose(el);
      this.elements.delete(id);
    }
    this.pool.free(id);
  }

  public updateParallax(scrollOffset: number): number {
    return updateParallaxSystem(this.pool, scrollOffset);
  }

  public commit(): number {
    const committed = commitDirtyParallaxSystem(this.pool, this.elements, this.renderer);
    this.renderer.flush();
    return committed;
  }

  public getEntityCount(): number {
    return this.elements.size;
  }

  public destroy(): void {
    for (const el of this.elements.values()) {
      this.renderer.dispose(el);
    }
    this.elements.clear();
    this.pool.clear();
    this.renderer.clear();
  }
}
