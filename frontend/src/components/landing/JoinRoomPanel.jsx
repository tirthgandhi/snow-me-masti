import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Copy,
  KeyRound,
  Loader2,
  Map as MapIcon,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DIFFICULTY_LABELS, RACE_CONFIG, SKATER_BY_ID, SKATERS } from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import { MAP_IMAGES, ENVIRONMENT_LABELS } from "./MapCard.jsx";
import { useRaceLauncher } from "../menu/useRaceLauncher.js";
import { apiRoutes } from "../../lib/api.js";
import { copyText, isCompleteRoomCode, normalizeCodeInput } from "../../utils/format.js";
import { useToast } from "../../hooks/useToast.js";

const ERROR_COPY = {
  ROOM_NOT_FOUND: "No room exists with that ID. Double-check the 4 digits or ask your friend for a new room ID.",
  ROOM_FULL: `That room is full — ${RACE_CONFIG.MAX_PLAYERS} racers are already in. Try another room.`,
  GAME_IN_PROGRESS: "That room's race has already started or finished. Ask the host for a new room ID.",
  RACE_ALREADY_STARTED: "That room's race has already started. Ask the host for a new room ID.",
  NAME_TAKEN: "That player name is already taken inside this room. Change your name, then try again.",
  INVALID_INPUT: "That room ID doesn't look right. Use the format SNOW-4821 (SNOW- plus 4 digits).",
  NAME_REQUIRED: "Set your player name before joining a room.",
  BUSY: "Hold on a moment — the previous action is still finishing.",
};

function blockedReason(room) {
  if (!room) return "This room is not available right now.";
  if (room.solo) return "That room is a solo run and can't be joined.";
  if (room.status !== "lobby") {
    return room.status === "finished"
      ? "That race has just finished and the room is closing. Ask the host for a new room ID."
      : "That race is already underway. Ask the host for a new room ID.";
  }
  if (room.full || room.playerCount >= room.maxPlayers) {
    return `That room is full (${room.playerCount}/${room.maxPlayers} racers).`;
  }
  if (room.joinable === false) return "That room is not accepting new racers right now.";
  return "";
}

/**
 * Join Room flow: room ID input with SNOW-#### normalisation, live room
 * lookup showing host, map, players and status, and server-validated join
 * errors for invalid, full, started or unavailable rooms.
 */
