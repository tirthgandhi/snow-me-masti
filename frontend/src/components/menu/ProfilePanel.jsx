import { useCallback, useEffect, useState } from "react";
import {
  Award,
  Check,
  Coins,
  Gauge,
  LogIn,
  LogOut,
  Medal,
  RefreshCw,
  Save,
  Swords,
  Trophy,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  ACHIEVEMENTS,
  MAPS,
  formatSpeedKmh,
} from "@snow-me-masti/shared";
import SkaterAvatar from "../SkaterAvatar.jsx";
import { apiRoutes } from "../../lib/api.js";
import { useGameStore } from "../../store/useGameStore.js";
import { useToast } from "../../hooks/useToast.js";
import { formatRaceTime } from "../../utils/format.js";
import { gameAudio } from "../../audio/engine.js";

function AuthForms({ onDone }) {
  const login = useGameStore((state) => state.login);
  const register = useGameStore((state) => state.register);
  const [mode, setMode] = useState("login");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { notify } = useToast();

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (mode === "login") {
        await login({ identifier: identifier.trim(), password });
        notify("Welcome back to the mountain!", "success");
      } else {
        await register({ email: email.trim(), username: username.trim(), password });
        notify("Account created — your progress now saves online!", "success");
      }
      gameAudio.ui("confirm");
      onDone?.();
    } catch (err) {
      gameAudio.ui("error");
      setError(err?.message || "Authentication failed. Please check your details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-intro">
        <span className="eyebrow"><UserRound size={14} /> RACER ACCOUNT</span>
        <h3>Save your progress, style and podium finishes.</h3>
        <p>
          Guests can race every mode for free, but XP, coins, leaderboard times, achievements,
          friends and the style shop are stored on a MongoDB Atlas account with secure bcrypt + JWT sign-in.
        </p>
        <ul className="auth-perks">
          <li><Trophy size={14} /> Ranked rewards &amp; leaderboards</li>
          <li><Users size={14} /> Friends &amp; friend leaderboards</li>
          <li><Coins size={14} /> Coins and the style shop</li>
          <li><Award size={14} /> Achievements and levels</li>
        </ul>
      </div>

      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="segmented" role="tablist" aria-label="Sign in or register">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={`segment ${mode === "login" ? "segment-active" : ""}`}
            onClick={() => { setMode("login"); setError(""); }}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={`segment ${mode === "register" ? "segment-active" : ""}`}
            onClick={() => { setMode("register"); setError(""); }}
          >
            Create Account
          </button>
        </div>

        {mode === "login" ? (
          <label className="field">
            <span className="field-label">Email or username</span>
            <input
              className="text-input"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
        ) : (
          <>
            <label className="field">
              <span className="field-label">Username</span>
              <input
                className="text-input"
                type="text"
                autoComplete="username"
                value={username}
                minLength={3}
                maxLength={20}
                pattern="[A-Za-z0-9_]+"
                onChange={(event) => setUsername(event.target.value)}
                placeholder="snow_ace"
                required
              />
              <small className="field-hint">3–20 characters: letters, numbers and underscores.</small>
            </label>
            <label className="field">
              <span className="field-label">Email</span>
              <input
                className="text-input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>
          </>
        )}

        <label className="field">
          <span className="field-label">Password</span>
          <input
            className="text-input"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password}
            minLength={mode === "register" ? 8 : 1}
            maxLength={72}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
            required
          />
        </label>

        {error && <p className="field-error" role="alert">{error}</p>}

        <button type="submit" className="btn btn-coral btn-block" disabled={busy}>
          <LogIn size={17} /> {busy ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
        </button>
        <p className="panel-hint">Your password is hashed on the server; the JWT is stored only in this browser.</p>
      </form>
    </div>
  );
}

