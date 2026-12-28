import { useMemo, useState } from "react";
import { MAPS, FEATURED_MAP_IDS, FEATURED_MAPS } from "@snow-me-masti/shared";
import MapCard from "./MapCard.jsx";

/**
 * Renders the four headline map cards (including the five-section Summit to
 * Valley Descent) plus expandable bonus trails so every server map is reachable.
 */
export default function MapPicker({
  value,
  onChange,
  disabled = false,
  compact = false,
  selectLabel = "Select Map",
  disabledLabel = "Host only",
}) {
  const bonusMaps = useMemo(
    () => MAPS.filter((map) => !FEATURED_MAP_IDS.includes(map.id)),
    [],
  );
  const [showBonus, setShowBonus] = useState(() => bonusMaps.some((map) => map.id === value));
  const bonusVisible = showBonus || bonusMaps.some((map) => map.id === value);

  return (
    <div className={`map-picker ${compact ? "map-picker-compact" : ""}`.trim()}>
      <div className="map-picker-grid" role="group" aria-label="Choose a trail">
        {FEATURED_MAPS.map((map, index) => (
          <MapCard
            key={map.id}
            map={map}
            index={index}
            selected={map.id === value}
            onSelect={onChange}
            disabled={disabled}
            compact={compact}
            selectLabel={disabled ? disabledLabel : selectLabel}
          />
        ))}
      </div>

      {bonusMaps.length > 0 && (
        <div className="map-picker-bonus">
          {bonusVisible ? (
            <div className="map-picker-bonus-list">
              {bonusMaps.map((map, index) => (
                <MapCard
                  key={map.id}
                  map={map}
                  index={FEATURED_MAPS.length + index}
                  selected={map.id === value}
                  onSelect={onChange}
                  disabled={disabled}
                  compact
                  selectLabel={disabled ? disabledLabel : selectLabel}
                />
              ))}
              {!bonusMaps.some((map) => map.id === value) && (
                <button
                  type="button"
                  className="lp-text-btn"
                  onClick={() => setShowBonus(false)}
                >
                  Hide bonus trails
                </button>
              )}
            </div>
          ) : (
            <button type="button" className="lp-bonus-toggle" onClick={() => setShowBonus(true)}>
              <span>More trails · {bonusMaps.length} bonus environments</span>
              {bonusMaps.map((map) => map.name).join(" · ")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
