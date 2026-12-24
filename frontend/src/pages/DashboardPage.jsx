import { useEffect, useState } from "react";
import { Activity, ArrowRight, Clock3, Crown, Plus, Trophy, Users, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { DEMO_MODE, demoHistory, demoLeaderboard, demoPlayer, demoRooms } from "../data/game-data.js";
import PlayerAvatar from "../components/PlayerAvatar.jsx";
import RoomCard from "../components/RoomCard.jsx";
import { Badge, Button, GlassCard } from "../components/ui.jsx";

export default function DashboardPage() {
  const [profile, setProfile] = useState(DEMO_MODE ? demoPlayer : null);
  const rooms = DEMO_MODE ? demoRooms.slice(0, 2) : [];
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (DEMO_MODE) return undefined;
    let active = true;
    api.get("/profile")
      .then(({ data }) => { if (active) setProfile(data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.status === 404
          ? "Profile API isn't connected yet."
          : "We couldn't load your rider profile.");
      });
    return () => { active = false; };
  }, []);

  const displayName = profile?.username || "Rider";
  return (
    <div className="page-container">
      <div className="dashboard-welcome">
        <div className="welcome-avatar">{profile?.avatar || "?"}<span className="avatar-online" /></div>
        <div className="welcome-copy">
          <p className="eyebrow">YOUR BASE CAMP {DEMO_MODE && <Badge tone="blue">DEMO DATA</Badge>}</p>
          <h1>Welcome back, <span>{displayName}</span>.</h1>
          <p>{DEMO_MODE ? "The mountain's looking good today. Ready for another run?" : "Connect your player account to see your stats and crew."}</p>
        </div>
        <div className="welcome-actions">
          <Button as="link" to="/rooms/create"><Plus size={17} /> Create room</Button>
          <Button as="link" to="/rooms/join" variant="secondary">Join a room <ArrowRight size={16} /></Button>
        </div>
      </div>

      {error && <div className="integration-alert" role="status">{error} <Link to="/login">Log in</Link> or turn on preview mode to explore sample UI.</div>}
      <section className="stats-grid" aria-label="Player statistics">
        {[
          { label: "RACES RUN", value: profile?.totalRaces ?? "—", icon: Activity, color: "blue" },
          { label: "PODIUM FINISHES", value: profile?.wins ?? "—", icon: Trophy, color: "gold" },
          { label: "PERSONAL BEST", value: profile?.bestTime ?? "—", icon: Clock3, color: "mint" },
          { label: "RIDER LEVEL", value: profile?.level ? `LVL ${profile.level}` : "—", icon: Crown, color: "violet" },
        ].map(({ label, value, icon: Icon, color }) => (
          <GlassCard className="stat-card" key={label}>
            <div className={`stat-icon stat-icon-${color}`}><Icon size={18} /></div>
            <span className="stat-label">{label}</span><strong>{value}</strong>
          </GlassCard>
        ))}
      </section>

      <div className="dashboard-grid">
        <section className="dashboard-main-column">
          <div className="section-title-row"><div><p className="eyebrow">FIND YOUR CREW</p><h2>Rooms to ride in</h2></div><Link className="text-link" to="/rooms">Browse all <ArrowRight size={15} /></Link></div>
          {DEMO_MODE ? (
            <div className="room-list">{rooms.map((room) => <RoomCard key={room.code} room={room} onJoin={() => navigate(`/lobby/${room.code}`)} />)}</div>
          ) : (
            <GlassCard className="dashboard-empty-card">
              <Users size={22} /><h3>No room data yet</h3><p>Public room discovery is waiting for the rooms API.</p>
              <Button as="link" to="/rooms/create" variant="secondary">Set up a room</Button>
            </GlassCard>
          )}
          <div className="section-title-row dashboard-subhead"><div><p className="eyebrow">YOUR RECENT LINES</p><h2>Latest races</h2></div><Link className="text-link" to="/history">Race history <ArrowRight size={15} /></Link></div>
          {DEMO_MODE ? (
            <div className="recent-races">
              {demoHistory.slice(0, 3).map((race) => (
                <Link className="recent-race-row" key={race.id} to={`/results/${race.id}`}>
                  <span className={`mini-route-thumb route-art-${race.tone}`} />
                  <span className="recent-race-name"><b>{race.route}</b><small>{race.date}</small></span>
                  <span className={`race-placement ${race.position === 1 ? "placement-first" : ""}`}>#{race.position}</span>
                  <span className="recent-race-time">{race.time}</span><ArrowRight size={15} />
                </Link>
              ))}
            </div>
          ) : (
            <GlassCard className="dashboard-empty-card"><Clock3 size={22} /><h3>Your first finish is waiting</h3><p>Race history will show here after the results API is connected.</p></GlassCard>
          )}
        </section>

        <aside className="dashboard-side-column">
          <GlassCard className="level-card">
            <div className="level-card-top"><span className="level-seal"><Zap size={19} /></span><Badge>RIDER LEVEL</Badge></div>
            <div className="level-number">{profile?.level ?? "—"}<small>LVL</small></div>
            <p>Every run gets you closer to your next unlock.</p>
            <div className="xp-label"><span>PROGRESS</span><b>{DEMO_MODE ? "7,240 / 8,000 XP" : "— / — XP"}</b></div>
            <div className="xp-track"><i style={{ width: DEMO_MODE ? "76%" : "0%" }} /></div>
            <Link to="/profile" className="level-link">View rider profile <ArrowRight size={15} /></Link>
          </GlassCard>
          <div className="leaderboard-preview">
            <div className="section-title-row"><div><p className="eyebrow">THIS WEEK</p><h2>Top riders</h2></div><Link className="icon-link" to="/leaderboard" aria-label="View full leaderboard"><ArrowRight size={17} /></Link></div>
            {DEMO_MODE ? demoLeaderboard.slice(0, 4).map((rider) => (
              <div className="leader-mini-row" key={rider.rank}>
                <span className={`leader-mini-rank ${rider.rank < 4 ? `leader-rank-${rider.rank}` : ""}`}>{String(rider.rank).padStart(2, "0")}</span>
                <PlayerAvatar initials={rider.initials} className={`avatar-${rider.rank % 4}`} label={`${rider.name} avatar`} />
                <span className="leader-mini-name">{rider.name}<small>Level {rider.level}</small></span>
                <b>{rider.wins}<small> wins</small></b>
              </div>
            )) : <div className="empty-compact">Leaderboard preview appears when player data is connected.</div>}
          </div>
          <div className="dashboard-route-promo">
            <span className="promo-topline"><span className="pulse-dot" /> ROUTE SPOTLIGHT</span>
            <h3>New lines.<br />Fresh tracks.</h3>
            <p>Six routes. Find the one that feels like yours.</p>
            <Link to="/routes">Explore routes <ArrowRight size={15} /></Link>
          </div>
        </aside>
      </div>
      {DEMO_MODE && <p className="preview-note"><span className="pulse-dot" /> Sample player, room, and race data is for preview only.</p>}
    </div>
  );
}
