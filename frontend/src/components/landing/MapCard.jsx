import { useState } from "react";
import { Check, MapPin, Snowflake, Timer } from "lucide-react";
import { DIFFICULTY_LABELS, getTrackGeometry } from "@snow-me-masti/shared";

export const MAP_IMAGES = Object.freeze({
  "summit-to-valley-descent": "/maps/alpine-mountain-rush.jpg",
  "alpine-mountain-rush": "/maps/alpine-mountain-rush.jpg",
  "frozen-lake-challenge": "/maps/frozen-lake-challenge.jpg",
  "snow-forest-adventure": "/maps/snow-forest-adventure.jpg",
  "arctic-blizzard-track": "/maps/arctic-blizzard-extreme.jpg",
  "ice-cave-extreme": "/maps/frozen-lake-challenge.jpg",
});

export const ENVIRONMENT_LABELS = Object.freeze({
  downhill: "Summit-to-valley descent",
  mountain: "Alpine peaks",
  lake: "Frozen lake",
  forest: "Snow forest",
  cave: "Ice cave",
  blizzard: "Arctic blizzard",
});

/**
 * Large photographic map card with name, difficulty, description,
 * environment, lap length, select action and animated selected border.
 */
export default function MapCard({
  map,
  selected = false,
  onSelect,
  disabled = false,
  compact = false,
  selectLabel = "Select Map",
  index = 0,
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = MAP_IMAGES[map.id] || MAP_IMAGES["alpine-mountain-rush"];
  const geometry = getTrackGeometry(map.id);
  const km = (geometry.length / 1000).toFixed(1);
  const env = ENVIRONMENT_LABELS[map.envType] || "Snow trail";
  const isDownhill = map.route === "downhill";
  const sectionCount = map.sections?.length || 0;

  return (
    <article
      className={`map-card ${selected ? "map-card-selected" : ""} ${compact ? "map-card-compact" : ""} ${disabled ? "map-card-disabled" : ""}`.trim()}
      style={{ "--map-index": index, "--map-accent": map.theme?.accent || "#55d6ff" }}
      data-map-id={map.id}
    >
      <div className="map-card-media">
        {!imageFailed ? (
          <img
            src={image}
            alt={`${map.name} — ${env}`}
            loading="lazy"
            draggable="false"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span className="map-card-media-fallback" aria-hidden="true" />
        )}
        <span className="map-card-scrim" aria-hidden="true" />
        <span className={`map-card-difficulty difficulty-${map.difficulty}`}>
          {DIFFICULTY_LABELS[map.difficulty] || map.difficulty}
        </span>
        {selected && (
          <span className="map-card-check" aria-hidden="true">
            <Check size={15} strokeWidth={3} />
          </span>
        )}
      </div>

      <div className="map-card-body">
        <header className="map-card-head">
          <h3>{map.name}</h3>
          <span className="map-card-env"><MapPin size={13} /> {env}</span>
        </header>
        <p className="map-card-desc">{map.tagline}</p>
        {sectionCount > 0 && (
          <div className="map-card-sections" aria-label="Route sections">
            {map.sections.map((section, sectionIndex) => (
              <span key={section.id} className={`map-section-chip difficulty-${section.difficulty}`}>
                <b>{sectionIndex + 1}</b> {section.name}
              </span>
            ))}
          </div>
        )}
        <div className="map-card-meta">
          <span><Snowflake size={13} /> {map.weather?.label || "Snowfall"}</span>
          <span><Timer size={13} /> {km} km {isDownhill ? `run · ${sectionCount} sections` : "lap"}</span>
        </div>
        {onSelect && (
          <button
            type="button"
            className={`map-card-select ${selected ? "map-card-select-active" : ""}`}
            onClick={() => onSelect(map.id)}
            disabled={disabled}
            aria-pressed={selected}
            aria-label={`${selected ? "Selected" : selectLabel}: ${map.name}`}
          >
            {selected ? <><Check size={15} /> Selected</> : selectLabel}
          </button>
        )}
      </div>
    </article>
  );
}
