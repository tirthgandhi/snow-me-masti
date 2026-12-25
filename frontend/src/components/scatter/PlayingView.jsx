import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, Clock, Volume2, VolumeX } from "lucide-react";
import { SCATTER_CONFIG } from "@snow-me-masti/shared";
import AvatarBadge from "./AvatarBadge.jsx";
import { useRoom } from "../../hooks/useRoom.js";

const NUM_COLORS = ["#e63946", "#2563eb", "#16a34a", "#f59e0b", "#9333ea", "#ea580c"];

function startsWithLetter(text, letter) {
  const cleaned = text.trim().replace(/^["'([{\s]+/, "");
  if (!cleaned) return false;
  const target = letter.toLowerCase();
  if (cleaned.toLowerCase().startsWith(target)) return true;
  const stripped = cleaned.replace(/^(?:the|a|an)\s+/i, "").trim();
  return stripped.toLowerCase().startsWith(target);
}

function playBeep(freq = 880, duration = 0.07) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = playBeep.ctx || (playBeep.ctx = new AudioCtx());
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Audio not available — ignore.
  }
}

export default function PlayingView() {
  const { room, myPlayer, sendAnswers, setDone } = useRoom();
  const totalCategories = SCATTER_CONFIG.CATEGORIES_PER_ROUND;

  const [answers, setAnswers] = useState(() =>
    Array.from({ length: totalCategories }, (_, i) => room.myAnswers?.[i] || ""),
  );
  const answersRef = useRef(answers);
  const prevRoundRef = useRef(room.roundNumber);
  const flushedEndRef = useRef(false);
  const inputRefs = useRef([]);
  const [remainingMs, setRemainingMs] = useState(room.settings.durationSec * 1000);
  const [soundOn, setSoundOn] = useState(true);
  const lastBeepSecondRef = useRef(null);

  useEffect(() => {
    if (prevRoundRef.current !== room.roundNumber) {
      prevRoundRef.current = room.roundNumber;
      const blank = Array(totalCategories).fill("");
      setAnswers(blank);
      answersRef.current = blank;
      flushedEndRef.current = false;
    }
  }, [room.roundNumber, totalCategories]);

  useEffect(() => {
    const offset = (room.serverNow || Date.now()) - Date.now();
    const update = () => {
      const ms = Math.max(0, (room.phaseEndsAt || 0) - (Date.now() + offset));
      setRemainingMs(ms);
      const secs = Math.ceil(ms / 1000);
      if (ms <= 0 && !flushedEndRef.current) {
        flushedEndRef.current = true;
        sendAnswers(answersRef.current, true);
      }
      if (soundOn && secs <= 5 && secs > 0 && lastBeepSecondRef.current !== secs) {
        lastBeepSecondRef.current = secs;
        playBeep(secs <= 2 ? 1100 : 850, 0.09);
      }
    };
    update();
    const timer = window.setInterval(update, 150);
    return () => window.clearInterval(timer);
  }, [room.phaseEndsAt, room.serverNow, soundOn, sendAnswers]);

  useEffect(() => {
    const flushOnHide = () => sendAnswers(answersRef.current, true);
    window.addEventListener("beforeunload", flushOnHide);
    return () => window.removeEventListener("beforeunload", flushOnHide);
  }, [sendAnswers]);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const formattedTime = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const timerTone = secondsLeft <= 10 ? "timer-red" : secondsLeft <= 30 ? "timer-amber" : "timer-green";
  const timerPercent = Math.max(0, Math.min(100, (remainingMs / (room.settings.durationSec * 1000)) * 100));
  const filledCount = useMemo(() => answers.filter((a) => a.trim().length > 0).length, [answers]);
  const inputsLocked = myPlayer.done || remainingMs <= 0;

  function handleChange(index, value) {
    if (inputsLocked) return;
    const next = [...answersRef.current];
    next[index] = value;
    answersRef.current = next;
    setAnswers(next);
    sendAnswers(next);
  }

  function handleKeyDown(event, index) {
    if (event.key === "Enter") {
      event.preventDefault();
      sendAnswers(answersRef.current, true);
      if (index < totalCategories - 1) {
        inputRefs.current[index + 1]?.focus();
      } else {
        event.currentTarget.blur();
      }
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      inputRefs.current[Math.min(totalCategories - 1, index + 1)]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      inputRefs.current[Math.max(0, index - 1)]?.focus();
    }
  }

  return (
    <div className="playing-layout">
      <div className="playing-hud">
        <div className="hud-letter-block">
          <span className="hud-label">LETTER</span>
          <div className="hud-letter-tile">{room.letter}</div>
        </div>

        <div className="hud-center">
          <div className="hud-meta-row">
            <span className="round-pill">Round {room.roundNumber} / {room.totalRounds}</span>
            <span className="hud-progress-text">{filledCount} of {totalCategories} answered</span>
          </div>
          <div className={`hud-timer-bar ${timerTone}`}>
            <div className="hud-timer-fill" style={{ width: `${timerPercent}%` }} />
          </div>
          <div className={`hud-timer-clock ${timerTone} ${secondsLeft <= 10 ? "clock-pulse" : ""}`}>
            <Clock size={20} /> {formattedTime}
          </div>
        </div>

        <button
          type="button"
          className="sound-toggle-btn"
          onClick={() => setSoundOn((s) => !s)}
          title={soundOn ? "Mute countdown sound" : "Turn on countdown sound"}
          aria-label={soundOn ? "Mute sound" : "Enable sound"}
        >
          {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
      </div>

      <div className="playing-presence">
        {room.players.map((player) => (
          <div key={player.id} className={`presence-chip ${player.id === myPlayer.id ? "presence-me" : ""}`}>
            <AvatarBadge colorIndex={player.colorIndex} iconIndex={player.iconIndex} size="sm" />
            <span className="presence-name">{player.id === myPlayer.id ? "You" : player.name}</span>
            {player.done ? (
              <span className="presence-done">Done ✓</span>
            ) : (
              <span className="presence-count">{player.progress}/{totalCategories}</span>
            )}
          </div>
        ))}
      </div>

      <section className="answer-sheet">
        <div className="answer-sheet-header">
          <div>
            <h2>Scattergories Answer Sheet</h2>
            <p>Every answer must begin with <b className="inline-letter">{room.letter}</b> · Press Enter to jump to next row</p>
          </div>
          <div className="sheet-letter-stamp">{room.letter}</div>
        </div>

        <div className="answer-rows">
          {room.categories.map((category, index) => {
            const value = answers[index] || "";
            const nonEmpty = value.trim().length > 0;
            const letterOk = startsWithLetter(value, room.letter);
            return (
              <div key={index} className={`answer-row ${nonEmpty && letterOk ? "row-valid" : ""}`}>
                <span className="answer-num" style={{ backgroundColor: NUM_COLORS[index % NUM_COLORS.length] }}>
                  {index + 1}
                </span>
                <label className="answer-category" htmlFor={`ans-${index}`}>{category}</label>
                <div className="answer-input-wrap">
                  <input
                    ref={(el) => { inputRefs.current[index] = el; }}
                    id={`ans-${index}`}
                    type="text"
                    className={`answer-input ${nonEmpty ? (letterOk ? "input-letter-ok" : "input-letter-warn") : ""}`}
                    placeholder={`Starts with ${room.letter}…`}
                    maxLength={SCATTER_CONFIG.MAX_ANSWER_LENGTH}
                    disabled={inputsLocked}
                    autoComplete="off"
                    spellCheck
                    value={value}
                    onChange={(e) => handleChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, index)}
                    onBlur={() => sendAnswers(answersRef.current, true)}
                  />
                  {nonEmpty && (
                    <span className={`input-hint-badge ${letterOk ? "hint-ok" : "hint-warn"}`}>
                      {letterOk ? <Check size={14} /> : `${room.letter}?`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="answer-sheet-footer">
          {myPlayer.done ? (
            <div className="done-banner">
              <CheckCircle2 size={22} />
              <div>
                <strong>You marked yourself done!</strong>
                <span>Timer is still running — tap below to keep editing.</span>
              </div>
              <button type="button" className="chip-btn" onClick={() => setDone(false, answersRef.current)}>
                Keep editing
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="big-btn big-btn-green done-btn"
              onClick={() => setDone(true, answersRef.current)}
            >
              <Check size={22} /> Done! ({filledCount}/{totalCategories})
            </button>
          )}
          <p className="done-note">When everyone marks Done, scoring starts early. Your answers save automatically.</p>
        </div>
      </section>
    </div>
  );
}
