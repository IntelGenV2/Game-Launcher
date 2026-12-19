import { useEffect, type CSSProperties } from "react";
import type { ThemeId } from "../types";
import { StudioLettering } from "./StudioWordmark";
import { SocketRear, SocketFront } from "./IntroSocket";
import "../styles/StartupIntro.css";

const spectrum = ["#0757ff", "#32abff", "#10e9ef", "#2af153", "#b8f532", "#ffe900", "#ff8911", "#fc413c", "#ff5f9e", "#bf1af6"];
// Socket terminals run from the outside in, mirrored across the centre line.
const routes = [
  { d: "M188 581H299L341 539V516", x: 188, y: 581 },
  { d: "M349 600L381 568V516", x: 349, y: 600 },
  { d: "M392 585H404L421 568V516", x: 392, y: 585 },
  { d: "M437 604L461 580V516", x: 437, y: 604 },
  { d: "M496 598V516", x: 496, y: 598 },
];

function Leads() {
  return <g className="trace-wires" fill="none" strokeWidth={2.8} strokeLinejoin="round" strokeLinecap="round">
    {spectrum.map((color, i) => {
      const n = Math.min(i, 9 - i);
      const { d, x, y } = routes[n];
      const style = {
        "--start": `${n * 0.055}s`, "--wire": color,
        "--next": spectrum[(i + 2) % 10], "--last": spectrum[(i + 4) % 10],
      } as CSSProperties;
      return <g key={color} style={style} transform={i < 5 ? undefined : "translate(1024 0) scale(-1 1)"}>
        <path d={d} pathLength={1} className="trace-draw" />
        {n === 0 || n === 2 ? <circle cx={x} cy={y} r={6} /> : <rect x={x - 3} y={y - 3} width="6" height="6" rx="1" />}
      </g>;
    })}
  </g>;
}

// The edge connector uses the same 512-unit coordinates as the supplied logo.
// Its contacts straddle a keyed notch at x=294. The front lip occludes the pins.
const contactX = [115, 141, 166, 192, 217, 243, 269, 320, 345, 371, 397];

function Cartridge() {
  return <g transform="translate(256 -42)">
    <g className="intro-cartridge">
      <g className="cart-etch" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeWidth="2.5">
        <g stroke="#e6e2db">
          {[false, true].map(flip => <g key={String(flip)} transform={flip ? "translate(512 0) scale(-1 1)" : undefined}>
            <path className="trace-draw" pathLength={1} d="M1 233V131Q1 73 64 73H257M1 233V330Q1 389 60 389H92L97 375H257"/>
            <path className="trace-draw" pathLength={1} d="M38 236V175Q38 145 69 145H257M38 236V298Q38 328 69 328H257"/>
          </g>)}
        </g>
        <g className="pin-etch" stroke="#ebc96b" strokeWidth="1.6">
          <path d="M98 375V435L104 441H284L288 437V394H301V437L306 441H408L414 435V375" />
          {contactX.map(x => <rect key={x} x={x - 5.6} y="375" width="11.2" height="61" rx="1" />)}
        </g>
        {spectrum.map((color, i) => (
          <path key={color} className="trace-draw" style={{ animationDelay: `${.49 + Math.min(i, 9-i) * .1}s` }}
            stroke={color} pathLength={1} d={`M${66 + i * 38.35} 261q-16 -1 -7 -18l36-51q6-9 16-2q8 7 1 16l-36 51q-4 5 -10 4Z`} />
        ))}
        <path className="trace-draw" pathLength={1} d="M256 293H67M256 293H446" stroke="url(#ink)" strokeWidth="4" />
      </g>
      <image className="cart-finish" href="/studio-256-cartridge.png" width="512" height="512" />
    </g>
  </g>;
}

export function StartupIntro({ theme, onFinish }: { theme: ThemeId | "pending"; onFinish: () => void }) {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) { onFinish(); return; }
    const changed = () => { if (motion.matches) onFinish(); };
    motion.addEventListener("change", changed);
    const fallback = window.setTimeout(onFinish, theme === "pending" ? 1800 : 4800);
    return () => {
      window.clearTimeout(fallback);
      motion.removeEventListener("change", changed);
    };
  }, [theme, onFinish]);

  return <button className="startup-intro" type="button" aria-label="Skip Studio 256 opening animation"
    onClick={onFinish} data-theme={theme}
    onAnimationEnd={event => { if (event.animationName === "intro-exit") onFinish(); }}>
    {theme !== "pending" && <svg className="startup-stage" viewBox="0 0 1024 640" aria-hidden="true">
      <defs>
        <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="62" x2="450">{spectrum.map((color, i) => <stop key={color} offset={i / 9} stopColor={color} />)}</linearGradient>
      </defs>
      <Leads />
      <SocketRear />
      <Cartridge />
      <SocketFront />
      <g transform="translate(266 49) scale(.426)" className="intro-mark">
        <StudioLettering animated />
      </g>
    </svg>}
  </button>;
}
