import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Crown,
  Flag,
  Link2,
  LockKeyhole,
  LogOut,
  Map as MapIcon,
  Play,
  ShieldCheck,
  Sparkles,
  UserMinus,
  Users,
  WifiOff,
  Zap,
} from "lucide-react";
import {
  FEATURED_MAP_IDS,
  GAME_MODES,
  MAPS,
  RACE_CONFIG,
  SKATERS,
  SKATER_BY_ID,
  SLEDS,
  SLED_BY_ID,
  getMapById,
  getTrackGeometry,
} from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import MapPicker from "../landing/MapPicker.jsx";
import SkaterCarousel from "../landing/SkaterCarousel.jsx";
import { useRoom } from "../../hooks/useRoom.js";
import { useToast } from "../../hooks/useToast.js";
import { copyText } from "../../utils/format.js";

export default function LobbyView() {
  const {
    room,
    playerId,
    myPlayer,
    socketReady,
    toggleReady,
    selectSkater,
    selectSled,
    updateSettings,
    startRace,
    kickPlayer,
    leaveRoom,
    getServerNow,
  } = useRoom();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [copied, setCopied] = useState(null);
  const [starting, setStarting] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const copyTimer = useRef(null);

  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const players = useMemo(
    () => [...room.players].sort((a, b) => a.seatNumber - b.seatNumber),
    [room.players],
  );
  const connectedPlayers = useMemo(
    () => players.filter((player) => player.connected),
    [players],
  );
  const notReadyPlayers = useMemo(
    () => connectedPlayers.filter((player) => !player.ready),
    [connectedPlayers],
  );
  const takenBy = useMemo(() => {
    const map = {};
    for (const player of players) {
      if (player.id !== playerId) map[player.skaterId] = player;
    }
    return map;
  }, [players, playerId]);

  const isHost = room.hostId === playerId;
  const hostPlayer = players.find((player) => player.id === room.hostId) || null;
  const currentMap = useMemo(
    () => MAPS.find((map) => map.id === room.settings.mapId) || MAPS[0],
    [room.settings.mapId],
  );
  const canStart = connectedPlayers.length > 0 && notReadyPlayers.length === 0;
  const seatNumbers = useMemo(
    () => Array.from({ length: RACE_CONFIG.MAX_PLAYERS }, (_, index) => index + 1),
    [],
  );
  const seatFor = useMemo(() => {
    const map = new Map();
    for (const player of players) map.set(player.seatNumber, player);
    return map;
  }, [players]);
  const mapList = useMemo(() => {
    const extra = MAPS.filter((map) => !FEATURED_MAP_IDS.includes(map.id));
    return [...MAPS.filter((map) => FEATURED_MAP_IDS.includes(map.id)), ...extra];
  }, []);

  async function handleCopy(kind) {
    const value = kind === "link"
      ? `${window.location.origin}/?code=${room.code}`
      : room.code;
    const ok = await copyText(value);
    if (!ok) {
      notify(`Could not copy automatically. The room ID is ${room.code}.`, "error");
      return;
    }
    setCopied(kind);
    notify(kind === "link" ? "Invite link copied — send it to your friends!" : `Room ID ${room.code} copied!`, "success");
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1800);
  }

  async function handleStart() {
    if (starting) return;
    setStarting(true);
    try {
      await startRace();
    } finally {
      setStarting(false);
    }
  }

  async function handleReady() {
    await toggleReady();
  }

  async function handleKick(target) {
    if (!isHost || target.id === playerId) return;
    if (!window.confirm(`Remove ${target.name} from the room?`)) return;
    setBusyAction(target.id);
    const ok = await kickPlayer(target.id);
    setBusyAction(null);
    if (ok) notify(`${target.name} was removed from the room.`, "info");
  }

  function handleLeave() {
    leaveRoom();
    navigate("/", { replace: true });
  }

  function handleMap(mapId) {
    if (!isHost || mapId === room.settings.mapId) return;
    const nextMap = getMapById(mapId);
    updateSettings({ mapId, laps: nextMap?.route === "downhill" ? 1 : room.settings.laps });
  }

  function handleLaps(laps) {
    if (!isHost || laps === room.settings.laps) return;
    updateSettings({ mapId: room.settings.mapId, laps });
  }

  const serverNow = getServerNow();

  return (
    <div className="lobby lobby-v2">
      {!socketReady && (
        <div className="reconnect-banner" role="status">
          <WifiOff size={17} />
          <span>Connection lost — reconnecting to room {room.code}…</span>
        </div>
      )}

      <section className="lobby-summary glass-panel" aria-label="Room summary">
        <div className="lobby-summary-id">
          <span className="lobby-summary-label">ROOM ID</span>
          <strong className="lobby-room-code">{room.code}</strong>
          <div className="lobby-summary-copy">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => handleCopy("code")}>
              {copied === "code" ? <Check size={15} /> : <Copy size={15} />}
              {copied === "code" ? "Copied" : "Copy ID"}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => handleCopy("link")}>
              {copied === "link" ? <Check size={15} /> : <Link2 size={15} />}
              {copied === "link" ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>

        <div className="lobby-summary-facts">
          <div className="lobby-fact">
            <span className="lobby-summary-label"><MapIcon size={13} /> MAP</span>
            <strong>{currentMap.name}</strong>
            <small>
              {currentMap.route === "downhill"
                ? "Single downhill run"
                : `${room.settings.laps} ${room.settings.laps === 1 ? "lap" : "laps"}`}
              {" · "}{room.ranked ? "Ranked" : "Unranked"}
            </small>
          </div>
          <div className="lobby-fact">
            <span className="lobby-summary-label"><Crown size={13} /> HOST</span>
            <strong>{hostPlayer?.name || "Host"}</strong>
            <small>{GAME_MODES[room.mode]?.label || "Private room"} · Invite code only</small>
          </div>
          <div className="lobby-fact">
            <span className="lobby-summary-label"><Users size={13} /> RACERS</span>
            <strong>{players.length} / {RACE_CONFIG.MAX_PLAYERS}</strong>
            <small>{notReadyPlayers.length === 0 ? "Everyone ready" : `${notReadyPlayers.length} not ready yet`}</small>
          </div>
        </div>

        <div className="lobby-summary-self">
          <span className="lobby-summary-label"><Sparkles size={13} /> YOU</span>
          <div className="lobby-self-row">
            <span className="roster-avatar" style={{ borderColor: (SKATER_BY_ID[myPlayer.skaterId] || SKATERS[0]).color }}>
              <SkaterAvatar skaterId={myPlayer.skaterId} size={34} />
            </span>
            <div>
              <strong>{myPlayer.name}</strong>
              <small>{isHost ? "Host — you control the room" : myPlayer.ready ? "Ready to race" : "Not ready yet"}</small>
            </div>
          </div>
        </div>
      </section>

      <section className="lobby-seats glass-panel" aria-labelledby="seats-heading">
        <header className="card-head">
          <div>
            <span className="card-kicker"><Users size={14} /> STARTING GRID</span>
            <h2 id="seats-heading">Racers in the room</h2>
          </div>
          <span className="count-pill">{players.length} / {RACE_CONFIG.MAX_PLAYERS}</span>
        </header>

        <ul className="seat-grid">
          {seatNumbers.map((seatNumber) => {
            const player = seatFor.get(seatNumber);
            if (!player) {
              return (
                <li key={`empty-${seatNumber}`} className="seat-card seat-card-empty">
                  <span className="seat-number">{seatNumber}</span>
                  <span className="seat-empty-mark" aria-hidden="true">+</span>
                  <span className="seat-empty-label">Open slot</span>
                </li>
              );
            }
            const skater = SKATER_BY_ID[player.skaterId] || SKATERS[0];
            const isMe = player.id === playerId;
            const isPlayerHost = player.id === room.hostId;
            const canKick = isHost && !isPlayerHost && player.id !== playerId;
            return (
              <li
                key={player.id}
                className={`seat-card seat-card-filled ${isMe ? "seat-card-me" : ""} ${player.connected ? "" : "seat-card-offline"}`}
                style={{ "--seat-color": skater.color }}
              >
                <span className="seat-number">{seatNumber}</span>
                <span className="seat-avatar" style={{ borderColor: skater.color, background: `${skater.color}22` }}>
                  <SkaterAvatar skaterId={player.skaterId} size={44} />
                </span>
                <strong className="seat-name" title={player.name}>{player.name}</strong>
                <span className="seat-tags">
                  {isPlayerHost && <em className="seat-tag seat-tag-host"><Crown size={11} /> HOST</em>}
                  {isMe && !isPlayerHost && <em className="seat-tag seat-tag-you">YOU</em>}
                  {!player.connected ? (
                    <em className="seat-tag seat-tag-away"><WifiOff size={11} /> AWAY</em>
                  ) : player.ready ? (
                    <em className="seat-tag seat-tag-ready"><CheckCircle2 size={11} /> READY</em>
                  ) : (
                    <em className="seat-tag seat-tag-wait"><Clock3 size={11} /> WAITING</em>
                  )}
                </span>
                {canKick && (
                  <button
                    type="button"
                    className="seat-kick"
                    onClick={() => handleKick(player)}
                    disabled={busyAction === player.id}
                    aria-label={`Remove ${player.name} from the room`}
                    title={`Remove ${player.name}`}
                  >
                    <UserMinus size={14} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {players.length === 1 && (
          <p className="roster-empty-hint">
            <Sparkles size={15} />
            You&apos;re first in! Share room ID <b>{room.code}</b> — up to {RACE_CONFIG.MAX_PLAYERS} racers can join.
          </p>
        )}
      </section>

      <div className="lobby-grid lobby-grid-v2">
        <div className="lobby-col">
          <section className="lobby-card" aria-labelledby="trail-heading">
            <header className="card-head">
              <div>
                <span className="card-kicker"><MapIcon size={14} /> TRAIL</span>
                <h2 id="trail-heading">Choose the trail</h2>
              </div>
              {isHost ? (
                <span className="badge badge-host"><Crown size={13} /> Host controls</span>
              ) : (
                <span className="badge badge-locked"><LockKeyhole size={13} /> Host picks</span>
              )}
            </header>
            <p className="card-lead">
              {isHost
                ? "Only the host can change the trail and laps before the race starts. Everyone sees the change instantly."
                : "Only the host can change the trail. You'll race on whatever trail the host selects."}
            </p>
            <MapPicker
              value={room.settings.mapId}
              onChange={handleMap}
              disabled={!isHost}
              compact
              selectLabel="Select Map"
              disabledLabel="Host only"
            />
            {currentMap.route === "downhill" ? (
              <div className="laps-picker">
                <div className="laps-picker-head">
                  <span className="field-label">Run Format</span>
                  <span className="laps-picker-value">
                    Single summit-to-valley run · ~
                    {Math.round((getTrackGeometry(currentMap.id).length / 330) * 10) / 10}s target
                  </span>
                </div>
                <p className="card-lead">
                  Point-to-point descent through five sections: Mountain Summit, Forest Descent,
                  Steep Mountain Pass, Frozen Valley and Mountain Finish.
                </p>
              </div>
            ) : (
              <div className="laps-picker">
                <div className="laps-picker-head">
                  <span className="field-label">Laps</span>
                  <span className="laps-picker-value">
                    {room.settings.laps} {room.settings.laps === 1 ? "lap" : "laps"} · ~
                    {Math.round(((getTrackGeometry(currentMap.id).length * room.settings.laps) / 330) * 10) / 10}s target
                  </span>
                </div>
                <div className="laps-options" role="group" aria-label="Number of laps">
                  {RACE_CONFIG.LAPS_OPTIONS.map((laps) => (
                    <button
                      key={laps}
                      type="button"
                      className={`lap-option ${room.settings.laps === laps ? "lap-option-active" : ""}`}
                      onClick={() => handleLaps(laps)}
                      disabled={!isHost}
                      aria-pressed={room.settings.laps === laps}
                    >
                      {laps}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="card-lead trail-tagline"><Sparkles size={14} /> {currentMap.tagline}</p>
          </section>

          <section className="lobby-card" aria-labelledby="skater-heading">
            <header className="card-head">
              <div>
                <span className="card-kicker"><Zap size={14} /> CHOOSE YOUR RACER</span>
                <h2 id="skater-heading">Pick your skater</h2>
              </div>
              <span className="count-pill">{SKATERS.length} skaters</span>
            </header>
            <p className="card-lead">
              Drag to rotate and scroll to zoom. Each skater can only be claimed by one racer in the room —
              confirm to lock yours in for the race.
            </p>
            <SkaterCarousel
              skaters={SKATERS}
              value={myPlayer.skaterId}
              takenBy={takenBy}
              onConfirm={(nextId) => selectSkater(nextId)}
              confirmLabel="Confirm Skater"
              currentLabel="Currently Selected"
            />
          </section>

          <section className="lobby-card" aria-labelledby="sled-heading">
            <header className="card-head">
              <div>
                <span className="card-kicker"><Flag size={14} /> CHOOSE YOUR SLED</span>
                <h2 id="sled-heading">Sled handle</h2>
              </div>
              <span className="count-pill">{SLEDS.length} sleds</span>
            </header>
            <div className="sled-grid">
              {SLEDS.map((sled) => {
                const selected = myPlayer.sledId === sled.id;
                return (
                  <button
                    key={sled.id}
                    type="button"
                    className={`sled-pick ${selected ? "sled-pick-selected" : ""}`}
                    style={{ "--sled-color": sled.color }}
                    onClick={() => !selected && selectSled(sled.id)}
                    aria-pressed={selected}
                  >
                    <span className="sled-pick-swatch" aria-hidden="true" />
                    <span className="sled-pick-info">
                      <strong>{sled.name}</strong>
                      <small>{sled.title}</small>
                    </span>
                    {selected && <Check size={15} strokeWidth={3} className="sled-pick-check" />}
                  </button>
                );
              })}
            </div>
            <p className="card-lead sled-current">
              Currently riding: <b>{SLED_BY_ID[myPlayer.sledId]?.name || "Glacier All-Star"}</b> — {SLED_BY_ID[myPlayer.sledId]?.blurb}
            </p>
          </section>
        </div>

        <aside className="lobby-col lobby-col-side">
          <section className="lobby-card invite-card invite-card-v2" aria-label="Invite friends">
            <span className="invite-label"><Link2 size={14} /> INVITE YOUR FRIENDS</span>
            <div className="invite-code-row">
              <div className="invite-code" aria-label={`Room ID ${room.code}`}>
                {[...room.code].map((character, index) => (
                  <span key={`${character}-${index}`} className="invite-char">{character}</span>
                ))}
              </div>
              <button
                type="button"
                className="icon-button invite-copy"
                onClick={() => handleCopy("code")}
                aria-label="Copy room ID"
                title="Copy room ID"
              >
                {copied === "code" ? <Check size={19} /> : <Copy size={19} />}
              </button>
            </div>
            <p className="invite-help">
              Friends open <b>SNOW ME MASTI</b>, confirm their player identity, tap <b>Join Room</b> and enter this ID.
            </p>
            <button type="button" className="btn btn-ghost btn-small btn-block" onClick={() => handleCopy("link")}>
              {copied === "link" ? <Check size={15} /> : <Link2 size={15} />}
              {copied === "link" ? "Invite link copied" : "Copy invite link"}
            </button>
          </section>

          <section className="lobby-card lobby-guide" aria-label="Room rules">
            <ShieldCheck size={18} />
            <div>
              <strong>Host-controlled room</strong>
              <p>
                Only <b>{hostPlayer?.name || "the host"}</b> can change the trail, remove racers or start the race.
                Room <b>{room.code}</b> starts when everyone is ready.
              </p>
              <small>
                <Clock3 size={12} /> Live since {new Date(serverNow).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                {mapList.length > 0 ? ` · ${mapList.length} trails available` : ""}
              </small>
            </div>
          </section>

          <section className="lobby-card lobby-ready-card" aria-label="Your ready status">
            <span className="lobby-summary-label"><Flag size={13} /> READY STATUS</span>
            <p>
              {myPlayer.ready
                ? isHost
                  ? "You're the host — press Start Race when everyone is ready."
                  : "You're ready. Waiting for the host to start the race."
                : "Tap Ready when you've picked your skater and sled."}
            </p>
            {!isHost && (
              <button
                type="button"
                className={`btn btn-block ${myPlayer.ready ? "btn-mint" : "btn-coral"}`}
                onClick={handleReady}
              >
                {myPlayer.ready ? <CheckCircle2 size={19} /> : <Flag size={18} />}
                {myPlayer.ready ? "Ready — tap to cancel" : "I'm Ready"}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                className="btn btn-coral btn-block btn-start"
                onClick={handleStart}
                disabled={!canStart || starting}
              >
                <Play size={19} fill="currentColor" />
                {starting ? "Starting…" : "Start Race"}
              </button>
            )}
            {isHost && (canStart ? (
              <p className="start-note start-note-ready">
                <CheckCircle2 size={15} /> Everyone is ready — drop the flag!
              </p>
            ) : (
              <p className="start-note">
                <Clock3 size={15} />
                Waiting for {notReadyPlayers.map((player) => player.name).join(", ") || "racers"} to get ready.
              </p>
            ))}
          </section>
        </aside>
      </div>

      <div className="lobby-actionbar glass-panel" role="toolbar" aria-label="Lobby actions">
        <div className="lobby-actionbar-info">
          <span className="lobby-summary-label">INVITE</span>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => handleCopy("code")}>
            <Copy size={15} /> {room.code}
          </button>
          <button type="button" className="btn btn-ghost btn-small lobby-actionbar-extra" onClick={() => handleCopy("link")}>
            <Link2 size={15} /> Invite link
          </button>
        </div>

        <div className="lobby-actionbar-actions">
          <button type="button" className="btn btn-ghost" onClick={handleLeave}>
            <LogOut size={16} /> Leave Room
          </button>
          {!isHost && (
            <button
              type="button"
              className={`btn ${myPlayer.ready ? "btn-mint" : "btn-ghost"}`}
              onClick={handleReady}
            >
              {myPlayer.ready ? <CheckCircle2 size={17} /> : <Flag size={16} />}
              {myPlayer.ready ? "Ready" : "Not Ready — Tap to Ready"}
            </button>
          )}
          {isHost && (
            <button
              type="button"
              className="btn btn-coral"
              onClick={handleStart}
              disabled={!canStart || starting}
            >
              <Play size={18} fill="currentColor" />
              {starting ? "Starting…" : "Start Race"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
