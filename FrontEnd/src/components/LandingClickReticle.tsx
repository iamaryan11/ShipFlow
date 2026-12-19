import { useEffect, useRef, type RefObject } from 'react';

interface LandingClickReticleProps {
  containerRef: RefObject<HTMLDivElement | null>;
}

const POOL_SIZE = 4;
const RETICLE_DURATION_MS = 140;

export function LandingClickReticle({ containerRef }: LandingClickReticleProps) {
  const poolRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined' || !window.matchMedia) return;

    const pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const coarseQuery = window.matchMedia('(hover: none), (pointer: coarse)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    let enabled = false;
    let nextSlot = 0;
    const activeAnimations = new Map<number, Animation>();

    const cancelAll = () => {
      for (const anim of activeAnimations.values()) {
        anim.cancel();
      }
      activeAnimations.clear();
      for (const node of poolRefs.current) {
        if (node) {
          node.style.opacity = '0';
        }
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!enabled) return;
      if (event.pointerType !== 'mouse' || event.button !== 0) return;

      const slot = nextSlot;
      nextSlot = (nextSlot + 1) % POOL_SIZE;

      const node = poolRefs.current[slot];
      if (!node) return;

      const previous = activeAnimations.get(slot);
      if (previous) {
        previous.cancel();
        activeAnimations.delete(slot);
      }

      const x = Math.round(event.clientX);
      const y = Math.round(event.clientY);

      if (typeof node.animate !== 'function') {
        node.style.opacity = '0';
        return;
      }

      const animation = node.animate(
        [
          {
            opacity: 0.85,
            transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(0.55)`,
          },
          {
            opacity: 0,
            transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(1.25)`,
          },
        ],
        {
          duration: RETICLE_DURATION_MS,
          easing: 'ease-out',
          fill: 'none',
        }
      );

      activeAnimations.set(slot, animation);

      const finalize = () => {
        if (activeAnimations.get(slot) === animation) {
          activeAnimations.delete(slot);
        }
        node.style.opacity = '0';
      };

      animation.onfinish = finalize;
      animation.oncancel = finalize;
    };

    const syncEnabled = () => {
      const shouldEnable =
        pointerQuery.matches && !coarseQuery.matches && !motionQuery.matches;
      if (shouldEnable === enabled) return;

      enabled = shouldEnable;
      if (enabled) {
        container.addEventListener('pointerdown', handlePointerDown, { passive: true });
      } else {
        container.removeEventListener('pointerdown', handlePointerDown);
        cancelAll();
      }
    };

    syncEnabled();
    pointerQuery.addEventListener('change', syncEnabled);
    coarseQuery.addEventListener('change', syncEnabled);
    motionQuery.addEventListener('change', syncEnabled);

    return () => {
      pointerQuery.removeEventListener('change', syncEnabled);
      coarseQuery.removeEventListener('change', syncEnabled);
      motionQuery.removeEventListener('change', syncEnabled);
      container.removeEventListener('pointerdown', handlePointerDown);
      cancelAll();
    };
  }, [containerRef]);

  return (
    <>
      {Array.from({ length: POOL_SIZE }, (_, index) => (
        <div
          key={index}
          ref={(el) => {
            poolRefs.current[index] = el;
          }}
          aria-hidden="true"
          className="sf-click-reticle"
        />
      ))}
    </>
  );
}
