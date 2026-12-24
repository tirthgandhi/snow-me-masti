export default function Minimap({ routeName, completed = 0, total = 5 }) {
  return (
    <div className="game-minimap" aria-label={`${routeName} route minimap`}>
      <div className="minimap-label">{routeName.toUpperCase()} <span>{String(completed).padStart(2, "0")} / {String(total).padStart(2, "0")}</span></div>
      <svg viewBox="0 0 140 90" role="img" aria-label="Simplified route map">
        <path d="M18 73 C30 65 33 44 55 48 S75 73 89 57 S93 30 121 20" fill="none" stroke="#31536d" strokeWidth="13" strokeLinecap="round" />
        <path d="M18 73 C30 65 33 44 55 48 S75 73 89 57 S93 30 121 20" fill="none" stroke="#a7e8ff" strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" />
        <circle cx="18" cy="73" r="5" fill="#fff" /><circle cx="89" cy="57" r="4" fill="#55c7f7" /><circle cx="121" cy="20" r="5" fill="#fb756c" />
      </svg>
    </div>
  );
}
