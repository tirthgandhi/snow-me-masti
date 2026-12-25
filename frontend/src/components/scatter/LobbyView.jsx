import { useState } from "react";
import { Check, Copy, Crown, Dices, Link2, Users } from "lucide-react";
import { CATEGORY_LISTS, SCATTER_CONFIG } from "@snow-me-masti/shared";
import AvatarBadge from "./AvatarBadge.jsx";
import { useRoom } from "../../hooks/useRoom.js";

const TILE_COLORS = ["#e63946", "#2563eb", "#f59e0b", "#16a34a", "#9333ea"];
const DURATION_LABELS = {
  60: "1 minute",
  90: "1 min 30 sec",
  120: "2 minutes",
  150: "2 min 30 sec (classic)",
  180: "3 minutes",
};

function fallbackCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  document.execCommand("copy");
  document.body.removeChild(area);
}

export default function LobbyView() {
  const { room, myPlayer, updateSettings, startGame, toggleReady } = useRoom();
  const [copied, setCopied] = useState(null);
  const isHost = myPlayer.id === room.hostId;
  const previewCategories = CATEGORY_LISTS[room.categoryListNumber - 1] || room.categories || [];

  async function copyValue(text, key) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
    } catch {
      fallbackCopy(text);
    }
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 2200);
  }

  const inviteLink = `${window.location.origin}/?code=${room.code}`;
  const nonHostPlayers = room.players.filter((p) => !p.isHost);
  const readyCount = nonHostPlayers.filter((p) => p.ready).length;

  return (
    <div className="lobby-layout">
      <div className="lobby-left">
        <section className="paper-card code-card">
          <div className="code-card-head">
            <div>
              <span className="eyebrow-tag">ROOM CODE · SHARE WITH FRIENDS</span>
              <h1>Your room is ready!</h1>
            </div>
            <span className="player-count-pill"><Users size={16} /> {room.players.length} / {SCATTER_CONFIG.MAX_PLAYERS}</span>
          </div>

          <div className="big-code-tiles" aria-label={`Room code ${room.code}`}>
            {room.code.split("").map((char, idx) => (
              <span key={idx} className="big-code-tile" style={{ backgroundColor: TILE_COLORS[idx % TILE_COLORS.length] }}>
                {char}
              </span>
            ))}
          </div>

          <div className="code-actions">
            <button type="button" className="chip-btn" onClick={() => copyValue(room.code, "code")}>
              {copied === "code" ? <Check size={16} /> : <Copy size={16} />}
              {copied === "code" ? "Code copied!" : "Copy code"}
            </button>
            <button type="button" className="chip-btn" onClick={() => copyValue(inviteLink, "link")}>
              {copied === "link" ? <Check size={16} /> : <Link2 size={16} />}
              {copied === "link" ? "Link copied!" : "Copy invite link"}
            </button>
          </div>
          <p className="code-subnote">Friends enter this 5-character code on the home page, or open your invite link.</p>
        </section>

        <section className="paper-card players-card">
          <div className="section-head-row">
            <h2><Users size={20} /> Players in room</h2>
            <span className="queue-note">Join queue #{1}–#{room.players.length}</span>
          </div>

          <div className="players-grid">
            {room.players.map((player, index) => (
              <div key={player.id} className={`player-slot ${player.id === myPlayer.id ? "player-slot-me" : ""} ${!player.connected ? "player-offline" : ""}`}>
                <span className="seat-queue-badge">#{index + 1}</span>
                <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="lg" />
                <div className="player-slot-info">
                  <div className="player-name-line">
                    <strong>{player.name}</strong>
                    {player.isHost && <Crown size={15} className="host-crown" aria-label="Host" />}
                    {player.id === myPlayer.id && <span className="you-tag">You</span>}
                  </div>
                  <span className={`player-status-text ${player.ready ? "status-ready" : ""}`}>
                    {!player.connected ? "Offline (rejoining…)" : player.isHost ? "Host" : player.ready ? "Ready to play" : "Choosing…"}
                  </span>
                </div>
                {!player.isHost && player.ready && player.connected && (
                  <span className="ready-check" title="Ready"><Check size={15} /></span>
                )}
              </div>
            ))}
          </div>

          <div className="lobby-cta-row">
            {isHost ? (
              <>
                <button type="button" className="big-btn big-btn-red start-game-btn" onClick={startGame}>
                  <Dices size={24} /> Start Scatter
                </button>
                <p className="cta-note">
                  {nonHostPlayers.length === 0
                    ? "You can start solo to test, or share your code first — friends can join any time in the lobby."
                    : `${readyCount} of ${nonHostPlayers.length} players marked ready. You can start whenever you're ready.`}
                </p>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`big-btn ${myPlayer.ready ? "big-btn-green" : "big-btn-blue"}`}
                  onClick={toggleReady}
                >
                  <Check size={22} /> {myPlayer.ready ? "I'm Ready!" : "Tap When Ready"}
                </button>
                <p className="cta-note">Waiting for the host to start the Scatter round…</p>
              </>
            )}
          </div>
        </section>
      </div>

      <aside className="lobby-right">
        <section className="category-card-classic">
          <div className="classic-card-header">
            <Dices size={22} />
            <div>
              <h2>SCATTER</h2>
              <span>Classic 12-category word game</span>
            </div>
          </div>

          <div className="settings-block">
            <div className="setting-row">
              <span className="setting-label">Rounds</span>
              <div className="pill-options">
                {SCATTER_CONFIG.ROUNDS_OPTIONS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={`pill-option ${room.settings.rounds === num ? "pill-active" : ""}`}
                    disabled={!isHost}
                    onClick={() => updateSettings({ rounds: num, durationSec: room.settings.durationSec })}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-row">
              <label className="setting-label" htmlFor="round-time-select">Timer / round</label>
              <select
                id="round-time-select"
                className="setting-select"
                disabled={!isHost}
                value={room.settings.durationSec}
                onChange={(e) => updateSettings({ rounds: room.settings.rounds, durationSec: Number(e.target.value) })}
              >
                {SCATTER_CONFIG.DURATION_OPTIONS_SEC.map((sec) => (
                  <option key={sec} value={sec}>{DURATION_LABELS[sec] || `${sec}s`}</option>
                ))}
              </select>
            </div>
            {!isHost && <p className="muted-note">Only the host can change game settings.</p>}
          </div>

          <div className="die-letters-preview">
            <span className="preview-label">Original 20-letter die</span>
            <div className="mini-letters">
              {SCATTER_CONFIG.DIE_LETTERS.split("").map((letter) => (
                <span key={letter}>{letter}</span>
              ))}
            </div>
          </div>

          <div className="category-preview-list">
            <span className="preview-label">12 categories per round · pack preview</span>
            <ol>
              {previewCategories.map((cat, idx) => (
                <li key={idx}>
                  <span className="cat-num" style={{ backgroundColor: TILE_COLORS[idx % TILE_COLORS.length] }}>{idx + 1}</span>
                  <span>{cat}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="rules-box">
            <strong>Original scoring</strong>
            <p>Each answer must start with the rolled letter. Unique answers earn <b>1 point</b>; duplicate answers earn <b>0</b>.</p>
          </div>
        </section>
      </aside>
    </div>
  );
}
