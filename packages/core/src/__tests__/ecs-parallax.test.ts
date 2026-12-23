import { describe, it, expect } from 'vitest';
import { ECSWorld, EntityPool } from '../ecs';

function createStubElement() {
  const style = { transform: '', opacity: '' };
  return { style } as unknown as HTMLElement;
}

describe('v0.4.0 Selective Data-Oriented ECS for Parallax', () => {
  it('recycles entity IDs via free-list and auto-grows buffers beyond initial capacity', () => {
    const pool = new EntityPool(16);
    const id0 = pool.alloc();
    const id1 = pool.alloc();
    expect(id0).toBe(0);
    expect(id1).toBe(1);
    expect(pool.getActiveCount()).toBe(2);

    pool.free(id0);
    expect(pool.getActiveCount()).toBe(1);
    const recycled = pool.alloc();
    expect(recycled).toBe(id0);

    // Exceed capacity to trigger growTransformBuffers
    for (let i = 0; i < 30; i++) {
      pool.alloc();
    }
    expect(pool.getCapacity()).toBeGreaterThanOrEqual(32);
    expect(pool.getActiveCount()).toBe(32);
  });

  it('computes parallax offsets, skips unchanged frames, and cleans up on destroy()', () => {
    const world = new ECSWorld(16);
    const el1 = createStubElement();
    const el2 = createStubElement();

    const e1 = world.addParallax(el1, { speed: 0.4, origin: 'top', elementStart: 0 });
    const e2 = world.addParallax(el2, { speed: -0.2, origin: 'top', elementStart: 100 });

    // Scroll to 500
    expect(world.updateParallax(500)).toBe(2);
    expect(world.commit()).toBe(2);
    expect(el1.style.transform).toContain('translate3d(0.00px, 200.00px, 0.00px)');
    expect(el2.style.transform).toContain('translate3d(0.00px, -80.00px, 0.00px)');

    // Same scroll offset -> 0 dirty entities, 0 commits
    expect(world.updateParallax(500)).toBe(0);
    expect(world.commit()).toBe(0);

    // Pause e2 -> only e1 updates
    world.setEntityActive(e2, false);
    expect(world.updateParallax(600)).toBe(1);
    expect(world.commit()).toBe(1);
    expect(el1.style.transform).toContain('translate3d(0.00px, 240.00px, 0.00px)');
    expect(el2.style.transform).toContain('translate3d(0.00px, -80.00px, 0.00px)');

    // Remove & destroy restores inline styles and empties active set
    world.removeEntity(e1);
    expect(el1.style.transform).toBe('');
    world.destroy();
    expect(world.getEntityCount()).toBe(0);
    expect(world.pool.getActiveCount()).toBe(0);
  });
});
