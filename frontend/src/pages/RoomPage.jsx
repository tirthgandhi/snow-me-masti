import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { LogOut, Wifi, WifiOff } from "lucide-react";
import BrandLogo from "../components/scatter/BrandLogo.jsx";
import LobbyView from "../components/scatter/LobbyView.jsx";
import LetterRollView from "../components/scatter/LetterRollView.jsx";
import PlayingView from "../components/scatter/PlayingView.jsx";
import ReviewView from "../components/scatter/ReviewView.jsx";
import FinishedView from "../components/scatter/FinishedView.jsx";
import { useRoom } from "../hooks/useRoom.js";
import { useToast } from "../hooks/useToast.js";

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

  useEffect(() => {
    if (alreadyInside) {
      setChecking(false);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    setFailed(false);
    rejoinRoom(code).then((ok) => {
      if (cancelled) return;
      setChecking(false);
      if (!ok) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [code, alreadyInside, rejoinRoom]);

  useEffect(() => {
    if (failed || removedFromRoom) {
      notify(`Join room ${code} with your name to continue.`, "info");
    }
  }, [failed, removedFromRoom, code, notify]);

  function handleLeave() {
    if (room && room.status !== "lobby" && !window.confirm("Leave the room while a game is running?")) {
      return;
    }
    leaveRoom();
    navigate("/", { replace: true });
  }

  if (failed || removedFromRoom) {
    return <Navigate to={`/?code=${code}`} replace />;
  }

  if (checking || !room || room.code !== code || !myPlayer) {
    return (
      <div className="room-loading-screen">
        <BrandLogo small />
        <div className="loading-card">
          <span className="loading-die">?</span>
          <p>Connecting to room <b>{code}</b>…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="room-shell">
      <header className="room-topbar">
        <BrandLogo small />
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

      <main className="room-main">
        {room.status === "lobby" && <LobbyView />}
        {room.status === "rolling" && <LetterRollView />}
        {room.status === "playing" && <PlayingView />}
        {room.status === "review" && <ReviewView />}
        {room.status === "finished" && <FinishedView />}
      </main>
    </div>
  );
}
