/**
 * Contiguous Struct-of-Arrays (SoA) Typed Buffers for Selective ECS
 * Minimizes GC pressure and improves cache locality for large Parallax scenes.
 * Strictly under 650 LOC.
 */

export const DEFAULT_ECS_CAPACITY = 256;

export interface TransformSoABuffers {
  capacity: number;
  // Transform outputs
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  scaleX: Float32Array;
  scaleY: Float32Array;
  rotation: Float32Array;
  opacity: Float32Array;
  // Parallax inputs
  speed: Float32Array;
  minOffset: Float32Array;
  maxOffset: Float32Array;
  elementStart: Float32Array;
  elementSize: Float32Array;
  viewportSize: Float32Array;
  initialOffset: Float32Array;
  // Flags & metadata
  axis: Uint8Array;       // 0 = vertical, 1 = horizontal
  originMode: Uint8Array; // 0 = center, 1 = auto, 2 = top
  active: Uint8Array;     // 0 = inactive, 1 = active
  dirtyFlags: Uint8Array; // DIRTY_* bitmask
  // Dense active-set list for O(activeCount) hot-loop iteration
  activeIds: Uint32Array;
  activeIndex: Int32Array; // entityId -> index in activeIds (-1 if not active)
  activeCount: number;
}

export function createTransformBuffers(capacity: number = DEFAULT_ECS_CAPACITY): TransformSoABuffers {
  const cap = Math.max(16, Math.floor(capacity));
  const scaleX = new Float32Array(cap);
  const scaleY = new Float32Array(cap);
  const opacity = new Float32Array(cap);
  const minOffset = new Float32Array(cap);
  const maxOffset = new Float32Array(cap);
  const activeIndex = new Int32Array(cap);

  scaleX.fill(1);
  scaleY.fill(1);
  opacity.fill(1);
  minOffset.fill(-Infinity);
  maxOffset.fill(Infinity);
  activeIndex.fill(-1);

  return {
    capacity: cap,
    x: new Float32Array(cap),
    y: new Float32Array(cap),
    z: new Float32Array(cap),
    scaleX,
    scaleY,
    rotation: new Float32Array(cap),
    opacity,
    speed: new Float32Array(cap),
    minOffset,
    maxOffset,
    elementStart: new Float32Array(cap),
    elementSize: new Float32Array(cap),
    viewportSize: new Float32Array(cap),
    initialOffset: new Float32Array(cap),
    axis: new Uint8Array(cap),
    originMode: new Uint8Array(cap),
    active: new Uint8Array(cap),
    dirtyFlags: new Uint8Array(cap),
    activeIds: new Uint32Array(cap),
    activeIndex,
    activeCount: 0,
  };
}

function growFloat32(src: Float32Array, newCap: number, fillValue?: number): Float32Array {
  const next = new Float32Array(newCap);
  if (fillValue !== undefined) next.fill(fillValue);
  next.set(src);
  return next;
}

function growUint8(src: Uint8Array, newCap: number): Uint8Array {
  const next = new Uint8Array(newCap);
  next.set(src);
  return next;
}

export function growTransformBuffers(
  buffers: TransformSoABuffers,
  newCapacity: number
): TransformSoABuffers {
  const nextCap = Math.max(buffers.capacity * 2, Math.floor(newCapacity));
  if (nextCap <= buffers.capacity) return buffers;

  const nextActiveIds = new Uint32Array(nextCap);
  nextActiveIds.set(buffers.activeIds);

  const nextActiveIndex = new Int32Array(nextCap);
  nextActiveIndex.fill(-1);
  nextActiveIndex.set(buffers.activeIndex);

  return {
    capacity: nextCap,
    x: growFloat32(buffers.x, nextCap),
    y: growFloat32(buffers.y, nextCap),
    z: growFloat32(buffers.z, nextCap),
    scaleX: growFloat32(buffers.scaleX, nextCap, 1),
    scaleY: growFloat32(buffers.scaleY, nextCap, 1),
    rotation: growFloat32(buffers.rotation, nextCap),
    opacity: growFloat32(buffers.opacity, nextCap, 1),
    speed: growFloat32(buffers.speed, nextCap),
    minOffset: growFloat32(buffers.minOffset, nextCap, -Infinity),
    maxOffset: growFloat32(buffers.maxOffset, nextCap, Infinity),
    elementStart: growFloat32(buffers.elementStart, nextCap),
    elementSize: growFloat32(buffers.elementSize, nextCap),
    viewportSize: growFloat32(buffers.viewportSize, nextCap),
    initialOffset: growFloat32(buffers.initialOffset, nextCap),
    axis: growUint8(buffers.axis, nextCap),
    originMode: growUint8(buffers.originMode, nextCap),
    active: growUint8(buffers.active, nextCap),
    dirtyFlags: growUint8(buffers.dirtyFlags, nextCap),
    activeIds: nextActiveIds,
    activeIndex: nextActiveIndex,
    activeCount: buffers.activeCount,
  };
}
