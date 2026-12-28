import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { LogOut, Snowflake, Wifi, WifiOff } from "lucide-react";
import BrandLogo from "../components/BrandLogo.jsx";
import Snowfall from "../components/Snowfall.jsx";
import LobbyView from "../components/room/LobbyView.jsx";
import RaceView from "../components/room/RaceView.jsx";
import ResultsView from "../components/room/ResultsView.jsx";
import { useRoom } from "../hooks/useRoom.js";
import { useToast } from "../hooks/useToast.js";

const STATUS_LABELS = {
  lobby: "Lobby",
  countdown: "Get ready",
  racing: "Racing",
  finished: "Results",
};

export default function RoomPage() {
  const { code: rawCode = "" } = useParams();
  const code = rawCode.toUpperCase();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { room, playerId, myPlayer, socketReady, rejoinRoom, leaveRoom } = useRoom();

  const alreadyInside = room?.code === code && Boolean(playerId) && Boolean(myPlayer);
  const removedFromRoom = room?.code === code && Boolean(playerId) && !myPlayer;

  const [checking, setChecking] = useState(!alreadyInside);
  const [failed, setFailed] = useState(false);
  const [launching, setLaunching] = useState(false);
  const prevStatusRef = useRef(room?.status);
  const leavingRef = useRef(false);
  const wasInsideRef = useRef(alreadyInside);

  // Show a brief loading transition when the host starts the race from the lobby.
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = room?.status;
    if (prev === "lobby" && room?.status === "countdown") {
      setLaunching(true);
      const timer = window.setTimeout(() => setLaunching(false), 1100);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [room?.status]);

  useEffect(() => {
    if (alreadyInside) {
      wasInsideRef.current = true;
      setChecking(false);
      setFailed(false);
      return undefined;
    }
    if (leavingRef.current) return undefined;
    if (wasInsideRef.current) {
      // Our seat vanished while we were in the room (closed, expired or removed).
      // The provider already shows any closure notice; go home without re-prefilling a dead code.
      leavingRef.current = true;
      leaveRoom();
      navigate("/", { replace: true });
      return undefined;
    }
    let cancelled = false;
    setChecking(true);
    setFailed(false);
    rejoinRoom(code).then((result) => {
      if (cancelled) return;
      setChecking(false);
      if (!result.ok) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [code, alreadyInside, leaveRoom, navigate, rejoinRoom]);

  useEffect(() => {
    if (failed || removedFromRoom) {
      notify(`Enter your name to join room ${code} — your old seat is no longer active.`, "info");
    }
  }, [failed, removedFromRoom, code, notify]);

  function handleLeave() {
    const racingNow = room && (room.status === "racing" || room.status === "countdown");
    if (racingNow && !window.confirm("Leave the race? Your racer will be removed from the room.")) {
      return;
    }
    leavingRef.current = true;
    leaveRoom();
    navigate("/", { replace: true });
  }

  if (failed || removedFromRoom) {
    return <Navigate to={`/?code=${code}`} replace />;
  }

  if (checking || !room || room.code !== code || !myPlayer) {
    return (
      <div className="room-loading-screen">
        <Snowfall count={22} />
        <BrandLogo />
        <div className="loading-card" role="status">
          <span className="loading-spinner" aria-hidden="true"><Snowflake size={30} /></span>
          <p>Connecting to room <b>{code}</b>…</p>
          <small>Restoring your racer seat</small>
        </div>
      </div>
    );
  }

  const inRace = room.status === "countdown" || room.status === "racing";
  const statusLabel = STATUS_LABELS[room.status] || "Lobby";

  return (
    <div className={`room-shell ${inRace ? "room-shell-race" : ""}`}>
      <header className="room-topbar">
        <BrandLogo compact />
        <div className="room-topbar-center">
          <span className="room-code-pill" title="Room code">
            <span className="room-code-dot" aria-hidden="true" />
            {room.code}
          </span>
          <span className={`race-status-pill race-status-${room.status}`}>{statusLabel}</span>
        </div>
        <div className="room-topbar-right">
          <span className={`conn-pill ${socketReady ? "conn-online" : "conn-offline"}`}>
            {socketReady ? <Wifi size={14} /> : <WifiOff size={14} />}
            {socketReady ? "Live" : "Reconnecting…"}
          </span>
          <button type="button" className="leave-btn" onClick={handleLeave}>
            <LogOut size={16} /> Leave
          </button>
        </div>
      </header>

      <main className={`room-main ${inRace ? "room-main-race" : ""}`}>
        {room.status === "lobby" && <LobbyView />}
        {inRace && <RaceView />}
        {room.status === "finished" && <ResultsView />}
      </main>

      {launching && (
        <div className="race-loading-overlay" role="status" aria-live="polite">
          <Snowflake size={40} className="spin" />
          <h2>Loading race…</h2>
          <p>Setting the gates, skaters and snowfall for room {room.code}.</p>
          <div className="race-loading-track" aria-hidden="true"><span /></div>
        </div>
      )}
    </div>
  );
}
