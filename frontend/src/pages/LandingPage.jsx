import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Coins,
  Gamepad2,
  Info,
  KeyRound,
  Plus,
  Play,
  Settings as SettingsIcon,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Trophy,
  UserRound,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import {
  FEATURED_SKATERS,
  MAPS,
  SKATER_BY_ID,
  SKATERS,
} from "@snow-me-masti/shared";
import BrandLogo from "../components/BrandLogo.jsx";
import SkaterAvatar from "../components/SkaterAvatar.jsx";
import Modal from "../components/ui/Modal.jsx";
import MenuScene from "../components/menu/MenuScene.jsx";
import PlayPanel from "../components/menu/PlayPanel.jsx";
import MultiplayerPanel from "../components/menu/MultiplayerPanel.jsx";
import HowToPlayPanel from "../components/menu/HowToPlayPanel.jsx";
import LeaderboardPanel from "../components/menu/LeaderboardPanel.jsx";
import ProfilePanel from "../components/menu/ProfilePanel.jsx";
import SettingsPanel from "../components/menu/SettingsPanel.jsx";
import ShopPanel from "../components/menu/ShopPanel.jsx";
import CinematicIntro from "../components/intro/CinematicIntro.jsx";
import IdentityPanel from "../components/landing/IdentityPanel.jsx";
import CreateRoomSetup from "../components/landing/CreateRoomSetup.jsx";
import JoinRoomPanel from "../components/landing/JoinRoomPanel.jsx";
import SkaterCarousel from "../components/landing/SkaterCarousel.jsx";
import { useRoom } from "../hooks/useRoom.js";
import { useToast } from "../hooks/useToast.js";
import { useGameStore } from "../store/useGameStore.js";
import { apiRoutes } from "../lib/api.js";
import { normalizeCodeInput, validatePlayerName } from "../utils/format.js";

const INTRO_SEEN_KEY = "snowmasti:intro-seen:v1";

const PANEL_META = {
  play: { title: "Choose your race", kicker: "PLAY", icon: <Gamepad2 size={14} />, size: "lg" },
  multiplayer: { title: "More multiplayer options", kicker: "RACE ONLINE", icon: <Users size={14} />, size: "xl" },
  howto: { title: "How to play", kicker: "FIELD GUIDE", icon: <BookOpen size={14} />, size: "xl" },
  leaderboards: { title: "Leaderboards", kicker: "HALL OF FAME", icon: <Trophy size={14} />, size: "lg" },
  profile: { title: "Racer profile", kicker: "ACCOUNT", icon: <UserRound size={14} />, size: "xl" },
  shop: { title: "Style shop", kicker: "CUSTOMISE", icon: <ShoppingBag size={14} />, size: "xl" },
  settings: { title: "Settings", kicker: "TUNE YOUR RIDE", icon: <SettingsIcon size={14} />, size: "lg" },
};

const TOP_ACTIONS = [
  { id: "play", label: "Game Modes & Solo Play", short: "Play", icon: Gamepad2 },
  { id: "leaderboards", label: "Leaderboards", short: "Ranks", icon: Trophy },
  { id: "shop", label: "Style Shop", short: "Shop", icon: ShoppingBag },
  { id: "profile", label: "Profile & Account", short: "Profile", icon: UserRound },
  { id: "settings", label: "Settings", short: "Settings", icon: SettingsIcon },
  { id: "howto", label: "How to Play", short: "Guide", icon: BookOpen },
];

function hasSeenIntro() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function markIntroSeen() {
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    // Private mode or blocked storage — the intro simply plays again next visit.
  }
}

