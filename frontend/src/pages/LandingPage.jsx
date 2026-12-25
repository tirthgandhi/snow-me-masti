import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Dices, Hash, PartyPopper, Plus, Sparkles, Timer, Users, ArrowRight } from "lucide-react";
import { ROOM_CODE_LENGTH } from "@snow-me-masti/shared";
import BrandLogo from "../components/scatter/BrandLogo.jsx";
import { PLAYER_NAME_KEY } from "../context/RoomProvider.jsx";
import { useRoom } from "../hooks/useRoom.js";
import { useToast } from "../hooks/useToast.js";

function initialName() {
  try {
    return window.localStorage.getItem(PLAYER_NAME_KEY) || "";
  } catch {
    return "";
  }
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { createRoom, joinRoom, busy } = useRoom();
  const { notify } = useToast();

  const incomingCode = (searchParams.get("code") || searchParams.get("room") || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, ROOM_CODE_LENGTH);

  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(incomingCode);
  const [error, setError] = useState("");
  const nameInputRef = useRef(null);

  useEffect(() => {
    if (incomingCode) {
      setCode(incomingCode);
      notify(`Room code ${incomingCode} ready — enter your name and tap Join!`, "info");
    }
  }, [incomingCode, notify]);

  function cleanCode(value) {
    return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ROOM_CODE_LENGTH);
  }

  function requireName() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter your player name first so friends can see who you are.");
      nameInputRef.current?.focus();
      return null;
    }
    setError("");
    return trimmed;
  }

  async function handleCreate(event) {
    event?.preventDefault();
    const validName = requireName();
    if (!validName || busy) return;
    try {
      const roomCode = await createRoom(validName);
      navigate(`/room/${roomCode}`);
    } catch (err) {
      setError(err.message || "Could not create the room. Please try again.");
    }
  }

  async function handleJoin(event) {
    event.preventDefault();
    const validName = requireName();
    if (!validName || busy) return;
    if (code.length !== ROOM_CODE_LENGTH) {
      setError("Enter the full 5-character room code (letters and numbers).");
      return;
    }
    try {
      const roomCode = await joinRoom(code, validName);
      navigate(`/room/${roomCode}`);
    } catch (err) {
      setError(err.message || "Could not join the room. Check the code and try again.");
    }
  }

  return (
    <div className="landing-shell">
      <div className="landing-confetti" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <span key={i} className={`confetti-dot confetti-c${i % 6}`} style={{ left: `${(i * 5.5 + 2) % 97}%`, top: `${(i * 17 + 6) % 90}%` }} />
        ))}
      </div>

      <main className="landing-main">
        <motion.div
          className="landing-hero-copy"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <BrandLogo />
          <p className="landing-tagline">
            Roll the letter. Fill all <b>12 categories</b>. Score big with <b>original answers</b>!
          </p>
          <div className="landing-feature-pills">
            <span><Users size={15} /> Up to 12 players</span>
            <span><Hash size={15} /> 5-character room code</span>
            <span><Dices size={15} /> Classic 20-letter die</span>
            <span><Timer size={15} /> Live rounds</span>
          </div>
        </motion.div>

        <motion.section
          className="lobby-panel"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08 }}
          aria-label="Create or join a Scatter room"
        >
          <div className="nickname-row">
            <label htmlFor="player-name">Your player name</label>
            <input
              id="player-name"
              ref={nameInputRef}
              className="text-input nickname-input"
              type="text"
              value={name}
              maxLength={20}
              placeholder="e.g. Tirth"
              autoComplete="nickname"
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError("");
              }}
            />
          </div>

          {error && <div className="form-alert" role="alert">{error}</div>}

          <div className="action-cards">
            <div className="action-card action-create">
              <div className="action-card-banner">
                <Plus size={20} strokeWidth={3} /> CREATE A ROOM
              </div>
              <div className="action-card-body">
                <h2>Host the party</h2>
                <p>Create a private room and get a unique <b>5-character code</b> to share with friends.</p>
                <button
                  type="button"
                  className="big-btn big-btn-red"
                  disabled={busy}
                  onClick={handleCreate}
                >
                  {busy ? "Working…" : "Create Room"} <ArrowRight size={20} />
                </button>
              </div>
            </div>

            <div className="action-card action-join">
              <div className="action-card-banner">
                <PartyPopper size={19} /> JOIN A ROOM
              </div>
              <form className="action-card-body" onSubmit={handleJoin}>
                <label className="join-code-label" htmlFor="room-code-input">Enter 5-character code</label>
                <input
                  id="room-code-input"
                  className={`code-input ${incomingCode ? "code-input-highlight" : ""}`}
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={ROOM_CODE_LENGTH}
                  placeholder="K7P2A"
                  value={code}
                  onChange={(e) => {
                    setCode(cleanCode(e.target.value));
                    if (error) setError("");
                  }}
                />
                <small className="code-hint">Letters &amp; numbers, like <b>A7K2P</b> · {code.length}/5</small>
                <button
                  type="submit"
                  className="big-btn big-btn-blue"
                  disabled={busy || code.length !== ROOM_CODE_LENGTH}
                >
                  {busy ? "Working…" : "Join Room"} <ArrowRight size={20} />
                </button>
              </form>
            </div>
          </div>
        </motion.section>

        <section className="how-to-strip" aria-label="How to play">
          <div className="how-to-step">
            <span className="how-to-num how-to-red">1</span>
            <div>
              <h3>Create &amp; share</h3>
              <p>Host gets a 5-character code. Friends enter it with their name to join the room.</p>
            </div>
          </div>
          <div className="how-to-step">
            <span className="how-to-num how-to-yellow">2</span>
            <div>
              <h3>Roll &amp; answer</h3>
              <p>The die rolls a letter. Race the timer to fill all 12 categories with words starting with it.</p>
            </div>
          </div>
          <div className="how-to-step">
            <span className="how-to-num how-to-blue">3</span>
            <div>
              <h3>Be original</h3>
              <p><Sparkles size={13} className="inline-sparkle" />Each unique answer scores <b>1 point</b>. Matching answers score <b>0</b> — just like the original!</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        Classic Scattergories-style gameplay · No login needed · Free multiplayer rooms
      </footer>
    </div>
  );
}
