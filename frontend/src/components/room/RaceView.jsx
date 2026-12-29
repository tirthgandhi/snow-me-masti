import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  Camera,
  Flag,
  Gauge,
  Map as MapIcon,
  Medal,
  Pause,
  Play,
  Shield,
  Snowflake,
  Timer,
  Trophy,
  Users,
  Wind,
  Zap,
} from "lucide-react";
import {
  DEFAULT_SKATER_ID,
  DEFAULT_SLED_ID,
  DIFFICULTY_LABELS,
  DOWNHILL_SECTIONS,
  GAME_MODES,
  MAPS,
  PHYSICS,
  RACE_CONFIG,
  SKATER_BY_ID,
  SKATERS,
  SLED_BY_ID,
  SURFACES,
  getMapById,
  getTrackGeometry,
  formatSpeedKmh,
} from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import TrackPreview from "../TrackPreview.jsx";
import { useRoom } from "../../hooks/useRoom.js";
import { useGameStore } from "../../store/useGameStore.js";
import { resolveQuality } from "../../lib/settings.js";
import { keyLabel } from "../../lib/keybinds.js";
import { gameAudio } from "../../audio/engine.js";
import { RaceNet, TICK_MS } from "../../game3d/race-net.js";
import { RaceCanvas3D } from "../../game3d/RaceWorld.jsx";
import { CAMERA_MODES } from "../../game3d/RaceFx.jsx";
import {
  countdownLabel,
  formatRaceTime,
  ordinal,
} from "../../utils/format.js";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const SOUNDS = {
  jump: () => gameAudio.jump(),
  land: () => gameAudio.land(),
  boost: () => gameAudio.boost(),
  collide: (intensity) => gameAudio.collide(intensity || 1),
};

