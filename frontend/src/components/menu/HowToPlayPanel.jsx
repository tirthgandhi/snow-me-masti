import {
  Compass,
  Gauge,
  KeyRound,
  Mountain,
  Snowflake,
  Sparkles,
  Timer,
  Wind,
  Zap,
} from "lucide-react";
import {
  GAME_MODES,
  MAPS,
  SKATER_KINDS,
  SURFACES,
} from "@snow-me-masti/shared";
import { useGameStore } from "../../store/useGameStore.js";
import { KEY_ACTIONS, keyLabel } from "../../lib/keybinds.js";

const SURFACE_TIPS = [
  ["packed", "Packed snow", "Balanced grip and glide — the default racing line."],
  ["fresh", "Fresh powder", "Deep snow scrubs speed and sprays hard; stay on the ribbon."],
  ["ice", "Glassy ice", "Fast but slippery: steer early and feather the throttle."],
  ["rough", "Rough snow", "Heavy drag, slow acceleration. Drifting costs more here."],
  ["off", "Off trail", "Deep drift snow outside the ribbon kills speed — carve back on."],
];

export default function HowToPlayPanel() {
  const keybinds = useGameStore((state) => state.settings.keybinds);
  const paired = (actionId) => {
    const pair = keybinds[actionId] || [];
    const keys = pair.filter(Boolean).map(keyLabel);
    return keys.length ? keys : ["—"];
  };

  return (
    <div className="howto-panel">
      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><KeyRound size={13} /> Controls (remappable in Settings)</span>
        </div>
        <div className="controls-grid">
          {KEY_ACTIONS.map((action) => (
            <div key={action.id} className="control-row">
              <span className="control-keys">
                {paired(action.id).map((label) => <kbd key={label}>{label}</kbd>)}
              </span>
              <span className="control-text">
                <strong>{action.label}</strong>
                <small>{action.hint}</small>
              </span>
            </div>
          ))}
          <div className="control-row">
            <span className="control-keys"><kbd>Esc</kbd></span>
            <span className="control-text"><strong>Pause</strong><small>Open the pause menu and coast safely</small></span>
          </div>
          <div className="control-row">
            <span className="control-keys"><kbd>V</kbd></span>
            <span className="control-text"><strong>Camera</strong><small>Cycle Chase / Wide / Close views</small></span>
          </div>
          <div className="control-row">
            <span className="control-keys"><kbd>Right-drag</kbd></span>
            <span className="control-text"><strong>Free look</strong><small>Swing the chase camera around your racer</small></span>
          </div>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Wind size={13} /> Snow physics you can feel</span>
        </div>
        <div className="tip-grid">
          <div className="tip-card">
            <span className="tip-icon"><Mountain size={18} /></span>
            <h3>Slopes matter</h3>
            <p>Gravity pulls you downhill along the gradient (<code>a = g·sin θ − μ·g·cos θ</code>). Steep chutes are fast; climbs scrub momentum.</p>
          </div>
          <div className="tip-card">
            <span className="tip-icon"><Wind size={18} /></span>
            <h3>Drift &amp; carve</h3>
            <p>Hold Drift while steering to swing the tail out for tighter turns and bonus style stats. Grip depends on your skater, sled and surface.</p>
          </div>
          <div className="tip-card">
            <span className="tip-icon"><Zap size={18} /></span>
            <h3>Boost pads &amp; slipstream</h3>
            <p>Ride over glowing yellow pads for a burst of speed. Tuck close behind a rival to draft, then slingshot past on the straight.</p>
          </div>
          <div className="tip-card">
            <span className="tip-icon"><Snowflake size={18} /></span>
            <h3>Jump &amp; land</h3>
            <p>Jumping costs stamina; landing cleanly keeps your speed. Hit a ramp with pace to fly — land nose-straight or scrub speed.</p>
          </div>
          <div className="tip-card">
            <span className="tip-icon"><Gauge size={18} /></span>
            <h3>Collisions knock back</h3>
            <p>Bumping racers or obstacles transfers momentum. Protect your line, and use knockback to disengage from a crowd.</p>
          </div>
          <div className="tip-card">
            <span className="tip-icon"><Sparkles size={18} /></span>
            <h3>Checkpoints &amp; laps</h3>
            <p>Cross all three gates (25%, 50%, 75%) and the start/finish arch in order. Missing a gate means the lap won't count.</p>
          </div>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Snowflake size={13} /> Five winter environments</span>
        </div>
        <div className="env-list">
          {MAPS.map((map) => (
            <div key={map.id} className="env-row">
              <span className="env-dot" style={{ background: map.theme.accent }} />
              <div>
                <strong>{map.name}</strong>
                <p>{map.tagline} <em>{map.weather.label} · {map.weather.timeOfDay}</em></p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Compass size={13} /> Game modes &amp; surfaces</span>
        </div>
        <div className="grid-two">
          <ul className="plain-list">
            {Object.values(GAME_MODES).map((mode) => (
              <li key={mode.id}><strong>{mode.label}</strong> — {mode.blurb} {mode.ranked ? "Ranked: XP, coins and leaderboards." : "Unranked: no pressure, no timer."}</li>
            ))}
          </ul>
          <ul className="plain-list">
            {SURFACE_TIPS.map(([id, label, tip]) => (
              <li key={id}><strong style={{ color: SURFACES[id].color }}>{label}</strong> — {tip}</li>
            ))}
            <li><strong><Timer size={13} /> Skaters</strong> — {SKATER_KINDS.length} animal archetypes with unique speed, acceleration and grip stats.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
