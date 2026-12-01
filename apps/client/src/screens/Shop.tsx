import { useEffect, useRef, useState } from "react";
import { characterPortrait, mountCharacterPreview } from "@app/game";
import { CATALOG, CONSUMABLES, RARITY_LABEL, characterModel, UPGRADES, UPGRADE_COSTS, cosmeticsFor, upgradeSeconds, type CatalogItem, type ConsumableId, type ItemKind, type UpgradeId } from "../lib/catalog";
import { store, useStore } from "../lib/store";
import { CurrencyBar, PriceButton, Segments, SheetTabs, SheetTitle, TileCard } from "../components/GameUI";
import type { IconName } from "../components/GameIcon";

type Tab = "character" | "board" | "upgrades" | "boosts" | "collections";
const TABS: { id: Tab; label: string }[] = [
  { id: "character", label: "Runners" },
  { id: "board", label: "Boards" },
  { id: "upgrades", label: "Upgrades" },
  { id: "boosts", label: "Boosts" },
  { id: "collections", label: "More" },
];
const UPGRADE_ICON: Record<UpgradeId, IconName> = { magnet: "magnet", double: "double" };
const BOOST_ICON: Record<ConsumableId, IconName> = { boardRides: "board", headStart: "shield", scoreBooster: "rocket" };

/**
 * The shop as a game sheet: a big preview of the selected look with one clear action, a grid to
 * pick from, upgrade cards with level bars, boosts, and tabs along the bottom. Everything costs coins
 * earned in play; nothing changes questions, hints or mastery.
 */
