/**
 * 120 FPS High-Performance Stacked Cards Solver for ScrollCraft
 *
 * Architectural Driver Classification:
 * STRICTLY JS/TICKER-DRIVEN SOLVER.
 * Dynamic sibling z-index depth scaling, variable individual card offsetHeight
 * measurements, and dynamic runtime pointer-events gating cannot be expressed in
 * static CSS scroll-driven keyframes (animation-timeline).
 *
 * Strictly under 650 LOC.
 */

import { clamp } from './math';
import { TransformComposer, smartCompositor } from './dom';

export interface StackedCardsOptions {
  /** Cascade top spacing between stacked cards in pixels. Default: 40 */
  offset?: number;
  /** Sticky top pin anchor position in pixels from viewport top. Default: 100 */
  top?: number;
  /** Scale reduction step per buried card (e.g. 0.05). Default: 0.05 */
  scaleStep?: number;
  /** Minimum scale bound for the deepest buried card. Default: 0.8 */
  minScale?: number;
  /** Travel scroll distance per card in pixels. Default: 400 */
  cardDistance?: number;
  /** Extra runway distance in pixels after final card stacks before container exits. Default: 120 */
  exitRunway?: number;
  /** Opacity falloff per buried card depth to prevent shadow / transparency clutter. Default: 0.15 */
  opacityStep?: number;
  /** Minimum opacity bound for deeply buried cards. Default: 0.2 */
  minOpacity?: number;
}

interface CardRuntimeState {
  element: HTMLElement;
  initialPointerEvents: string;
  initialOpacity: string;
  measuredHeight: number;
  pinStartY: number;
  pinEndY: number;
  currentY: number;
  currentScale: number;
  currentOpacity: number;
  isBuried: boolean;
  isSticky: boolean;
}

export class StackedCardsSolver {
  private container: HTMLElement;
  private cards: CardRuntimeState[] = [];
  private options: Required<StackedCardsOptions>;
  private containerTop: number = 0;
  private containerHeight: number = 0;
  private isVisible: boolean = true;

  constructor(
    container: HTMLElement,
    cardElements: HTMLElement[],
    options: StackedCardsOptions = {}
  ) {
    this.container = container;
    this.options = {
      offset: options.offset ?? 40,
      top: options.top ?? 100,
      scaleStep: options.scaleStep ?? 0.05,
      minScale: options.minScale ?? 0.8,
      cardDistance: options.cardDistance ?? 400,
      exitRunway: options.exitRunway ?? 120,
      opacityStep: options.opacityStep ?? 0.15,
      minOpacity: options.minOpacity ?? 0.2,
    };

    this.cards = cardElements.map((el, index) => {
      el.style.zIndex = String(index + 1);
      return {
        element: el,
        initialPointerEvents: el.style.pointerEvents || '',
        initialOpacity: el.style.opacity || '',
        measuredHeight: 0,
        pinStartY: 0,
        pinEndY: 0,
        currentY: 0,
        currentScale: 1,
        currentOpacity: 1,
        isBuried: false,
        isSticky: false,
      };
    });

    this.measure();
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
  }

  /**
   * Phase 1: Measure
   * Measures container geometry and individual card heights.
   * Handles variable-height cards without layout distortion.
   */
  public measure(): void {
    if (typeof window === 'undefined' || !this.container) return;

    const scrollTop = window.scrollY || window.pageYOffset;
    const containerRect = this.container.getBoundingClientRect();
    this.containerTop = containerRect.top + scrollTop;
    this.containerHeight = this.container.offsetHeight || containerRect.height || 2000;

    let accumulatedDistance = 0;
    const totalCards = this.cards.length;
    const hasRealLayout =
      totalCards > 1
        ? (this.cards[1].element?.offsetTop ?? 0) > 0
        : (this.cards[0]?.element?.offsetTop ?? 0) > 0;

    for (let i = 0; i < totalCards; i++) {
      const card = this.cards[i];
      const cardRect = card.element.getBoundingClientRect();
      card.measuredHeight = card.element.offsetHeight || cardRect.height || 300;

      // Cache sticky state during measure phase to eliminate window.getComputedStyle from render loop
      card.isSticky =
        card.element &&
        (card.element.style?.position === 'sticky' ||
          (typeof window !== 'undefined' &&
            typeof window.getComputedStyle === 'function' &&
            window.getComputedStyle(card.element)?.position === 'sticky'));

      const targetStickyTop = this.options.top + i * this.options.offset;

      if (hasRealLayout) {
        const offsetTop = card.element?.offsetTop ?? 0;
        card.pinStartY = this.containerTop + offsetTop - targetStickyTop;
      } else {
        card.pinStartY = this.containerTop + accumulatedDistance;
      }

      // Unique card travel duration accounts for its individual height
      const individualDistance = Math.max(card.measuredHeight * 0.5, this.options.cardDistance);
      card.pinEndY = card.pinStartY + individualDistance;

      accumulatedDistance += individualDistance;
    }
  }

