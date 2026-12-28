import { useState } from "react";
import {
  ArrowLeft,
  Flag,
  KeyRound,
  Map as MapIcon,
  Plus,
  ShieldCheck,
  Snowflake,
  UserRound,
  Users,
} from "lucide-react";
import {
  FEATURED_MAPS,
  RACE_CONFIG,
  SKATER_BY_ID,
  SKATERS,
  getMapById,
} from "@snow-me-masti/shared";
import MapPicker from "./MapPicker.jsx";
import SkaterAvatar from "../SkaterAvatar.jsx";
import { useRaceLauncher } from "../menu/useRaceLauncher.js";
import { useGameStore } from "../../store/useGameStore.js";

/**
 * Create Room flow: owner identity, trail cards, laps, skater and seat
 * preview. Rooms are always invite-only: the server generates a unique
 * SNOW-XXXX code that the host shares with friends.
 */
export default function CreateRoomSetup({ name, isAccount, onBack, onChangeSkater }) {
  const launcher = useRaceLauncher();
  const skaterId = useGameStore((state) => state.skaterId);
  const skater = SKATER_BY_ID[skaterId] || SKATERS[0];

  const [mapId, setMapId] = useState(FEATURED_MAPS[0].id);
  const [laps, setLaps] = useState(RACE_CONFIG.DEFAULT_LAPS);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const selectedMap = getMapById(mapId);
  const isDownhill = selectedMap?.route === "downhill";
  const effectiveLaps = isDownhill ? 1 : laps;

  function handleMapChange(nextMapId) {
    setMapId(nextMapId);
    const nextMap = getMapById(nextMapId);
    if (nextMap?.route === "downhill") setLaps(1);
  }

  async function handleCreate() {
    if (creating || launcher.submitting) return;
    setError("");
    setCreating(true);
    try {
      const result = await launcher.hostRoomDetailed({
        mode: "private",
        mapId,
        laps: effectiveLaps,
      });
      if (!result.ok) {
        setError(result.error || "Could not create the room. Please try again.");
      }
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="lp-subpage lp-create-page">
      <header className="lp-subhead">
        <button type="button" className="lp-back" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Home
        </button>
        <span className="eyebrow"><Plus size={14} /> CREATE ROOM · SETUP</span>
        <h1>Set up your snow race</h1>
        <p>
          Pick the trail and lock your skater style. When you create the room, the server generates
          your unique invite-only <b>SNOW-XXXX</b> room code and opens the lobby where you can copy
          or share it with friends.
        </p>
      </header>

      <div className="lp-create-grid">
        <div className="lp-create-col">
          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><UserRound size={17} /> Room Owner</h2>
              <span className="lp-pill lp-pill-host">HOST</span>
            </header>
            <div className="lp-owner-row">
              <span className="lp-owner-avatar" style={{ borderColor: skater.color, background: `${skater.color}22` }}>
                <SkaterAvatar skaterId={skater.id} size={44} />
              </span>
              <div className="lp-owner-text">
                <strong>{name}</strong>
                <small>{isAccount ? "Signed-in account · progress saved" : "Guest racer · name confirmed"}</small>
              </div>
              <button type="button" className="btn btn-ghost btn-small" onClick={onBack}>
                Change name
              </button>
            </div>
            <p className="lp-hint">
              <ShieldCheck size={14} /> As the host you control the trail, laps and when the race starts.
              Only you can remove racers from the lobby.
            </p>
          </section>

          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><KeyRound size={17} /> Invite-Only Room Code</h2>
              <span className="lp-pill">PRIVATE</span>
            </header>
            <p className="lp-hint">
              Every room is private and discoverable only by its unique code. Share your
              <b> SNOW-XXXX</b> code with friends — it is never listed publicly.
            </p>
          </section>

          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><Users size={17} /> Racer Slots</h2>
              <span className="lp-pill">1 / {RACE_CONFIG.MAX_PLAYERS}</span>
            </header>
            <p className="lp-hint">
              Up to {RACE_CONFIG.MAX_PLAYERS} racers fit in a room. Seat 1 is yours as host — friends fill
              the open slots when they join with the room ID.
            </p>
            <div className="lp-seat-preview" aria-hidden="true">
              <span className="lp-seat-mini lp-seat-mini-host">
                <SkaterAvatar skaterId={skater.id} size={26} />
                <em>{name}</em>
              </span>
              {Array.from({ length: RACE_CONFIG.MAX_PLAYERS - 1 }, (_, index) => (
                <span key={index} className="lp-seat-mini lp-seat-mini-open">
                  <span>{index + 2}</span>
                </span>
              ))}
            </div>
          </section>

          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><Snowflake size={17} /> Your Skater</h2>
            </header>
            <div className="lp-owner-row">
              <span className="lp-owner-avatar" style={{ borderColor: skater.color, background: `${skater.color}22` }}>
                <SkaterAvatar skaterId={skater.id} size={40} />
              </span>
              <div className="lp-owner-text">
                <strong>{skater.name}</strong>
                <small>{skater.title} · {skater.blurb}</small>
              </div>
              <button type="button" className="btn btn-ghost btn-small" onClick={onChangeSkater}>
                Change skater
              </button>
            </div>
          </section>

          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><Flag size={17} /> {isDownhill ? "Run Format" : "Laps"}</h2>
            </header>
            {isDownhill ? (
              <p className="lp-hint">
                <b>Summit to Valley Descent</b> is a single point-to-point downhill run through five
                connected sections — from the mountain summit to the valley finish.
              </p>
            ) : (
              <div className="lp-laps" role="group" aria-label="Number of laps">
                {RACE_CONFIG.LAPS_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className={`lp-lap-btn ${laps === option ? "lp-lap-btn-active" : ""}`}
                    onClick={() => setLaps(option)}
                    aria-pressed={laps === option}
                  >
                    {option}
                    <small>{option === 1 ? "lap" : "laps"}</small>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="lp-create-col lp-create-maps">
          <section className="lp-card glass-panel">
            <header className="lp-card-head">
              <h2><MapIcon size={17} /> Choose the Trail</h2>
              <span className="lp-pill">Invite-only</span>
            </header>
            <p className="lp-hint">
              Pick any trail below — including the new five-section downhill descent. Only the host
              can change the trail in the lobby before the race starts.
            </p>
            <MapPicker value={mapId} onChange={handleMapChange} selectLabel="Select Map" />
          </section>

          <div className="lp-create-summary glass-panel">
            <div>
              <span className="eyebrow">READY TO OPEN YOUR LOBBY</span>
              <p>
                You&apos;ll get a unique room code, copy &amp; share buttons, live racer slots and
                host-only Start Race controls.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ice lp-create-submit"
              onClick={handleCreate}
              disabled={creating || launcher.submitting}
            >
              <Plus size={18} />
              {creating || launcher.submitting ? "Creating Room…" : "Create Room & Get Room Code"}
            </button>
            {error && <p className="lp-error" role="alert">{error}</p>}
          </div>
        </div>
      </div>

      <footer className="lp-subfoot">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={creating}>
          <ArrowLeft size={16} /> Cancel
        </button>
      </footer>
    </div>
  );
}
