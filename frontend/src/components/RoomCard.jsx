import { ArrowRight, LockKeyhole, Users } from "lucide-react";
import { Button, Badge } from "./ui.jsx";

export default function RoomCard({ room, onJoin, loading = false }) {
  const full = room.players >= room.maxPlayers;
  return (
    <article className="room-card">
      <div className="room-card-main">
        <div className="room-card-title">
          <span className="room-code">{room.code}</span>
          {room.privacy === "Private" && <LockKeyhole size={14} aria-label="Private room" />}
        </div>
        <h3>{room.name}</h3>
        <p>{room.route} <span>·</span> hosted by <b>{room.host}</b></p>
      </div>
      <div className="room-card-side">
        <Badge tone={full ? "muted" : "green"}>{full ? "Full" : "Waiting"}</Badge>
        <span className="room-capacity"><Users size={15} /> {room.players}/{room.maxPlayers}</span>
        <Button
          size="small"
          variant={full ? "ghost" : "secondary"}
          disabled={full || loading}
          onClick={() => onJoin?.(room)}
        >
          Join <ArrowRight size={15} />
        </Button>
      </div>
    </article>
  );
}
