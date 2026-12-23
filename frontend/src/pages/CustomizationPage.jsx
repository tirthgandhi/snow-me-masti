import { useState } from "react";
import { ArrowLeft, Check, Palette, RotateCcw, Save, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import PreviewScene from "../game/PreviewScene.jsx";
import { api } from "../services/api.js";
import { characters, DEMO_MODE, sleds } from "../data/game-data.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../stores/useGameStore.js";
import { Badge, Button, GlassCard, PageHeading } from "../components/ui.jsx";

const colors = ["#55c7f7", "#fb756c", "#b58cff", "#62d6b5", "#f6b54c", "#eaf5ff", "#ff8db7", "#9acc6b"];
const outfits = ["Aurora suit", "Powder pro", "Alpine shell", "Night rider"];
const accessories = ["Trail scarf", "Snow goggles", "Comet trail", "Aurora pin"];

export default function CustomizationPage({ kind = "character" }) {
  const isCharacter = kind === "character";
  const customization = useGameStore((state) => state.customization);
  const setCustomization = useGameStore((state) => state.setCustomization);
  const { notify } = useToast();
  const [saving, setSaving] = useState(false);
  const selectedCharacter = characters.find((item) => item.id === customization.character) || characters[0];
  const selectedSled = sleds.find((item) => item.id === customization.sled) || sleds[0];

  async function save() {
    setSaving(true);
    try {
      if (DEMO_MODE) {
        notify("Loadout saved for this preview session.", "success");
      } else {
        await api.patch("/players/customization", {
          characterModel: customization.character,
          outfit: customization.outfit,
          accessories: customization.accessories,
          sledModel: customization.sled,
          sledColor: customization.color,
        });
        notify("Your loadout is saved.", "success");
      }
    } catch (error) {
      notify(error.response?.data?.message || "Customization API isn't connected yet.", "error");
    } finally {
      setSaving(false);
    }
  }

  function toggleAccessory(accessory) {
    const next = customization.accessories.includes(accessory)
      ? customization.accessories.filter((item) => item !== accessory)
      : [...customization.accessories, accessory];
    setCustomization({ accessories: next });
  }

  return (
    <div className="page-container">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Back to base camp</Link>
      <PageHeading
        eyebrow="YOUR RIDER. YOUR RULES."
        title={isCharacter ? "Show them your style." : "Make the sled yours."}
        description={isCharacter ? "Build a look that feels like you before you drop in." : "A little color. A better line. Find your signature sled."}
        action={<Badge tone="blue">{DEMO_MODE ? "PREVIEW LOADOUT" : "CUSTOMIZATION"}</Badge>}
      />
      <div className="customize-layout">
        <div className="customize-preview-column">
          <GlassCard className="customize-preview-card">
            <div className="preview-card-top"><span><Sparkles size={15} /> LIVE PREVIEW</span><span>DRAG TO ROTATE</span></div>
            <div className="preview-canvas"><PreviewScene kind={isCharacter ? "character" : "sled"} color={customization.color} character={customization.character} sled={customization.sled === "tube" ? "tube" : "racing"} /></div>
            <div className="preview-caption"><div><span className="eyebrow">{isCharacter ? "YOUR RIDER" : "YOUR RIDE"}</span><h2>{isCharacter ? selectedCharacter.name : selectedSled.name}</h2></div><span className="preview-color-chip" style={{ backgroundColor: customization.color }} aria-label={`Selected color ${customization.color}`} /></div>
          </GlassCard>
          <div className="customize-preview-note"><RotateCcw size={14} /> Interactive 3D preview · GLB assets can be connected later</div>
        </div>
        <div className="customize-options">
          <GlassCard className="customize-panel">
            <div className="customize-panel-heading"><div><p className="eyebrow">{isCharacter ? "01 / PICK YOUR RIDER" : "01 / CHOOSE YOUR SLED"}</p><h2>{isCharacter ? "Choose your character" : "Choose your ride"}</h2></div><span className="selection-count">{isCharacter ? "06" : "08"} OPTIONS</span></div>
            <div className={`option-card-grid ${isCharacter ? "" : "option-card-grid-sled"}`}>
              {(isCharacter ? characters : sleds).map((item, index) => {
                const selected = isCharacter ? customization.character === item.id : customization.sled === item.id;
                return (
                  <button
                    className={`cosmetic-option ${selected ? "cosmetic-option-selected" : ""}`}
                    key={item.id}
                    onClick={() => setCustomization(isCharacter ? { character: item.id, color: item.color } : { sled: item.id, color: item.color })}
                  >
                    <span className={`cosmetic-option-art cosmetic-art-${index % 6}`} style={{ "--item-color": item.color }}>
                      {isCharacter ? <span className="tiny-rider"><i /><b /></span> : <span className="tiny-sled"><i /></span>}
                    </span>
                    <span className="cosmetic-option-label"><b>{item.name}</b><small>{item.detail}</small></span>
                    <span className="cosmetic-check">{selected && <Check size={13} />}</span>
                  </button>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard className="customize-panel">
            <div className="customize-panel-heading"><div><p className="eyebrow">02 / MAKE IT YOURS</p><h2>{isCharacter ? "Color & outfit" : "Pick your color"}</h2></div><Palette size={18} /></div>
            <div className="color-picker" role="group" aria-label="Choose a color">
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`color-swatch ${customization.color.toLowerCase() === color.toLowerCase() ? "color-swatch-selected" : ""}`}
                  style={{ backgroundColor: color }}
                  aria-label={`Choose ${color}`}
                  aria-pressed={customization.color.toLowerCase() === color.toLowerCase()}
                  onClick={() => setCustomization({ color })}
                >
                  {customization.color.toLowerCase() === color.toLowerCase() && <Check size={14} />}
                </button>
              ))}
            </div>
            {isCharacter && (
              <>
                <label className="field-label outfit-label" htmlFor="outfit">Outfit</label>
                <div className="outfit-choices">
                  {outfits.map((outfit) => <button key={outfit} type="button" className={customization.outfit === outfit ? "outfit-choice outfit-choice-active" : "outfit-choice"} onClick={() => setCustomization({ outfit })}>{outfit}</button>)}
                </div>
                <label className="field-label outfit-label">Accessories</label>
                <div className="accessory-choices">
                  {accessories.map((accessory) => {
                    const selected = customization.accessories.includes(accessory);
                    return <button key={accessory} type="button" className={selected ? "accessory-chip accessory-chip-active" : "accessory-chip"} onClick={() => toggleAccessory(accessory)}>{selected && <Check size={12} />}{accessory}</button>;
                  })}
                </div>
              </>
            )}
          </GlassCard>
          <div className="customize-save-row">
            {DEMO_MODE && <span className="demo-mode-note">Preview changes stay in this tab.</span>}
            <Button size="large" onClick={save} loading={saving}><Save size={16} /> Save loadout</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
