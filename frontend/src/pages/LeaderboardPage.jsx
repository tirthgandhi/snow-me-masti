import { useState } from "react";
import { ArrowDown, ArrowUp, Medal, Trophy } from "lucide-react";
import { DEMO_MODE, demoLeaderboard, demoWeeklyLeaderboard } from "../data/game-data.js";
import PlayerAvatar from "../components/PlayerAvatar.jsx";
import { Badge, Button, EmptyState, PageHeading } from "../components/ui.jsx";

const podiumOrder = [1, 0, 2];

export default function LeaderboardPage() {
  const [period, setPeriod] = useState("weekly");
  const leaders = DEMO_MODE
    ? period === "weekly" ? demoWeeklyLeaderboard : demoLeaderboard
    : [];
  return (
    <div className="page-container">
      <PageHeading eyebrow="THE MOUNTAIN KEEPS SCORE" title="The leaderboard." description="Fast lines, clean finishes, and a little friendly bragging rights." action={<Badge tone="blue">{DEMO_MODE ? "DEMO DATA" : "LIVE RANKINGS"}</Badge>} />
      <div className="leaderboard-toolbar">
        <div className="leaderboard-tabs" role="tablist" aria-label="Leaderboard period">
          {["weekly", "all-time"].map((option) => <button type="button" role="tab" aria-selected={period === option} className={period === option ? "leaderboard-tab leaderboard-tab-active" : "leaderboard-tab"} key={option} onClick={() => setPeriod(option)}>{option === "weekly" ? "This week" : "All time"}</button>)}
        </div>
        <span className="leaderboard-refresh">UPDATED JUST NOW <span className="pulse-dot" /></span>
      </div>
      {leaders.length > 0 ? (
        <>
          <section className="podium-grid" aria-label="Top three riders">
            {podiumOrder.map((index) => {
              const rider = leaders[index];
              return (
                <article className={`podium-card podium-${rider.rank}`} key={rider.rank}>
                  <span className="podium-rank">{rider.rank === 1 ? <Trophy size={18} /> : `0${rider.rank}`}</span>
                  <PlayerAvatar initials={rider.initials} className={`podium-avatar avatar-${rider.rank % 4}`} label={`${rider.name} avatar`} />
                  <span className="podium-name">{rider.name}</span>
                  <span className="podium-level">LEVEL {rider.level}</span>
                  <span className="podium-wins">{rider.wins}<small> WINS</small></span>
                  <span className="podium-time"><Medal size={14} /> {rider.time}</span>
                </article>
              );
            })}
          </section>
          <div className="leaderboard-table-wrap">
            <div className="leaderboard-table-head"><span>RANK / RIDER</span><span>LEVEL</span><span>{period === "weekly" ? "WINS THIS WEEK" : "TOTAL WINS"}</span><span>BEST TIME</span><span>TREND</span></div>
            {leaders.map((rider) => (
              <div className={`leaderboard-table-row ${rider.name === "FrostRider" ? "leaderboard-self" : ""}`} key={rider.rank}>
                <span className="leader-rider-cell"><b className={`leader-rank-number ${rider.rank < 4 ? `leader-rank-${rider.rank}` : ""}`}>{String(rider.rank).padStart(2, "0")}</b><PlayerAvatar initials={rider.initials} className={`avatar-${rider.rank % 4}`} label={`${rider.name} avatar`} /><b>{rider.name}{rider.name === "FrostRider" && <small> YOU</small>}</b></span>
                <span>LVL {rider.level}</span><span>{rider.wins}</span><span className="leader-time">{rider.time}</span>
                <span className="leader-trend">{rider.rank < 4 ? <ArrowUp size={15} /> : <ArrowDown size={15} />}{rider.rank < 4 ? "UP" : "—"}</span>
              </div>
            ))}
          </div>
          <p className="preview-note">Rankings and times are illustrative preview data, not live competitive results.</p>
        </>
      ) : (
        <EmptyState icon={Trophy} title="Your name belongs here" description="Leaderboard rankings appear after verified race results are available." action={<Button as="link" to="/rooms/create">Start a race</Button>} />
      )}
    </div>
  );
}
