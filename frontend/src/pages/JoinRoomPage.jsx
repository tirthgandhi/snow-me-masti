import { useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, Users } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../services/api.js";
import { DEMO_MODE, demoRooms } from "../data/game-data.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../stores/useGameStore.js";
import { Button, GlassCard, TextField } from "../components/ui.jsx";

export default function JoinRoomPage() {
  const [searchParams] = useSearchParams();
  const [code, setCode] = useState(() => (searchParams.get("code") || "").toUpperCase());
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { notify } = useToast();
  const setActiveRoom = useGameStore((state) => state.setActiveRoom);

  async function submit(event) {
    event.preventDefault();
    const roomCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,16}$/.test(roomCode)) {
      setError("Enter a room code between 4 and 16 letters or numbers.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      if (DEMO_MODE) {
        const room = demoRooms.find((item) => item.code === roomCode);
        if (!room) {
          setError("That preview room code wasn't found. Try FROST7, SNOW22, or BLIZZ8.");
          return;
        }
        setActiveRoom(room);
        notify(`You're joining ${room.name}.`, "success");
        navigate(`/lobby/${room.code}`);
        return;
      }
      const { data } = await api.post("/rooms/join", { roomCode });
      setActiveRoom(data);
      navigate(`/lobby/${data.roomCode || roomCode}`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Room joining isn't connected yet. Try again later.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-container page-container-narrow join-page">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Back to base camp</Link>
      <div className="join-layout">
        <div className="join-copy">
          <p className="eyebrow">YOUR CREW HAS A SPOT</p>
          <h1>Meet them<br />at the <span>starting line.</span></h1>
          <p>Got an invite? Drop in the room code and we’ll get your sled pointed downhill.</p>
          <div className="join-perks"><span><Users size={16} /> Up to ten riders</span><span><KeyRound size={16} /> Private invite codes</span></div>
        </div>
        <GlassCard className="join-form-card">
          <div className="join-icon"><KeyRound size={23} /></div>
          <h2>Enter room code</h2>
          <p>It’s on the invite your host shared with you.</p>
          <form onSubmit={submit}>
            <TextField
              label="Room code"
              name="room-code"
              placeholder="e.g. FROST7"
              autoComplete="off"
              maxLength={16}
              value={code}
              onChange={(event) => { setCode(event.target.value.toUpperCase()); setError(""); }}
              error={error}
              required
            />
            {DEMO_MODE && <p className="demo-mode-note">Preview codes: FROST7 · SNOW22 · BLIZZ8</p>}
            <Button type="submit" size="large" className="join-submit" loading={loading}>Join room <ArrowRight size={17} /></Button>
          </form>
          <div className="join-separator"><span>OR</span></div>
          <Link to="/rooms" className="join-browse-link">Browse public rooms <ArrowRight size={15} /></Link>
        </GlassCard>
      </div>
    </div>
  );
}