export default function ProfilePanel() {
  const account = useGameStore((state) => state.account);
  const token = useGameStore((state) => state.token);
  const authLoading = useGameStore((state) => state.authLoading);
  const logout = useGameStore((state) => state.logout);
  const refreshAccount = useGameStore((state) => state.refreshAccount);
  const patchAccount = useGameStore((state) => state.patchAccount);
  const skaterId = useGameStore((state) => state.skaterId);
  const { notify } = useToast();

  const profile = account?.profile || null;
  const [friends, setFriends] = useState([]);
  const [friendName, setFriendName] = useState("");
  const [friendBusy, setFriendBusy] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.displayName || "");
  const [nameBusy, setNameBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  const loadFriends = useCallback(async () => {
    if (!useGameStore.getState().token) return;
    try {
      const data = await apiRoutes.friends();
      setFriends(Array.isArray(data?.friends) ? data.friends : []);
    } catch {
      setFriends([]);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setFriends([]);
      return;
    }
    refreshAccount();
    loadFriends();
  }, [token, refreshAccount, loadFriends]);

  async function handleAddFriend(event) {
    event.preventDefault();
    if (!friendName.trim() || friendBusy) return;
    setFriendBusy(true);
    setLoadError("");
    try {
      const data = await apiRoutes.addFriend(friendName.trim());
      setFriends(data.friends || []);
      setFriendName("");
      notify("Friend added — their times now show on your Friends board.", "success");
    } catch (err) {
      setLoadError(err?.message || "Could not add that friend.");
      notify(err?.message || "Could not add that friend.", "error");
    } finally {
      setFriendBusy(false);
    }
  }

  async function handleRemoveFriend(friendId) {
    try {
      const data = await apiRoutes.removeFriend(friendId);
      setFriends(data.friends || []);
      notify("Friend removed.", "info");
    } catch (err) {
      notify(err?.message || "Could not remove that friend.", "error");
    }
  }

  async function handleSaveName(event) {
    event.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed || nameBusy) return;
    setNameBusy(true);
    try {
      const result = await apiRoutes.updateProfile({ displayName: trimmed });
      patchAccount({ profile: result.profile });
      await refreshAccount();
      notify("Display name updated.", "success");
    } catch (err) {
      notify(err?.message || "Could not update your display name.", "error");
    } finally {
      setNameBusy(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    await refreshAccount();
    await loadFriends();
    setRefreshing(false);
  }

  if (authLoading && !account) {
    return <p className="panel-hint">Checking your saved session…</p>;
  }

  if (!account || !profile) {
    return <AuthForms />;
  }

  const progress = profile.progress || { level: profile.level || 1, into: 0, need: 500, percent: 0 };
  const unlocked = new Set((account.achievements || []).map((entry) => entry.achievementId));
  const bestTimes = profile.bestTimes || {};
  const seenMaps = new Set(profile.mapsPlayed || []);
  const stats = [
    { label: "Races", value: profile.races || 0, icon: Swords },
    { label: "Wins", value: profile.wins || 0, icon: Trophy },
    { label: "Podiums", value: profile.podiums || 0, icon: Medal },
    { label: "Top speed", value: `${formatSpeedKmh(profile.bestSpeed || 0)} km/h`, icon: Gauge },
    { label: "Distance", value: `${Math.round(profile.totalDistance || 0).toLocaleString()} m`, icon: Swords },
    { label: "Drift time", value: `${((profile.totalDriftMs || 0) / 1000).toFixed(1)} s`, icon: Gauge },
  ];

  return (
    <div className="profile-panel">
      <section className="profile-hero">
        <div className="profile-identity">
          <span className="profile-avatar"><SkaterAvatar skaterId={skaterId} size={64} /></span>
          <div>
            <span className="field-label">RACER PROFILE</span>
            <h3>{profile.displayName}</h3>
            <p>@{account.user?.username} · {account.user?.email}</p>
          </div>
        </div>
        <div className="profile-level">
          <div className="profile-level-row">
            <span className="level-badge">LVL {progress.level}</span>
            <strong><Coins size={15} /> {profile.coins || 0} coins</strong>
            <button type="button" className="btn btn-ghost btn-small" onClick={handleRefresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? "spin" : ""} /> Refresh
            </button>
          </div>
          <div className="xp-track" role="progressbar" aria-label="Level progress" aria-valuemin={0} aria-valuemax={progress.need} aria-valuenow={progress.into}>
            <span style={{ width: `${Math.max(2, progress.percent)}%` }} />
          </div>
          <small>{progress.into} / {progress.need} XP to level {progress.level + 1} · {profile.xp || 0} total XP</small>
        </div>
      </section>

      <section className="panel-section">
        <div className="profile-stats">
          {stats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="profile-stat">
              <Icon size={15} />
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="profile-columns">
        <section className="panel-section">
          <div className="section-bar">
            <span className="field-label"><Award size={13} /> Achievements ({unlocked.size}/{ACHIEVEMENTS.length})</span>
          </div>
          <div className="achievement-grid">
            {ACHIEVEMENTS.map((achievement) => {
              const isUnlocked = unlocked.has(achievement.id);
              return (
                <div key={achievement.id} className={`achievement ${isUnlocked ? "achievement-unlocked" : ""}`}>
                  <span className="achievement-icon">{isUnlocked ? <Check size={15} /> : <Award size={15} />}</span>
                  <div>
                    <strong>{achievement.name}</strong>
                    <small>{achievement.description}</small>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel-section">
          <div className="section-bar">
            <span className="field-label"><Trophy size={13} /> Personal bests</span>
          </div>
          <ul className="best-times">
            {MAPS.map((map) => (
              <li key={map.id}>
                <span><span className="env-dot" style={{ background: map.theme.accent }} /> {map.name}{seenMaps.has(map.id) && <em>visited</em>}</span>
                <strong>{bestTimes[map.id] ? formatRaceTime(bestTimes[map.id]) : "—"}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="profile-columns">
        <section className="panel-section">
          <div className="section-bar">
            <span className="field-label"><Users size={13} /> Friends ({friends.length})</span>
          </div>
          <form className="friend-add-row" onSubmit={handleAddFriend}>
            <input
              className="text-input"
              type="text"
              placeholder="Add friend by username"
              value={friendName}
              maxLength={20}
              onChange={(event) => setFriendName(event.target.value)}
            />
            <button type="submit" className="btn btn-ice btn-small" disabled={friendBusy || !friendName.trim()}>
              <UserPlus size={14} /> Add
            </button>
          </form>
          {loadError && <p className="field-error" role="alert">{loadError}</p>}
          {friends.length === 0 ? (
            <p className="panel-hint">No friends yet. Add a racing buddy by their username to compare times on the Friends leaderboard.</p>
          ) : (
            <ul className="friend-list">
              {friends.map((friend) => (
                <li key={friend.userId}>
                  <span className="friend-avatar"><SkaterAvatar skaterId={skaterId} size={28} /></span>
                  <span className="friend-info">
                    <strong>{friend.displayName}</strong>
                    <small>Level {friend.level || 1} · {friend.xp || 0} XP</small>
                  </span>
                  <button type="button" className="icon-button" onClick={() => handleRemoveFriend(friend.userId)} aria-label={`Remove ${friend.displayName}`}>
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel-section">
          <div className="section-bar">
            <span className="field-label"><Save size={13} /> Account settings</span>
          </div>
          <form className="name-edit-form" onSubmit={handleSaveName}>
            <label className="field">
              <span className="field-label">In-game display name</span>
              <input
                className="text-input"
                type="text"
                value={displayName}
                maxLength={20}
                minLength={1}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-ice btn-small" disabled={nameBusy || !displayName.trim() || displayName.trim() === profile.displayName}>
              <Save size={14} /> {nameBusy ? "Saving…" : "Save name"}
            </button>
          </form>
          <div className="account-actions">
            <button
              type="button"
              className="btn btn-danger-ghost btn-small"
              onClick={() => { logout(); notify("Signed out. Guest racing still works.", "info"); }}
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
          <p className="panel-hint">
            Signed in as <b>{profile.displayName}</b>. Races you start from the menu now use the account's server-stored
            loadout and save ranked results automatically.
          </p>
        </section>
      </div>
    </div>
  );
}
