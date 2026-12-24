import { useState } from "react";
import { ArrowRight, BadgeCheck, CalendarDays, Crown, Edit3, Shield, Snowflake, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../services/api.js";
import { DEMO_MODE, demoPlayer } from "../data/game-data.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../stores/useGameStore.js";
import { Badge, Button, GlassCard, PageHeading, TextField } from "../components/ui.jsx";

export default function ProfilePage() {
  const customization = useGameStore((state) => state.customization);
  const [username, setUsername] = useState(DEMO_MODE ? demoPlayer.username : "");
  const [saving, setSaving] = useState(false);
  const { notify } = useToast();

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    try {
      if (DEMO_MODE) {
        notify("Preview profile updated for this session.", "success");
      } else {
        await api.patch("/profile", { username });
        notify("Profile updated.", "success");
      }
    } catch (error) {
      notify(error.response?.data?.message || "Profile service is not connected yet.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-container">
      <PageHeading eyebrow="YOUR RIDER CARD" title="Profile & stats" description="Your runs, your record, your mountain story." action={<Badge tone="blue">{DEMO_MODE ? "PREVIEW RIDER" : "PLAYER ACCOUNT"}</Badge>} />
      <div className="profile-grid">
        <GlassCard className="profile-identity-card">
          <div className="profile-cover"><span className="cover-mountain cover-mountain-back" /><span className="cover-mountain cover-mountain-front" /></div>
          <div className="profile-identity-body">
            <div className="profile-avatar-large">{DEMO_MODE ? demoPlayer.avatar : "?"}<span className="profile-level-badge"><Crown size={13} /> {DEMO_MODE ? demoPlayer.level : "—"}</span></div>
            <Badge tone="green"><BadgeCheck size={13} /> ACTIVE RIDER</Badge>
            <h2>{DEMO_MODE ? demoPlayer.username : "Your rider"}</h2>
            <p>{DEMO_MODE ? "Mountain regular · Preview rider" : "Player profile"}</p>
            <div className="profile-details">
              <span><CalendarDays size={15} /> {DEMO_MODE ? "Joined this season" : "Join date unavailable"}</span>
              <span><Snowflake size={15} /> Favorite route: {DEMO_MODE ? "Frozen Canyon" : "Not set"}</span>
              <span><Shield size={15} /> {customization.character.replace(/^./, (letter) => letter.toUpperCase())} loadout</span>
            </div>
            <Link className="profile-inline-link" to="/customize/character">Edit your look <ArrowRight size={15} /></Link>
          </div>
        </GlassCard>
        <div className="profile-content">
          <div className="profile-stats-row">
            <GlassCard><span>RACES</span><b>{DEMO_MODE ? demoPlayer.totalRaces : "—"}</b></GlassCard>
            <GlassCard><span>WINS</span><b>{DEMO_MODE ? demoPlayer.wins : "—"}</b></GlassCard>
            <GlassCard><span>BEST TIME</span><b>{DEMO_MODE ? demoPlayer.bestTime : "—"}</b></GlassCard>
          </div>
          <GlassCard className="profile-edit-card">
            <div className="card-heading"><div><p className="eyebrow">PLAYER DETAILS</p><h3>Make it yours</h3></div><Edit3 size={18} /></div>
            <form className="profile-edit-form" onSubmit={saveProfile}>
              <TextField label="Rider name" name="username" value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={24} />
              <TextField label="Email" name="email" type="email" value={DEMO_MODE ? "rider@preview.snow" : ""} readOnly placeholder="Connected account email" />
              <Button type="submit" loading={saving}>Save profile</Button>
            </form>
            {!DEMO_MODE && <p className="field-hint">Profile editing will be available when the account API is connected.</p>}
          </GlassCard>
          <GlassCard className="profile-rank-card">
            <div className="rank-card-icon"><Trophy size={22} /></div>
            <div><p className="eyebrow">CURRENT SEASON</p><h3>{DEMO_MODE ? "#4 on the weekly board" : "Your next podium awaits"}</h3><p>{DEMO_MODE ? "Keep the streak going. Three more wins to move up." : "Finish a race to claim your first leaderboard spot."}</p></div>
            <Link className="icon-link" to="/leaderboard" aria-label="View leaderboard"><ArrowRight size={17} /></Link>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
