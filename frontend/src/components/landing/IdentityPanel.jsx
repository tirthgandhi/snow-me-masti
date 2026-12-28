import { BadgeCheck, Check, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import { RACE_CONFIG } from "@snow-me-masti/shared";
import SkaterPreview3D from "./SkaterPreview3D.jsx";

/**
 * Left-hand PLAYER IDENTITY glass panel: 3D skater preview, player-name
 * field with 3–16 letter/number/underscore validation, and confirm action.
 */
export default function IdentityPanel({
  name,
  onNameChange,
  nameError,
  confirmed,
  onConfirm,
  onBlurName,
  skater,
  onChangeSkater,
  accountName,
  nameLocked = false,
  submitting = false,
  inputRef,
}) {
  const trimmedLength = name.trim().length;
  const overLimit = name.length >= RACE_CONFIG.MAX_NAME_LENGTH;

  return (
    <section className="lp-identity glass-panel" aria-labelledby="identity-heading">
      <span className="eyebrow"><UserRound size={14} /> PLAYER IDENTITY</span>
      <h1 id="identity-heading" className="lp-identity-title">
        Who&apos;s carving <span>today?</span>
      </h1>
      <p className="lp-identity-sub">
        Choose your skater and lock in the name friends will see on the grid.
      </p>

      <div className="lp-identity-stage">
        <SkaterPreview3D skaterId={skater.id} className="lp-identity-preview" />
        <div className="lp-skater-tag">
          <span className="lp-skater-dot" style={{ background: skater.color }} />
          <span className="lp-skater-tag-text">
            <strong>{skater.name}</strong>
            <small>{skater.title}</small>
          </span>
        </div>
        <button type="button" className="lp-change-skater" onClick={onChangeSkater}>
          <RefreshCw size={14} /> Change skater
        </button>
      </div>

      <form
        className="lp-identity-form"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
        noValidate
      >
        <label className="field">
          <span className="field-label">Player Name</span>
          <div className={`lp-name-input ${nameError ? "lp-name-input-error" : ""} ${confirmed ? "lp-name-input-ok" : ""}`}>
            <UserRound size={18} aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              name="playerName"
              value={name}
              placeholder="Enter your player name"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={RACE_CONFIG.MAX_NAME_LENGTH}
              readOnly={nameLocked}
              aria-invalid={Boolean(nameError)}
              aria-describedby="identity-name-help identity-name-error"
              onChange={(event) => onNameChange(event.target.value)}
              onBlur={onBlurName}
            />
            <span className={`lp-name-count ${overLimit ? "lp-name-count-max" : ""}`}>
              {trimmedLength}/{RACE_CONFIG.MAX_NAME_LENGTH}
            </span>
          </div>
        </label>

        <p id="identity-name-help" className="lp-name-help">
          {nameLocked
            ? "Signed in — your account display name is used for races. Change it any time from Profile."
            : `${RACE_CONFIG.MIN_NAME_LENGTH}–${RACE_CONFIG.MAX_NAME_LENGTH} characters · letters, numbers and underscores only.`}
        </p>

        <p id="identity-name-error" className="lp-error" role="alert" aria-live="polite">
          {nameError || ""}
        </p>

        <button
          type="submit"
          className={`btn btn-ice btn-block lp-confirm ${confirmed && !nameError ? "lp-confirm-done" : ""}`}
          disabled={submitting}
        >
          {confirmed && !nameError ? (
            <><Check size={18} strokeWidth={3} /> Identity Confirmed</>
          ) : (
            <><ShieldCheck size={18} /> Confirm &amp; Continue</>
          )}
        </button>
      </form>

      {accountName ? (
        <p className="lp-account-note">
          <BadgeCheck size={15} /> Signed in as <b>{accountName}</b> · progress, coins and leaderboards are saved.
        </p>
      ) : (
        <p className="lp-account-note lp-account-guest">
          <ShieldCheck size={15} /> Playing as a guest — create an account from Profile to save progress.
        </p>
      )}
    </section>
  );
}
