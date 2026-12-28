import { SKATERS, SKATER_BY_ID } from "@snow-me-masti/shared";

const STROKE = "#0b1b33";

function Ears({ kind, color, accent }) {
  switch (kind) {
    case "fox":
      return (
        <>
          <path d="M11 25 L17 4 L32 16 Z" fill={color} />
          <path d="M17 20 L19 10 L26 16 Z" fill={accent} stroke="none" />
          <path d="M53 25 L47 4 L32 16 Z" fill={color} />
          <path d="M47 20 L45 10 L38 16 Z" fill={accent} stroke="none" />
        </>
      );
    case "bunny":
      return (
        <>
          <ellipse cx="20" cy="12" rx="7" ry="16" fill={color} transform="rotate(-10 20 12)" />
          <ellipse cx="20" cy="12" rx="3" ry="10" fill={accent} stroke="none" transform="rotate(-10 20 12)" />
          <ellipse cx="44" cy="12" rx="7" ry="16" fill={color} transform="rotate(10 44 12)" />
          <ellipse cx="44" cy="12" rx="3" ry="10" fill={accent} stroke="none" transform="rotate(10 44 12)" />
        </>
      );
    case "bear":
      return (
        <>
          <circle cx="13" cy="20" r="9" fill={color} />
          <circle cx="13" cy="20" r="4" fill={accent} stroke="none" />
          <circle cx="51" cy="20" r="9" fill={color} />
          <circle cx="51" cy="20" r="4" fill={accent} stroke="none" />
        </>
      );
    case "lynx":
      return (
        <>
          <path d="M9 27 L13 3 L31 15 Z" fill={color} />
          <path d="M15 20 L17 10 L25 16 Z" fill={accent} stroke="none" />
          <path d="M55 27 L51 3 L33 15 Z" fill={color} />
          <path d="M49 20 L47 10 L39 16 Z" fill={accent} stroke="none" />
          <path d="M13 3 L10 -2 M51 3 L54 -2" fill="none" />
        </>
      );
    case "owl":
      return (
        <>
          <path d="M11 23 L14 8 L27 15 Z" fill={color} />
          <path d="M53 23 L50 8 L37 15 Z" fill={color} />
        </>
      );
    case "blaze":
      return (
        <path
          d="M32 2 C27 11 19 12 21 23 C26 21 28 18 29 15 C31 22 37 25 43 26 C44 17 39 10 32 2 Z"
          fill="#fde047"
        />
      );
    case "robot":
      return (
        <>
          <path d="M32 11 L32 3" fill="none" />
          <circle cx="32" cy="3" r="3.2" fill={accent} />
          <circle cx="8" cy="36" r="3" fill={accent} />
          <circle cx="56" cy="36" r="3" fill={accent} />
        </>
      );
    case "comet":
      return (
        <path
          d="M48 3 L50.7 9.3 L57.5 9.9 L52.3 14.4 L53.9 21 L48 17.5 L42.1 21 L43.7 14.4 L38.5 9.9 L45.3 9.3 Z"
          fill="#fde047"
          strokeWidth="2"
        />
      );
    case "penguin":
      return (
        <path d="M28 12 C29 7 35 7 36 12" fill={color} />
      );
    default:
      return null;
  }
}

function Hood({ kind, color }) {
  if (kind === "ghost") {
    return (
      <path
        d="M11 38 C11 17 21 9 32 9 C43 9 53 17 53 38 L53 55 C48 50 44 55 40 52 C36 48 33 56 28 53 C23 50 19 56 11 52 Z"
        fill={color}
      />
    );
  }
  if (kind === "robot") {
    return <rect x="9" y="13" width="46" height="42" rx="14" fill={color} />;
  }
  return <circle cx="32" cy="35" r="23" fill={color} />;
}

function Face({ kind, accent }) {
  if (kind === "robot") {
    return (
      <>
        <rect x="16" y="25" width="32" height="19" rx="6" fill={STROKE} />
        <circle cx="25" cy="34.5" r="3.2" fill={accent} stroke="none" />
        <circle cx="39" cy="34.5" r="3.2" fill={accent} stroke="none" />
        <path d="M27 47 L37 47" fill="none" strokeWidth="2.2" />
      </>
    );
  }
  if (kind === "owl") {
    return (
      <>
        <circle cx="25" cy="34" r="7" fill="#fef9c3" />
        <circle cx="39" cy="34" r="7" fill="#fef9c3" />
        <circle cx="25.5" cy="34.5" r="2.8" fill={STROKE} stroke="none" />
        <circle cx="38.5" cy="34.5" r="2.8" fill={STROKE} stroke="none" />
        <path d="M28 42 L36 42 L32 48 Z" fill="#fb923c" />
      </>
    );
  }
  return (
    <>
      <rect x="16" y="25" width="32" height="20" rx="10" fill="#f8fbff" />
      <circle cx="25.5" cy="34" r="3" fill={STROKE} stroke="none" />
      <circle cx="38.5" cy="34" r="3" fill={STROKE} stroke="none" />
      <circle cx="26.6" cy="32.8" r="1" fill="#ffffff" stroke="none" />
      <circle cx="39.6" cy="32.8" r="1" fill="#ffffff" stroke="none" />
      {(kind === "penguin") && <path d="M28 43 L36 43 L32 49 Z" fill="#fb923c" />}
      {(kind === "fox" || kind === "bunny" || kind === "bear" || kind === "lynx") && (
        <ellipse cx="32" cy="43.5" rx="3" ry="2.1" fill={STROKE} stroke="none" />
      )}
      {kind === "ghost" && (
        <path d="M27 42 Q32 46 37 42" fill="none" strokeWidth="2.2" />
      )}
    </>
  );
}

function Extras({ kind, color, accent }) {
  if (kind === "fox" || kind === "lynx") {
    return (
      <>
        <circle cx="20" cy="45" r="3.8" fill={accent} opacity="0.85" />
        <circle cx="44" cy="45" r="3.8" fill={accent} opacity="0.85" />
      </>
    );
  }
  if (kind === "comet") {
    return <path d="M16 20 L21 15 L26 20 L21 25 Z" fill="#fde047" strokeWidth="2" />;
  }
  if (kind === "blaze") {
    return (
      <>
        <path d="M11 28 C13 25 15 24 17 25" fill="none" />
        <path d="M53 28 C51 25 49 24 47 25" fill="none" />
      </>
    );
  }
  if (kind === "bear" || kind === "bunny") {
    return (
      <>
        <circle cx="19" cy="45" r="3.6" fill="#fb7185" opacity="0.55" />
        <circle cx="45" cy="45" r="3.6" fill="#fb7185" opacity="0.55" />
      </>
    );
  }
  if (kind === "penguin") {
    return <circle cx="19" cy="46" r="3.4" fill="#fb7185" opacity="0.5" stroke="none" />;
  }
  void color;
  return null;
}

export default function SkaterAvatar({ skaterId, size = 56, className = "" }) {
  const skater = SKATER_BY_ID[skaterId] || SKATERS[0];
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={`skater-avatar ${className}`.trim()}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke={STROKE} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        <Ears kind={skater.kind} color={skater.color} accent={skater.accent} />
        <Hood kind={skater.kind} color={skater.color} />
        <Face kind={skater.kind} accent={skater.accent} />
        <Extras kind={skater.kind} color={skater.color} accent={skater.accent} />
      </g>
    </svg>
  );
}
