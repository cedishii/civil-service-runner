import type { ReactElement } from "react";
// Hand-drawn game icons (inline SVG): chunky shapes, thick dark outlines, warm fills and a
// highlight, so the interface reads like part of the game rather than generic emoji.

export type IconName = "home" | "book" | "scroll" | "chart" | "shop" | "target" | "cards" | "play" | "profile" | "coin" | "board" | "flame" | "chest" | "map" | "arrow-left" | "arrow-right" | "magnet" | "double" | "shield" | "rocket" | "trophy" | "runner" | "star" | "lock" | "close" | "brain" | "medal";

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
  magnet: (
    <g {...S}>
      <path d="M12 10 L12 26 A12 12 0 0 0 36 26 L36 10 L28 10 L28 26 A4 4 0 0 1 20 26 L20 10 Z" fill="#e5484d" />
      <rect x="12" y="10" width="8" height="6" fill="#e8ecf5" strokeWidth={2.5} />
      <rect x="28" y="10" width="8" height="6" fill="#e8ecf5" strokeWidth={2.5} />
      <path d="M15 30 Q16 34 20 36" fill="none" stroke="#ffffff99" strokeWidth={2} />
    </g>
  ),
  double: (
    <g {...S}>
      <path d="M24 5 L29 17 L42 18 L32 27 L35 40 L24 33 L13 40 L16 27 L6 18 L19 17 Z" fill="#ffd23f" />
      <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="900" fill="#7a3a00" stroke="none" fontFamily="sans-serif">2x</text>
    </g>
  ),
  shield: (
    <g {...S}>
      <path d="M24 6 L39 11 L39 23 Q39 35 24 42 Q9 35 9 23 L9 11 Z" fill="#46e0c8" />
      <path d="M24 12 L33 15 L33 23 Q33 30 24 35 Z" fill="#ffffff66" stroke="none" />
    </g>
  ),
  rocket: (
    <g {...S}>
      <path d="M24 5 Q34 14 32 30 L16 30 Q14 14 24 5 Z" fill="#ff8a5c" />
      <circle cx="24" cy="18" r="4" fill="#9fe6ff" strokeWidth={2.5} />
      <path d="M16 24 L9 32 L16 32 Z M32 24 L39 32 L32 32 Z" fill="#7c6cf2" />
      <path d="M19 31 L24 43 L29 31 Z" fill="#ffd23f" />
    </g>
  ),
  trophy: (
    <g {...S}>
      <path d="M14 8 H34 V18 Q34 28 24 29 Q14 28 14 18 Z" fill="#ffd23f" />
      <path d="M14 11 H8 Q8 20 15 21 M34 11 H40 Q40 20 33 21" fill="none" />
      <rect x="21" y="29" width="6" height="6" fill="#e8a02e" />
      <rect x="15" y="35" width="18" height="6" rx="2" fill="#8a5a33" />
    </g>
  ),
  runner: (
    <g {...S}>
      <circle cx="29" cy="9" r="4.5" fill="#ffcf9a" />
      <path d="M27 15 L20 27 L27 31 L24 42 M20 27 L12 31 M26 18 L35 22 M25 17 L15 18" fill="none" strokeWidth={4.5} stroke="#3fa7d6" />
      <path d="M27 15 L20 27 L27 31 L24 42 M20 27 L12 31 M26 18 L35 22 M25 17 L15 18" fill="none" />
    </g>
  ),
  star: (
    <g {...S}>
      <path d="M24 5 L29 17 L42 18 L32 27 L35 40 L24 33 L13 40 L16 27 L6 18 L19 17 Z" fill="#ffd23f" />
      <path d="M24 11 L27 18" fill="none" stroke="#fff8" strokeWidth={2} />
    </g>
  ),
  lock: (
    <g {...S}>
      <path d="M16 22 V16 A8 8 0 0 1 32 16 V22" fill="none" strokeWidth={4} stroke="#8d949e" />
      <path d="M16 22 V16 A8 8 0 0 1 32 16 V22" fill="none" />
      <rect x="11" y="22" width="26" height="19" rx="4" fill="#ffd23f" />
      <circle cx="24" cy="31" r="3" fill={O} />
    </g>
  ),
  close: (
    <g {...S}>
      <circle cx="24" cy="24" r="18" fill="#e5484d" />
      <path d="M17 17 L31 31 M31 17 L17 31" fill="none" stroke="#fff" strokeWidth={5} />
      <path d="M12 18 Q16 10 26 8" fill="none" stroke="#ffffff77" strokeWidth={2.5} />
    </g>
  ),
  brain: (
    <g {...S}>
      <path d="M24 10 Q14 6 10 14 Q5 18 9 25 Q6 33 14 36 Q18 42 24 38 Q30 42 34 36 Q42 33 39 25 Q43 18 38 14 Q34 6 24 10 Z" fill="#ff9ec7" />
      <path d="M24 10 V38 M16 18 Q20 20 18 25 M32 18 Q28 20 30 25" fill="none" strokeWidth={2.2} />
    </g>
  ),
  medal: (
    <g {...S}>
      <path d="M16 4 L22 18 L26 18 L32 4 Z" fill="#3fa7d6" />
      <circle cx="24" cy="30" r="12" fill="#ffd23f" />
      <path d="M24 23 L26 28 L31 28 L27 31 L28 36 L24 33 L20 36 L21 31 L17 28 L22 28 Z" fill="#e8a02e" strokeWidth={1.5} />
    </g>
  ),
};
