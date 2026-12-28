import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { FEATURED_SKATERS } from "@snow-me-masti/shared";
import SkaterPreview3D from "./SkaterPreview3D.jsx";

/**
 * 3D skater selector: rotating turntable preview, previous/next arrows,
 * drag-to-rotate and scroll-to-zoom, skater bio and stats, and a confirm
 * button. Used as a modal on the landing flow and inline in the lobby.
 */
export default function SkaterCarousel({
  skaters = FEATURED_SKATERS,
  value,
  onConfirm,
  takenBy = {},
  confirmLabel = "Confirm Skater",
  busy = false,
  currentLabel = "Currently selected",
}) {
  const list = useMemo(() => (skaters && skaters.length > 0 ? skaters : FEATURED_SKATERS), [skaters]);
  const indexOfValue = useCallback(
    (id) => Math.max(0, list.findIndex((entry) => entry.id === id)),
    [list],
  );
  const [index, setIndex] = useState(() => indexOfValue(value));

  useEffect(() => {
    setIndex(indexOfValue(value));
  }, [value, indexOfValue]);

  const skater = list[index] || list[0];
  const owner = takenBy[skater.id] || null;
  const taken = Boolean(owner);
  const isCurrent = skater.id === value;

  const step = useCallback((direction) => {
    setIndex((current) => (current + direction + list.length) % list.length);
  }, [list.length]);

  const handleKey = useCallback((event) => {
    const target = event.target;
    if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    if (event.key === "ArrowLeft") step(-1);
    else if (event.key === "ArrowRight") step(1);
  }, [step]);

  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleKey]);

  if (!skater) return null;

  return (
    <section
      className="skater-carousel"
      style={{ "--skater-color": skater.color, "--skater-accent": skater.accent }}
      aria-label={`Skater selector: ${skater.name}`}
    >
      <div className="sc-stage">
        <SkaterPreview3D skaterId={skater.id} interactive spin />

        <button
          type="button"
          className="sc-arrow sc-arrow-left"
          onClick={() => step(-1)}
          aria-label="Previous skater"
        >
          <ChevronLeft size={22} />
        </button>
        <button
          type="button"
          className="sc-arrow sc-arrow-right"
          onClick={() => step(1)}
          aria-label="Next skater"
        >
          <ChevronRight size={22} />
        </button>

        <span className="sc-count">{index + 1} / {list.length}</span>
        <span className="sc-hint">Drag to rotate · Scroll to zoom</span>

        <div className="sc-dots" role="tablist" aria-label="Pick a skater">
          {list.map((entry, dotIndex) => {
            const takenDot = Boolean(takenBy[entry.id]);
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={dotIndex === index}
                aria-label={`${entry.name}${takenDot ? " (taken)" : ""}`}
                className={`sc-dot ${dotIndex === index ? "sc-dot-active" : ""}`}
                style={{ "--dot-color": entry.color }}
                onClick={() => setIndex(dotIndex)}
              >
                {takenDot ? <Lock size={10} /> : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="sc-info">
        <span className="eyebrow" style={{ color: skater.accent }}>
          {skater.title}
        </span>
        <h3 className="sc-name">{skater.name}</h3>
        <p className="sc-blurb">{skater.blurb}</p>

        <div className="sc-stats" aria-label="Cosmetic-only selection">
          <div className="sc-stat-row">
            <span className="sc-stat-label">Handling</span>
            <span className="sc-stat-track">
              <span className="sc-stat-fill" style={{ width: "100%", background: skater.color }} />
            </span>
            <span className="sc-stat-value">Equal</span>
          </div>
          <p className="sc-blurb" style={{ marginTop: 4 }}>
            Cosmetic only — every skater shares identical max speed, acceleration, grip, turning,
            braking, jumping and air control.
          </p>
        </div>

        <div className="sc-swatches" aria-hidden="true">
          <span style={{ background: skater.color }} />
          <span style={{ background: skater.accent }} />
        </div>

        {taken && !isCurrent && (
          <p className="sc-taken-note" role="status">
            <Lock size={14} /> Taken by <b>{owner.name}</b> in this room — pick another skater.
          </p>
        )}

        <button
          type="button"
          className="btn btn-ice sc-confirm"
          onClick={() => onConfirm?.(skater.id)}
          disabled={busy || (taken && !isCurrent)}
        >
          {taken && !isCurrent ? (
            <><Lock size={16} /> Taken by {owner.name}</>
          ) : isCurrent ? (
            <><Check size={17} /> {currentLabel}</>
          ) : (
            <><Check size={17} /> {confirmLabel}</>
          )}
        </button>

        {isCurrent && (
          <p className="sc-current-note">This skater is locked in for your next race.</p>
        )}
      </div>
    </section>
  );
}
