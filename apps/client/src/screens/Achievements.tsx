import { useState } from "react";
import { ACHIEVEMENTS, achievementProgress, claim, isClaimed } from "../lib/achievements";
import { useStore } from "../lib/store";
import { CurrencyBar, Progress, SheetTabs, SheetTitle, TileCard } from "../components/GameUI";
import { GameIcon, type IconName } from "../components/GameIcon";

const ICON: Record<string, IconName> = {
  "first-run": "runner",
  "run-1km": "medal",
  "run-3km": "trophy",
  guardian: "shield",
  "answer-50": "brain",
  "answer-500": "brain",
  "streak-3": "flame",
  "streak-7": "flame",
  "master-topic": "star",
  "first-import": "book",
};
type Tab = "game" | "learning";

/** Numbers in a description stand out ("Run <b>1,000</b> m in one run"). */
function Highlight({ text }: { text: string }) {
  return <>{text.split(/(\d[\d,]*)/).map((part, i) => (/^\d/.test(part) ? <b key={i}>{part}</b> : part))}</>;
}

/**
 * Achievements as a game sheet: a medallion, the goal, a progress bar with the count, the reward,
 * and a Claim button once it's earned. Running and studying goals have their own tabs.
 */
export function Achievements({ onBack, onShop }: { onBack: () => void; onShop: () => void }) {
  const profile = useStore((s) => s.profile);
  const [tab, setTab] = useState<Tab>("game");
  const progress = achievementProgress();
  const pending = (t: Tab) => ACHIEVEMENTS.filter((a) => a.track === t && profile.achievements[a.id] && !isClaimed(a.id)).length;
  // ready to claim first, then in progress, then done
  const order = (id: string) => (profile.achievements[id] ? (isClaimed(id) ? 2 : 0) : 1);
  const list = ACHIEVEMENTS.filter((a) => a.track === tab).sort((a, b) => order(a.id) - order(b.id));

  return (
    <div className="gx-sheet">
      <CurrencyBar />
      <SheetTitle sub={<button className="btn small ghost" onClick={onShop} style={{ marginTop: 4 }}>Spend coins in the Shop</button>}>Achievements</SheetTitle>
      {list.map((a) => {
        const [cur, target] = progress[a.id] ?? [0, 1];
        const unlocked = !!profile.achievements[a.id];
        const claimed = unlocked && isClaimed(a.id);
        return (
          <TileCard key={a.id} icon={ICON[a.id] ?? "star"} tone={claimed ? "mint" : unlocked ? "gold" : "sky"} title={a.title} done={claimed}>
            <div className="gx-desc"><Highlight text={a.description} /></div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div style={{ flex: 1 }}>
                {unlocked && !claimed ? (
                  <button className="gx-claim" data-sfx="buy" onClick={() => void claim(a.id)}>Claim award</button>
                ) : (
                  <Progress value={unlocked ? target : cur} max={target} label={claimed ? "Completed" : undefined} />
                )}
              </div>
              <span className="gx-pill" style={{ background: "#2b386e" }}>+{a.reward} <GameIcon name="coin" size={22} /></span>
            </div>
          </TileCard>
        );
      })}
      <SheetTabs tabs={[{ id: "game", label: "Running" }, { id: "learning", label: "Studying" }]} active={tab} onChange={setTab} onClose={onBack} badges={{ game: pending("game"), learning: pending("learning") }} />
    </div>
  );
}