  /**
   * Phase 2: Update
   * Pure mathematical calculations in typed state with zero DOM reads/writes.
   */
  public update(scrollY: number): void {
    if (!this.isVisible || this.cards.length === 0) return;

    const totalCards = this.cards.length;
    // Boundary unpinning: When scroll exceeds container runway, cards stop following scroll
    // and naturally scroll away with the container so they never block subsequent sections!
    const lastCard = this.cards[totalCards - 1];
    const lastCardHeight = lastCard?.measuredHeight || 300;
    const maxStackHeight =
      lastCardHeight + this.options.top + (totalCards - 1) * this.options.offset;
    const maxPinY = lastCard && lastCard.pinStartY > 0
      ? lastCard.pinStartY + this.options.exitRunway
      : this.containerTop + Math.max(0, this.containerHeight - maxStackHeight);
    const effectiveScroll = Math.min(scrollY, maxPinY);

    // Pre-calculate the pinning and approach state across cards in O(n)
    let fullPinnedCount = 0;
    while (fullPinnedCount < totalCards && scrollY >= this.cards[fullPinnedCount].pinStartY) {
      fullPinnedCount++;
    }

    let approachFraction = 0;
    if (fullPinnedCount < totalCards) {
      const approachingCard = this.cards[fullPinnedCount];
      const approachDist = Math.max(100, this.options.cardDistance);
      if (scrollY > approachingCard.pinStartY - approachDist) {
        approachFraction = clamp(
          (scrollY - (approachingCard.pinStartY - approachDist)) / approachDist,
          0,
          1
        );
      }
    }

    for (let i = 0; i < totalCards; i++) {
      const card = this.cards[i];

      if (card.isSticky) {
        // CSS position: sticky naturally anchors cards inside the container and releases
        // them cleanly when the container exits the viewport. Applying an extra negative
        // translateY on top of sticky release causes cards to double-scroll offscreen and
        // leaves a blank gap. Keep currentY at 0 for sticky cards.
        card.currentY = 0;
        card.currentScale = 1;
        card.currentOpacity = 1;
        card.isBuried = false;

        if (scrollY >= card.pinStartY) {
          const buriedDepth = Math.max(0, fullPinnedCount - 1 - i) + approachFraction;
          card.isBuried = buriedDepth >= 1;
          card.currentScale = clamp(
            1 - (buriedDepth * this.options.scaleStep),
            this.options.minScale,
            1
          );
          card.currentOpacity = card.isBuried
            ? clamp(
                1 - (buriedDepth * this.options.opacityStep),
                this.options.minOpacity,
                1
              )
            : 1;
        }
      } else {
        // Check if scroll has reached this card's pin point
        if (scrollY < card.pinStartY) {
          // Before pinning: natural flow position
          card.currentY = 0;
          card.currentScale = 1;
          card.currentOpacity = 1;
          card.isBuried = false;
        } else {
          // Pinned: travel with scroll until container runway finishes
          const pinnedY = effectiveScroll - card.pinStartY;
          card.currentY = Math.max(0, pinnedY);

          // O(1) depth calculation: cards strictly above i that are pinned + approaching card fraction
          const buriedDepth = Math.max(0, fullPinnedCount - 1 - i) + approachFraction;

          card.isBuried = buriedDepth >= 1;

          // Depth scale degradation: cards underneath scale down smoothly
          card.currentScale = clamp(
            1 - (buriedDepth * this.options.scaleStep),
            this.options.minScale,
            1
          );

          // Depth opacity degradation: cards underneath fade smoothly
          card.currentOpacity = card.isBuried
            ? clamp(
                1 - (buriedDepth * this.options.opacityStep),
                this.options.minOpacity,
                1
              )
            : 1;
        }
      }
    }
  }

  public getBounds(): { startY: number; endY: number } {
    const wh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return {
      startY: Math.max(0, this.containerTop - wh),
      endY: this.containerTop + this.containerHeight,
    };
  }

  public clamp(boundaryProgress: number): void {
    const bounds = this.getBounds();
    if (boundaryProgress <= 0) {
      this.update(bounds.startY - 1);
    } else {
      this.update(bounds.endY + 1);
    }
    this.render();
  }

  /**
   * Phase 3: Render
   * Batched GPU compositor style writes and dynamic pointer-events gating.
   */
  public render(): void {
    if (!this.isVisible) return;

    const total = this.cards.length;
    for (let i = 0; i < total; i++) {
      const card = this.cards[i];

      // 1. Direct GPU Transform composition (using cached isSticky from measure phase)
      const isSticky = card.isSticky;

      if (isSticky) {
        TransformComposer.setNumeric(card.element, 'stacked-cards', {
          y: card.currentY !== 0 ? card.currentY : undefined,
          scale: card.currentScale,
        });
      } else {
        TransformComposer.setNumeric(card.element, 'stacked-cards', {
          y: card.currentY,
          scale: card.currentScale,
        });
      }

      // 2. Dynamic pointer-events gating:
      // When a card is buried underneath subsequent cards, disable pointer events
      // to eliminate ghost clicks on covered interactive buttons/links.
      const targetPointerEvents = card.isBuried ? 'none' : 'auto';
      if (card.element.style.pointerEvents !== targetPointerEvents) {
        card.element.style.pointerEvents = targetPointerEvents;
      }

      // 3. Dynamic depth opacity falloff:
      if (card.element.style) {
        const opacityStr = card.currentOpacity < 1 ? card.currentOpacity.toFixed(3) : '';
        if (card.element.style.opacity !== opacityStr) {
          card.element.style.opacity = opacityStr;
        }
      }
    }
  }

  public getCardsState(): Array<{ currentY: number; currentScale: number; currentOpacity: number; isBuried: boolean }> {
    return this.cards.map((c) => ({
      currentY: c.currentY,
      currentScale: c.currentScale,
      currentOpacity: c.currentOpacity,
      isBuried: c.isBuried,
    }));
  }

  public destroy(): void {
    for (const card of this.cards) {
      smartCompositor.destroy(card.element);
      TransformComposer.clear(card.element, 'stacked-cards');
      if (card.element.style) {
        card.element.style.pointerEvents = card.initialPointerEvents;
        card.element.style.opacity = card.initialOpacity;
        card.element.style.zIndex = '';
      }
    }
    this.cards = [];
  }
}