export default function RaceView() {
  const { room, playerId, myPlayer, sendInput, leaveRoom, endPractice, getServerNow } = useRoom();
  const navigate = useNavigate();
  const settings = useGameStore((state) => state.settings);
  const quality = useMemo(() => resolveQuality(settings), [settings]);

  const map = useMemo(() => getMapById(room.settings.mapId) || MAPS[0], [room.settings.mapId]);
  const geometry = useMemo(() => getTrackGeometry(map.id), [map.id]);
  const mode = GAME_MODES[room.mode] || GAME_MODES.private;
  const isPractice = room.mode === "practice";

  const [paused, setPaused] = useState(false);
  const [cameraMode, setCameraMode] = useState(0);
  const [debugPhysics, setDebugPhysics] = useState(false);
  const [hud, setHud] = useState(() => ({
    now: getServerNow(),
    local: null,
    diag: null,
    dots: [],
    cameraMode: 0,
  }));

  const roomRef = useRef(room);
  roomRef.current = room;
  const sendInputRef = useRef(sendInput);
  sendInputRef.current = sendInput;

  const togglePause = useCallback(() => {
    if (roomRef.current?.status !== "racing") return;
    setPaused((value) => !value);
  }, []);

  const cycleCamera = useCallback(() => {
    setCameraMode((value) => value + 1);
  }, []);

  const toggleDebug = useCallback((explicit) => {
    setDebugPhysics((value) => (typeof explicit === "boolean" ? explicit : !value));
  }, []);

  const net = useMemo(() => new RaceNet({
    mapId: map.id,
    skaterId: myPlayer?.skaterId || DEFAULT_SKATER_ID,
    sledId: myPlayer?.sledId || DEFAULT_SLED_ID,
    playerId,
    sendInput: (input) => sendInputRef.current(input),
    getKeybinds: () => useGameStore.getState().settings.keybinds,
    getSettings: () => useGameStore.getState().settings,
    onSound: (kind, arg) => SOUNDS[kind]?.(arg),
    onPause: () => togglePause(),
    onCameraCycle: () => cycleCamera(),
    onDebugToggle: (enabled) => toggleDebug(enabled),
  }), [map.id, playerId, myPlayer?.skaterId, myPlayer?.sledId, togglePause, cycleCamera, toggleDebug]);

  // ---------- lifecycle & authoritative feed ----------
  useEffect(() => {
    net.start();
    gameAudio.startMusic();
    gameAudio.startRide();
    gameAudio.setDucking(true);
    return () => {
      net.dispose();
      gameAudio.stopRide();
      gameAudio.setDucking(false);
    };
  }, [net]);

  useEffect(() => {
    net.attach(room);
  }, [net, room]);

  useEffect(() => {
    net.setPaused(paused || room.status !== "racing");
  }, [net, paused, room.status]);

  useEffect(() => {
    net.cameraMode = cameraMode;
  }, [net, cameraMode]);

  useEffect(() => {
    net.debugEnabled = debugPhysics;
  }, [net, debugPhysics]);

  // ---------- HUD sampling (12.5 Hz) + audio + predicted world state ----------
  const myFinished = Boolean(myPlayer?.finished);
  const myLap = myPlayer?.lapsCompleted || 0;

  useEffect(() => {
    const sample = () => {
      net.cameraMode = net.cameraMode || 0;
      const now = getServerNow();
      const local = net.getLocalView();
      const diag = net.debugEnabled ? net.getDiagnostics() : null;
      const racers = net.getRacers(performance.now());
      const dots = racers.map((racer) => {
        const skater = SKATER_BY_ID[racer.skaterId] || SKATERS[0];
        return {
          id: racer.id,
          x: racer.x,
          z: racer.z,
          r: racer.isMe ? 5 : 3.1,
          color: racer.isMe ? "#fde047" : skater.color,
        };
      });
      // Spatial audio inputs: nearest rival whoosh, crowd near start/finish, wind.
      let nearest = Infinity;
      const lx = Number(local.x) || 0;
      const lz = Number(local.z) || 0;
      for (const racer of racers) {
        if (racer.isMe) continue;
        const distance = Math.hypot((racer.x || 0) - lx, (racer.z || 0) - lz);
        if (distance < nearest) nearest = distance;
      }
      const nearby = clamp(1 - nearest / 150, 0, 1);
      const meNow = roomRef.current?.players?.find((player) => player.id === net.playerId);
      let crowd = 0;
      if (meNow) {
        if (meNow.finished) {
          crowd = 1;
        } else if (map.route === "downhill") {
          const p = clamp(Number(meNow.progress ?? meNow.trackS) || 0, 0, 1);
          crowd = Math.max(clamp(1 - p / 0.08, 0, 1), clamp((p - 0.88) / 0.12, 0, 1));
        } else {
          const trackS = Number.isFinite(meNow.trackS) ? meNow.trackS : 0;
          crowd = Math.max(clamp(1 - trackS / 0.08, 0, 1), clamp((trackS - 0.88) / 0.12, 0, 1));
        }
      }
      const windStrength = clamp(Number(map.weather?.wind) || 0.3, 0, 1);
      gameAudio.updateRide({
        speed: local.speed,
        slip: local.slip,
        drifting: local.drifting,
        airborne: local.airborne,
        boosting: local.boostMs > 0,
        surface: local.surface,
        nearby,
        crowd,
        wind: windStrength,
      });
      setHud({ now, local, diag, dots, cameraMode: net.cameraMode || 0 });
    };
    sample();
    const timer = window.setInterval(sample, 80);
    return () => window.clearInterval(timer);
  }, [net, getServerNow, map]);

  // Countdown beeps + lap chimes + finish fanfare.
  const beepRef = useRef({ label: null, lap: myLap, finished: myFinished, status: room.status });
  useEffect(() => {
    const prev = beepRef.current;
    if (room.status !== prev.status) {
      prev.status = room.status;
      prev.label = null;
      if (room.status === "racing") {
        gameAudio.countdownBeep(true);
      }
    }
    if (room.status === "countdown") {
      const msLeft = Math.max(0, (room.countdownEndsAt || 0) - Date.now() - (room.serverNow - Date.now()));
      const label = countdownLabel(msLeft);
      if (label !== prev.label && label !== "GO!") {
        prev.label = label;
        gameAudio.countdownBeep(false);
      }
    }
    if (myLap > prev.lap && !myFinished) {
      prev.lap = myLap;
      gameAudio.lap();
    }
    if (myFinished && !prev.finished) {
      prev.finished = true;
      gameAudio.finish();
    }
    if (!myFinished) prev.finished = false;
  }, [room.status, room.countdownEndsAt, room.serverNow, myLap, myFinished]);

  const goHome = useCallback(() => {
    leaveRoom();
    navigate("/", { replace: true });
  }, [leaveRoom, navigate]);

  const handleEndPractice = useCallback(async () => {
    const ok = await endPractice();
    if (ok) setPaused(false);
  }, [endPractice]);

  // Downhill checkpoint crossings: chime + transient HUD toast with the next section.
  const raceDownhill = map.route === "downhill";
  const checkpointList = useMemo(() => {
    if (!raceDownhill) return [];
    if (Array.isArray(map.checkpoints) && map.checkpoints.length) return map.checkpoints;
    const sections = map.sections?.length ? map.sections : DOWNHILL_SECTIONS;
    return sections.slice(1).map((section) => section.from);
  }, [map, raceDownhill]);
  const rawRaceProgress = myPlayer
    ? Number(myPlayer.progress ?? myPlayer.trackS ?? 0) || 0
    : 0;
  const checkpointsCleared = checkpointList.filter((cp) => rawRaceProgress >= cp).length;
  const [checkpointFlash, setCheckpointFlash] = useState(null);
  const checkpointRef = useRef({ count: 0, status: null });
  const checkpointTimerRef = useRef(null);
  useEffect(() => {
    const prev = checkpointRef.current;
    if (room.status !== "racing") {
      prev.count = checkpointsCleared;
      prev.status = room.status;
      return;
    }
    if (prev.status !== "racing") {
      prev.count = checkpointsCleared;
      prev.status = room.status;
      return;
    }
    if (checkpointsCleared > prev.count) {
      const count = Math.min(checkpointsCleared, checkpointList.length);
      const section = map.sections?.[count] || null;
      gameAudio.checkpoint();
      setCheckpointFlash({
        id: `${count}-${Date.now()}`,
        count,
        total: checkpointList.length,
        label: section?.name || `Checkpoint ${count}`,
        difficulty: section?.difficulty || null,
      });
      window.clearTimeout(checkpointTimerRef.current);
      checkpointTimerRef.current = window.setTimeout(() => {
        setCheckpointFlash(null);
      }, 2600);
    }
    prev.count = checkpointsCleared;
    prev.status = room.status;
  }, [checkpointsCleared, checkpointList, map, room.status]);
  useEffect(() => () => window.clearTimeout(checkpointTimerRef.current), []);

  if (!myPlayer) return null;

  const racing = room.status === "racing";
  const countdown = room.status === "countdown";
  const elapsedMs = racing
    ? clamp((room.raceElapsedMs || 0) + (hud.now - (room.serverNow || hud.now)), 0, RACE_CONFIG.RACE_TIME_LIMIT_MS)
    : room.raceElapsedMs || 0;
  const countdownMsLeft = countdown ? Math.max(0, (room.countdownEndsAt || 0) - hud.now) : 0;
  const showGo = racing && elapsedMs < 900;

  const local = hud.local || {};
  const speedRaw = Number(local.speed ?? myPlayer.speed) || 0;
  const speedKmh = formatSpeedKmh(speedRaw);
  const topKmh = Math.max(formatSpeedKmh(myPlayer.topSpeed || 0), speedKmh);
  const speedPct = clamp(speedKmh / 150, 0, 1);
  const boostMs = Number(local.boostMs ?? myPlayer.boostMs) || 0;
  const boostPct = clamp((boostMs / PHYSICS.BOOST_DURATION_MS) * 100, 0, 100);
  const stamina = clamp(Number(local.stamina ?? myPlayer.stamina ?? 100), 0, 100);
  const balance = clamp(Number(local.balance ?? myPlayer.balance ?? 100), 0, 100);
  const crashed = Boolean(local.crashed ?? myPlayer.crashed);
  const recovering = (Number(local.recoveryMs ?? myPlayer.recoveryMs) || 0) > 0;
  const drifting = Boolean(local.drifting);
  const drafting = Boolean(local.drafting);
  const airborne = Boolean(local.airborne ?? myPlayer.airborne);
  const offTrack = Boolean(local.offTrack ?? myPlayer.offTrack);
  const surface = SURFACES[local.surface || myPlayer.surface] || SURFACES.packed;
  const boosting = boostMs > 0;
  const diag = hud.diag;

  // Course progress rail: downhill sections or circuit laps.
  const downhill = map.route === "downhill";
  const sections = map.sections?.length ? map.sections : DOWNHILL_SECTIONS;
  const rawProgress = Number(myPlayer.progress ?? myPlayer.trackS ?? 0) || 0;
  const trackProgress = myPlayer.finished
    ? 1
    : downhill
      ? clamp(rawProgress, 0, 1)
      : clamp(rawProgress / Math.max(1, room.laps), 0, 1);
  const progressPct = Math.round(trackProgress * 100);
  const sectionIndex = downhill
    ? clamp(
      sections.findIndex((section) => trackProgress >= section.from && trackProgress < section.to),
      -1,
      sections.length - 1,
    )
    : -1;
  const currentSection = sectionIndex >= 0 ? sections[sectionIndex] : null;
  const sectionLabel = currentSection?.name || sections[sections.length - 1]?.name || "";
  const progressTicks = downhill
    ? sections.slice(1).map((section) => section.from * 100)
    : Array.from({ length: Math.max(0, room.laps - 1) }, (_, index) => ((index + 1) / room.laps) * 100);
  const lapNow = Math.min(room.laps, (myPlayer.lapsCompleted || 0) + 1);

  const sortedPlayers = [...room.players].sort((a, b) => a.position - b.position || a.seatNumber - b.seatNumber);
  const mySkater = SKATER_BY_ID[myPlayer.skaterId] || SKATERS[0];
  const mySled = SLED_BY_ID[myPlayer.sledId] || SLED_BY_ID[DEFAULT_SLED_ID];
  const awaitingOthers = racing && myPlayer.finished && room.players.some((player) => !player.finished && !player.dnf);
  const cameraName = CAMERA_MODES[(cameraMode % CAMERA_MODES.length + CAMERA_MODES.length) % CAMERA_MODES.length].label;
  const keybinds = settings.keybinds;
  const hint = (action, slot = 0) => keyLabel(keybinds[action]?.[slot]);

  return (
    <section className={`race-screen race-mode-${room.mode} ${paused ? "race-paused" : ""}`} aria-label={`${map.name} live race`}>
      <div className="race-world">
        <RaceCanvas3D
          map={map}
          geometry={geometry}
          net={net}
          playerId={playerId}
          players={room.players}
          settings={settings}
          quality={quality}
          debug={debugPhysics}
          paused={paused}
        />
      </div>
      <div className="race-vignette" aria-hidden="true" />
      {boosting && <div className="race-speedlines" aria-hidden="true" />}

      {/* ---------- Top HUD ---------- */}
      <div className="race-hud-top glass-hud">
        <div className="hud-stat hud-stat-place">
          <span className="hud-label"><Trophy size={13} /> PLACE</span>
          <strong>{myPlayer.position}<small>/{room.players.length}</small></strong>
        </div>
        <div className="hud-stat">
          <span className="hud-label">
            <Flag size={13} /> {isPractice ? "FREE RIDE" : map.route === "downhill" ? "SECTION" : "LAP"}
          </span>
          {downhill && !isPractice ? (
            <strong>
              {sectionIndex >= 0 ? sectionIndex + 1 : Math.max(1, Math.min(sections.length, Math.floor(rawProgress * sections.length) + 1))}
              <small>/{sections.length}</small>
            </strong>
          ) : (
            <strong>
              {isPractice ? "∞" : myPlayer.lap}
              {!isPractice && <small>/{room.laps}</small>}
            </strong>
          )}
        </div>
        <div className="hud-stat hud-stat-timer">
          <span className="hud-label"><Timer size={13} /> {isPractice ? "PRACTICE" : "TIME"}</span>
          <strong>{formatRaceTime(elapsedMs / 1000)}</strong>
        </div>
        <div className="hud-trail">
          <span className="hud-mode-chip">{mode.label}</span>
          <span className="hud-trail-name"><MapIcon size={13} /> {map.name}</span>
          {!mode.ranked && <span className="hud-unranked">Unranked</span>}
        </div>
        <div className="hud-actions">
          <button
            type="button"
            className="hud-icon-btn"
            onClick={cycleCamera}
            title={`Camera: ${cameraName} (V)`}
            aria-label={`Switch camera, current ${cameraName}`}
          >
            <Camera size={17} />
            <span>{cameraName}</span>
          </button>
          <button
            type="button"
            className={`hud-icon-btn ${debugPhysics ? "hud-icon-btn-active" : ""}`}
            onClick={() => toggleDebug()}
            title="Physics Debug Overlay (F3)"
            aria-label="Toggle physics debug overlay"
            aria-pressed={debugPhysics}
          >
            <Activity size={17} />
            <span>F3</span>
          </button>
          {racing && (
            <button
              type="button"
              className="hud-icon-btn"
              onClick={togglePause}
              title="Pause (Esc)"
              aria-label="Pause menu"
            >
              <Pause size={17} />
            </button>
          )}
        </div>
      </div>

      {/* ---------- Track progress rail ---------- */}
      <div className="race-progress glass-hud" aria-label="Track progress">
        <div className="race-progress-head">
          <span className="race-progress-kicker">
            <Flag size={12} />
            {downhill
              ? `${isPractice ? "FREERIDE" : `SECTION ${sectionIndex >= 0 ? sectionIndex + 1 : sections.length}`}${sectionLabel ? ` · ${sectionLabel}` : ""}`
              : myPlayer.finished
                ? "FINISHED"
                : `LAP ${lapNow} OF ${room.laps}`}
          </span>
          <span className="race-progress-pct">{progressPct}%</span>
        </div>
        <div
          className="race-progress-track"
          role="progressbar"
          aria-label="Course progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
        >
          <div className="race-progress-fill" style={{ width: `${progressPct}%` }} />
          {progressTicks.map((tick, index) => (
            <span
              key={index}
              className={`race-progress-tick ${progressPct >= tick ? "race-progress-tick-done" : ""}`}
              style={{ left: `${tick}%` }}
            />
          ))}
          <span
            className={`race-progress-marker ${myPlayer.finished ? "race-progress-marker-done" : ""}`}
            style={{ left: `${progressPct}%` }}
          />
        </div>
        <div className="race-progress-foot">
          <span>START</span>
          <span className="race-progress-foot-mid">
            {myPlayer.finished
              ? "COURSE COMPLETE"
              : downhill
                ? `${!isPractice && checkpointList.length ? `CP ${Math.min(checkpointsCleared, checkpointList.length)}/${checkpointList.length} · ` : ""}${Math.max(0, 100 - progressPct)}% TO VALLEY`
                : `${Math.max(0, room.laps - (myPlayer.lapsCompleted || 0))} LAP${room.laps - (myPlayer.lapsCompleted || 0) === 1 ? "" : "S"} TO GO`}
          </span>
          <span>FINISH</span>
        </div>
      </div>

      {checkpointFlash && !myPlayer.finished && (
        <div key={checkpointFlash.id} className="race-checkpoint-toast glass-hud" role="status" aria-live="polite">
          <span className="race-checkpoint-badge"><Flag size={15} /></span>
          <span className="race-checkpoint-copy">
            <span className="race-checkpoint-kicker">
              CHECKPOINT {checkpointFlash.count}/{checkpointFlash.total}
            </span>
            <strong>{checkpointFlash.label}</strong>
          </span>
          {checkpointFlash.difficulty && (
            <em className={`race-checkpoint-diff race-checkpoint-diff-${checkpointFlash.difficulty}`}>
              {DIFFICULTY_LABELS[checkpointFlash.difficulty] || checkpointFlash.difficulty}
            </em>
          )}
        </div>
      )}

      {/* ---------- Live standings ---------- */}
      <aside className="race-standings glass-hud" aria-label="Live standings">
        <div className="race-panel-title"><Users size={14} /> STANDINGS</div>
        <ol className="race-standings-list">
          {sortedPlayers.map((player) => {
            const skater = SKATER_BY_ID[player.skaterId] || SKATERS[0];
            const isMe = player.id === playerId;
            return (
              <li
                key={player.id}
                className={`race-standing ${isMe ? "race-standing-me" : ""} ${player.connected ? "" : "race-standing-offline"}`}
              >
                <span className="race-standing-place">{player.position}</span>
                <span className="race-standing-dot" style={{ background: skater.color }} />
                <SkaterAvatar skaterId={player.skaterId} size={24} />
                <span className="race-standing-name">
                  {player.name}
                  {isMe && <em>YOU</em>}
                  {player.isBot && <em className="bot-tag">BOT</em>}
                </span>
                <span className="race-standing-meta">
                  {player.finished
                    ? formatRaceTime(player.finishTime)
                    : player.connected
                      ? (isPractice
                        ? "Riding"
                        : map.route === "downhill"
                          ? `${Math.round(Math.min(100, Math.max(0, (player.progress || 0) * 100)))}%`
                          : `L${player.lap}`)
                      : "Away"}
                </span>
              </li>
            );
          })}
        </ol>
      </aside>

      {/* ---------- Minimap + speed cluster ---------- */}
      <aside className="race-side" aria-label="Minimap and speed">
        <div className="race-minimap-card glass-hud">
          <TrackPreview mapId={map.id} dots={hud.dots} strokeWidth={11} />
          <span className="race-minimap-label">
            <MapIcon size={13} /> {map.name}
          </span>
        </div>

        <div className="race-speed-card glass-hud">
          <div className="race-speed-top">
            <div
              className="speed-dial"
              style={{ "--speed-pct": `${Math.round(speedPct * 100)}deg` }}
              aria-hidden="true"
            >
              <span><Gauge size={16} /></span>
            </div>
            <div className="race-speed-value">
              <strong>{speedKmh}</strong>
              <span>km/h</span>
            </div>
            <div className="race-speed-rider">
              <SkaterAvatar skaterId={myPlayer.skaterId} size={38} />
              <small>{mySkater.name}</small>
            </div>
          </div>

          <div className="hud-meters">
            <div className="hud-meter-row">
              <span className="hud-meter-label"><Zap size={13} /> BOOST</span>
              <div className={`hud-meter hud-meter-boost ${boosting ? "hud-meter-active" : ""}`}>
                <div className="hud-meter-fill" style={{ width: `${boostPct}%` }} />
              </div>
            </div>
            <div className="hud-meter-row">
              <span className="hud-meter-label"><Snowflake size={13} /> STAMINA</span>
              <div className={`hud-meter hud-meter-stamina ${stamina < 25 ? "hud-meter-low" : ""}`}>
                <div className="hud-meter-fill" style={{ width: `${stamina}%` }} />
              </div>
            </div>
            <div className="hud-meter-row">
              <span className="hud-meter-label"><Shield size={13} /> BALANCE</span>
              <div className={`hud-meter hud-meter-balance ${crashed ? "hud-meter-crash" : balance < 40 ? "hud-meter-low" : ""}`}>
                <div className="hud-meter-fill" style={{ width: `${balance}%` }} />
              </div>
            </div>
          </div>

          <div className="race-badges">
            <span className="race-badge"><Gauge size={12} /> Top {topKmh} km/h</span>
            <span className={`race-badge race-badge-surface ${offTrack ? "race-badge-danger" : ""}`}>
              {offTrack ? "OFF TRAIL" : surface.label}
            </span>
            {crashed && <span className="race-badge race-badge-danger">CRASHED</span>}
            {!crashed && recovering && <span className="race-badge race-badge-air">RECOVERING</span>}
            {drifting && <span className="race-badge race-badge-drift"><Wind size={12} /> DRIFT</span>}
            {drafting && <span className="race-badge race-badge-draft"><Wind size={12} /> SLIPSTREAM</span>}
            {boosting && <span className="race-badge race-badge-boost"><Zap size={12} /> BOOSTING!</span>}
            {airborne && <span className="race-badge race-badge-air">AIRBORNE</span>}
          </div>
          <span className="race-sled-line">{mySled.name} · {mySled.title}</span>
        </div>
      </aside>

      {debugPhysics && diag && (
        <aside className="race-debug-panel glass-hud" aria-label="Physics debug telemetry">
          <div className="race-panel-title"><Activity size={13} /> PHYSICS DEBUG (F3)</div>
          <dl className="race-debug-grid">
            <dt>Speed</dt><dd>{formatSpeedKmh(diag.speed)} km/h ({diag.speed.toFixed(1)})</dd>
            <dt>Vel (vx,vy,vz)</dt><dd>{diag.vx.toFixed(0)}, {diag.vy.toFixed(0)}, {diag.vz.toFixed(0)}</dd>
            <dt>Surface / μk / μr</dt><dd>{diag.surface} · {diag.muKinetic} · {diag.muRolling}</dd>
            <dt>Slip / Slope</dt><dd>{diag.slipDeg.toFixed(1)}° / {diag.slopeDeg.toFixed(1)}°</dd>
            <dt>Balance</dt><dd>{diag.balance.toFixed(0)}% {diag.crashed ? `(${diag.crashReason || "crash"})` : ""}</dd>
            <dt>Wind / Gust</dt><dd>{diag.windStrength.toFixed(2)} (×{diag.windGust.toFixed(2)})</dd>
            <dt>Air / Draft</dt><dd>{diag.airborne ? "AIR" : "GND"} · {diag.drafting ? "DRAFT" : "—"}</dd>
            <dt>Net Pending / Ack</dt><dd>{diag.pendingInputs} · #{diag.lastServerSeq}</dd>
            <dt>Reconcile Δ / Jitter</dt><dd>{diag.reconcileDiff.toFixed(2)} · {diag.jitterMs.toFixed(1)}ms</dd>
            <dt>Rapier 3D</dt><dd>{diag.rapier?.active ? `${diag.rapier.bodies}B/${diag.rapier.colliders}C` : "init…"}</dd>
            <dt>Rapier Ray</dt><dd>{diag.rapier?.rayHit ? `${diag.rapier.rayDist.toFixed(1)}u (${(diag.rapier.slopeDeg || 0).toFixed(1)}°)` : "no hit"}</dd>
          </dl>
          <div className="race-debug-legend">
            <span><i style={{ background: "#22c55e" }} /> vel</span>
            <span><i style={{ background: "#06b6d4" }} /> fwd</span>
            <span><i style={{ background: "#fb923c" }} /> lat</span>
            <span><i style={{ background: "#ef4444" }} /> knock</span>
            <span><i style={{ background: "#facc15" }} /> normal</span>
          </div>
        </aside>
      )}

      {awaitingOthers && (
        <div className="race-finished-banner glass-hud" role="status">
          <Medal size={18} />
          <span>
            You crossed the line in <b>{ordinal(myPlayer.position)}</b>! Waiting for the rest of the pack…
          </span>
        </div>
      )}

      {racing && !paused && (
        <div className="race-controls-hint" aria-hidden="true">
          <span><kbd>{hint("accelerate", 0)}</kbd><kbd>{hint("accelerate", 1)}</kbd> Accelerate</span>
          <span><kbd>{hint("brake", 0)}</kbd> Brake</span>
          <span><kbd>{hint("left", 0)}</kbd><kbd>{hint("right", 0)}</kbd> Steer</span>
          <span><kbd>{hint("drift", 0)}</kbd> Drift</span>
          <span><kbd>{hint("jump", 0)}</kbd> Jump</span>
          <span><kbd>Esc</kbd> Pause</span>
        </div>
      )}

      {(countdown || showGo) && !paused && (
        <div className={`race-countdown ${showGo ? "race-countdown-go" : ""}`} role="status" aria-live="assertive">
          <span className="race-countdown-kicker">
            <Snowflake size={16} /> {countdown ? "GET READY" : "RACE ON"}
          </span>
          <strong key={showGo ? "go" : countdownLabel(countdownMsLeft)}>
            {showGo ? "GO!" : countdownLabel(countdownMsLeft)}
          </strong>
          <p>
            {countdown
              ? `Hold ${hint("accelerate", 0)} / ${hint("accelerate", 1)} when the light turns green.`
              : "Snow flies. Carve boost pads, drift corners and chase the pack!"}
          </p>
        </div>
      )}

      {racing && !paused && !myPlayer.finished && (
        <div className="race-practice-bar">
          {isPractice && (
            <button type="button" className="btn btn-ghost btn-small" onClick={handleEndPractice}>
              <Flag size={14} /> End Practice
            </button>
          )}
        </div>
      )}

      {/* ---------- Pause overlay ---------- */}
      {paused && (
        <div className="race-pause-overlay" role="dialog" aria-modal="true" aria-label="Paused">
          <div className="race-pause-card glass-panel">
            <span className="eyebrow"><Pause size={14} /> PAUSED</span>
            <h2>Taking a snow breather</h2>
            <p>
              {racing
                ? "Your sled coasts on the server while the pack keeps moving. Jump back in when you're ready."
                : "The race hasn't started yet."}
            </p>
            <div className="race-pause-actions">
              <button type="button" className="btn btn-coral btn-block" onClick={togglePause}>
                <Play size={18} /> Resume Race
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={cycleCamera}>
                <Camera size={17} /> Camera: {cameraName}
              </button>
              {isPractice && (
                <button type="button" className="btn btn-ice btn-block" onClick={handleEndPractice}>
                  <Flag size={17} /> Finish Practice
                </button>
              )}
              <button type="button" className="btn btn-danger-ghost btn-block" onClick={goHome}>
                Leave Race
              </button>
            </div>
            <div className="race-pause-keys">
              <span><kbd>{hint("accelerate", 0)}</kbd> Accelerate</span>
              <span><kbd>{hint("brake", 0)}</kbd> Brake</span>
              <span><kbd>{hint("left", 0)}</kbd><kbd>{hint("right", 0)}</kbd> Steer</span>
              <span><kbd>{hint("drift", 0)}</kbd> Drift</span>
              <span><kbd>{hint("jump", 0)}</kbd> Jump</span>
              <span><kbd>Right-drag</kbd> Free look</span>
            </div>
          </div>
        </div>
      )}

      <div className="race-sr-servers" aria-live="polite">
        {mySkater.name} · {mySkater.title} · predicted tick {TICK_MS.toFixed(1)} ms
      </div>
    </section>
  );
}
