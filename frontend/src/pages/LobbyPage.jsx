import { useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, Flag, LockKeyhole, Settings2, Snowflake, Users, Volume2 } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Modal from "../components/Modal.jsx";
import PlayerSlot from "../components/PlayerSlot.jsx";
import { useToast } from "../hooks/useToast.js";
import { DEMO_MODE, demoLobbyPlayers, demoRooms, routes } from "../data/game-data.js";
import { useGameStore } from "../stores/useGameStore.js";
import { api } from "../services/api.js";
import { Badge, Button, GlassCard, PageHeading, SelectField } from "../components/ui.jsx";

export default function LobbyPage() {
  const { roomCode = "FROST7" } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const activeRoom = useGameStore((state) => state.activeRoom);
  const room = useMemo(() => activeRoom?.code === roomCode || activeRoom?.roomCode === roomCode
    ? activeRoom
    : DEMO_MODE ? demoRooms.find((candidate) => candidate.code === roomCode) : null, [activeRoom, roomCode]);
  const ready = useGameStore((state) => state.ready);
  const setReady = useGameStore((state) => state.setReady);
  const setActiveRoom = useGameStore((state) => state.setActiveRoom);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settings, setSettings] = useState({
    route: routes.find((candidate) => candidate.name === room?.route)?.id || routes[0].id,
    weather: room?.settings?.weather || "light_snow",
    surface: room?.settings?.surface || "packed_snow",
    snowEnabled: room?.settings?.snowEnabled ?? true,
    collisionsEnabled: room?.settings?.collisionsEnabled ?? true,
    powerUpsEnabled: room?.settings?.powerUpsEnabled ?? false,
  });
  const isHost = DEMO_MODE
    ? (!room?.hostId || room.hostId === "demo-host")
    : Boolean(room?.isHost || room?.permissions?.canManageRoom);
  const routeName = room?.route || room?.selectedRoute?.routeName || "Pine Forest Trail";
  const route = routes.find((candidate) => candidate.name === routeName) || routes[0];
  const players = DEMO_MODE
    ? demoLobbyPlayers.slice(0, room?.maxPlayers || 8).map((player, index) => (
      index === 0 ? { ...player, ready } : player
    ))
    : room?.players || [];
  const slots = [...players, ...Array(Math.max(0, (room?.maxPlayers || 10) - players.length)).fill(null)];

  async function copyInvite() {
    const invite = `${window.location.origin}/rooms/join?code=${roomCode}`;
    try {
      await navigator.clipboard.writeText(invite);
      notify("Invite link copied. Send it to your crew.", "success");
    } catch {
      notify("Couldn't copy automatically. Share the room code: " + roomCode, "info");
    }
  }

  async function startRace() {
    setStarting(true);
    try {
      if (DEMO_MODE) {
        notify("Starting a local race preview.", "success");
        navigate(`/game/${roomCode}`);
      } else {
        await api.post(`/rooms/${roomCode}/start`);
        navigate(`/game/${roomCode}`);
      }
    } catch (error) {
      notify(error.response?.data?.message || "The race start service isn't connected yet.", "error");
    } finally {
      setStarting(false);
    }
  }

  async function saveSettings(event) {
    event.preventDefault();
    setSavingSettings(true);
    try {
      if (DEMO_MODE) {
        const nextRoom = {
          ...room,
          route: routes.find((candidate) => candidate.id === settings.route)?.name || routeName,
          settings: { ...settings },
        };
        setActiveRoom(nextRoom);
        notify("Preview room settings updated.", "success");
      } else {
        await api.patch(`/rooms/${roomCode}/settings`, {
          ...settings,
          selectedRoute: settings.route,
        });
        notify("Room settings saved.", "success");
      }
      setSettingsOpen(false);
    } catch (error) {
      notify(error.response?.data?.message || "Room settings service isn't connected yet.", "error");
    } finally {
      setSavingSettings(false);
    }
  }

  async function leaveRoom() {
    if (!DEMO_MODE) {
      try { await api.post(`/rooms/${roomCode}/leave`); } catch (error) {
        notify(error.response?.data?.message || "Couldn't leave the room.", "error");
        return;
      }
    }
    setLeaveOpen(false);
    navigate("/dashboard");
  }

  if (!room && !DEMO_MODE) {
    return (
      <div className="page-container">
        <PageHeading eyebrow="ROOM SERVICE OFFLINE" title="This starting gate isn't connected." description="The lobby UI is ready, but live room and player data will appear when the room API is available." />
        <div className="empty-state"><Users size={24} /><h3>No live room data</h3><p>Nothing has been joined or loaded for room {roomCode}.</p><Button as="link" to="/rooms">Browse public rooms</Button></div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <Link to="/dashboard" className="back-link"><ArrowLeft size={15} /> Back to base camp</Link>
      <div className="lobby-heading">
        <PageHeading eyebrow="WAITING FOR THE DROP" title={room?.name || room?.roomName || "Starting gate"} description="Get your setup right, make sure your crew is ready, then send it." />
        <div className="lobby-room-code"><span>ROOM CODE</span><b>{roomCode}</b><button onClick={copyInvite} aria-label="Copy room invite"><Copy size={16} /></button></div>
      </div>
      {DEMO_MODE && <div className="demo-banner"><span>LOCAL PREVIEW</span> Player slots and room controls are simulated for UI review.</div>}
      <div className="lobby-grid">
        <section className="lobby-players-column">
          <div className="lobby-section-heading"><div><h2><Users size={19} /> Riders at the gate</h2><p>{players.length} / {room?.maxPlayers || 10} riders in the starting area</p></div><Badge tone="green"><span className="pulse-dot" /> WAITING</Badge></div>
          <GlassCard className="player-slots-card">
            <div className="player-slots-grid">{slots.map((player, index) => <PlayerSlot key={player?.name || `empty-${index}`} player={player} index={index} />)}</div>
          </GlassCard>
          <div className="lobby-player-actions">
            <Button variant={ready ? "secondary" : "outline"} onClick={() => setReady(!ready)}>{ready ? <><Check size={16} /> You're ready</> : "Mark ready"}</Button>
            <Button variant="ghost" onClick={() => setLeaveOpen(true)}><ArrowLeft size={15} /> Leave room</Button>
          </div>
        </section>
        <aside className="lobby-settings-column">
          <GlassCard className="lobby-route-card">
            <div className={`lobby-route-art route-art-${route.tone}`}><span className="route-art-label"><Flag size={13} /> SELECTED ROUTE</span></div>
            <div className="lobby-route-content">
              <div className="lobby-route-title"><div><p className="eyebrow">THE DROP</p><h2>{route.name}</h2></div><Badge tone={route.difficulty.toLowerCase()}>{route.difficulty}</Badge></div>
              <p>{route.description}</p>
              <div className="lobby-condition-list">
                <span><Snowflake size={15} /> {room?.settings?.weather?.replace("_", " ") || "Light snowfall"}</span>
                <span><Volume2 size={15} /> {room?.settings?.surface?.replace("_", " ") || "Packed snow"}</span>
                <span><Users size={15} /> Up to {room?.maxPlayers || 8} riders</span>
              </div>
              {isHost && <Button variant="ghost" className="lobby-edit-settings" onClick={() => setSettingsOpen((value) => !value)}><Settings2 size={15} /> {settingsOpen ? "Hide room settings" : "Edit room settings"}</Button>}
            </div>
          </GlassCard>
          {isHost && settingsOpen && (
            <GlassCard className="host-settings-editor">
              <div className="card-heading"><div><p className="eyebrow">HOST SETTINGS</p><h2>Shape the run</h2></div><Settings2 size={18} /></div>
              <form onSubmit={saveSettings}>
                <SelectField label="Route" name="route" value={settings.route} onChange={(event) => setSettings((old) => ({ ...old, route: event.target.value }))}>
                  {routes.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                </SelectField>
                <SelectField label="Weather" name="weather" value={settings.weather} onChange={(event) => setSettings((old) => ({ ...old, weather: event.target.value }))}>
                  <option value="sunny">Clear skies</option><option value="cloudy">Cloudy</option><option value="light_snow">Light snowfall</option><option value="heavy_snow">Heavy snow</option><option value="fog">Mountain fog</option><option value="blizzard">Blizzard</option><option value="sunset">Sunset</option><option value="night">Night run</option>
                </SelectField>
                <SelectField label="Surface" name="surface" value={settings.surface} onChange={(event) => setSettings((old) => ({ ...old, surface: event.target.value }))}>
                  <option value="packed_snow">Packed snow</option><option value="powder">Fresh powder</option><option value="ice">Polished ice</option><option value="mixed">Mixed terrain</option>
                </SelectField>
                <div className="host-settings-toggles">
                  {[
                    ["snowEnabled", "Snow effects"],
                    ["collisionsEnabled", "Rider collisions"],
                    ["powerUpsEnabled", "Power-ups"],
                  ].map(([name, label]) => (
                    <label key={name}><span>{label}</span><input type="checkbox" checked={settings[name]} onChange={(event) => setSettings((old) => ({ ...old, [name]: event.target.checked }))} /></label>
                  ))}
                </div>
                <Button type="submit" size="small" loading={savingSettings}>Save settings</Button>
              </form>
              {!DEMO_MODE && <p className="permission-note">Server-side host authorization is required for this request.</p>}
            </GlassCard>
          )}
          <GlassCard className="host-panel">
            <div className="host-panel-title"><span className="host-crown-icon"><LockKeyhole size={16} /></span><div><b>{isHost ? "Host controls" : "Your status"}</b><small>{isHost ? "Only the host can start this race." : "Waiting for the host to start."}</small></div></div>
            {isHost ? (
              <Button size="large" className="start-race-button" loading={starting} disabled={players.length < 2} onClick={startRace}>
                <Snowflake size={17} /> Start race <span>{players.length < 2 ? "Need 2 riders" : `${players.filter((player) => player.ready).length}/${players.length} ready`}</span>
              </Button>
            ) : <p className="waiting-host-note">The host will start the race once everyone is ready.</p>}
            {!DEMO_MODE && <p className="permission-note">Host permissions are validated by the room service.</p>}
          </GlassCard>
        </aside>
      </div>
      <Modal open={leaveOpen} title="Leave this room?" description="You can rejoin if the room is still open." onClose={() => setLeaveOpen(false)} actions={<><Button variant="ghost" onClick={() => setLeaveOpen(false)}>Stay here</Button><Button variant="danger" onClick={leaveRoom}>Leave room</Button></>}>
        <p className="modal-copy">Your sled will leave the starting gate.</p>
      </Modal>
    </div>
  );
}
