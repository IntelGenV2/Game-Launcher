import { useEffect, useRef } from "react";
import type { ThemeId } from "../types";
import { drawIntro, introSeconds } from "./cartridgeIntro";
import "../styles/StartupIntro.css";

export function StartupIntro({ theme, onFinish }: { theme: ThemeId | "pending"; onFinish: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (motion.matches || !element || !context) {
      onFinish();
      return;
    }
    const onMotionChange = () => { if (motion.matches) onFinish(); };
    motion.addEventListener("change", onMotionChange);

    let frame = 0;
    let timeout = window.setTimeout(onFinish, 1500);
    const cartridge = new Image();
    cartridge.onload = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(onFinish, (introSeconds + 1) * 1000);
      const style = getComputedStyle(element);
      const accent = style.getPropertyValue("--accent").trim();
      const hot = style.getPropertyValue("--accent-hot").trim();
      const start = performance.now();
      const paint = (now: number) => {
        const elapsed = Math.max(0, now - start) / 1000;
        if (elapsed >= introSeconds) {
          onFinish();
          return;
        }
        drawIntro(context, cartridge, elapsed, accent, hot);
        if (elapsed > introSeconds - 0.24) {
          element.parentElement!.style.opacity = String((introSeconds - elapsed) / 0.24);
        }
        frame = requestAnimationFrame(paint);
      };
      frame = requestAnimationFrame(paint);
    };
    cartridge.onerror = onFinish;
    if (theme !== "pending") cartridge.src = "/studio-256-cartridge.png";
    return () => {
      cartridge.onload = cartridge.onerror = null;
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      motion.removeEventListener("change", onMotionChange);
    };
  }, [theme, onFinish]);

  return (
    <button
      type="button"
      className="startup-intro"
      aria-label="Skip Studio 256 opening animation"
      onClick={onFinish}
    >
      <canvas className="startup-art" ref={canvas} width={1920} height={1200} data-theme={theme} />
    </button>
  );
}
