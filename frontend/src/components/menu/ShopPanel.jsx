import { useCallback, useEffect, useState } from "react";
import { Check, Coins, Lock, ShoppingBag, Sparkles } from "lucide-react";
import { SHOP_ITEMS, SHOP_SLOTS } from "@snow-me-masti/shared";
import { apiRoutes } from "../../lib/api.js";
import { useGameStore } from "../../store/useGameStore.js";
import { useToast } from "../../hooks/useToast.js";
import { gameAudio } from "../../audio/engine.js";

function swatches(item) {
  const colors = item.colors ? [item.colors.primary, item.colors.secondary, item.colors.glow].filter(Boolean) : [];
  if (item.effect) return ["#f8fafc", "#7dd3fc", "#a78bfa"];
  if (item.kind) return ["#fde68a", "#fb923c", "#38bdf8"];
  return colors.length ? colors : ["#cbd5e1", "#94a3b8"];
}

export default function ShopPanel() {
  const token = useGameStore((state) => state.token);
  const account = useGameStore((state) => state.account);
  const buyItem = useGameStore((state) => state.buyItem);
  const equipItem = useGameStore((state) => state.equipItem);
  const { notify } = useToast();
  const [shop, setShop] = useState(null);
  const [activeSlot, setActiveSlot] = useState("outfit");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setShop(await apiRoutes.shop());
    } catch (err) {
      setError(err?.message || "Could not load the shop.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, token]);

  async function handleBuy(item) {
    if (!token) {
      notify("Sign in from the Profile panel to buy and equip style items.", "info");
      return;
    }
    setBusyId(item.id);
    try {
      const result = await buyItem(item.id);
      gameAudio.ui("purchase");
      notify(`${item.name} unlocked!${result.unlockedAchievements?.length ? " New achievement earned." : ""}`, "success");
      await load();
    } catch (err) {
      gameAudio.ui("error");
      notify(err?.message || "Purchase failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(item) {
    if (!token) {
      notify("Sign in from the Profile panel to equip style items.", "info");
      return;
    }
    setBusyId(item.id);
    try {
      await equipItem(item.id);
      gameAudio.ui("equip");
      notify(`${item.name} equipped.`, "success");
      await load();
    } catch (err) {
      notify(err?.message || "Could not equip that item.", "error");
    } finally {
      setBusyId(null);
    }
  }

  const signedIn = Boolean(shop?.signedIn);
  const coins = Number(shop?.coins ?? account?.profile?.coins ?? 0);
  const items = shop?.items || SHOP_ITEMS.map((item) => ({
    ...item,
    owned: Boolean(item.default || item.price === 0),
    equipped: false,
  }));
  const visible = items.filter((item) => item.slot === activeSlot);

  return (
    <div className="shop-panel">
      <div className="shop-head">
        <div className="shop-wallet">
          <span className="wallet-coins"><Coins size={17} /> <strong>{coins}</strong> coins</span>
          <span className="signed-pill">
            {signedIn ? `Equipped items apply to your next race` : "Browsing as guest — sign in to buy & equip"}
          </span>
        </div>
        <div className="shop-tabs" role="tablist" aria-label="Shop categories">
          {SHOP_SLOTS.map((slot) => {
            const slotItems = items.filter((item) => item.slot === slot);
            const equippedCount = slotItems.filter((item) => item.equipped).length;
            return (
              <button
                key={slot}
                type="button"
                role="tab"
                aria-selected={activeSlot === slot}
                className={`shop-tab ${activeSlot === slot ? "shop-tab-active" : ""}`}
                onClick={() => setActiveSlot(slot)}
              >
                {shop?.slots?.[slot] || slot}
                {signedIn && equippedCount > 0 && <span className="shop-tab-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="empty-state empty-state-error" role="alert">
          <ShoppingBag size={26} />
          <h3>Shop unavailable</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={load}>Try again</button>
        </div>
      )}
      {loading && !shop && !error && <p className="panel-hint">Loading the style shop…</p>}

      {!error && (
        <div className="shop-grid">
          {visible.map((item) => {
            const affordable = coins >= item.price;
            const isBusy = busyId === item.id;
            const [c1, c2, c3] = swatches(item);
            return (
              <article key={item.id} className={`shop-item ${item.equipped ? "shop-item-equipped" : ""}`}>
                <div className="shop-item-preview" style={{ "--c1": c1, "--c2": c2, "--c3": c3 }}>
                  <span className="shop-item-orb" />
                  <span className="shop-item-swatches">
                    {[c1, c2, c3].map((color, index) => (
                      <i key={index} style={{ background: color }} />
                    ))}
                  </span>
                  {item.equipped && <span className="shop-equipped-badge"><Check size={12} /> Equipped</span>}
                </div>
                <div className="shop-item-body">
                  <div className="shop-item-title">
                    <h3>{item.name}</h3>
                    {item.price === 0 ? <span className="shop-price shop-price-free">Free</span> : <span className="shop-price"><Coins size={13} /> {item.price}</span>}
                  </div>
                  <p>{item.blurb}</p>
                  {item.default && <span className="shop-note">Starter item — always owned</span>}
                </div>
                <div className="shop-item-actions">
                  {item.equipped ? (
                    <button type="button" className="btn btn-mint btn-small btn-block" disabled>
                      <Check size={15} /> Equipped
                    </button>
                  ) : item.owned ? (
                    <button
                      type="button"
                      className="btn btn-ice btn-small btn-block"
                      onClick={() => handleEquip(item)}
                      disabled={isBusy}
                    >
                      <Sparkles size={15} /> {isBusy ? "Equipping…" : "Equip"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-coral btn-small btn-block"
                      onClick={() => handleBuy(item)}
                      disabled={isBusy || (signedIn && !affordable)}
                    >
                      {!signedIn ? <Lock size={14} /> : <Coins size={14} />}
                      {isBusy ? "Buying…" : !signedIn ? "Sign in to buy" : affordable ? `Buy for ${item.price}` : `Need ${item.price - coins} more coins`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
