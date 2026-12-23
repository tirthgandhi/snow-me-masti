import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CloudSnow, Crown, LockKeyhole, Shield, Sparkles, Users, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../services/api.js";
import { DEMO_MODE, routes } from "../data/game-data.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../stores/useGameStore.js";
import { Button, GlassCard, PageHeading, SelectField, TextField } from "../components/ui.jsx";

export default function CreateRoomPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const setActiveRoom = useGameStore((state) => state.setActiveRoom);
  const [form, setForm] = useState({
    roomName: "",
    privacy: "public",
    maxPlayers: "8",
    route: routes[0].id,
    weather: "light_snow",
    snowEnabled: true,
    surface: "packed_snow",
    collisionsEnabled: true,
    powerUpsEnabled: false,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const selectedRoute = useMemo(() => routes.find((route) => route.id === form.route), [form.route]);

  function update(event) {
    const { name, value, type, checked } = event.target;
    setError("");
    setForm((previous) => ({ ...previous, [name]: type === "checkbox" ? checked : value }));
  }

  async function submit(event) {
    event.preventDefault();
    if (form.roomName.trim().length < 3) {
      setError("Give your room a name with at least 3 characters.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      if (DEMO_MODE) {
        const room = {
          code: Math.random().toString(36).slice(2, 8).toUpperCase(),
          name: form.roomName.trim(),
          route: selectedRoute.name,
          players: 1,
          maxPlayers: Number(form.maxPlayers),
          privacy: form.privacy === "private" ? "Private" : "Public",
          host: "FrostRider",
          hostId: "demo-host",
          settings: form,
        };
        setActiveRoom(room);
        notify("Preview room created. You're the host.", "success");
        navigate(`/lobby/${room.code}`);
        return;
      }
      const { data } = await api.post("/rooms", {
        roomName: form.roomName.trim(),
        privacy: form.privacy,
        maxPlayers: Number(form.maxPlayers),
        selectedRoute: form.route,
        weather: form.weather,
        snowEnabled: form.snowEnabled,
        surface: form.surface,
        collisionsEnabled: form.collisionsEnabled,
        powerUpsEnabled: form.powerUpsEnabled,
      });
      setActiveRoom(data);
      navigate(`/lobby/${data.roomCode || data.code}`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || (
        requestError.response?.status === 404
          ? "Room creation API isn't connected yet. Turn on preview mode to try the flow."
          : "We couldn't create this room. Check your connection and try again."
      ));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-container page-container-narrow">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Back to base camp</Link>
      <PageHeading eyebrow="YOU'RE CALLING THE LINES" title="Build your starting gate." description="Set the scene. Invite your crew. As creator, you'll host the room." />
      <form className="room-create-layout" onSubmit={submit}>
        <div className="room-form-main">
          <GlassCard className="form-card">
            <div className="card-heading"><div><p className="eyebrow">01 / ROOM DETAILS</p><h2>Name your session</h2></div><Users size={20} /></div>
            <TextField label="Room name" name="roomName" placeholder="e.g. Friday Night First Tracks" value={form.roomName} onChange={update} maxLength={48} required />
            <div className="field-group-label">Who can join?</div>
            <div className="privacy-options">
              <button type="button" className={`privacy-option ${form.privacy === "public" ? "privacy-option-active" : ""}`} onClick={() => setForm((old) => ({ ...old, privacy: "public" }))}>
                <span className="privacy-option-icon"><Users size={18} /></span><span><b>Public</b><small>Open to riders looking for a room</small></span><i />
              </button>
              <button type="button" className={`privacy-option ${form.privacy === "private" ? "privacy-option-active" : ""}`} onClick={() => setForm((old) => ({ ...old, privacy: "private" }))}>
                <span className="privacy-option-icon"><LockKeyhole size={18} /></span><span><b>Private</b><small>Only riders with your invite can join</small></span><i />
              </button>
            </div>
            <SelectField label="Maximum riders" name="maxPlayers" value={form.maxPlayers} onChange={update}>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((number) => <option value={number} key={number}>{number} riders</option>)}
            </SelectField>
          </GlassCard>

          <GlassCard className="form-card">
            <div className="card-heading"><div><p className="eyebrow">02 / PICK THE ROUTE</p><h2>Choose your mountain</h2></div><Sparkles size={20} /></div>
            <div className="route-select-grid">
              {routes.map((route) => (
                <button type="button" key={route.id} className={`route-select-option route-art-${route.tone} ${form.route === route.id ? "route-select-active" : ""}`} onClick={() => setForm((old) => ({ ...old, route: route.id }))}>
                  <span className="route-select-name">{route.name}</span><span className="route-select-difficulty">{route.difficulty} · {route.distance}</span>
                  <span className="route-select-check">{form.route === route.id ? "✓" : ""}</span>
                </button>
              ))}
            </div>
            <div className="route-selected-info"><span className={`mini-route-thumb route-art-${selectedRoute.tone}`} /><span><b>{selectedRoute.name}</b><small>{selectedRoute.description}</small></span><span className={`difficulty-text difficulty-${selectedRoute.difficulty.toLowerCase()}`}>{selectedRoute.difficulty}</span></div>
          </GlassCard>
        </div>

        <aside className="room-form-side">
          <GlassCard className="form-card">
            <div className="card-heading"><div><p className="eyebrow">03 / MOUNTAIN CONDITIONS</p><h2>Set the weather</h2></div><CloudSnow size={20} /></div>
            <SelectField label="Weather" name="weather" value={form.weather} onChange={update}>
              <option value="sunny">Clear skies</option><option value="cloudy">Cloudy</option><option value="light_snow">Light snowfall</option><option value="heavy_snow">Heavy snow</option><option value="fog">Mountain fog</option><option value="blizzard">Blizzard</option><option value="sunset">Sunset</option><option value="night">Night run</option>
            </SelectField>
            <SelectField label="Snow surface" name="surface" value={form.surface} onChange={update}>
              <option value="packed_snow">Packed snow</option><option value="powder">Fresh powder</option><option value="ice">Polished ice</option><option value="mixed">Mixed terrain</option>
            </SelectField>
            {[
              { name: "snowEnabled", label: "Snowfall effects", detail: "Let the flakes fly", icon: CloudSnow },
              { name: "collisionsEnabled", label: "Rider collisions", detail: "Bump, block, and battle", icon: Shield },
              { name: "powerUpsEnabled", label: "Power-ups", detail: "A little extra chaos", icon: Zap },
            ].map(({ name, label, detail, icon: Icon }) => (
              <label className="toggle-row" key={name}>
                <span className="toggle-icon"><Icon size={17} /></span><span className="toggle-copy"><b>{label}</b><small>{detail}</small></span>
                <input type="checkbox" name={name} checked={form[name]} onChange={update} /><span className="toggle-switch" aria-hidden="true" />
              </label>
            ))}
          </GlassCard>
          <GlassCard className="room-summary">
            <div className="summary-label"><Crown size={15} /> HOST SUMMARY</div>
            <h3>{form.roomName || "Your next race"}</h3>
            <p>{selectedRoute.name} <span>·</span> {selectedRoute.difficulty}</p>
            <div className="summary-details"><span><Users size={14} /> Up to {form.maxPlayers} riders</span><span><CloudSnow size={14} /> {form.weather.replace("_", " ")}</span></div>
            {error && <p className="form-alert" role="alert">{error}</p>}
            {DEMO_MODE && <p className="demo-mode-note">Preview mode: room creation is simulated.</p>}
            <Button type="submit" size="large" className="summary-submit" loading={loading}>Create room <ArrowRight size={17} /></Button>
            <p className="summary-footnote">You'll be the host. Room settings can be adjusted in the lobby.</p>
          </GlassCard>
        </aside>
      </form>
    </div>
  );
}
