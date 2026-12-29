import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  Award,
  Check,
  Coins,
  Crown,
  Flag,
  Gauge,
  Home,
  Medal,
  RotateCcw,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Users,
  Wind,
  Zap,
} from "lucide-react";
import {
  DIFFICULTY_LABELS,
  GAME_MODES,
  MAPS,
  SKATER_BY_ID,
  SKATERS,
  formatSpeedKmh,
  getMapById,
} from "@snow-me-masti/shared";
import BrandLogo from "../BrandLogo.jsx";
import SkaterAvatar from "../SkaterAvatar.jsx";
import Snowfall from "../Snowfall.jsx";
import { useRoom } from "../../hooks/useRoom.js";
import { useGameStore } from "../../store/useGameStore.js";
import { apiRoutes } from "../../lib/api.js";
import { formatRaceTime, ordinal } from "../../utils/format.js";
import { useRaceLauncher } from "../menu/useRaceLauncher.js";
import { gameAudio } from "../../audio/engine.js";

const PODIUM_ORDER = [1, 0, 2];

export default function ResultsView() {
  const { room, playerId, myPlayer, leaveRoom, getServerNow } = useRoom();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const launcher = useRaceLauncher();
  const account = useGameStore((state) => state.account);
  const refreshAccount = useGameStore((state) => state.refreshAccount);
  const token = useGameStore((state) => state.token);
  const [now, setNow] = useState(() => getServerNow());
  const [againBusy, setAgainBusy] = useState(false);
  const totalRef = useRef(null);
  const announcedRef = useRef(false);
  const [latestAccount, setLatestAccount] = useState(null);

  if (totalRef.current === null && room.resultsClosesAt) {
    totalRef.current = Math.max(1000, room.resultsClosesAt - getServerNow());
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(getServerNow()), 200);
    return () => window.clearInterval(timer);
  }, [getServerNow]);

  // Pull the post-race profile (XP, coins, level, achievements) once the
  // backend has persisted a ranked result.
  useEffect(() => {
    if (!token || !room.ranked) return;
    let cancelled = false;
    (async () => {
      await refreshAccount();
      if (cancelled) return;
      try {
        const data = await apiRoutes.me();
        if (!cancelled) setLatestAccount(data?.profile || null);
      } catch {
        // The store still exposes the refreshed account if this call fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, room.ranked, refreshAccount]);

  const results = room.results || [];
  const map = useMemo(() => getMapById(room.settings.mapId) || MAPS[0], [room.settings.mapId]);
  const myResult = results.find((result) => result.playerId === playerId) || null;
  const winner = results[0] || null;
  const myPlace = myResult?.place || myPlayer?.position || null;
  const podium = results.slice(0, 3);
  const closesInMs = Math.max(0, (room.resultsClosesAt || 0) - now);
  const secondsLeft = Math.ceil(closesInMs / 1000);
  const totalTtl = totalRef.current || 30_000;
  const timePct = Math.max(0, Math.min(100, (closesInMs / totalTtl) * 100));
  const mode = GAME_MODES[room.mode] || GAME_MODES.private;
  const ranked = Boolean(room.ranked);
  const profile = latestAccount || account?.profile || null;

  useEffect(() => {
    if (announcedRef.current || !myResult) return;
    announcedRef.current = true;
    if (ranked && (myResult.xp || myResult.coins)) {
      gameAudio.achievement();
    }
  }, [myResult, ranked]);

  let headline;
  if (results.length === 1 && myPlace === 1) {
    headline = <>Trail conquered!</>;
  } else if (myPlace === 1) {
    headline = <>You took the crown!</>;
  } else if (winner) {
    headline = <>{winner.name} takes the crown!</>;
  } else {
    headline = <>Race complete!</>;
  }

  function goHome() {
    leaveRoom();
    navigate("/", { replace: true });
  }

  async function handleAgain() {
    if (againBusy || launcher.submitting) return;
    setAgainBusy(true);
    try {
      const options = { mode: room.mode, mapId: map.id, laps: room.settings.laps };
      const code = await launcher.hostRoom(options);
      if (code) gameAudio.ui("confirm");
    } finally {
      setAgainBusy(false);
    }
  }

  const stats = myResult?.stats || {};
  const personalStats = [
    { icon: Gauge, label: "Top speed", value: `${formatSpeedKmh(myResult?.stats?.topSpeed || myPlayer?.topSpeed || 0)} km/h` },
    { icon: Star, label: "Distance", value: `${Math.round(stats.distance || 0).toLocaleString()} m` },
    { icon: Wind, label: "Drift time", value: `${((stats.driftMs || 0) / 1000).toFixed(1)} s` },
    { icon: Zap, label: "Boost pads", value: stats.boostCount || 0 },
    { icon: Flag, label: "Jumps", value: stats.jumpCount || 0 },
    { icon: Users, label: "Slipstream", value: `${((stats.draftMs || 0) / 1000).toFixed(1)} s` },
  ];

  return (
    <div className="results-screen">
      <Snowfall count={30} className="results-snow" />
      <div className="results-aurora results-aurora-a" aria-hidden="true" />
      <div className="results-aurora results-aurora-b" aria-hidden="true" />

      {/* Cinematic finish wipe: a brief light sweep that hands the 3D race off to the results. */}
      {!reduceMotion && (
        <motion.div
          className="results-cinematic"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          <motion.span
            className="results-cinematic-sweep"
            initial={{ x: "-120%" }}
            animate={{ x: "120%" }}
            transition={{ duration: 0.85, ease: [0.22, 0.61, 0.36, 1] }}
          />
          <motion.strong
            initial={{ opacity: 0, scale: 0.9, letterSpacing: "0.2em" }}
            animate={{ opacity: [0, 1, 0], scale: 1.04, letterSpacing: "0.34em" }}
            transition={{ duration: 0.8, times: [0, 0.35, 1], ease: "easeOut" }}
          >
            FINISH
          </motion.strong>
        </motion.div>
      )}

      <motion.header
        className="results-hero"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <span className="eyebrow"><Flag size={14} /> {ranked ? "RANKED" : "UNRANKED"} RESULT · {mode.label} · ROOM {room.code}</span>
        <h1>{headline}</h1>
        <p>
          {map.name} · {DIFFICULTY_LABELS[map.difficulty]} · {map.route === "downhill"
            ? "single downhill run"
            : `${room.settings.laps} ${room.settings.laps === 1 ? "lap" : "laps"}`}
          {myPlace && results.length > 1 && (
            <> · You finished <b>{ordinal(myPlace)}</b> of {results.length}</>
          )}
        </p>
      </motion.header>

      {myResult && (
        <motion.section
          className={`results-reward-card glass-panel ${ranked ? "" : "results-reward-unranked"}`}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          aria-label="Your rewards"
        >
          <div className="reward-identity">
            <span className="reward-avatar" style={{ borderColor: (SKATER_BY_ID[myResult.skaterId] || SKATERS[0]).color }}>
              <SkaterAvatar skaterId={myResult.skaterId} size={54} />
            </span>
            <div>
              <span className="card-kicker"><Sparkles size={14} /> YOUR RACE</span>
              <h2>{myResult.name}{myPlace ? ` · ${ordinal(myPlace)} place` : ""}</h2>
              <p>
                {ranked
                  ? `+${myResult.xp || 0} XP and +${myResult.coins || 0} coins saved to your racer profile.`
                  : "Practice rides are unranked — take a quick breath, then chase a ranked time!"}
              </p>
            </div>
          </div>

          {ranked && (
            <div className="reward-chips">
              <span className="reward-chip reward-xp"><Star size={16} /> +{myResult.xp || 0} XP</span>
              <span className="reward-chip reward-coins"><Coins size={16} /> +{myResult.coins || 0} coins</span>
              {profile && (
                <span className="reward-chip reward-level">
                  <Award size={16} /> Level {profile.level || 1} · {profile.xp || 0} XP total
                </span>
              )}
            </div>
          )}

          {ranked && token && profile && (
            <div className="reward-progress">
              <div className="reward-progress-bar" role="progressbar" aria-label="Level progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(profile.progress?.percent || 0)}>
                <span style={{ width: `${Math.max(2, Math.min(100, profile.progress?.percent || 0))}%` }} />
              </div>
              <small>
                Level {profile.level || 1} · {profile.progress?.into ?? 0}/{profile.progress?.need ?? 500} XP toward level {(profile.level || 1) + 1}
                {profile.coins !== undefined ? ` · ${profile.coins} coins in wallet` : ""}
              </small>
            </div>
          )}

          {ranked && !token && (
            <p className="reward-guest-note">
              <Sparkles size={14} /> You raced as a guest — sign in from Profile to keep XP, coins, achievements and leaderboard times.
            </p>
          )}
        </motion.section>
      )}

      {podium.length > 0 && (
        <section className="podium" aria-label="Top three racers">
          {PODIUM_ORDER.map((resultIndex) => {
            const result = podium[resultIndex];
            if (!result) return null;
            const skater = SKATER_BY_ID[result.skaterId] || SKATERS[0];
            const isMe = result.playerId === playerId;
            return (
              <motion.article
                key={result.playerId}
                className={`podium-card podium-place-${result.place} ${isMe ? "podium-card-me" : ""}`}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.08 * (result.place + 1) }}
              >
                <div className="podium-medal">
                  {result.place === 1 ? <Crown size={26} /> : <Medal size={24} />}
                  <span>{ordinal(result.place)}</span>
                </div>
                <div className="podium-avatar" style={{ borderColor: skater.color, background: `${skater.color}24` }}>
                  <SkaterAvatar skaterId={result.skaterId} size={72} />
                </div>
                <h2>
                  {result.name}
                  {isMe && <em className="you-tag">YOU</em>}
                  {result.isBot && <em className="bot-tag">BOT</em>}
                </h2>
                <span className="podium-skater">{skater.name}{result.isBot ? " · Autopilot" : ""}</span>
                <div className="podium-stats">
                  <span className="podium-time">{result.dnf ? "DNF" : formatRaceTime(result.finishTime)}</span>
                  <span className="podium-best">
                    {result.bestLap ? `Best lap ${formatRaceTime(result.bestLap)}` : `${result.lapsCompleted} laps cleared`}
                  </span>
                </div>
              </motion.article>
            );
          })}
        </section>
      )}

      <section className="results-grid">
        <div className="results-table-card glass-panel">
          <header className="card-head">
            <div>
              <span className="card-kicker"><Trophy size={14} /> FINAL CLASSIFICATION</span>
              <h2>Full results</h2>
            </div>
            <span className="count-pill">{results.length} {results.length === 1 ? "racer" : "racers"}</span>
          </header>

          <div className="results-table-wrap">
            <table className="results-table">
              <thead>
                <tr>
                  <th scope="col">Place</th>
                  <th scope="col">Racer</th>
                  <th scope="col">Time</th>
                  <th scope="col">Best lap</th>
                  <th scope="col">Top speed</th>
                  <th scope="col">Laps</th>
                  {ranked && <th scope="col">Rewards</th>}
                </tr>
              </thead>
              <tbody>
                {results.map((result) => {
                  const skater = SKATER_BY_ID[result.skaterId] || SKATERS[0];
                  const isMe = result.playerId === playerId;
                  return (
                    <tr key={result.playerId} className={isMe ? "results-row-me" : ""}>
                      <td>
                        <span className={`place-pill place-pill-${Math.min(result.place, 4)}`}>
                          {result.place}
                        </span>
                      </td>
                      <td>
                        <div className="results-racer">
                          <span className="results-racer-avatar" style={{ borderColor: skater.color, background: `${skater.color}20` }}>
                            <SkaterAvatar skaterId={result.skaterId} size={34} />
                          </span>
                          <div>
                            <strong>
                              {result.name}
                              {isMe && <em className="you-tag">YOU</em>}
                              {result.isHost && <em className="you-tag host-tag">HOST</em>}
                              {result.isBot && <em className="bot-tag">BOT</em>}
                            </strong>
                            <span>{skater.name}</span>
                          </div>
                        </div>
                      </td>
                      <td className="results-time">
                        {result.dnf ? <span className="dnf-pill">DNF</span> : formatRaceTime(result.finishTime)}
                      </td>
                      <td>{result.bestLap ? formatRaceTime(result.bestLap) : "—"}</td>
                      <td>{formatSpeedKmh(result.stats?.topSpeed || 0)} km/h</td>
                      <td>{result.lapsCompleted}/{room.settings.laps}</td>
                      {ranked && (
                        <td className="results-reward-cell">
                          {result.xp || 0} XP · {result.coins || 0} coins
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="results-side">
          {myResult && (
            <div className="results-stats-card glass-panel">
              <span className="card-kicker"><Gauge size={14} /> YOUR RACE STATS</span>
              <div className="results-stat-grid">
                {personalStats.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="results-stat">
                    <Icon size={15} />
                    <strong>{value}</strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="results-cleanup-card glass-panel">
            <div className="results-cleanup-head">
              <span className="cleanup-icon"><Timer size={20} /></span>
              <div>
                <span className="card-kicker"><Check size={14} /> ROOM CLEANUP</span>
                <h2>Closes in <strong className="cleanup-seconds">{secondsLeft}s</strong></h2>
              </div>
            </div>
            <p>
              {ranked
                ? "Ranked XP, coins, best times and achievements are already saved on the server. "
                : "Practice results are not saved. "}
              Room <b>{room.code}</b> and its live timers are cleared automatically when the countdown ends.
            </p>
            <div className="cleanup-progress" role="progressbar" aria-label="Time until room cleanup" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(timePct)}>
              <div className="cleanup-progress-fill" style={{ width: `${timePct}%` }} />
            </div>
            <div className="results-actions">
              <button type="button" className="btn btn-coral btn-block" onClick={handleAgain} disabled={againBusy || launcher.submitting}>
                <RotateCcw size={17} /> {againBusy || launcher.submitting ? "Preparing lobby…" : mode.solo ? "Race Again" : "New Lobby"}
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={goHome}>
                <Home size={17} /> Back to Home
              </button>
            </div>
            {mode.solo && (
              <small className="results-again-hint">
                Starts a fresh {mode.label} on {map.name} with the same lap count.
              </small>
            )}
            <BrandLogo compact className="results-brand" />
          </div>
        </aside>
      </section>
    </div>
  );
}
