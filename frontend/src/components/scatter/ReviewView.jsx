import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Crown, RotateCcw, Trophy, X } from "lucide-react";
import AvatarBadge from "./AvatarBadge.jsx";
import { useRoom } from "../../hooks/useRoom.js";

const TAB_COLORS = ["#e63946", "#2563eb", "#16a34a", "#f59e0b", "#9333ea", "#ea580c"];

export default function ReviewView() {
  const { room, myPlayer, overrideAnswer, nextRound, backToLobby } = useRoom();
  const [activeCat, setActiveCat] = useState(0);

  useEffect(() => {
    setActiveCat(0);
  }, [room.roundNumber]);

  const reviewCats = room.reviewCategories || [];
  const current = reviewCats[activeCat];
  const isHost = myPlayer.id === room.hostId;
  const playerMap = Object.fromEntries(room.players.map((p) => [p.id, p]));
  const standings = [...room.players].sort((a, b) => b.totalScore - a.totalScore || a.seatNumber - b.seatNumber);
  const isLastRound = room.roundNumber >= room.totalRounds;

  function statusBadge(entry) {
    if (entry.accepted) {
      const label = entry.reason === "host-accepted" ? "Host accepted" : entry.duplicate ? "Accepted" : "Unique!";
      return <span className="score-badge badge-points">+1 {label}</span>;
    }
    if (entry.reason === "duplicate") return <span className="score-badge badge-dup">Duplicate · 0</span>;
    if (entry.reason === "wrong-letter") return <span className="score-badge badge-wrong">Wrong letter · 0</span>;
    if (entry.reason === "host-rejected") return <span className="score-badge badge-wrong">Rejected · 0</span>;
    return <span className="score-badge badge-blank">Blank · 0</span>;
  }

  return (
    <div className="review-layout">
      <div className="review-main">
        <section className="review-head-card">
          <div className="review-letter-block">
            <span>LETTER</span>
            <div className="review-letter-tile">{room.letter}</div>
          </div>
          <div className="review-head-text">
            <span className="eyebrow-tag">ROUND {room.roundNumber} OF {room.totalRounds} · SCORING</span>
            <h1>Check the answers!</h1>
            <p>
              Unique answers that start with <b>{room.letter}</b> score <b>1 point</b>.
              {isHost ? " Disagree with one? Use ✓ / ✕ to override." : " Host can override disputed answers."}
            </p>
          </div>
        </section>

        <div className="cat-tabs" role="tablist" aria-label="Categories">
          {reviewCats.map((cat, idx) => (
            <button
              key={cat.index}
              type="button"
              role="tab"
              aria-selected={activeCat === idx}
              className={`cat-tab ${activeCat === idx ? "cat-tab-active" : ""}`}
              style={{ backgroundColor: activeCat === idx ? TAB_COLORS[idx % TAB_COLORS.length] : undefined }}
              onClick={() => setActiveCat(idx)}
            >
              <span>{idx + 1}</span>
              <small>{cat.title}</small>
            </button>
          ))}
        </div>

        {current && (
          <section className="paper-card review-cat-card">
            <div className="review-cat-top">
              <div className="review-cat-title-row">
                <span className="cat-big-num" style={{ backgroundColor: TAB_COLORS[activeCat % TAB_COLORS.length] }}>
                  {activeCat + 1}
                </span>
                <h2>{current.title}</h2>
              </div>
              <div className="review-cat-nav">
                <button
                  type="button"
                  className="chip-btn"
                  disabled={activeCat === 0}
                  onClick={() => setActiveCat((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft size={15} /> Prev
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  disabled={activeCat === reviewCats.length - 1}
                  onClick={() => setActiveCat((i) => Math.min(reviewCats.length - 1, i + 1))}
                >
                  Next <ArrowRight size={15} />
                </button>
              </div>
            </div>

            <div className="review-entries">
              {current.entries.map((entry) => {
                const player = playerMap[entry.playerId];
                return (
                  <div key={entry.playerId} className={`review-entry ${entry.accepted ? "entry-accepted" : ""}`}>
                    <div className="review-entry-player">
                      {player && <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="sm" />}
                      <span>{player?.name || entry.playerName}{entry.playerId === myPlayer.id ? " (You)" : ""}</span>
                    </div>
                    <div className={`review-answer-text ${entry.text ? "" : "review-empty"}`}>
                      {entry.text || "— no answer —"}
                    </div>
                    <div className="review-entry-actions">
                      {statusBadge(entry)}
                      {isHost && (
                        <div className="host-vote-controls">
                          <button
                            type="button"
                            title="Accept answer (+1)"
                            className={`vote-btn vote-accept ${entry.accepted ? "vote-active" : ""}`}
                            onClick={() => overrideAnswer(entry.playerId, activeCat, true)}
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            title="Reject answer (0)"
                            className={`vote-btn vote-reject ${!entry.accepted ? "vote-active" : ""}`}
                            onClick={() => overrideAnswer(entry.playerId, activeCat, false)}
                          >
                            <X size={16} />
                          </button>
                          {entry.overridden && (
                            <button
                              type="button"
                              title="Reset to automatic scoring"
                              className="vote-reset"
                              onClick={() => overrideAnswer(entry.playerId, activeCat, null)}
                            >
                              <RotateCcw size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="review-footer-bar">
          {isHost ? (
            <>
              <button type="button" className="big-btn big-btn-red" onClick={nextRound}>
                {isLastRound ? <Trophy size={21} /> : <ArrowRight size={21} />}
                {isLastRound ? "See Final Results" : "Next Round"}
              </button>
              <button type="button" className="text-btn" onClick={backToLobby}>Back to lobby</button>
            </>
          ) : (
            <p className="waiting-host-note">Waiting for the host to continue to the next round…</p>
          )}
        </div>
      </div>

      <aside className="review-scoreboard paper-card">
        <h3><Crown size={19} /> Live scores</h3>
        <div className="score-list">
          {standings.map((player, idx) => (
            <div key={player.id} className={`score-row ${idx === 0 && player.totalScore > 0 ? "score-leader" : ""}`}>
              <span className="score-rank">{idx + 1}</span>
              <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="sm" />
              <span className="score-name">{player.name}</span>
              <span className="score-delta">+{player.roundScore}</span>
              <strong className="score-total">{player.totalScore}</strong>
            </div>
          ))}
        </div>
        <p className="scoreboard-note">Totals update live as answers are accepted or rejected.</p>
      </aside>
    </div>
  );
}
