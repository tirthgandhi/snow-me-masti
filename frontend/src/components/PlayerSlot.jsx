import { Crown, ShieldCheck, UserRound } from "lucide-react";
import { Badge } from "./ui.jsx";
import PlayerAvatar from "./PlayerAvatar.jsx";

export default function PlayerSlot({ player, index }) {
  if (!player) {
    return (
      <div className="player-slot player-slot-empty">
        <span className="slot-number">0{index + 1}</span>
        <span className="player-avatar slot-vacant"><UserRound size={20} /></span>
        <span className="slot-open">Open sled</span>
        <span className="slot-waiting">Waiting for rider</span>
      </div>
    );
  }
  return (
    <div className={`player-slot ${player.host ? "player-slot-host" : ""}`}>
      <span className="slot-number">0{index + 1}</span>
      <PlayerAvatar initials={player.initials} className={`avatar-${index % 4}`} label={`${player.name} avatar`} />
      <div className="player-slot-info">
        <span className="player-slot-name">
          {player.name} {player.host && <Crown size={13} className="host-crown" aria-label="Host" />}
        </span>
        <span className="player-loadout">{player.character} · {player.sled}</span>
      </div>
      <Badge tone={player.ready ? "green" : "muted"}>
        {player.ready ? <><ShieldCheck size={12} /> Ready</> : "Not ready"}
      </Badge>
    </div>
  );
}
