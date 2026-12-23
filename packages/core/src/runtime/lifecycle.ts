/**
 * Deterministic LIFO Lifecycle Disposal Scope
 * Guarantees error-isolated, idempotent cleanup with zero retained registrations.
 * Strictly under 650 LOC.
 */

export type Disposable = () => void;

export class LifecycleScope {
  private readonly cleanups: Set<Disposable> = new Set();
  private disposed: boolean = false;

  public register(cleanup: Disposable): Disposable {
    if (this.disposed) {
      try {
        cleanup();
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.error('[ScrollCraft] Error executing cleanup on disposed LifecycleScope:', err);
        }
      }
      return () => {};
    }

    this.cleanups.add(cleanup);

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      this.cleanups.delete(cleanup);
    };
  }

  public getCount(): number {
    return this.cleanups.size;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const list = Array.from(this.cleanups);
    this.cleanups.clear();

    // Teardown in LIFO order (last registered disposes first)
    for (let i = list.length - 1; i >= 0; i--) {
      try {
        list[i]();
      } catch (err) {
        if (typeof console !== 'undefined') {
          console.error('[ScrollCraft] Error during LifecycleScope dispose:', err);
        }
      }
    }
  }
}
