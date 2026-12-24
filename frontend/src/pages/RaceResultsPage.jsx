import { useEffect, useState } from "react";
import { ArrowRight, Crown, Gauge, Home, Medal, RefreshCw, Snowflake, Trophy } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { api } from "../services/api.js";
import { DEMO_MODE, demoHistory, routes } from "../data/game-data.js";
import PlayerAvatar from "../components/PlayerAvatar.jsx";
import { Badge, Button, EmptyState } from "../components/ui.jsx";

const demoResults = [
  { position: 1, name: "FrostRider", initials: "FR", time: "02:12.84", xp: 240 },
  { position: 2, name: "icepilot", initials: "IP", time: "02:14.09", xp: 180 },
  { position: 3, name: "powderhound", initials: "PH", time: "02:17.62", xp: 140 },
  { position: 4, name: "snowday", initials: "SD", time: "02:21.17", xp: 100 },
];

export default function RaceResultsPage() {
  const { raceId = "r-401" } = useParams();
  const [results, setResults] = useState(DEMO_MODE ? demoResults : []);
  const [error, setError] = useState("");
  const demoRace = demoHistory.find((race) => race.id === raceId) || demoHistory[0];
  const resultRoute = routes.find((route) => route.name === demoRace?.route) || routes[0];
  useEffect(() => {
    if (DEMO_MODE) return undefined;
    let active = true;
    api.get(`/races/${raceId}/results`)
      .then(({ data }) => { if (active) setResults(data.results || data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.status === 404
          ? "Race results API isn't connected yet."
          : "We couldn't load this race result.");
      });
    return () => { active = false; };
  }, [raceId]);

  const winner = results[0];
  return (
    <div className="results-page">
      <div className="results-sky" />
      <div className="results-content">
        <div className="results-topline"><Link to="/dashboard"><Home size={15} /> BASE CAMP</Link><span>RACE REPORT · {raceId.toUpperCase()}</span><Badge tone={DEMO_MODE ? "blue" : "muted"}>{DEMO_MODE ? "PREVIEW RESULT" : "FINAL RESULTS"}</Badge></div>
        {error && <div className="integration-alert" role="status">{error}</div>}
        {!winner && !error ? (
          <EmptyState icon={Trophy} title="Race result unavailable" description="Finish a connected race to see the official standings." action={<Button as="link" to="/dashboard">Back to base camp</Button>} />
        ) : winner && (
          <>
            <div className="results-title">
              <span className="results-snowflake"><Snowflake size={19} /> THE FINISH LINE</span>
              <h1>That was a <span>good run.</span></h1>
              <p>{DEMO_MODE ? `Demo route · ${resultRoute.name} · 4 riders` : "Official race results"}</p>
            </div>
            <section className="winner-podium">
              <div className="winner-laurel"><Trophy size={34} /></div>
              <span className="winner-crown"><Crown size={22} /></span>
              <div className="winner-avatar">{winner.initials}</div>
              <p className="eyebrow">1ST PLACE · RACE WINNER</p>
              <h2>{winner.name}</h2>
              <div className="winner-stats"><span><Gauge size={16} /> {winner.time}</span><span><Medal size={16} /> +{winner.xp} XP</span></div>
            </section>
            <section className="results-standings">
              <div className="results-table-heading"><div><p className="eyebrow">FINAL STANDINGS</p><h2>Every rider. Every finish.</h2></div><span>{resultRoute.name.toUpperCase()} · {resultRoute.difficulty.toUpperCase()}</span></div>
              {results.map((result, index) => (
                <div className={`results-row ${result.name === "FrostRider" ? "results-row-you" : ""}`} key={result.playerId || result.name}>
                  <b className={`results-rank ${index === 0 ? "results-rank-winner" : ""}`}>{String(result.position).padStart(2, "0")}</b>
                  <PlayerAvatar initials={result.initials || result.username?.slice(0, 2).toUpperCase()} className={`avatar-${index % 4}`} label={`${result.name || result.username} avatar`} />
                  <span className="results-rider-name">{result.name || result.username}{result.name === "FrostRider" && <small>YOU</small>}</span>
                  <span className="results-finish-time">{result.time || result.finishTime}</span>
                  <span className="results-earned">+{result.xp ?? result.rewards?.xp ?? 0} XP</span>
                </div>
              ))}
            </section>
            <div className="results-actions">
              <Button as="link" to={DEMO_MODE ? "/lobby/FROST7" : "/rooms"}><RefreshCw size={16} /> Rematch</Button>
              <Button as="link" to={DEMO_MODE ? "/lobby/FROST7" : "/rooms"} variant="outline">{DEMO_MODE ? "Return to lobby" : "Find another room"}</Button>
              <Link to="/dashboard" className="results-dashboard-link">Dashboard <ArrowRight size={15} /></Link>
            </div>
            {DEMO_MODE && <p className="preview-note">All player names, times, and XP shown are illustrative preview data.</p>}
          </>
        )}
      </div>
    </div>
  );
}
