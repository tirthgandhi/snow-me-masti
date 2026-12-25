import { useEffect, useState } from "react";
import { Dices } from "lucide-react";
import { SCATTER_CONFIG } from "@snow-me-masti/shared";
import AvatarBadge from "./AvatarBadge.jsx";
import { useRoom } from "../../hooks/useRoom.js";

const DIE_LETTERS = SCATTER_CONFIG.DIE_LETTERS.split("");

export default function LetterRollView() {
  const { room } = useRoom();
  const [displayLetter, setDisplayLetter] = useState(room.letter || "A");

  useEffect(() => {
    const offset = (room.serverNow || Date.now()) - Date.now();
    const interval = window.setInterval(() => {
      const remaining = (room.phaseEndsAt || 0) - (Date.now() + offset);
      if (remaining < 550) {
        setDisplayLetter(room.letter);
      } else {
        setDisplayLetter(DIE_LETTERS[Math.floor(Math.random() * DIE_LETTERS.length)]);
      }
    }, 55);
    return () => window.clearInterval(interval);
  }, [room.phaseEndsAt, room.serverNow, room.letter]);

  return (
    <div className="roll-stage">
      <div className="roll-round-badge">ROUND {room.roundNumber} OF {room.totalRounds}</div>
      <h1 className="roll-heading">Rolling the letter die…</h1>
      <p className="roll-subtitle">Category pack #{room.categoryListNumber} · 12 categories on the way</p>

      <div className="die-scene">
        <div className={`letter-die rolling-die ${displayLetter === room.letter ? "die-landed" : ""}`}>
          <span className="die-dot die-dot-tl" />
          <span className="die-dot die-dot-br" />
          <span className="die-letter">{displayLetter}</span>
        </div>
        <div className="die-shadow" />
      </div>

      <div className="roll-die-note"><Dices size={18} /> Original 20-sided Scattergories die (letters A–W)</div>

      <div className="roll-players">
        {room.players.map((player) => (
          <div key={player.id} className="roll-player-chip">
            <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="sm" />
            <span>{player.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
