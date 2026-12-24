import { useEffect, useState } from "react";
import { ArrowLeft, Keyboard, Snowflake } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import RaceScene from "../game/RaceScene.jsx";
import GameHUD from "../components/GameHUD.jsx";
import Minimap from "../components/Minimap.jsx";
import { DEMO_MODE, routes } from "../data/game-data.js";

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds % 60).toFixed(2).padStart(5, "0");
  return `${String(minutes).padStart(2, "0")}:${remainder}`;
}

export default function GameplayPage() {
  const { roomCode } = useParams();
  const [seconds, setSeconds] = useState(0);
  const [steer, setSteer] = useState(0);
  const [tucking, setTucking] = useState(false);
  const route = routes[0];

  useEffect(() => {
    if (!DEMO_MODE) return undefined;
    const timer = window.setInterval(() => setSeconds((value) => value + 0.1), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!DEMO_MODE) return undefined;
    const onKeyDown = (event) => {
      if (event.repeat) return;
      if (event.key.toLowerCase() === "a" || event.key === "ArrowLeft") setSteer(-1);
      if (event.key.toLowerCase() === "d" || event.key === "ArrowRight") setSteer(1);
      if (event.key.toLowerCase() === "w" || event.key === "ArrowUp") setTucking(true);
    };
    const onKeyUp = (event) => {
      if (["a", "d", "arrowleft", "arrowright"].includes(event.key.toLowerCase())) setSteer(0);
      if (["w", "arrowup"].includes(event.key.toLowerCase())) setTucking(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const speed = DEMO_MODE ? Math.round((tucking ? 79 : 53) + Math.abs(steer) * 3 + Math.sin(seconds * 2) * 5) : "—";
  return (
    <main className="game-page">
      <div className="game-world"><RaceScene steer={steer} /></div>
      <div className="game-top-brand">
        <Link to={`/lobby/${roomCode || "FROST7"}`} aria-label="Return to lobby"><ArrowLeft size={18} /></Link>
        <span><Snowflake size={17} /> SNOW ME MASTI</span>
        <i />
        <small>{route.name.toUpperCase()}</small>
      </div>
      <GameHUD demo={DEMO_MODE} timer={DEMO_MODE ? formatTime(seconds) : "—:—.--"} speed={speed} position={DEMO_MODE ? 4 : "—"} />
      <div className="game-route-banner"><span className="pulse-dot" /> {DEMO_MODE ? "LOCAL PREVIEW RUN" : "RACE SESSION NOT CONNECTED"}<b> · </b> {route.name}</div>
      {DEMO_MODE ? (
        <>
          <div className="game-side-rank">
            <span>LIVE POSITIONS · PREVIEW</span>
            {[["01", "IP", "icepilot"], ["02", "PH", "powderhound"], ["03", "SD", "snowday"], ["04", "FR", "you"]].map(([rank, initials, name]) => (
              <div className={name === "you" ? "game-rank-row game-rank-self" : "game-rank-row"} key={rank}><b>{rank}</b><i>{initials}</i><span>{name}</span></div>
            ))}
          </div>
          <Minimap routeName={route.name} completed={3} total={5} />
        </>
      ) : (
        <>
          <div className="game-side-rank"><span>LIVE POSITIONS</span><p>Waiting for race synchronization.</p></div>
          <div className="game-minimap game-minimap-empty"><span>ROUTE MAP</span><p>Checkpoint data appears when the race service is connected.</p></div>
        </>
      )}
      <div className="game-controls-hint"><Keyboard size={14} /> {DEMO_MODE ? "A / D or ← / → to steer · W / ↑ to tuck" : "Controls will activate when the multiplayer race service is connected."}</div>
      <Link className="game-exit-link" to={`/lobby/${roomCode || "FROST7"}`}>Return to lobby</Link>
    </main>
  );
}
