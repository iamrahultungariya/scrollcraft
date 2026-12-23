/**
 * Property-Level Dirty DOM Renderer for ScrollCraft v0.4.0
 *
 * Uses bitmask flags so unchanged properties NEVER incur style writes:
 *   DIRTY_POSITION (1) — x, y, z
 *   DIRTY_SCALE    (2) — scaleX, scaleY
 *   DIRTY_ROTATION (4) — rotateZ (deg)
 *   DIRTY_OPACITY  (8) — opacity
 *
 * Strictly under 650 LOC.
 */

export const DIRTY_NONE = 0;
export const DIRTY_POSITION = 1;
export const DIRTY_SCALE = 2;
export const DIRTY_ROTATION = 4;
export const DIRTY_OPACITY = 8;
export const DIRTY_TRANSFORM = DIRTY_POSITION | DIRTY_SCALE | DIRTY_ROTATION;

export interface DirtyTransformState {
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  rotateZ: number;
  opacity: number;
  dirtyMask: number;
  initialTransform: string;
  initialOpacity: string;
  lastTransform: string;
  lastOpacity: string;
}

export class DirtyDomRenderer {
  private readonly states: Map<HTMLElement, DirtyTransformState> = new Map();
  private readonly dirtySet: Set<HTMLElement> = new Set();

  private getOrCreate(element: HTMLElement): DirtyTransformState {
    let state = this.states.get(element);
    if (!state) {
      const initialTransform = element.style?.transform ?? '';
      const initialOpacity = element.style?.opacity ?? '';
      state = {
        x: 0,
        y: 0,
        z: 0,
        scaleX: 1,
        scaleY: 1,
        rotateZ: 0,
        opacity: 1,
        dirtyMask: DIRTY_NONE,
        initialTransform,
        initialOpacity,
        lastTransform: initialTransform,
        lastOpacity: initialOpacity,
      };
      this.states.set(element, state);
    }
    return state;
  }

  public setPosition(element: HTMLElement, x: number, y: number, z: number = 0): void {
    const s = this.getOrCreate(element);
    if (s.x === x && s.y === y && s.z === z) return;
    s.x = x;
    s.y = y;
    s.z = z;
    s.dirtyMask |= DIRTY_POSITION;
    this.dirtySet.add(element);
  }

  public setScale(element: HTMLElement, scaleX: number, scaleY: number = scaleX): void {
    const s = this.getOrCreate(element);
    if (s.scaleX === scaleX && s.scaleY === scaleY) return;
    s.scaleX = scaleX;
    s.scaleY = scaleY;
    s.dirtyMask |= DIRTY_SCALE;
    this.dirtySet.add(element);
  }

  public setRotation(element: HTMLElement, rotateZ: number): void {
    const s = this.getOrCreate(element);
    if (s.rotateZ === rotateZ) return;
    s.rotateZ = rotateZ;
    s.dirtyMask |= DIRTY_ROTATION;
    this.dirtySet.add(element);
  }

  public setOpacity(element: HTMLElement, opacity: number): void {
    const s = this.getOrCreate(element);
    if (s.opacity === opacity) return;
    s.opacity = opacity;
    s.dirtyMask |= DIRTY_OPACITY;
    this.dirtySet.add(element);
  }

  /**
   * Commits only dirty properties for every queued element and clears bitmasks.
   * Returns total DOM property writes executed.
   */
  public flush(): number {
    if (this.dirtySet.size === 0) return 0;

    let writes = 0;
    for (const element of this.dirtySet) {
      const s = this.states.get(element);
      if (!s || s.dirtyMask === DIRTY_NONE || !element.style) continue;

      const mask = s.dirtyMask;
      s.dirtyMask = DIRTY_NONE;

      if (mask & DIRTY_OPACITY) {
        const opStr = s.opacity === 1 ? '1' : s.opacity === 0 ? '0' : s.opacity.toFixed(4);
        if (opStr !== s.lastOpacity) {
          element.style.opacity = opStr;
          s.lastOpacity = opStr;
          writes++;
        }
      }

      if (mask & DIRTY_TRANSFORM) {
        const hasScale = s.scaleX !== 1 || s.scaleY !== 1;
        const hasRot = s.rotateZ !== 0;

        let transformStr = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, ${s.z.toFixed(2)}px)`;
        if (hasRot) {
          transformStr += ` rotateZ(${s.rotateZ.toFixed(2)}deg)`;
        }
        if (hasScale) {
          transformStr +=
            s.scaleX === s.scaleY
              ? ` scale(${s.scaleX.toFixed(4)})`
              : ` scale(${s.scaleX.toFixed(4)}, ${s.scaleY.toFixed(4)})`;
        }

        if (transformStr !== s.lastTransform) {
          element.style.transform = transformStr;
          s.lastTransform = transformStr;
          writes++;
        }
      }
    }

    this.dirtySet.clear();
    return writes;
  }

  public getDirtyCount(): number {
    return this.dirtySet.size;
  }

  public dispose(element: HTMLElement): void {
    const s = this.states.get(element);
    if (!s) return;
    if (element.style) {
      if (element.style.transform !== s.initialTransform) {
        element.style.transform = s.initialTransform;
      }
      if (element.style.opacity !== s.initialOpacity) {
        element.style.opacity = s.initialOpacity;
      }
    }
    this.dirtySet.delete(element);
    this.states.delete(element);
  }

  public clear(): void {
    this.dirtySet.clear();
    this.states.clear();
  }
}

export const dirtyDomRenderer = /* @__PURE__ */ new DirtyDomRenderer();
