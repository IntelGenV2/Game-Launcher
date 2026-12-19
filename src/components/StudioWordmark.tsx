import { useId } from "react";
import { dotOrder, studioLetters } from "./introArt";

// At header sizes the intro's individual dots are smaller than a pixel.
// Solid numerals use the same cap height and stroke weight as STUDIO.
function SolidNumbers() {
  return <g transform="translate(704 12)" fill="var(--accent-hot)" fillRule="evenodd">
    <path d="M0 0H116Q140 0 140 24V45Q140 69 116 69H24V90H140V114H0V69Q0 45 24 45H116V24H0Z" />
    <path transform="translate(160 0)" d="M140 0V24H24V45H116Q140 45 140 69V90Q140 114 116 114H0V90H116V69H0V0Z" />
    <path transform="translate(320 0)" d="M140 0V24H24V45H116Q140 45 140 69V90Q140 114 116 114H24Q0 114 0 90V24Q0 0 24 0ZM24 69V90H116V69Z" />
  </g>;
}

export function StudioLettering({ animated = false }: { animated?: boolean }) {
  const metal = useId();
  return <>
    <defs>
      <linearGradient id={metal} x2="0" y2="1">
        <stop stopColor="#fff" />
        <stop offset=".52" stopColor="#e7e1d7" />
        <stop offset="1" stopColor="#b2aaa1" />
      </linearGradient>
    </defs>
    {studioLetters.map(({ x, path }, i) => (
      <g transform={`translate(${x} 12)`} key={x} fillRule="evenodd">
        <g className={animated ? "mark-letter" : undefined}
          style={animated ? { animationDelay: `${1.88 + .052 * i}s` } : undefined}>
          <path d={path} fill="#625c54" transform="translate(0 7)" />
          <path d={path} fill={`url(#${metal})`} />
        </g>
      </g>
    ))}
    {animated ? <g transform="translate(704 -5)" fill="var(--accent-hot)" className="mark-dots">
      {dotOrder.map(([x, y], i) => (
        <circle key={i} cx={4 + x * 6.65} cy={4 + y * 5.25} r="4.25"
          style={{ animationDelay: `${2.15 + Math.floor(i / 4) * .013}s` }} />
      ))}
    </g> : <SolidNumbers />}
  </>;
}

export function StudioWordmark() {
  return (
    <svg className="studio-wordmark" viewBox="-2 -8 1170 162" role="img" aria-label="Studio 256" focusable="false">
      <StudioLettering />
    </svg>
  );
}
