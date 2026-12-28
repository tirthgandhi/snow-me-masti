import { useMemo } from "react";

export default function Snowfall({ count = 24, className = "" }) {
  const flakes = useMemo(
    () => Array.from({ length: count }, (_, index) => {
      const seed = (index * 9301 + 49297) % 233280;
      const ratio = seed / 233280;
      return {
        left: `${(index * 37 + 11) % 100}%`,
        delay: `${-(ratio * 14).toFixed(2)}s`,
        duration: `${(8 + ratio * 9).toFixed(2)}s`,
        size: `${(4 + ((index * 7) % 9)).toFixed(1)}px`,
        opacity: 0.25 + ((index * 13) % 55) / 100,
      };
    }),
    [count],
  );

  return (
    <div className={`snowfall ${className}`.trim()} aria-hidden="true">
      {flakes.map((flake, index) => (
        <span
          key={index}
          className="snowflake"
          style={{
            left: flake.left,
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
        />
      ))}
    </div>
  );
}
