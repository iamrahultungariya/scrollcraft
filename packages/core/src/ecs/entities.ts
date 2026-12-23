/**
 * Entity ID Pool with Free-List Recycling & O(1) Swap-Remove Active Set
 * Strictly under 650 LOC.
 */

import {
  DEFAULT_ECS_CAPACITY,
  createTransformBuffers,
  growTransformBuffers,
  type TransformSoABuffers,
} from './buffers';

export type EntityId = number;

export class EntityPool {
  public buffers: TransformSoABuffers;
  private nextId: number = 0;
  private readonly freeList: number[] = [];

  constructor(initialCapacity: number = DEFAULT_ECS_CAPACITY) {
    this.buffers = createTransformBuffers(initialCapacity);
  }

  public alloc(): EntityId {
    let id: number;
    if (this.freeList.length > 0) {
      id = this.freeList.pop()!;
    } else {
      id = this.nextId++;
      if (id >= this.buffers.capacity) {
        this.buffers = growTransformBuffers(this.buffers, this.buffers.capacity * 2);
      }
    }

    this.buffers.x[id] = 0;
    this.buffers.y[id] = 0;
    this.buffers.z[id] = 0;
    this.buffers.scaleX[id] = 1;
    this.buffers.scaleY[id] = 1;
    this.buffers.rotation[id] = 0;
    this.buffers.opacity[id] = 1;
    this.buffers.speed[id] = 0;
    this.buffers.minOffset[id] = -Infinity;
    this.buffers.maxOffset[id] = Infinity;
    this.buffers.elementStart[id] = 0;
    this.buffers.elementSize[id] = 0;
    this.buffers.viewportSize[id] = 0;
    this.buffers.initialOffset[id] = 0;
    this.buffers.axis[id] = 0;
    this.buffers.originMode[id] = 0;
    this.buffers.dirtyFlags[id] = 0;

    this.setActive(id, true);
    return id;
  }

  public setActive(id: EntityId, isActive: boolean): void {
    const b = this.buffers;
    if (id < 0 || id >= b.capacity) return;

    if (isActive) {
      if (b.active[id] === 1) return;
      b.active[id] = 1;
      const idx = b.activeCount++;
      b.activeIds[idx] = id;
      b.activeIndex[id] = idx;
    } else {
      if (b.active[id] === 0) return;
      b.active[id] = 0;
      const idx = b.activeIndex[id];
      const lastIdx = --b.activeCount;
      if (idx !== lastIdx) {
        const movedId = b.activeIds[lastIdx];
        b.activeIds[idx] = movedId;
        b.activeIndex[movedId] = idx;
      }
      b.activeIndex[id] = -1;
    }
  }

  public free(id: EntityId): void {
    const b = this.buffers;
    if (id < 0 || id >= b.capacity) return;
    this.setActive(id, false);
    b.dirtyFlags[id] = 0;
    this.freeList.push(id);
  }

  public getActiveCount(): number {
    return this.buffers.activeCount;
  }

  public getCapacity(): number {
    return this.buffers.capacity;
  }

  public clear(): void {
    this.buffers.active.fill(0);
    this.buffers.dirtyFlags.fill(0);
    this.buffers.activeIndex.fill(-1);
    this.buffers.activeCount = 0;
    this.freeList.length = 0;
    this.nextId = 0;
  }
}
