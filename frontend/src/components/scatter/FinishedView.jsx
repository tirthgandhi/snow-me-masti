import { Crown, RotateCcw, Trophy } from "lucide-react";
import AvatarBadge from "./AvatarBadge.jsx";
import { useRoom } from "../../hooks/useRoom.js";

export default function FinishedView() {
  const { room, myPlayer, backToLobby } = useRoom();
  const isHost = myPlayer.id === room.hostId;

  const standings = [...room.players].sort(
    (a, b) => b.totalScore - a.totalScore || a.seatNumber - b.seatNumber,
  );
  const topScore = standings[0]?.totalScore ?? 0;
  const winners = standings.filter((p) => p.totalScore === topScore);
  const podium = [
    standings[1] || null,
    standings[0] || null,
    standings[2] || null,
  ];

  return (
    <div className="finished-wrap">
      <section className="winner-hero">
        <div className="trophy-badge"><Trophy size={40} /></div>
        <span className="eyebrow-tag">FINAL RESULTS · {room.totalRounds} {room.totalRounds === 1 ? "ROUND" : "ROUNDS"}</span>
        <h1>
          {winners.length > 1
            ? `It's a tie at ${topScore} points!`
            : `${winners[0]?.name} wins Scatter!`}
        </h1>
        <p>
          {winners.length > 1
            ? `${winners.map((w) => w.name).join(" & ")} share the crown.`
            : topScore > 0 ? `Champion score: ${topScore} points` : "A close game of original words!"}
        </p>
      </section>

      <div className="podium-row">
        {podium.map((player, idx) => {
          if (!player) return <div key={`empty-${idx}`} className="podium-spacer" />;
          const rank = idx === 0 ? 2 : idx === 1 ? 1 : 3;
          return (
            <div key={player.id} className={`podium-card podium-rank-${rank}`}>
              <span className={`medal-badge medal-${rank}`}>
                {rank === 1 ? <Crown size={20} /> : `#${rank}`}
              </span>
              <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="lg" />
              <h3>{player.name}</h3>
              <strong className="podium-score">{player.totalScore} pts</strong>
            </div>
          );
        })}
      </div>

      <section className="paper-card final-table-card">
        <h2>Full scorecard</h2>
        <div className="table-scroll">
          <table className="score-table">
            <thead>
              <tr>
                <th>Player</th>
                {Array.from({ length: room.totalRounds }, (_, i) => {
                  const r = room.roundResults?.[i];
                  return <th key={i}>R{i + 1}{r?.letter ? ` (${r.letter})` : ""}</th>;
                })}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {standings.map((player, idx) => (
                <tr key={player.id} className={idx === 0 ? "row-winner" : ""}>
                  <td>
                    <div className="table-player-cell">
                      <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="sm" />
                      <span>{player.name}{player.id === myPlayer.id ? " (You)" : ""}</span>
                    </div>
                  </td>
                  {Array.from({ length: room.totalRounds }, (_, i) => {
                    const r = room.roundResults?.[i];
                    return <td key={i}>{r ? r.totals[player.id] ?? 0 : "—"}</td>;
                  })}
                  <td><strong>{player.totalScore}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="finished-actions">
          {isHost ? (
            <button type="button" className="big-btn big-btn-red" onClick={backToLobby}>
              <RotateCcw size={20} /> Back to Lobby &amp; Play Again
            </button>
          ) : (
            <p className="waiting-host-note">Waiting for the host to start a rematch…</p>
          )}
        </div>
      </section>
    </div>
  );
}
