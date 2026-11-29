import type { ReactElement } from "react";
// Hand-drawn game icons (inline SVG): chunky shapes, thick dark outlines, warm fills and a
// highlight, so the interface reads like part of the game rather than generic emoji.

export type IconName = "home" | "book" | "scroll" | "chart" | "shop" | "target" | "cards" | "play" | "profile" | "coin" | "board" | "flame" | "chest" | "map" | "arrow-left" | "arrow-right";

const O = "#231a33"; // outline
const S = { stroke: O, strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export function GameIcon({ name, size = 40 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="gicon">
      {ICONS[name]}
    </svg>
  );
}

const ICONS: Record<IconName, ReactElement> = {
  home: (
    <g {...S}>
      <path d="M8 24 L24 9 L40 24 L36 24 L36 40 L12 40 L12 24 Z" fill="#ffcf5c" />
      <path d="M6 25 L24 8 L42 25" fill="none" stroke="#e5484d" strokeWidth={5} />
      <path d="M6 25 L24 8 L42 25" fill="none" />
      <rect x="20" y="28" width="8" height="12" rx="1.5" fill="#8a5a33" />
      <rect x="28" y="20" width="5" height="5" fill="#9fe6ff" strokeWidth={2} />
    </g>
  ),
  book: (
    <g {...S}>
      <path d="M8 12 Q16 8 24 12 L24 40 Q16 36 8 40 Z" fill="#59cd90" />
      <path d="M24 12 Q32 8 40 12 L40 40 Q32 36 24 40 Z" fill="#3fa7d6" />
      <path d="M12 17 Q16 15 20 17 M12 23 Q16 21 20 23 M28 17 Q32 15 36 17 M28 23 Q32 21 36 23" fill="none" strokeWidth={2} stroke="#ffffffcc" />
    </g>
  ),
  scroll: (
    <g {...S}>
      <rect x="11" y="9" width="26" height="30" rx="3" fill="#fff2d0" />
      <path d="M16 17 H32 M16 23 H28 M16 29 H30" fill="none" strokeWidth={2.4} stroke="#b9a07a" />
      <path d="M27 31 L39 19 L43 23 L31 35 L26 36 Z" fill="#ff8a5c" />
      <path d="M39 19 L43 23" fill="none" />
    </g>
  ),
  chart: (
    <g {...S}>
      <rect x="7" y="8" width="34" height="32" rx="4" fill="#e9f4ff" />
      <rect x="12" y="26" width="6" height="10" fill="#59cd90" strokeWidth={2} />
      <rect x="21" y="19" width="6" height="17" fill="#ffcf5c" strokeWidth={2} />
      <rect x="30" y="13" width="6" height="23" fill="#ff6b6b" strokeWidth={2} />
    </g>
  ),
  shop: (
    <g {...S}>
      <rect x="9" y="22" width="30" height="18" rx="2" fill="#f3e3c3" />
      <path d="M6 22 L10 10 H38 L42 22 Z" fill="#e5484d" />
      <path d="M14 10 L12 22 M22 10 L21 22 M30 10 L31 22 M38 10 L40 22" fill="none" stroke="#fff" strokeWidth={3} />
      <path d="M6 22 L10 10 H38 L42 22 Z" fill="none" />
      <rect x="15" y="27" width="10" height="13" fill="#3fa7d6" strokeWidth={2.4} />
      <circle cx="33" cy="31" r="3" fill="#ffcf5c" strokeWidth={2} />
    </g>
  ),
  target: (
    <g {...S}>
      <circle cx="22" cy="26" r="15" fill="#fff" />
      <circle cx="22" cy="26" r="10" fill="#ff6b6b" />
      <circle cx="22" cy="26" r="4.5" fill="#fff" />
      <path d="M22 26 L40 8" fill="none" strokeWidth={3.5} />
      <path d="M36 6 L42 6 L42 12" fill="#59cd90" />
    </g>
  ),
  cards: (
    <g {...S}>
      <rect x="9" y="12" width="20" height="27" rx="3" fill="#b7a8ff" transform="rotate(-12 19 25)" />
      <rect x="19" y="10" width="20" height="27" rx="3" fill="#fff2d0" transform="rotate(8 29 23)" />
      <path d="M26 19 L32 19 M25 24 L33 25 M25 29 L30 30" fill="none" strokeWidth={2} transform="rotate(8 29 23)" stroke="#b9a07a" />
    </g>
  ),
  play: (
    <g {...S}>
      <path d="M10 38 L30 18 L34 22 L14 42 Z" fill="#c9d3e0" />
      <path d="M38 38 L18 18 L14 22 L34 42 Z" fill="#c9d3e0" />
      <path d="M28 14 L34 20 M20 14 L14 20" fill="none" strokeWidth={5} stroke="#ffcf5c" />
      <path d="M28 14 L34 20 M20 14 L14 20" fill="none" />
      <circle cx="24" cy="8" r="3.5" fill="#ffcf5c" strokeWidth={2.4} />
    </g>
  ),
  profile: (
    <g {...S}>
      <circle cx="24" cy="20" r="11" fill="#ffd6a8" />
      <path d="M12 19 Q12 7 24 7 Q36 7 36 19 Q30 13 24 14 Q18 13 12 19 Z" fill="#3a3a52" />
      <path d="M8 42 Q10 31 24 31 Q38 31 40 42 Z" fill="#3fa7d6" />
      <circle cx="20" cy="21" r="1.4" fill={O} stroke="none" />
      <circle cx="28" cy="21" r="1.4" fill={O} stroke="none" />
    </g>
  ),
  coin: (
    <g {...S}>
      <circle cx="24" cy="24" r="17" fill="#ffcf5c" />
      <circle cx="24" cy="24" r="11" fill="#ffb13b" strokeWidth={2.4} />
      <path d="M21 18 H27 M24 18 V30 M21 30 H27" fill="none" strokeWidth={2.6} stroke="#8a5200" />
      <path d="M13 17 Q16 11 22 9" fill="none" stroke="#fff" strokeWidth={2.4} />
    </g>
  ),
  board: (
    <g {...S}>
      <rect x="6" y="18" width="36" height="10" rx="5" fill="#7c6cf2" transform="rotate(-15 24 23)" />
      <path d="M12 21 L36 15" fill="none" stroke="#ffcf5c" strokeWidth={2.6} />
      <circle cx="14" cy="32" r="3.5" fill="#3a3a52" strokeWidth={2.4} />
      <circle cx="34" cy="27" r="3.5" fill="#3a3a52" strokeWidth={2.4} />
    </g>
  ),
  flame: (
    <g {...S}>
      <path d="M24 6 Q34 18 32 28 Q36 24 36 20 Q42 30 36 38 Q31 43 24 43 Q14 43 11 34 Q8 25 17 18 Q17 25 21 27 Q17 16 24 6 Z" fill="#ff7a3c" />
      <path d="M24 26 Q30 32 28 37 Q26 40 23 40 Q18 40 18 35 Q18 31 24 26 Z" fill="#ffd23f" strokeWidth={2.4} />
    </g>
  ),
  chest: (
    <g {...S}>
      <path d="M8 22 Q8 10 24 10 Q40 10 40 22 Z" fill="#c9883e" />
      <rect x="8" y="22" width="32" height="17" rx="2" fill="#a86a2c" />
      <path d="M8 22 H40 M16 10.8 V39 M32 10.8 V39" fill="none" stroke="#ffcf5c" strokeWidth={3} />
      <path d="M8 22 H40" fill="none" />
      <rect x="20" y="20" width="8" height="8" rx="1.5" fill="#ffcf5c" strokeWidth={2.4} />
    </g>
  ),
  map: (
    <g {...S}>
      <path d="M6 12 L17 8 L31 12 L42 8 L42 36 L31 40 L17 36 L6 40 Z" fill="#fff2d0" />
      <path d="M17 8 V36 M31 12 V40" fill="none" strokeWidth={2} stroke="#b9a07a" />
      <path d="M11 30 Q18 22 24 26 T37 16" fill="none" stroke="#e5484d" strokeWidth={2.6} strokeDasharray="3 3" />
      <path d="M35 13 L39 17 M39 13 L35 17" fill="none" stroke="#e5484d" strokeWidth={2.6} />
    </g>
  ),
  "arrow-left": (
    <g {...S}>
      <path d="M30 8 L12 24 L30 40 Z" fill="#ffcf5c" />
    </g>
  ),
  "arrow-right": (
    <g {...S}>
      <path d="M18 8 L36 24 L18 40 Z" fill="#ffcf5c" />
    </g>
  ),
};
