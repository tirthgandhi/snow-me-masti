import { useCallback, useEffect, useState } from "react";
import { Crown, RefreshCw, Trophy, UserRound } from "lucide-react";
import { GAME_MODES, MAPS, getMapById } from "@snow-me-masti/shared";
import { apiRoutes } from "../../lib/api.js";
import { useGameStore } from "../../store/useGameStore.js";
import { formatRaceTime } from "../../utils/format.js";

const SCOPES = [
  { id: "global", label: "Global" },
  { id: "weekly", label: "Weekly" },
  { id: "friends", label: "Friends" },
  { id: "personal", label: "Personal Best" },
];

const BOARD_MODES = [
  { id: "all", label: "All modes" },
  { id: "quick", label: GAME_MODES.quick.label },
  { id: "private", label: GAME_MODES.private.label },
  { id: "trial", label: GAME_MODES.trial.label },
];

export default function LeaderboardPanel({ selectedMapId }) {
  const token = useGameStore((state) => state.token);
  const [scope, setScope] = useState("global");
  const [mode, setMode] = useState("all");
  const [mapId, setMapId] = useState(selectedMapId || MAPS[0].id);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (selectedMapId) setMapId(selectedMapId);
  }, [selectedMapId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiRoutes.leaderboard({ mapId, scope, mode });
      setData(result);
    } catch (err) {
      setData(null);
      setError({ message: err?.message || "Could not load the leaderboard.", code: err?.code, status: err?.status });
    } finally {
      setLoading(false);
    }
  }, [mapId, scope, mode]);

  useEffect(() => {
    load();
  }, [load, token]);

  const map = getMapById(mapId) || MAPS[0];
  const needsSignIn = error?.status === 401 || error?.code === "AUTH_REQUIRED";
  const entries = data?.entries || [];

  return (
    <div className="leaderboard-panel">
      <div className="filter-row">
        <div className="segmented segmented-wrap" role="tablist" aria-label="Leaderboard scope">
          {SCOPES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={scope === entry.id}
              className={`segment ${scope === entry.id ? "segment-active" : ""}`}
              onClick={() => setScope(entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-small" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>

      <div className="filter-row filter-row-selects">
        <label className="field">
          <span className="field-label">Trail</span>
          <select className="text-input" value={mapId} onChange={(event) => setMapId(event.target.value)}>
            {MAPS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Mode</span>
          <select className="text-input" value={mode} onChange={(event) => setMode(event.target.value)}>
            {BOARD_MODES.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
        </label>
        <div className="board-meta">
          <span className="field-label">Board</span>
          <strong>{map.name}</strong>
          <small>{data?.period === "weekly" ? `Week ${data?.weekKey || "current"}` : "All-time"} · updated {data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</small>
        </div>
      </div>

      {needsSignIn && (
        <div className="empty-state">
          <UserRound size={26} />
          <h3>Sign in to view this board</h3>
          <p>Friends and personal-best boards are tied to your account. Open Profile to sign in or create one.</p>
        </div>
      )}

      {error && !needsSignIn && (
        <div className="empty-state empty-state-error" role="alert">
          <Trophy size={26} />
          <h3>Leaderboard unavailable</h3>
          <p>{error.message}</p>
          <button type="button" className="btn btn-ghost btn-small" onClick={load}>Try again</button>
        </div>
      )}

      {!needsSignIn && !error && scope === "personal" && data && (
        <div className="personal-board">
          <div className="personal-best">
            <span className="field-label"><Crown size={13} /> Your personal best on {map.name}</span>
            {data.personalBest ? (
              <strong className="personal-time">{formatRaceTime(data.personalBest.bestTime)}</strong>
            ) : (
              <p>No ranked finish recorded on this trail yet. Jump into a Quick Race, Time Trial or a Room race!</p>
            )}
          </div>
          {data.recent?.length > 0 && (
            <div className="recent-runs">
              <span className="field-label">Recent ranked runs</span>
              <ul className="plain-list">
                {data.recent.map((run) => (
                  <li key={run.raceId}>
                    <strong>{formatRaceTime(run.finishTime)}</strong> · {run.place ? `P${run.place}` : "DNF"} · {run.mode} · best lap {formatRaceTime(run.bestLap)} · {new Date(run.createdAt).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {!needsSignIn && !error && scope !== "personal" && (
        <div className="board-table-wrap">
          {loading && !data ? (
            <p className="panel-hint">Loading leaderboard…</p>
          ) : entries.length === 0 ? (
            <div className="empty-state">
              <Trophy size={26} />
              <h3>No ranked times yet</h3>
              <p>Finish a ranked race in this mode on {map.name} to claim the first spot on the board.</p>
            </div>
          ) : (
            <table className="board-table">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Racer</th>
                  <th scope="col">Best time</th>
                  <th scope="col">XP</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={`${entry.userId}-${entry.rank}`} className={entry.rank <= 3 ? `board-top board-top-${entry.rank}` : ""}>
                    <td><span className={`place-pill place-pill-${Math.min(entry.rank, 4)}`}>{entry.rank}</span></td>
                    <td><strong>{entry.name}</strong></td>
                    <td className="board-time">{formatRaceTime(entry.bestTime)}</td>
                    <td>{entry.xp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
