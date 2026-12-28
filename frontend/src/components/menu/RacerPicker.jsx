import { Check } from "lucide-react";
import { SKATERS, SLEDS } from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import { useGameStore } from "../../store/useGameStore.js";

/** Compact skater + sled selector stored on this device (sent when creating a room). */
export default function RacerPicker({ compact = false }) {
  const skaterId = useGameStore((state) => state.skaterId);
  const sledId = useGameStore((state) => state.sledId);
  const setSkaterId = useGameStore((state) => state.setSkaterId);
  const setSledId = useGameStore((state) => state.setSledId);

  return (
    <div className={`racer-picker ${compact ? "racer-picker-compact" : ""}`}>
      <div className="picker-block">
        <span className="field-label">Skater</span>
        <div className="picker-skaters" role="group" aria-label="Choose your skater">
          {SKATERS.map((skater) => {
            const active = skater.id === skaterId;
            return (
              <button
                key={skater.id}
                type="button"
                className={`picker-skater ${active ? "picker-active" : ""}`}
                style={{ "--skater-color": skater.color }}
                onClick={() => setSkaterId(skater.id)}
                aria-pressed={active}
                title={`${skater.name} — ${skater.title}: ${skater.blurb}`}
              >
                <SkaterAvatar skaterId={skater.id} size={compact ? 30 : 36} />
                <span>{skater.name}</span>
                {active && <Check size={12} strokeWidth={3} className="picker-check" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="picker-block">
        <span className="field-label">Sled</span>
        <div className="picker-sleds" role="group" aria-label="Choose your sled">
          {SLEDS.map((sled) => {
            const active = sled.id === sledId;
            return (
              <button
                key={sled.id}
                type="button"
                className={`picker-sled ${active ? "picker-active" : ""}`}
                onClick={() => setSledId(sled.id)}
                aria-pressed={active}
                title={`${sled.title}: ${sled.blurb}`}
              >
                <span className="sled-swatch" style={{ background: sled.color }} />
                <span className="picker-sled-text">
                  <strong>{sled.name}</strong>
                  <small>{sled.title}</small>
                </span>
                {active && <Check size={13} strokeWidth={3} className="picker-check" />}
              </button>
            );
          })}
        </div>
      </div>

      <p className="racer-picker-note">
        Cosmetic only — every skater and sled shares identical speed, acceleration, grip and handling.
      </p>
    </div>
  );
}
