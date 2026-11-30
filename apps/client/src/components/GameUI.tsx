import type { ReactNode } from "react";
import { GameIcon, type IconName } from "./GameIcon";
import { useStore } from "../lib/store";

/**
 * Building blocks for the game's menu "sheets" (shop, achievements, results): a currency bar on
 * top, bright panels with bold outlined titles, icon tiles, chunky price and claim buttons,
 * segmented level bars, progress pills, and tabs along the bottom with a big round close button.
 */

export function CurrencyBar({ onSettings }: { onSettings?: () => void }) {
  const p = useStore((s) => s.profile);
  return (
    <div className="gx-currency" role="status" aria-label="Your coins and items">
      <span className="gx-pill"><GameIcon name="coin" size={24} /> {p.quills.toLocaleString()}</span>
      <span className="gx-pill"><GameIcon name="board" size={24} /> {p.consumables.boardRides}</span>
      <span className="gx-pill"><GameIcon name="shield" size={22} /> {p.consumables.headStart}</span>
      <span className="gx-spacer" />
      {onSettings && (
        <button className="gx-gear" aria-label="Settings" onClick={onSettings}>⚙</button>
      )}
    </div>
  );
}

export function SheetTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="gx-title">
      <h1>{children}</h1>
      {sub && <div className="gx-sub">{sub}</div>}
    </div>
  );
}

export function SheetTabs<T extends string>({ tabs, active, onChange, onClose, badges = {} }: { tabs: { id: T; label: string }[]; active: T; onChange: (t: T) => void; onClose?: () => void; badges?: Partial<Record<T, number>> }) {
  return (
    <div className="gx-bottom">
      <div className="gx-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={active === t.id} className={`gx-tab ${active === t.id ? "on" : ""}`} onClick={() => onChange(t.id)}>
            {t.label}
            {!!badges[t.id] && <span className="gx-badge">{badges[t.id]}</span>}
          </button>
        ))}
      </div>
      {onClose && (
        <button className="gx-close" data-sfx="close" aria-label="Close" onClick={onClose}>
          <GameIcon name="close" size={54} />
        </button>
      )}
    </div>
  );
}

/** A dark track with an orange fill and the count written across it ("8/10"). */
export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const k = Math.max(0, Math.min(1, value / Math.max(1, max)));
  return (
    <div className="gx-progress" role="progressbar" aria-valuenow={Math.min(value, max)} aria-valuemax={max}>
      <span style={{ width: `${k * 100}%` }} />
      <b>{label ?? `${Math.min(value, max).toLocaleString()}/${max.toLocaleString()}`}</b>
    </div>
  );
}

/** Level segments; the first filled one shows the current value ("9s"). */
export function Segments({ level, max, value }: { level: number; max: number; value?: string }) {
  return (
    <div className="gx-segs" aria-label={`Level ${level} of ${max}`}>
      {Array.from({ length: max + 1 }, (_, i) => (
        <span key={i} className={i <= level ? "on" : ""}>{i === level && value ? value : ""}</span>
      ))}
    </div>
  );
}

export function PriceButton({ price, onClick, disabled, sfx = "buy" }: { price: number; onClick: () => void; disabled?: boolean; sfx?: string }) {
  return (
    <button className="gx-buy" data-sfx={sfx} disabled={disabled} onClick={onClick}>
      {price.toLocaleString()} <GameIcon name="coin" size={30} />
    </button>
  );
}

/** A bright card with a square icon tile on the left (sunburst background) and content on the right. */
export function TileCard({ icon, title, children, badge, tone = "sky", done }: { icon: IconName | ReactNode; title: ReactNode; children?: ReactNode; badge?: ReactNode; tone?: "sky" | "gold" | "mint"; done?: boolean }) {
  return (
    <div className={`gx-card ${done ? "done" : ""}`}>
      <div className={`gx-tile ${tone}`}>
        {typeof icon === "string" ? <GameIcon name={icon as IconName} size={64} /> : icon}
        {badge !== undefined && <span className="gx-count">{badge}</span>}
      </div>
      <div className="gx-body">
        <div className="gx-card-title">{title}</div>
        {children}
      </div>
    </div>
  );
}
