import { useEffect, useRef, useState } from "react";
import { characterPortrait, mountCharacterPreview } from "@app/game";
import { CATALOG, CONSUMABLES, characterModel, UPGRADES, UPGRADE_COSTS, cosmeticsFor, upgradeSeconds, type CatalogItem, type ConsumableId, type ItemKind, type UpgradeId } from "../lib/catalog";
import { store, useStore } from "../lib/store";

type Tab = "character" | "board" | "upgrades" | "items" | "trail" | "environment";
const TABS: { id: Tab; label: string }[] = [
  { id: "character", label: "Characters" },
  { id: "board", label: "Boards" },
  { id: "upgrades", label: "Upgrades" },
  { id: "items", label: "Items" },
  { id: "trail", label: "Trails" },
  { id: "environment", label: "Worlds" },
];

/**
 * Runner-style shop: characters and outfits, boards with abilities, power-up upgrades and
 * consumables. Everything costs coins earned in play; nothing changes learning or scoring of answers.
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

  // the preview shows the item being looked at, on top of what is equipped
  const previewItem = CATALOG.find((c) => c.id === focus);
  const look = { ...profile.equipped, ...(previewItem && (previewItem.kind === "character" || previewItem.kind === "board") ? { [previewItem.kind]: previewItem.id } : {}) };
  const cos = cosmeticsFor(look);

  return (
    <div className="screen">
      <div className="row spread">
        <button className="btn ghost small" onClick={onBack}>← Back</button>
        <span style={{ color: "var(--brass-500)", fontWeight: 800, fontSize: "1.2em" }}>🪙 {profile.quills}</span>
      </div>
      <h1 style={{ marginBottom: 8 }}>Shop</h1>
      {(tab === "character" || tab === "board") && <Preview key={`${look.character}-${look.board}-${tab}`} model={characterModel(look)} board={tab === "board" ? cos.board : null} />}
      <div className="row" role="tablist" style={{ gap: 6, overflowX: "auto", padding: "8px 0" }}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`btn small ${tab === t.id ? "primary" : "ghost"}`} style={{ whiteSpace: "nowrap" }} onClick={() => { setTab(t.id); setFocus(null); }}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "upgrades" &&
        (Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
          const level = profile.upgrades[id];
          const cost = UPGRADE_COSTS[level];
          return (
            <div key={id} className="card">
              <div className="row spread">
                <div>
                  <strong>{UPGRADES[id].name}</strong>
                  <div className="muted small">{UPGRADES[id].description} · lasts {upgradeSeconds(level)} s</div>
                </div>
                {cost === undefined ? <span className="chip ok">Max</span> : <button className="btn small primary" disabled={profile.quills < cost} onClick={() => pay(cost, { upgrades: { ...profile.upgrades, [id]: level + 1 } })}>{cost} 🪙</button>}
              </div>
              <div className="row" style={{ gap: 4, marginTop: 8 }} aria-label={`Level ${level} of 5`}>
                {[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: i < level ? "var(--teal-500)" : "var(--ink-600)" }} />)}
              </div>
            </div>
          );
        })}

      {tab === "items" &&
        (Object.keys(CONSUMABLES) as ConsumableId[]).map((id) => {
          const c = CONSUMABLES[id];
          return (
            <div key={id} className="card row spread">
              <div>
                <strong>{c.name}</strong>
                <div className="muted small">{c.description}</div>
                <div className="small">You have {profile.consumables[id]}</div>
              </div>
              <button className="btn small primary" disabled={profile.quills < c.price} onClick={() => pay(c.price, { consumables: { ...profile.consumables, [id]: profile.consumables[id] + c.amount } })}>{c.price} 🪙</button>
            </div>
          );
        })}

      {(["character", "board", "trail", "environment"] as ItemKind[]).includes(tab as ItemKind) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
          {CATALOG.filter((c) => c.kind === tab).map((item) => {
            const isEquipped = profile.equipped[item.kind] === item.id;
            const has = owned.has(item.id);
            return (
              <div key={item.id} className="card" style={{ margin: 0, outline: focus === item.id ? "2px solid var(--brass-500)" : undefined, cursor: "pointer" }} onClick={() => setFocus(item.id)}>
                {item.model ? <Portrait model={item.model} swatch={item.swatch} /> : <div style={{ height: 54, borderRadius: 12, background: item.swatch, border: "2px solid var(--ink-600)", marginBottom: 8, boxShadow: "inset 0 -6px 0 #0003" }} />}
                <strong className="small">{item.name}</strong>
                <div className="muted small" style={{ minHeight: 34 }}>{item.description}</div>
                {isEquipped ? (
                  <span className="chip ok">Equipped</span>
                ) : has ? (
                  <button className="btn small teal block" onClick={(e) => { e.stopPropagation(); equip(item); }}>Equip</button>
                ) : (
                  <button className="btn small primary block" data-sfx="buy" disabled={profile.quills < item.price} onClick={(e) => { e.stopPropagation(); void buy(item); }}>{item.price} 🪙</button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 12 }}>Earn coins by running, answering correctly and unlocking achievements. Shop items only change your run; they never change questions, hints or your mastery.</p>
    </div>
  );
}

const modelUrl = (model: string) => `${import.meta.env.BASE_URL}assets/characters/${model}.glb`;

function Preview({ model, board }: { model: string; board: string | null | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // remounted by the parent's key when the look changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (ref.current ? mountCharacterPreview(ref.current, modelUrl(model), board) : undefined), []);
  return <canvas ref={ref} style={{ width: "100%", height: 230, display: "block", borderRadius: 20, background: "radial-gradient(circle at 50% 38%, #4d5a9a, #1b2140 70%)", boxShadow: "inset 0 -10px 30px #0006" }} aria-label="Character preview" />;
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
    <div style={{ height: 96, borderRadius: 14, marginBottom: 8, background: `radial-gradient(circle at 50% 70%, ${swatch}, #1b2140 75%)`, display: "grid", placeItems: "center", overflow: "hidden" }}>
      {src && <img src={src} alt="" style={{ height: 104, marginTop: 8 }} />}
    </div>
  );
}
