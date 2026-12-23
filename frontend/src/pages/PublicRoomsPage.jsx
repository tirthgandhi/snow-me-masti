import { useEffect, useState } from "react";
import { Compass, RefreshCw, Users } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import RoomCard from "../components/RoomCard.jsx";
import { useToast } from "../hooks/useToast.js";
import { DEMO_MODE, demoRooms } from "../data/game-data.js";
import { useGameStore } from "../stores/useGameStore.js";
import { Button, EmptyState, PageHeading } from "../components/ui.jsx";

export default function PublicRoomsPage() {
  const [rooms, setRooms] = useState(DEMO_MODE ? demoRooms : []);
  const [loading, setLoading] = useState(!DEMO_MODE);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const setActiveRoom = useGameStore((state) => state.setActiveRoom);
  const { notify } = useToast();

  useEffect(() => {
    if (DEMO_MODE) return undefined;
    let active = true;
    api.get("/rooms", { params: { privacy: "public", status: "waiting" } })
      .then(({ data }) => { if (active) setRooms(data.rooms || data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.status === 404
          ? "Public room discovery is waiting for the rooms API."
          : "Couldn't load public rooms. Check your connection and retry.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function join(room) {
    if (DEMO_MODE) {
      setActiveRoom(room);
      navigate(`/lobby/${room.code || room.roomCode}`);
      return;
    }
    try {
      const { data } = await api.post(`/rooms/${room.roomCode}/join`);
      setActiveRoom(data);
      navigate(`/lobby/${room.roomCode}`);
    } catch (requestError) {
      notify(requestError.response?.data?.message || "Couldn't join that room.", "error");
    }
  }

  return (
    <div className="page-container">
      <PageHeading
        eyebrow="THE MOUNTAIN'S OPEN"
        title="Find a room."
        description="Join a crew already warming up, or make your own starting gate."
        action={<Button as="link" to="/rooms/create"><span>＋</span> Create room</Button>}
      />
      <div className="rooms-toolbar">
        <div className="rooms-filter-copy"><span className="pulse-dot" /> <b>{DEMO_MODE ? rooms.length : "—"}</b> rooms looking for riders</div>
        <Link className="text-link" to="/rooms/join">Have an invite code? Join a private room <Compass size={15} /></Link>
      </div>
      {DEMO_MODE && <div className="demo-banner"><span>DEMO DATA</span> These rooms are preview examples, not live sessions. <Link to="/rooms/join">Try a demo code</Link></div>}
      {loading && <div className="loading-screen"><span className="loading-mark">❄</span> Looking for open rooms…</div>}
      {error && (
        <div className="integration-alert" role="status">{error}
          <Button size="small" variant="ghost" onClick={() => window.location.reload()}><RefreshCw size={14} /> Retry</Button>
        </div>
      )}
      {!loading && rooms.length > 0 && <div className="room-list">{rooms.map((room) => <RoomCard key={room.code || room.roomCode} room={{
        code: room.code || room.roomCode,
        name: room.name || room.roomName,
        route: room.route || room.selectedRoute?.routeName || "Route selection",
        players: room.players || room.currentPlayers,
        maxPlayers: room.maxPlayers,
        privacy: room.privacy === "public" ? "Public" : room.privacy,
        host: room.host || "Rider",
      }} onJoin={() => join(room)} />)}</div>}
      {!loading && !error && rooms.length === 0 && (
        <EmptyState icon={Users} title="No open rooms just yet" description="Be the first to invite the crew and get a race started." action={<Button as="link" to="/rooms/create">Create a room</Button>} />
      )}
      {!DEMO_MODE && !error && rooms.length === 0 && <p className="preview-note">Live room data appears when the rooms API is connected.</p>}
    </div>
  );
}
