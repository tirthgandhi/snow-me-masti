import { Snowflake } from "lucide-react";

export default function BrandLogo({ compact = false, className = "" }) {
  return (
    <div className={`brand ${compact ? "brand-compact" : ""} ${className}`.trim()} aria-label="Snow Me Masti">
      <span className="brand-mark" aria-hidden="true">
        <Snowflake size={compact ? 19 : 25} strokeWidth={2.6} />
      </span>
      <span className="brand-words">
        <span className="brand-name">
          SNOW ME <em>MASTI</em>
        </span>
        {!compact && <span className="brand-sub">Multiplayer snow-skate racing</span>}
      </span>
    </div>
  );
}
