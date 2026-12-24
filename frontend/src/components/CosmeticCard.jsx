function CosmeticCard({ item, index, selected, onSelect, kind }) {
  return (
    <button
      className={`cosmetic-option ${selected ? "cosmetic-option-selected" : ""}`}
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(item)}
    >
      <span className={`cosmetic-option-art cosmetic-art-${index % 6}`} style={{ "--item-color": item.color }}>
        {kind === "character" ? <span className="tiny-rider"><i /><b /></span> : <span className="tiny-sled"><i /></span>}
      </span>
      <span className="cosmetic-option-label"><b>{item.name}</b><small>{item.detail}</small></span>
      <span className="cosmetic-check" aria-hidden="true">{selected && "✓"}</span>
    </button>
  );
}

export function CharacterCard(props) {
  return <CosmeticCard {...props} kind="character" />;
}

export function SledCard(props) {
  return <CosmeticCard {...props} kind="sled" />;
}
