import { useEffect, useMemo, useState } from "react";
import {
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
} from "lucide-react";
import {
  DIFFICULTY_LABELS,
  MAPS,
  RACE_CONFIG,
  getMapById,
} from "@snow-me-masti/shared";
import RacerPicker from "./RacerPicker.jsx";
import { useRaceLauncher } from "./useRaceLauncher.js";
import { isCompleteRoomCode, normalizeCodeInput } from "../../utils/format.js";

const TABS = [
  { id: "create", label: "Create Room", icon: Plus },
  { id: "join", label: "Join by Code", icon: KeyRound },
];

const ERROR_COPY = {
  ROOM_NOT_FOUND: "No room exists with that code. Check the 4 digits or ask the host for a new code.",
  ROOM_FULL: `That room is full — ${RACE_CONFIG.MAX_PLAYERS} racers are already in.`,
  GAME_IN_PROGRESS: "That race has already started or finished. Ask the host for a new room code.",
  RACE_ALREADY_STARTED: "That race has already started. Ask the host for a new room code.",
  NAME_TAKEN: "That player name is already taken in this room. Change your name and try again.",
  INVALID_INPUT: "That room code doesn't look right. Use SNOW-4821 (SNOW- plus 4 digits).",
  NAME_REQUIRED: "Set your player name before joining a room.",
  BUSY: "Hold on a moment — the previous action is still finishing.",
};

export default function MultiplayerPanel({ initialCode = "", selectedMapId }) {
  const launcher = useRaceLauncher();
  const [tab, setTab] = useState(initialCode ? "join" : "create");
  const [code, setCode] = useState(initialCode);
  const [joinError, setJoinError] = useState("");
  const [joinCodeError, setJoinCodeError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [mapId, setMapId] = useState(selectedMapId || MAPS[0].id);
  const [laps, setLaps] = useState(RACE_CONFIG.DEFAULT_LAPS);

  const selectedMap = useMemo(() => getMapById(mapId) || MAPS[0], [mapId]);
  const isDownhill = selectedMap.route === "downhill";
  const effectiveLaps = isDownhill ? 1 : laps;

  useEffect(() => {
    if (selectedMapId) setMapId(selectedMapId);
  }, [selectedMapId]);

  useEffect(() => {
    if (isDownhill) setLaps(1);
  }, [isDownhill]);

  const nameField = !launcher.isAccount && (
    <label className="field name-field">
      <span className="field-label">Your racer name</span>
      <input
        className="text-input"
        type="text"
        value={launcher.guestName}
        maxLength={16}
        placeholder="e.g. Tirth"
        onChange={(event) => launcher.setGuestName(event.target.value)}
      />
    </label>
  );

  async function handleJoin(event) {
    event.preventDefault();
    if (!isCompleteRoomCode(code)) {
      setJoinError("Enter a full room code like SNOW-4821.");
      return;
    }
    if (launcher.needsName) {
      setJoinError(ERROR_COPY.NAME_REQUIRED);
      return;
    }
    setJoinError("");
    try {
      const result = await launcher.joinByCodeDetailed(code);
      if (!result.ok) {
        const message = ERROR_COPY[result.errorCode] || result.error || "Could not join that room. Check the code and try again.";
        setJoinError(message);
        if (result.errorCode === "ROOM_NOT_FOUND" || result.errorCode === "INVALID_INPUT") setJoinCodeError(message);
      }
    } catch (error) {
      setJoinError(error?.message || "Could not join that room.");
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (creating) return;
    if (launcher.needsName) {
      setCreateError(ERROR_COPY.NAME_REQUIRED);
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const result = await launcher.hostRoomDetailed({
        mode: "private",
        mapId: selectedMap.id,
        laps: effectiveLaps,
      });
      if (!result.ok) setCreateError(ERROR_COPY[result.errorCode] || result.error || "Could not create the room.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="multiplayer-panel">
      {nameField && <div className="panel-section identity-row">{nameField}</div>}

      <div className="tab-row" role="tablist" aria-label="Multiplayer options">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab-btn ${tab === id ? "tab-btn-active" : ""}`}
            onClick={() => { setTab(id); setJoinError(""); setCreateError(""); }}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "create" && (
        <form className="panel-section" onSubmit={handleCreate}>
          <div className="section-bar">
            <span className="field-label"><Lock size={13} /> Host a private room</span>
            <span className="badge badge-mode">Invite code only</span>
          </div>
          <p className="panel-hint">
            Rooms are private and joinable only with the unique <b>SNOW-XXXX</b> code generated when
            you create the room. Up to {RACE_CONFIG.MAX_PLAYERS} racers; the host controls trail, laps
            and the start.
          </p>

          <div className="grid-two">
            <label className="field">
              <span className="field-label">Trail</span>
              <select
                className="text-input"
                value={mapId}
                onChange={(event) => {
                  setMapId(event.target.value);
                  const next = getMapById(event.target.value);
                  if (next?.route === "downhill") setLaps(1);
                }}
              >
                {MAPS.map((map) => (
                  <option key={map.id} value={map.id}>
                    {map.name} — {DIFFICULTY_LABELS[map.difficulty]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">{isDownhill ? "Run Format" : "Laps"}</span>
              {isDownhill ? (
                <select className="text-input" value={1} disabled>
                  <option value={1}>1 downhill run (summit to valley)</option>
                </select>
              ) : (
                <select className="text-input" value={laps} onChange={(event) => setLaps(Number(event.target.value))}>
                  {RACE_CONFIG.LAPS_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value} {value === 1 ? "lap" : "laps"}
                    </option>
                  ))}
                </select>
              )}
            </label>
          </div>

          <RacerPicker compact />

          <button type="submit" className="btn btn-coral btn-block" disabled={creating || launcher.submitting}>
            <Plus size={18} /> {creating || launcher.submitting ? "Creating room…" : "Create Room & Generate Code"}
          </button>
          {createError && <p className="field-error" role="alert">{createError}</p>}
        </form>
      )}

      {tab === "join" && (
        <form className="panel-section" onSubmit={handleJoin}>
          <div className="section-bar">
            <span className="field-label"><KeyRound size={13} /> Enter your invite code, e.g. SNOW-4821</span>
          </div>
          <p className="panel-hint">
            Got a room code from a friend? Type it in to take a seat in their lobby. Rooms are
            invite-only — there is no public lobby list. Just type the four digits — we add the
            SNOW- prefix for you.
          </p>
          <div className="join-code-row">
            <input
              className={`code-input ${joinCodeError ? "code-input-error" : ""}`}
              type="text"
              inputMode="numeric"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={9}
              placeholder="SNOW-4821"
              aria-label="Room code"
              value={code}
              onChange={(event) => {
                setCode(normalizeCodeInput(event.target.value));
                setJoinError("");
                setJoinCodeError("");
              }}
            />
            <button
              type="submit"
              className="btn btn-coral"
              disabled={launcher.submitting || !isCompleteRoomCode(code) || launcher.needsName}
            >
              Join Room
            </button>
          </div>
          <small className="code-hint">{code || "SNOW-0000"} · 4 digits · valid for one friend's room</small>
          {joinError && <p className="field-error" role="alert">{joinError}</p>}
          <p className="panel-hint">
            <ShieldCheck size={13} /> Invalid or expired codes, full rooms, races in progress and
            duplicate names are rejected by the server with a clear message.
          </p>
        </form>
      )}
    </div>
  );
}
