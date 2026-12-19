import { useLayoutEffect, useRef, useState } from "react";

// Wait for the cards themselves, not for a timer or for unrelated cover effects.
// A transition can be cancelled by reversing direction or enabling reduced motion.
export function afterCardTransitions(cards: NodeListOf<HTMLElement>, finish: () => void) {
  const pending = Array.from(cards).flatMap(card =>
    card.getAnimations().filter(a => a instanceof CSSTransition).map(a => a.finished)
  );
  if (!pending.length) {
    finish();
    return;
  }
  let current = true;
  void Promise.allSettled(pending).then(() => { if (current) finish(); });
  return () => { current = false; };
}

// Keep outgoing games mounted until they fade, then ease the other folders and
// the section below them from their old positions into the newly available space.
export function useGroupLayout(expandedId: string | null, active: boolean) {
  const sectionsRef = useRef<HTMLDivElement>(null);
  const [shownId, setShownId] = useState(expandedId);
  const positions = useRef(new Map<HTMLElement, DOMRect>());
  const moves = useRef(new WeakMap<HTMLElement, Animation>());

  useLayoutEffect(() => {
    const sections = sectionsRef.current;
    const animate = active && sections && !document.body.classList.contains("reduce-motion")
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animate && positions.current.size) {
      for (const el of positions.current.keys()) moves.current.get(el)?.cancel();
      const offsets = Array.from(positions.current, ([el, before]) => {
        const after = el.getBoundingClientRect();
        return { el, x: before.left - after.left, y: before.top - after.top };
      });
      for (const { el, x, y } of offsets) {
        if (!el.isConnected || (!x && !y)) continue;
        moves.current.set(el, el.animate(
          [{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }],
          { duration: 240, easing: "cubic-bezier(.22,.75,.25,1)" },
        ));
      }
    }
    positions.current.clear();
    if (shownId === expandedId) return;
    if (!animate) {
      setShownId(expandedId);
      return;
    }
    const swap = () => {
      sections.querySelectorAll<HTMLElement>(".group-tile, .games-section").forEach(el => {
        positions.current.set(el, el.getBoundingClientRect());
      });
      setShownId(expandedId);
    };
    return afterCardTransitions(sections.querySelectorAll(".tile-in-group[inert]"), swap);
  }, [active, expandedId, shownId]);

  return { sectionsRef, shownId };
}