export default function LandingPage() {
  const [searchParams] = useSearchParams();
  const { notify } = useToast();
  const { closureNotice, clearClosureNotice } = useRoom();

  const account = useGameStore((state) => state.account);
  const settings = useGameStore((state) => state.settings);
  const setSetting = useGameStore((state) => state.setSetting);
  const skaterId = useGameStore((state) => state.skaterId);
  const setSkaterId = useGameStore((state) => state.setSkaterId);
  const guestName = useGameStore((state) => state.guestName);
  const setGuestName = useGameStore((state) => state.setGuestName);
  const skater = SKATER_BY_ID[skaterId] || SKATERS[0];
  const accountName = account?.profile?.displayName || "";
  const nameLocked = Boolean(accountName);

  const incomingCode = normalizeCodeInput(searchParams.get("code") || searchParams.get("room") || "");
  const queryCode = incomingCode.replace(/^SNOW-/, "");

  const [showIntro, setShowIntro] = useState(() => !incomingCode && !hasSeenIntro());
  const [view, setView] = useState(() => (incomingCode ? "join" : "home"));
  const [activePanel, setActivePanel] = useState(null);
  const [skaterModal, setSkaterModal] = useState(false);
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [online, setOnline] = useState(null);

  const initialName = accountName || guestName || "";
  const [nameValue, setNameValue] = useState(initialName);
  const [nameError, setNameError] = useState("");
  const [confirmed, setConfirmed] = useState(() => validatePlayerName(initialName) === "");
  const nameInputRef = useRef(null);
  const incomingNotified = useRef(false);

  // Signed-in users always race under their account display name.
  useEffect(() => {
    if (!accountName) return;
    setNameValue(accountName);
    setNameError("");
    setConfirmed(validatePlayerName(accountName) === "");
  }, [accountName]);

  // Jump to the top whenever the flow changes step.
  useEffect(() => {
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  }, [view]);

  // Incoming invite links (?code=SNOW-4821) open the join step with the ID prefilled.
  useEffect(() => {
    if (!incomingCode || incomingNotified.current) return;
    incomingNotified.current = true;
    notify(`Invite detected for room ${incomingCode} — confirm your name and join!`, "info");
  }, [incomingCode, notify]);

  // Escape closes the skater selection overlay.
  useEffect(() => {
    if (!skaterModal) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setSkaterModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skaterModal]);

  // Live online count from the health endpoint.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await apiRoutes.health();
        if (!cancelled) setOnline(data);
      } catch {
        if (!cancelled) setOnline((previous) => previous || { status: "offline" });
      }
    };
    load();
    const timer = window.setInterval(load, 12_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const finishIntro = useCallback(() => {
    markIntroSeen();
    setShowIntro(false);
  }, []);

  const openPanel = useCallback((id) => {
    setSkaterModal(false);
    setActivePanel(id);
  }, []);
  const closePanel = useCallback(() => setActivePanel(null), []);

  const handleNameChange = useCallback((value) => {
    if (nameLocked) return;
    setNameValue(value);
    setConfirmed(false);
    if (nameError) setNameError("");
  }, [nameError, nameLocked]);

  const commitName = useCallback(({ silent = false } = {}) => {
    const trimmed = nameValue.trim();
    const error = validatePlayerName(trimmed);
    if (error) {
      setNameError(error);
      setConfirmed(false);
      if (typeof window !== "undefined") nameInputRef.current?.focus?.();
      return false;
    }
    setGuestName(trimmed);
    setNameError("");
    setConfirmed(true);
    if (!silent) notify(`Player name confirmed — welcome, ${accountName || trimmed}!`, "success");
    return true;
  }, [accountName, nameValue, notify, setGuestName]);

  const handleIdentityConfirm = useCallback(() => {
    if (confirmed && validatePlayerName(nameValue) === "") {
      setGuestName(nameValue.trim());
      notify("You're all set — choose Create Room or Join Room.", "info");
      return true;
    }
    return commitName();
  }, [commitName, confirmed, nameValue, notify, setGuestName]);

  const ensureIdentity = useCallback(() => {
    if (confirmed && validatePlayerName(nameValue) === "") {
      if (nameValue.trim() !== guestName) setGuestName(nameValue.trim());
      return true;
    }
    return commitName({ silent: false });
  }, [commitName, confirmed, guestName, nameValue, setGuestName]);

  const goCreate = useCallback(() => {
    if (!ensureIdentity()) return;
    setView("create");
  }, [ensureIdentity]);

  const goJoin = useCallback(() => {
    if (!ensureIdentity()) return;
    setView("join");
  }, [ensureIdentity]);

  const handleSkaterConfirm = useCallback((nextSkaterId) => {
    setSkaterId(nextSkaterId);
    const next = SKATER_BY_ID[nextSkaterId];
    setSkaterModal(false);
    if (next) notify(`${next.name} locked in — ${next.blurb}`, "success");
  }, [notify, setSkaterId]);

  const displayName = accountName || guestName || nameValue.trim();
  const profile = account?.profile || null;
  const muted = settings.masterVolume <= 0;
  const onlineCount = Number.isFinite(online?.players) ? online.players : null;
  const roomCount = Number.isFinite(online?.activeRooms) ? online.activeRooms : 0;
  const onlineUp = online && online.status !== "offline";
  const meta = activePanel ? PANEL_META[activePanel] : null;

  const cameraMap = useMemo(() => MAPS.find((entry) => entry.id === mapId) || MAPS[0], [mapId]);

  if (showIntro) {
    return <CinematicIntro onFinish={finishIntro} />;
  }

  return (
    <div className="menu-screen lp-screen">
      <MenuScene mapId={cameraMap.id} />
      <div className="menu-shade lp-menu-shade" aria-hidden="true" />
      <div className="menu-grain" aria-hidden="true" />

      <header className="menu-topbar lp-topbar">
        <BrandLogo />
        <div className="menu-topbar-right lp-topbar-right">
          <span className={`online-pill ${onlineUp ? "online-pill-up" : ""}`} title="Live server population">
            <Wifi size={14} />
            {onlineCount !== null ? (
              <><b>{onlineCount}</b> online · {roomCount} {roomCount === 1 ? "room" : "rooms"}</>
            ) : onlineUp ? "Server live" : "Connecting…"}
          </span>

          <nav className="lp-top-actions" aria-label="Game menus">
            {TOP_ACTIONS.map(({ id, label, short, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`lp-top-action ${activePanel === id ? "lp-top-action-active" : ""}`}
                onClick={() => openPanel(id)}
                aria-label={label}
                title={label}
              >
                <Icon size={17} />
                <span>{short}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="topbar-icon-btn"
            onClick={() => {
              setSetting("masterVolume", muted ? 80 : 0);
              if (muted) notify("Sound on.", "info");
            }}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
            title={muted ? "Unmute audio" : "Mute audio"}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            type="button"
            className="player-chip"
            onClick={() => openPanel("profile")}
            title="Open profile"
          >
            <span className="player-chip-avatar" style={{ borderColor: skater.color, background: `${skater.color}26` }}>
              <SkaterAvatar skaterId={skaterId} size={34} />
            </span>
            <span className="player-chip-text">
              <strong>{profile ? profile.displayName : displayName || "Guest Racer"}</strong>
              <small>
                {profile ? `Level ${profile.level || 1} · ${profile.coins || 0} coins` : displayName ? "Guest · not saved" : "Set your player name"}
              </small>
            </span>
            {profile && <span className="player-chip-coins"><Coins size={13} /> {profile.coins || 0}</span>}
          </button>
        </div>
      </header>

      {closureNotice && (
        <div className="menu-closure" role="status">
          <Info size={17} />
          <span>{closureNotice.message}</span>
          <button type="button" onClick={clearClosureNotice} aria-label="Dismiss notice"><X size={15} /></button>
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        {view === "home" && (
          <motion.main
            key="home"
            className="lp-home"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <IdentityPanel
              name={nameValue}
              onNameChange={handleNameChange}
              nameError={nameError}
              confirmed={confirmed}
              nameLocked={nameLocked}
              onConfirm={handleIdentityConfirm}
              onBlurName={() => {
                if (nameValue.trim()) setNameError(validatePlayerName(nameValue));
              }}
              skater={skater}
              onChangeSkater={() => setSkaterModal(true)}
              accountName={accountName}
              inputRef={nameInputRef}
            />

            <section className="lp-stage" aria-label="Create or join a room">
              <div className="lp-stage-head">
                <span className="eyebrow"><Sparkles size={14} /> 3D MULTIPLAYER SNOW RACING</span>
                <h2>Pick your path down the mountain.</h2>
                <p>
                  {confirmed && !nameError
                    ? `You're riding as ${accountName || nameValue.trim()}. Host a room for friends or jump into theirs.`
                    : "Confirm your player identity on the left, then create a room or join your friends."}
                </p>
              </div>

              <div className="lp-choice-grid">
                <motion.button
                  type="button"
                  className="lp-big-card lp-big-card-create"
                  onClick={goCreate}
                  whileHover={{ y: -5 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                >
                  <span className="lp-big-card-bg" aria-hidden="true" />
                  <span className="lp-big-card-scrim" aria-hidden="true" />
                  <span className="lp-big-card-content">
                    <span className="lp-big-card-icon"><Plus size={24} strokeWidth={2.4} /></span>
                    <span className="lp-big-card-kicker">HOST A RACE</span>
                    <strong className="lp-big-card-title">CREATE ROOM</strong>
                    <span className="lp-big-card-desc">
                      Create your own snow racing room and invite your friends.
                    </span>
                    <span className="lp-big-card-meta">
                      Invite-only SNOW code · Up to 10 racers · Host picks map &amp; start
                    </span>
                    <span className="lp-big-card-cta">
                      Set up your room <ArrowRight size={18} />
                    </span>
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  className="lp-big-card lp-big-card-join"
                  onClick={goJoin}
                  whileHover={{ y: -5 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                >
                  <span className="lp-big-card-bg" aria-hidden="true" />
                  <span className="lp-big-card-scrim" aria-hidden="true" />
                  <span className="lp-big-card-content">
                    <span className="lp-big-card-icon"><KeyRound size={24} strokeWidth={2.4} /></span>
                    <span className="lp-big-card-kicker">HAVE A ROOM ID?</span>
                    <strong className="lp-big-card-title">JOIN ROOM</strong>
                    <span className="lp-big-card-desc">
                      Join your friends and compete in exciting snow races.
                    </span>
                    <span className="lp-big-card-meta">
                      Enter SNOW-XXXX · See host, map &amp; racers · Take a seat
                    </span>
                    <span className="lp-big-card-cta">
                      Enter room ID <ArrowRight size={18} />
                    </span>
                  </span>
                </motion.button>
              </div>

              <div className="lp-home-links">
                <button type="button" className="lp-quick-link" onClick={() => openPanel("play")}>
                  <Gamepad2 size={16} />
                  <span><strong>Just want to ride?</strong> Quick Race, Time Trial or Practice with bots</span>
                  <ArrowRight size={15} />
                </button>
                <button type="button" className="lp-quick-link" onClick={() => openPanel("leaderboards")}>
                  <Trophy size={16} />
                  <span><strong>Leaderboards</strong> Global, weekly, friends &amp; personal bests</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </section>
          </motion.main>
        )}

        {view === "create" && (
          <motion.main
            key="create"
            className="lp-view"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            <CreateRoomSetup
              name={displayName}
              isAccount={nameLocked}
              onBack={() => setView("home")}
              onChangeSkater={() => setSkaterModal(true)}
            />
          </motion.main>
        )}

        {view === "join" && (
          <motion.main
            key="join"
            className="lp-view"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
          >
            <JoinRoomPanel
              initialCode={queryCode}
              onBack={() => setView("home")}
              onEditIdentity={() => {
                setView("home");
                window.setTimeout(() => nameInputRef.current?.focus?.(), 260);
              }}
            />
          </motion.main>
        )}
      </AnimatePresence>

      <footer className="lp-foot">
        <span><Snowflake size={13} /> Snow Me Masti · {onlineUp ? "Live server connected" : "Server waking up…"}</span>
        <span className="lp-foot-right">
          <span>Guest-friendly · Accounts unlock progression, shop, friends &amp; leaderboards</span>
          <button type="button" className="lp-foot-link" onClick={() => setShowIntro(true)}>
            <Play size={12} /> Replay intro
          </button>
        </span>
      </footer>

      <AnimatePresence>
        {skaterModal && (
          <motion.div
            className="ss-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSkaterModal(false);
            }}
          >
            <motion.div
              className="ss-modal glass-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Choose your skater"
              initial={{ opacity: 0, y: 22, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 320, damping: 30 }}
            >
              <header className="ss-head">
                <div>
                  <span className="eyebrow"><Sparkles size={14} /> SKATER SELECTION</span>
                  <h2>Choose your skater</h2>
                </div>
                <button type="button" className="ss-close" onClick={() => setSkaterModal(false)} aria-label="Close skater selection">
                  <X size={19} />
                </button>
              </header>
              <SkaterCarousel
                skaters={FEATURED_SKATERS}
                value={skaterId}
                onConfirm={handleSkaterConfirm}
                confirmLabel="Confirm Skater"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activePanel && meta && (
          <Modal
            open
            onClose={closePanel}
            kicker={meta.kicker}
            title={meta.title}
            icon={meta.icon}
            size={meta.size}
          >
            {activePanel === "play" && (
              <PlayPanel
                selectedMapId={cameraMap.id}
                onSelectMap={setMapId}
                onOpenMultiplayer={() => setActivePanel("multiplayer")}
              />
            )}
            {activePanel === "multiplayer" && (
              <MultiplayerPanel initialCode={incomingCode} selectedMapId={cameraMap.id} />
            )}
            {activePanel === "howto" && <HowToPlayPanel />}
            {activePanel === "leaderboards" && <LeaderboardPanel selectedMapId={cameraMap.id} />}
            {activePanel === "profile" && <ProfilePanel />}
            {activePanel === "shop" && <ShopPanel />}
            {activePanel === "settings" && <SettingsPanel />}
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
