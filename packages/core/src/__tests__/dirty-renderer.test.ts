import { describe, it, expect } from 'vitest';
import { DirtyDomRenderer } from '../renderers/dom';

function createMockElement(initialTransform = '', initialOpacity = '') {
  const writes = { transform: 0, opacity: 0 };
  let _transform = initialTransform;
  let _opacity = initialOpacity;

  const style = {
    get transform() {
      return _transform;
    },
    set transform(val: string) {
      writes.transform++;
      _transform = val;
    },
    get opacity() {
      return _opacity;
    },
    set opacity(val: string) {
      writes.opacity++;
      _opacity = val;
    },
  };

  return {
    element: { style } as unknown as HTMLElement,
    writes,
    getTransform: () => _transform,
    getOpacity: () => _opacity,
  };
}

describe('v0.4.0 Property-Level DirtyDomRenderer', () => {
  it('writes only dirty properties and skips unchanged values', () => {
    const renderer = new DirtyDomRenderer();
    const mock = createMockElement('', '1');

    // Update position only — opacity MUST NOT be written
    renderer.setPosition(mock.element, 0, 120, 0);
    expect(renderer.flush()).toBe(1);
    expect(mock.writes.transform).toBe(1);
    expect(mock.writes.opacity).toBe(0);
    expect(mock.getTransform()).toContain('translate3d(0.00px, 120.00px, 0.00px)');

    // Setting identical position causes 0 writes
    renderer.setPosition(mock.element, 0, 120, 0);
    expect(renderer.getDirtyCount()).toBe(0);
    expect(renderer.flush()).toBe(0);
    expect(mock.writes.transform).toBe(1);

    // Update opacity only — transform MUST NOT be rewritten
    renderer.setOpacity(mock.element, 0.5);
    expect(renderer.flush()).toBe(1);
    expect(mock.writes.transform).toBe(1);
    expect(mock.writes.opacity).toBe(1);
    expect(mock.getOpacity()).toBe('0.5000');
  });

  it('restores initial inline styles on dispose()', () => {
    const renderer = new DirtyDomRenderer();
    const mock = createMockElement('translateX(10px)', '0.8');

    renderer.setPosition(mock.element, 50, 25, 0);
    renderer.setOpacity(mock.element, 0.2);
    renderer.flush();

    expect(mock.getOpacity()).toBe('0.2000');
    renderer.dispose(mock.element);

    expect(mock.getTransform()).toBe('translateX(10px)');
    expect(mock.getOpacity()).toBe('0.8');
  });
});
