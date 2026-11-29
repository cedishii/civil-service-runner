import { CATALOG, type CatalogItem } from "../lib/catalog";
import { store, useStore } from "../lib/store";

/** Cosmetics only, bought with quills earned in play. No real money, no learning advantages. */
export function Shop({ onBack }: { onBack: () => void }) {
  const profile = useStore((s) => s.profile);
  const owned = new Set(profile.inventory);
  const buy = (item: CatalogItem) => {
    if (owned.has(item.id) || profile.quills < item.price) return;
    void store.updateProfile({ quills: profile.quills - item.price, inventory: [...profile.inventory, item.id] });
  };
  const equip = (item: CatalogItem) => void store.updateProfile({ equipped: { ...profile.equipped, [item.kind]: item.id } });
  const equippedId = (kind: CatalogItem["kind"]) => profile.equipped[kind];

  return (
    <div className="screen">
      <div className="row spread">
        <button className="btn ghost small" onClick={onBack}>← Back</button>
        <span style={{ color: "var(--brass-500)", fontWeight: 800 }}>✒ {profile.quills}</span>
      </div>
      <h1>Shop</h1>
      <p className="muted small">Cosmetics only. They change how your run looks, never how you score or learn.</p>
      {(["character", "trail", "environment"] as const).map((kind) => (
        <div key={kind}>
          <h2 style={{ textTransform: "capitalize" }}>{kind}s</h2>
          {CATALOG.filter((c) => c.kind === kind).map((item) => (
            <div key={item.id} className="card row spread">
              <div className="row">
                <span style={{ width: 28, height: 28, borderRadius: 8, background: item.swatch, display: "inline-block", border: "2px solid var(--ink-600)" }} />
                <div>
                  <strong>{item.name}</strong>
                  <div className="muted small">{item.price ? `${item.price} ✒` : "Free"}</div>
                </div>
              </div>
              {equippedId(kind) === item.id ? (
                <span className="chip ok">Equipped</span>
              ) : owned.has(item.id) ? (
                <button className="btn small teal" onClick={() => equip(item)}>Equip</button>
              ) : (
                <button className="btn small primary" disabled={profile.quills < item.price} onClick={() => buy(item)}>Buy</button>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
