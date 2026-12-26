import { useEffect } from "react";
import type { ThemeId } from "../types";
import { CartSlotBrand, productName } from "./CartSlotBrand";
import "../styles/StartupIntro.css";

export function StartupIntro({ theme, onFinish }: { theme: ThemeId | "pending"; onFinish: () => void }) {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) { onFinish(); return; }
    const changed = () => { if (motion.matches) onFinish(); };
    motion.addEventListener("change", changed);
    const fallback = window.setTimeout(onFinish, theme === "pending" ? 1800 : 3000);
    return () => {
      window.clearTimeout(fallback);
      motion.removeEventListener("change", changed);
    };
  }, [theme, onFinish]);

  return <button className="startup-intro" type="button" aria-label={`Skip ${productName} opening animation`}
    onClick={onFinish} data-theme={theme}
    onAnimationEnd={event => { if (event.animationName === "intro-exit") onFinish(); }}>
    {theme !== "pending" && <span className="startup-stage" aria-hidden="true">
      <CartSlotBrand />
    </span>}
  </button>;
}
