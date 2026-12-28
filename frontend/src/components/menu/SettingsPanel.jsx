import { useEffect, useState } from "react";
import {
  Accessibility,
  Camera,
  Check,
  Eye,
  Gamepad2,
  Gauge,
  Keyboard,
  Monitor,
  RotateCcw,
  Speaker,
  Vibrate,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useGameStore } from "../../store/useGameStore.js";
import { QUALITY_PRESETS, SETTING_LIMITS } from "../../lib/settings.js";
import { KEY_ACTIONS, cloneKeybinds, keyLabel } from "../../lib/keybinds.js";
import { useToast } from "../../hooks/useToast.js";
import { gameAudio } from "../../audio/engine.js";

function SliderRow({ label, hint, value, min, max, step = 1, suffix = "", onChange, icon: Icon, onCommit }) {
  return (
    <label className="slider-row">
      <span className="slider-info">
        <strong>{Icon && <Icon size={14} />} {label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
      />
      <span className="slider-value">{value}{suffix}</span>
    </label>
  );
}

function ToggleRow({ label, hint, checked, onChange, icon: Icon }) {
  return (
    <button
      type="button"
      className={`toggle-row ${checked ? "toggle-row-on" : ""}`}
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
    >
      <span className="slider-info">
        <strong>{Icon && <Icon size={14} />} {label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span className="toggle-track" aria-hidden="true"><span className="toggle-thumb" /></span>
    </button>
  );
}

export default function SettingsPanel() {
  const settings = useGameStore((state) => state.settings);
  const setSetting = useGameStore((state) => state.setSetting);
  const setFullscreen = useGameStore((state) => state.setFullscreen);
  const setKeybind = useGameStore((state) => state.setKeybind);
  const resetKeybinds = useGameStore((state) => state.resetKeybinds);
  const resetSettings = useGameStore((state) => state.resetSettings);
  const { notify } = useToast();
  const [listening, setListening] = useState(null);
  const muted = settings.masterVolume <= 0;

  useEffect(() => {
    if (!listening) return undefined;
    const onKey = (event) => {
      if (event.repeat) return;
      event.preventDefault();
      event.stopPropagation();
      const { actionId, slot } = listening;
      if (event.code === "Escape") {
        setListening(null);
        return;
      }
      if (event.code === "Backspace" || event.code === "Delete") {
        setKeybind(actionId, slot, "");
      } else {
        setKeybind(actionId, slot, event.code);
        gameAudio.ui("confirm");
      }
      setListening(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, setKeybind]);

  async function handleFullscreen(enabled) {
    const result = await setFullscreen(enabled);
    if (!result.ok) notify(result.message || "Fullscreen was blocked by the browser.", "error");
  }

  function toggleMute() {
    setSetting("masterVolume", muted ? 80 : 0);
  }

  function commitPreview() {
    const current = useGameStore.getState().settings;
    gameAudio.ui("confirm");
    gameAudio.setVolumes({ master: current.masterVolume, music: current.musicVolume, effects: current.effectsVolume });
  }

  const binds = cloneKeybinds(settings.keybinds);

  return (
    <div className="settings-panel">
      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Monitor size={13} /> Graphics &amp; display</span>
          <span className="signed-pill">Saved instantly</span>
        </div>
        <div className="quality-grid" role="group" aria-label="Graphics quality preset">
          {Object.values(QUALITY_PRESETS).map((preset) => {
            const active = settings.quality === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className={`quality-card ${active ? "quality-card-active" : ""}`}
                onClick={() => setSetting("quality", preset.id)}
                aria-pressed={active}
              >
                <strong>{preset.label} {active && <Check size={13} />}</strong>
                <small>{preset.blurb}</small>
                <span className="quality-tags">
                  {preset.shadows ? "Shadows" : "No shadows"} · {Math.round(preset.particles * 100)}% FX · {preset.terrainSegments} terrain
                </span>
              </button>
            );
          })}
        </div>
        <SliderRow
          icon={Gauge}
          label="Resolution scale"
          hint="Render sharpness versus frame rate"
          value={settings.resolutionScale}
          min={SETTING_LIMITS.resolutionScale[0]}
          max={SETTING_LIMITS.resolutionScale[1]}
          step={5}
          suffix="%"
          onChange={(value) => setSetting("resolutionScale", value)}
          onCommit={commitPreview}
        />
        <ToggleRow
          icon={Monitor}
          label="Fullscreen"
          hint="Use the browser fullscreen API (Esc exits)"
          checked={settings.fullscreen}
          onChange={handleFullscreen}
        />
        <SliderRow
          icon={Accessibility}
          label="UI scale"
          hint="Scale menus, HUD and panels"
          value={settings.uiScale}
          min={SETTING_LIMITS.uiScale[0]}
          max={SETTING_LIMITS.uiScale[1]}
          step={5}
          suffix="%"
          onChange={(value) => setSetting("uiScale", value)}
        />
        <ToggleRow
          icon={Eye}
          label="Reduced motion"
          hint="Tone down camera shake and speed feel effects"
          checked={settings.reducedMotion}
          onChange={(value) => setSetting("reducedMotion", value)}
        />
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Speaker size={13} /> Audio</span>
          <button type="button" className="btn btn-ghost btn-small" onClick={toggleMute}>
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />} {muted ? "Unmute" : "Mute"}
          </button>
        </div>
        <SliderRow
          icon={Volume2}
          label="Master volume"
          value={settings.masterVolume}
          min={SETTING_LIMITS.masterVolume[0]}
          max={SETTING_LIMITS.masterVolume[1]}
          suffix="%"
          onChange={(value) => setSetting("masterVolume", value)}
          onCommit={commitPreview}
        />
        <SliderRow
          label="Music volume"
          hint="Synthwave snow soundtrack"
          value={settings.musicVolume}
          min={SETTING_LIMITS.musicVolume[0]}
          max={SETTING_LIMITS.musicVolume[1]}
          suffix="%"
          onChange={(value) => setSetting("musicVolume", value)}
          onCommit={commitPreview}
        />
        <SliderRow
          label="Effects volume"
          hint="Wind, carving, boost, UI and countdown cues"
          value={settings.effectsVolume}
          min={SETTING_LIMITS.effectsVolume[0]}
          max={SETTING_LIMITS.effectsVolume[1]}
          suffix="%"
          onChange={(value) => setSetting("effectsVolume", value)}
          onCommit={commitPreview}
        />
        <p className="panel-hint">All audio is synthesized live with the Web Audio API — no sound files to download.</p>
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Camera size={13} /> Camera &amp; controls</span>
        </div>
        <SliderRow
          icon={Camera}
          label="Camera sensitivity"
          hint="Follow speed and free-look turn rate"
          value={settings.cameraSensitivity}
          min={SETTING_LIMITS.cameraSensitivity[0]}
          max={SETTING_LIMITS.cameraSensitivity[1]}
          suffix="%"
          onChange={(value) => setSetting("cameraSensitivity", value)}
        />
        <SliderRow
          icon={Gamepad2}
          label="Mouse sensitivity"
          hint="Right-drag free-look speed"
          value={settings.mouseSensitivity}
          min={SETTING_LIMITS.mouseSensitivity[0]}
          max={SETTING_LIMITS.mouseSensitivity[1]}
          suffix="%"
          onChange={(value) => setSetting("mouseSensitivity", value)}
        />
        <ToggleRow
          icon={Vibrate}
          label="Vibration"
          hint="Short haptic pulse on jumps, landings, boosts and crashes (supported devices)"
          checked={settings.vibration}
          onChange={(value) => setSetting("vibration", value)}
        />
      </section>

      <section className="panel-section">
        <div className="section-bar">
          <span className="field-label"><Keyboard size={13} /> Keyboard bindings</span>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              resetKeybinds();
              setListening(null);
              notify("Key bindings reset to defaults.", "success");
            }}
          >
            <RotateCcw size={14} /> Reset keys
          </button>
        </div>
        <p className="panel-hint">
          Click a key slot, then press the new key. Escape cancels the capture; Backspace or Delete clears the slot.
          Binding a key already in use swaps the two actions automatically.
        </p>
        <div className="keybind-list">
          {KEY_ACTIONS.map((action) => (
            <div key={action.id} className="keybind-row">
              <span className="keybind-info">
                <strong>{action.label}</strong>
                <small>{action.hint}</small>
              </span>
              <span className="keybind-slots">
                {[0, 1].map((slot) => {
                  const isListening = listening?.actionId === action.id && listening?.slot === slot;
                  const code = binds[action.id]?.[slot] || "";
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={`keybind-slot ${isListening ? "keybind-slot-listening" : ""} ${!code ? "keybind-slot-empty" : ""}`}
                      onClick={() => setListening(isListening ? null : { actionId: action.id, slot })}
                      aria-label={`Rebind ${action.label} ${slot === 0 ? "primary" : "secondary"} key`}
                    >
                      {isListening ? "Press a key…" : code ? keyLabel(code) : "Unbound"}
                    </button>
                  );
                })}
              </span>
            </div>
          ))}
        </div>
        <div className="settings-reset-row">
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              resetSettings();
              notify("Settings reset (graphics quality and fullscreen kept).", "success");
            }}
          >
            <RotateCcw size={14} /> Reset all settings
          </button>
        </div>
      </section>
    </div>
  );
}
