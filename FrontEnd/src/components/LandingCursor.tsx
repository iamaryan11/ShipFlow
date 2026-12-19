import { useEffect, useRef, type RefObject } from 'react';

interface LandingCursorProps {
  containerRef: RefObject<HTMLDivElement | null>;
}

const INTERACTIVE_SELECTOR =
  'a[href], button:not(:disabled), [role="tab"], [role="button"], summary';
const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

const LERP_FACTOR = 0.22;

function canEnableCustomCursor(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return finePointer && !reducedMotion;
}

export function LandingCursor({ containerRef }: LandingCursorProps) {
  const ringRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const ringEl = ringRef.current;
    const dotEl = dotRef.current;
    if (!container || !ringEl || !dotEl) return;

    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let enabled = false;
    let visible = false;
    let interactive = false;
    let overEditable = false;
    let rafId: number | null = null;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;

    const applyVisibility = () => {
      const show = enabled && visible && !overEditable;
      ringEl.dataset.visible = show ? 'true' : 'false';
      dotEl.dataset.visible = show ? 'true' : 'false';
      ringEl.dataset.interactive = interactive ? 'true' : 'false';
      dotEl.dataset.interactive = interactive ? 'true' : 'false';
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;

      if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) {
        currentX = targetX;
        currentY = targetY;
      } else {
        currentX += dx * LERP_FACTOR;
        currentY += dy * LERP_FACTOR;
      }

      ringEl.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      dotEl.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;

      if (Math.abs(targetX - currentX) >= 0.1 || Math.abs(targetY - currentY) >= 0.1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const startLoop = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!enabled) return;
      if (event.pointerType && event.pointerType !== 'mouse') return;

      targetX = event.clientX;
      targetY = event.clientY;

      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        visible = true;
      }

      const target = event.target instanceof Element ? event.target : null;
      overEditable = Boolean(target?.closest(EDITABLE_SELECTOR));
      interactive = !overEditable && Boolean(target?.closest(INTERACTIVE_SELECTOR));

      applyVisibility();
      startLoop();
    };

    const handlePointerLeave = () => {
      visible = false;
      interactive = false;
      overEditable = false;
      applyVisibility();
      stopLoop();
    };

    const handleWindowBlur = () => {
      visible = false;
      interactive = false;
      overEditable = false;
      applyVisibility();
      stopLoop();
    };

    const syncEnabledState = () => {
      const shouldEnable = canEnableCustomCursor();
      if (shouldEnable === enabled) return;

      enabled = shouldEnable;
      if (enabled) {
        container.classList.add('sf-landing-cursor-active');
        container.addEventListener('pointermove', handlePointerMove, { passive: true });
        container.addEventListener('pointerleave', handlePointerLeave);
        window.addEventListener('blur', handleWindowBlur);
      } else {
        container.classList.remove('sf-landing-cursor-active');
        container.removeEventListener('pointermove', handlePointerMove);
        container.removeEventListener('pointerleave', handlePointerLeave);
        window.removeEventListener('blur', handleWindowBlur);
        visible = false;
        interactive = false;
        overEditable = false;
        stopLoop();
      }
      applyVisibility();
    };

    syncEnabledState();
    pointerQuery.addEventListener('change', syncEnabledState);
    motionQuery.addEventListener('change', syncEnabledState);

    return () => {
      pointerQuery.removeEventListener('change', syncEnabledState);
      motionQuery.removeEventListener('change', syncEnabledState);
      container.classList.remove('sf-landing-cursor-active');
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handleWindowBlur);
      stopLoop();
    };
  }, [containerRef]);

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden="true"
        data-visible="false"
        data-interactive="false"
        className="sf-landing-cursor-ring"
      />
      <div
        ref={dotRef}
        aria-hidden="true"
        data-visible="false"
        data-interactive="false"
        className="sf-landing-cursor-dot"
      />
    </>
  );
}
