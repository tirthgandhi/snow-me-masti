export default function PlayerAvatar({ initials, className = "", label }) {
  return (
    <span className={`player-avatar ${className}`} aria-label={label} aria-hidden={label ? undefined : true}>
      {initials}
    </span>
  );
}