export default function JoinRoomPanel({ initialCode = "", onBack, onEditIdentity }) {
  const launcher = useRaceLauncher();
  const { notify } = useToast();
  const [code, setCode] = useState(() => normalizeCodeInput(initialCode));
  const [lookup, setLookup] = useState({ state: "idle", room: null, error: "" });
  const [joinError, setJoinError] = useState("");
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);
  const requestRef = useRef(0);

  const complete = isCompleteRoomCode(code);
  const displayName = launcher.racerName;

  useEffect(() => {
    setJoinError("");
    setCopied(false);
    if (!complete) {
      setLookup({ state: "idle", room: null, error: "" });
      return undefined;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLookup({ state: "loading", room: null, error: "" });
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiRoutes.roomInfo(code);
        if (requestRef.current !== requestId) return;
        if (!data?.exists || !data?.room) {
          setLookup({
            state: "missing",
            room: null,
            error: "No room exists with that ID. Check the digits and try again.",
          });
          return;
        }
        setLookup({ state: "ready", room: data.room, error: "" });
      } catch (error) {
        if (requestRef.current !== requestId) return;
        if (error?.code === "ROOM_NOT_FOUND" || error?.status === 404) {
          setLookup({
            state: "missing",
            room: null,
            error: "No room exists with that ID. Check the digits and try again.",
          });
        } else {
          setLookup({
            state: "error",
            room: null,
            error: error?.message || "Could not check that room. Check your connection and try again.",
          });
        }
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [code, complete]);

  const room = lookup.room;
  const blocked = useMemo(() => (room ? blockedReason(room) : ""), [room]);

  async function handleJoin(event) {
    event.preventDefault();
    if (joining || launcher.submitting) return;
    setJoinError("");
    if (!complete) {
      setJoinError("Enter a full room ID like SNOW-4821.");
      return;
    }
    if (launcher.needsName) {
      setJoinError(ERROR_COPY.NAME_REQUIRED);
      return;
    }
    if (room && blocked) {
      setJoinError(blocked);
      return;
    }
    setJoining(true);
    try {
      const result = await launcher.joinByCodeDetailed(code);
      if (!result.ok) {
        setJoinError(ERROR_COPY[result.errorCode] || result.error || "Could not join that room. Please try again.");
      }
    } finally {
      setJoining(false);
    }
  }

  async function handleCopy() {
    const ok = await copyText(code);
    if (!ok) {
      notify(`Could not copy automatically. The room ID is ${code}.`, "error");
      return;
    }
    setCopied(true);
    notify(`Room ID ${code} copied!`, "success");
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="lp-subpage lp-join-page">
      <header className="lp-subhead">
        <button type="button" className="lp-back" onClick={onBack}>
          <ArrowLeft size={16} /> Back to Home
        </button>
        <span className="eyebrow"><KeyRound size={14} /> JOIN ROOM</span>
        <h1>Join your friends&apos; race</h1>
        <p>
          Enter the room ID your friend shared. We&apos;ll look the room up and show the host,
          trail, racers and status before you take a seat. Only the host can change the map.
        </p>
      </header>

      <div className="lp-join-grid">
        <form className="lp-card glass-panel lp-join-form" onSubmit={handleJoin} noValidate>
          <div className="lp-join-identity">
            <div>
              <span className="lp-label">JOINING AS</span>
              <strong>{displayName || "No player name yet"}</strong>
            </div>
            <button type="button" className="btn btn-ghost btn-small" onClick={onEditIdentity}>
              Change name
            </button>
          </div>

          {launcher.needsName && (
            <p className="lp-error" role="alert">
              <AlertCircle size={15} /> Enter and confirm your player name before joining a room.
            </p>
          )}

          <label className="field lp-join-field">
            <span className="field-label"><KeyRound size={14} /> Room ID</span>
            <div className={`lp-code-field ${joinError ? "lp-code-field-error" : ""}`}>
              <span className="lp-code-prefix" aria-hidden="true">SNOW-</span>
              <input
                type="text"
                name="roomCode"
                inputMode="numeric"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={40}
                placeholder="4821"
                aria-label="Room ID (SNOW- followed by 4 digits)"
                aria-invalid={Boolean(joinError)}
                value={code.replace(/^SNOW-/, "")}
                onChange={(event) => {
                  setCode(normalizeCodeInput(event.target.value));
                  setJoinError("");
                }}
                autoFocus={!initialCode}
              />
            </div>
            <span className="lp-code-hint">
              Type the 4 digits — the SNOW- prefix is added automatically. You can also paste a full invite link.
            </span>
          </label>

          {joinError && (
            <p className="lp-error lp-join-error" role="alert" aria-live="assertive">
              <AlertCircle size={16} /> {joinError}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-ice btn-block lp-join-submit"
            disabled={joining || launcher.submitting || !complete || Boolean(blocked) || launcher.needsName}
          >
            {joining || launcher.submitting ? (
              <><Loader2 size={18} className="spin" /> Joining room…</>
            ) : (
              <>Join Room <ArrowRight size={18} /></>
            )}
          </button>

          <p className="lp-hint">
            <ShieldCheck size={14} /> Joining is validated on the server: invalid IDs, full rooms,
            races in progress and duplicate names are blocked with a clear message.
          </p>
        </form>

        <aside className="lp-card glass-panel lp-join-preview" aria-live="polite">
          {!complete && (
            <div className="lp-preview-idle">
              <span className="lp-preview-icon"><MapIcon size={26} /></span>
              <h2>Room preview</h2>
              <p>Enter a full room ID like <b>SNOW-4821</b> to see the host, trail, racers and race status.</p>
            </div>
          )}

          {complete && lookup.state === "loading" && (
            <div className="lp-preview-idle">
              <Loader2 size={28} className="spin" />
              <h2>Checking {code}…</h2>
              <p>Looking up the room on the live server.</p>
            </div>
          )}

          {(lookup.state === "missing" || lookup.state === "error") && (
            <div className="lp-preview-bad" role="alert">
              <span className="lp-preview-icon"><AlertCircle size={26} /></span>
              <h2>{lookup.state === "missing" ? "Room not found" : "Could not check room"}</h2>
              <p>{lookup.error}</p>
              <p className="lp-hint">Check the 4 digits or ask your friend to copy their room ID again.</p>
            </div>
          )}

          {lookup.state === "ready" && room && (
            <div className="lp-room-preview">
              <div className="lp-room-cover">
                <img
                  src={MAP_IMAGES[room.mapId] || MAP_IMAGES["alpine-mountain-rush"]}
                  alt={room.mapName}
                  onError={(event) => { event.currentTarget.style.display = "none"; }}
                />
                <span className="lp-room-cover-scrim" aria-hidden="true" />
                <div className="lp-room-cover-text">
                  <span className={`difficulty difficulty-${room.difficulty}`}>
                    {DIFFICULTY_LABELS[room.difficulty] || room.difficulty}
                  </span>
                  <h2>{room.mapName}</h2>
                  <small>
                    {ENVIRONMENT_LABELS[room.envType] || "Snow trail"} · {room.envType === "downhill"
                      ? "Single downhill run"
                      : `${room.laps} ${room.laps === 1 ? "lap" : "laps"}`}
                  </small>
                </div>
                <button
                  type="button"
                  className="lp-room-copy"
                  onClick={handleCopy}
                  aria-label={`Copy room ID ${room.code}`}
                >
                  {copied ? <CheckCircle2 size={15} /> : <Copy size={15} />} {copied ? "Copied" : "Copy ID"}
                </button>
              </div>

              <div className="lp-room-id-row">
                <span className="lp-label">ROOM ID</span>
                <strong className="lp-room-code">{room.code}</strong>
              </div>

              <dl className="lp-room-facts">
                <div>
                  <dt>Host</dt>
                  <dd>{room.hostName}</dd>
                </div>
                <div>
                  <dt>Players</dt>
                  <dd><Users size={14} /> {room.playerCount}/{room.maxPlayers}</dd>
                </div>
                <div>
                  <dt>Mode</dt>
                  <dd>{room.modeLabel}{room.ranked ? " · Ranked" : " · Unranked"} · Invite code only</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd className={`lp-status lp-status-${room.status}`}>
                    {room.status === "lobby" ? <><Clock3 size={13} /> In lobby</> : room.status === "countdown" ? "Starting soon" : room.status === "racing" ? "Racing" : "Finished"}
                  </dd>
                </div>
              </dl>

              <div className="lp-room-players">
                <span className="lp-label">RACERS IN ROOM</span>
                <ul>
                  {(room.players || []).map((player) => (
                    <li key={player.id}>
                      <SkaterAvatar skaterId={player.skaterId} size={24} />
                      <span>{player.name}{(SKATER_BY_ID[player.skaterId] || SKATERS[0]).name ? ` · ${(SKATER_BY_ID[player.skaterId] || SKATERS[0]).name}` : ""}</span>
                      {player.isHost && <em>HOST</em>}
                    </li>
                  ))}
                  {Array.from({ length: Math.max(0, (room.maxPlayers || RACE_CONFIG.MAX_PLAYERS) - (room.players?.length || 0)) }, (_, index) => (
                    <li key={`open-${index}`} className="lp-room-open">Open seat</li>
                  ))}
                </ul>
              </div>

              {blocked ? (
                <p className="lp-error lp-join-error" role="alert">
                  <AlertCircle size={16} /> {blocked}
                </p>
              ) : (
                <p className="lp-preview-ok">
                  <CheckCircle2 size={16} /> This room is open — seats available. You&apos;ll join as <b>{displayName}</b>.
                </p>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