export function Shop({ onBack }: { onBack: () => void }) {
  const profile = useStore((s) => s.profile);
  const [tab, setTab] = useState<Tab>("character");
  const [focus, setFocus] = useState<string | null>(null);
  const owned = new Set(profile.inventory);

  const pay = async (price: number, patch: Parameters<typeof store.updateProfile>[0]) => {
    if (profile.quills < price) return;
    await store.updateProfile({ ...patch, quills: profile.quills - price });
  };
  const buy = (item: CatalogItem) => !owned.has(item.id) && pay(item.price, { inventory: [...profile.inventory, item.id], equipped: { ...profile.equipped, [item.kind]: item.id } });
  const equip = (item: CatalogItem) => void store.updateProfile({ equipped: { ...profile.equipped, [item.kind]: item.id } });

  const kind: ItemKind | null = tab === "character" || tab === "board" ? tab : null;
  const ORDER = { common: 0, rare: 1, epic: 2, legendary: 3, classic: 4 } as const;
  const items = kind ? CATALOG.filter((c) => c.kind === kind).sort((a, b) => (a.rarity ? ORDER[a.rarity] : 0) - (b.rarity ? ORDER[b.rarity] : 0) || a.price - b.price) : [];
  const selected = CATALOG.find((c) => c.id === focus && c.kind === kind) ?? CATALOG.find((c) => kind && c.id === profile.equipped[kind]) ?? items[0];
  // the preview shows the item being looked at, on top of what is equipped
  const look = { ...profile.equipped, ...(selected && kind ? { [kind]: selected.id } : {}) };
  const cos = cosmeticsFor(look);

  return (
    <div className="gx-sheet">
      <CurrencyBar />
      <SheetTitle>Shop</SheetTitle>

      {kind && selected && (
        <>
          <div className="gx-hero">
            <div className="gx-title" style={{ paddingBottom: 0 }}>
              <div className="gx-card-title" style={{ fontSize: "1.6em", color: "#3a4fd6", textTransform: "none" }}>{selected.name}</div>
              <div className="gx-sub" style={{ fontSize: "0.9em" }}>{selected.description}</div>
              {selected.rarity && (
                <div className="char-tags">
                  <span className={`rarity ${selected.rarity}`}>{RARITY_LABEL[selected.rarity]}</span>
                  {selected.vibe && <span className="vibe">{selected.vibe}</span>}
                </div>
              )}
            </div>
            <Preview key={`${look.character}-${look.board}-${tab}`} model={characterModel(look)} board={tab === "board" ? cos.board : null} gesture={tab === "character" ? CATALOG.find((c) => c.id === look.character)?.gesture : undefined} />
          </div>
          <ItemAction item={selected} equipped={profile.equipped[selected.kind] === selected.id} has={owned.has(selected.id)} coins={profile.quills} onBuy={() => void buy(selected)} onEquip={() => equip(selected)} />
          <div className="gx-grid">
            {items.map((item) => {
              const isEquipped = profile.equipped[item.kind] === item.id;
              const has = owned.has(item.id);
              return (
                <button key={item.id} className={`gx-item ${selected.id === item.id ? "sel" : ""} ${item.rarity ? `r-${item.rarity}` : ""}`} data-sfx="select" onClick={() => setFocus(item.id)} aria-label={item.name}>
                  {item.model ? <Portrait model={item.model} swatch={item.swatch} /> : <BoardShape color={item.swatch} />}
                  <span className="gx-name">{item.name}</span>
                  <span className={`gx-tag ${isEquipped ? "eq" : has ? "own" : ""}`}>{isEquipped ? "On" : has ? "Owned" : item.price}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === "upgrades" && (
        <>
          <div className="gx-sub" style={{ textAlign: "center", padding: "0 20px" }}>Upgrades make your power-ups last longer, for good.</div>
          {(Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
            const level = profile.upgrades[id];
            const cost = UPGRADE_COSTS[level];
            return (
              <TileCard key={id} icon={UPGRADE_ICON[id]} title={`${UPGRADES[id].name} upgrade`}>
                <div className="gx-desc">{UPGRADES[id].description}</div>
                <Segments level={level} max={5} value={`${upgradeSeconds(level)}s`} />
                {cost === undefined ? <span className="gx-done">Maxed out</span> : <PriceButton price={cost} disabled={profile.quills < cost} onClick={() => void pay(cost, { upgrades: { ...profile.upgrades, [id]: level + 1 } })} />}
              </TileCard>
            );
          })}
        </>
      )}

      {tab === "boosts" && (
        <>
          <div className="gx-sub" style={{ textAlign: "center", padding: "0 20px" }}>Boosts are used up when you run, so stock up.</div>
          {(Object.keys(CONSUMABLES) as ConsumableId[]).map((id) => {
            const c = CONSUMABLES[id];
            return (
              <TileCard key={id} icon={BOOST_ICON[id]} tone="gold" badge={profile.consumables[id]} title={c.name}>
                <div className="gx-desc">{c.description}</div>
                <PriceButton price={c.price} disabled={profile.quills < c.price} onClick={() => void pay(c.price, { consumables: { ...profile.consumables, [id]: profile.consumables[id] + c.amount } })} />
              </TileCard>
            );
          })}
        </>
      )}

      {tab === "collections" &&
        (["trail", "environment"] as ItemKind[]).map((k) => (
          <div key={k}>
            <div className="gx-sub" style={{ textAlign: "center", marginTop: 10 }}>{k === "trail" ? "Trails" : "Worlds"}</div>
            {CATALOG.filter((c) => c.kind === k).map((item) => {
              const isEquipped = profile.equipped[item.kind] === item.id;
              const has = owned.has(item.id);
              return (
                <TileCard key={item.id} icon={<div style={{ width: 60, height: 60, borderRadius: 14, background: item.swatch, border: "3px solid #fff" }} />} tone="mint" title={item.name} done={isEquipped}>
                  <div className="gx-desc">{item.description}</div>
                  <ItemAction item={item} equipped={isEquipped} has={has} coins={profile.quills} onBuy={() => void buy(item)} onEquip={() => equip(item)} compact />
                </TileCard>
              );
            })}
          </div>
        ))}

      <p className="gx-desc" style={{ textAlign: "center", padding: "8px 20px" }}>Earn coins by running, answering correctly and claiming achievements.</p>
      <SheetTabs tabs={TABS} active={tab} onChange={(t) => { setTab(t); setFocus(null); }} onClose={onBack} />
    </div>
  );
}

function ItemAction({ item, equipped, has, coins, onBuy, onEquip, compact }: { item: CatalogItem; equipped: boolean; has: boolean; coins: number; onBuy: () => void; onEquip: () => void; compact?: boolean }) {
  const cls = compact ? "" : " gx-action";
  if (equipped) return <button className={`gx-buy${cls}`} disabled style={{ filter: "none", background: "linear-gradient(180deg,#ffd08a,#ff9a2e)", borderColor: "#a85a00" }}>Equipped</button>;
  if (has) return <button className={`gx-buy${cls}`} data-sfx="select" onClick={onEquip}>Equip</button>;
  return (
    <div className={compact ? "" : "gx-action"} style={compact ? undefined : { display: "block" }}>
      <PriceButton price={item.price} disabled={coins < item.price} onClick={onBuy} />
    </div>
  );
}

/** a board drawn as a board: a tilted deck with a stripe and a soft shadow */
function BoardShape({ color }: { color: string }) {
  return (
    <div style={{ height: 100, display: "grid", placeItems: "center" }}>
      <div style={{ width: 36, height: 84, borderRadius: 18, transform: "rotate(-24deg)", background: `linear-gradient(90deg, transparent 42%, #ffffff66 42% 58%, transparent 58%), ${color}`, border: "3px solid #1a2350", boxShadow: "6px 8px 0 #1a235033, inset 0 4px 0 #fff6" }} />
    </div>
  );
}

const modelUrl = (model: string) => `${import.meta.env.BASE_URL}assets/characters/${model}.glb`;

function Preview({ model, board, gesture }: { model: string; board: string | null | undefined; gesture?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // remounted by the parent's key when the look changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (ref.current ? mountCharacterPreview(ref.current, modelUrl(model), board, gesture) : undefined), []);
  return <canvas ref={ref} style={{ width: "100%", height: 250, display: "block" }} aria-label="Character preview" />;
}

function Portrait({ model, swatch }: { model: string; swatch: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void characterPortrait(modelUrl(model)).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [model]);
  return (
    <div style={{ width: 92, height: 100, borderRadius: 18, background: `radial-gradient(circle at 50% 75%, ${swatch}88, transparent 70%)`, display: "grid", placeItems: "end center", overflow: "hidden" }}>
      {src && <img src={src} alt="" style={{ height: 104 }} />}
    </div>
  );
}
