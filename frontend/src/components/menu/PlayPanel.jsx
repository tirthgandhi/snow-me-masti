import { useState } from "react";
import {
  Compass,
  Flag,
  Map as MapIcon,
  Play,
  Rocket,
  Timer,
  Trophy,
  UserRound,
  Zap,
} from "lucide-react";
import {
  DIFFICULTY_LABELS,
  GAME_MODES,
  MAPS,
  SKATER_BY_ID,
  SKATERS,
  getMapById,
} from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import RacerPicker from "./RacerPicker.jsx";
import { useGameStore } from "../../store/useGameStore.js";
import { useRaceLauncher } from "./useRaceLauncher.js";

const MODE_CARDS = [
  { id: "quick", icon: Zap, tone: "coral", detail: "5 bot rivals · ranked · 2 laps" },
  { id: "trial", icon: Timer, tone: "ice", detail: "Solo time attack · ranked · 1 lap" },
  { id: "practice", icon: Compass, tone: "mint", detail: "Free ride · no timer · unranked" },
];

export default function PlayPanel({ selectedMapId, onSelectMap, onOpenMultiplayer }) {
  const launcher = useRaceLauncher();
  const skaterId = useGameStore((state) => state.skaterId);
  const skater = SKATER_BY_ID[skaterId] || SKATERS[0];
  const map = getMapById(selectedMapId) || MAPS[0];
  const [startingMode, setStartingMode] = useState(null);
  const [laps, setLaps] = useState(2);

  const isDownhill = map.route === "downhill";

  async function launch(mode) {
    if (launcher.submitting || startingMode) return;
    setStartingMode(mode);
    const lapCount = isDownhill ? 1 : mode === "trial" ? 1 : mode === "practice" ? map.laps : laps;
    try {
      await launcher.startSolo(mode, { mapId: map.id, laps: lapCount });
    } finally {
      setStartingMode(null);
    }
  }

  return (
    <div className="play-panel-content">
      <section className="panel-section identity-row">
        <div className="identity-preview" style={{ "--skater-color": skater.color }}>
          <SkaterAvatar skaterId={skater.id} size={56} />
          <div>
            <strong>{skater.name}</strong>
            <span>{skater.title} · {skater.blurb}</span>
          </div>
        </div>
        {launcher.isAccount ? (
          <span className="signed-pill">Racing as <b>{launcher.racerName}</b></span>
        ) : (
          <label className="field name-field">
            <span className="field-label"><UserRound size={13} /> Racer name (no signup needed)</span>
            <input
              className="text-input"
              type="text"
              value={launcher.guestName}
              maxLength={20}
              placeholder="e.g. Tirth"
              onChange={(event) => launcher.setGuestName(event.target.value)}
            />
          </label>
        )}
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><MapIcon size={13} /> Trail</span>
          <span className={`difficulty difficulty-${map.difficulty}`}>{DIFFICULTY_LABELS[map.difficulty]}</span>
        </div>
        <div className="combo-grid">
          {MAPS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`combo-chip ${entry.id === map.id ? "combo-chip-active" : ""}`}
              onClick={() => onSelectMap(entry.id)}
              aria-pressed={entry.id === map.id}
            >
              <strong>{entry.name}</strong>
              <small>{entry.weather.timeOfDay} · {entry.weather.label}</small>
            </button>
          ))}
        </div>
        <p className="panel-hint">{map.tagline}</p>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Trophy size={13} /> Choose a mode</span>
          {isDownhill ? (
            <span className="laps-inline"><span>Single downhill run · 5 sections</span></span>
          ) : (
            <span className="laps-inline">
              <span>Quick Race laps:</span>
              <span className="laps-options" role="group" aria-label="Quick Race laps">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`lap-option ${laps === value ? "lap-option-active" : ""}`}
                    onClick={() => setLaps(value)}
                    aria-pressed={laps === value}
                  >
                    {value}
                  </button>
                ))}
              </span>
            </span>
          )}
        </div>
        <div className="mode-grid">
          {MODE_CARDS.map(({ id, icon: Icon, tone, detail }) => {
            const mode = GAME_MODES[id];
            const busyThis = startingMode === id;
            return (
              <article key={id} className={`mode-card mode-${tone}`}>
                <span className="mode-icon"><Icon size={21} /></span>
                <div>
                  <h3>{mode.label}</h3>
                  <p>{mode.blurb}</p>
                  <small>
                    {isDownhill
                      ? id === "quick"
                        ? "5 bot rivals · ranked · single downhill run"
                        : id === "trial"
                          ? "Solo time attack · ranked · single downhill run"
                          : "Free ride · no timer · unranked"
                      : detail}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn-coral btn-small btn-block"
                  onClick={() => launch(id)}
                  disabled={launcher.submitting}
                >
                  {busyThis ? "Dropping in…" : (<><Play size={15} fill="currentColor" /> Start {mode.label}</>)}
                </button>
              </article>
            );
          })}
        </div>
        <div className="mode-inline-multiplayer">
          <button type="button" className="btn btn-ghost btn-block" onClick={onOpenMultiplayer}>
            <Rocket size={17} /> Race online with friends — open Multiplayer
          </button>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Flag size={13} /> Your skater &amp; sled</span>
          <span className="signed-pill">Saved on this device</span>
        </div>
        <RacerPicker />
      </section>
    </div>
  );
}
