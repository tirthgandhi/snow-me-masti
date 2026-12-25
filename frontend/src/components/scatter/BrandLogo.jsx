const TILE_COLORS = ["#e63946", "#2563eb", "#f59e0b", "#16a34a", "#9333ea", "#ea580c", "#e63946"];
const TILE_TILTS = [-7, 5, -4, 6, -5, 4, -6];

export default function BrandLogo({ small = false }) {
  const letters = "SCATTER".split("");
  return (
    <div className={`brand-logo ${small ? "brand-logo-small" : ""}`} aria-label="Scatter Masti">
      <div className="brand-tiles" aria-hidden="true">
        {letters.map((letter, index) => (
          <span
            key={`${letter}-${index}`}
            className="brand-tile"
            style={{
              backgroundColor: TILE_COLORS[index % TILE_COLORS.length],
              transform: `rotate(${TILE_TILTS[index]}deg)`,
            }}
          >
            {letter}
          </span>
        ))}
      </div>
      <div className="brand-subtitle-row">
        <span className="brand-masti">MASTI</span>
        <span className="brand-tag">Classic Categories Party</span>
      </div>
    </div>
  );
}
