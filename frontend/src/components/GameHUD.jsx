import { useState } from "react";
import { Flag, Pause, Play, Volume2, VolumeX, Wind, X } from "lucide-react";
import { Button } from "./ui.jsx";
import Speedometer from "./Speedometer.jsx";

export default function GameHUD({
  demo = false,
  timer = "00:00.00",
  speed = 0,
  position = "—",
}) {
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  return (
    <>
      <div className="game-hud-top">
        <div className="hud-chip hud-position"><span className="hud-label">POSITION</span><b>{position}<small> / {demo ? "8" : "—"}</small></b></div>
        <div className="hud-chip hud-timer"><span className="hud-label">RACE TIME</span><b>{timer}</b></div>
        <button className="hud-icon" aria-label={muted ? "Enable sound" : "Mute sound"} onClick={() => setMuted((value) => !value)}>
          {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        <button className="hud-icon" aria-label="Pause race" onClick={() => setPaused(true)}><Pause size={19} /></button>
      </div>
      <div className="game-hud-bottom">
        <Speedometer speed={speed} available={demo} />
        <div className="hud-checkpoints">
          <span><Flag size={14} /> CHECKPOINTS</span>
          <div className="checkpoint-track"><i /><i /><i className={demo ? "checkpoint-current" : ""} /><i /><i /></div>
          <small>{demo ? "03" : "—"} <b>/</b> {demo ? "05" : "—"}</small>
        </div>
        <div className="hud-weather"><Wind size={18} /><span>{demo ? "LIGHT SNOW" : "—"}</span></div>
      </div>
      <div className="game-controls-hint"><kbd>A</kbd><kbd>D</kbd> steer <kbd>W</kbd> tuck</div>
      <div className="game-demo-flag">{demo ? "LOCAL PREVIEW" : "RACE SERVICE OFFLINE"}</div>
      {paused && (
        <div className="pause-overlay" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div className="pause-card">
            <button className="icon-button pause-close" aria-label="Close pause menu" onClick={() => setPaused(false)}><X size={19} /></button>
            <span className="pause-mark">Ⅱ</span>
            <p className="eyebrow">TAKE A BREATHER</p>
            <h2 id="pause-title">Race paused</h2>
            <p>{demo ? "The local preview is paused. Your online race session is not connected." : "Online race controls will connect when multiplayer is available."}</p>
            <Button onClick={() => setPaused(false)}><Play size={16} /> {demo ? "Resume preview" : "Close pause menu"}</Button>
          </div>
        </div>
      )}
    </>
  );
}
