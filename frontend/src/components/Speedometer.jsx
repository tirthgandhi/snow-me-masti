import { Gauge } from "lucide-react";

export default function Speedometer({ speed, available = true }) {
  return (
    <div className="hud-speed" aria-label={available ? `Speed ${speed} kilometers per hour` : "Speed unavailable"}>
      <Gauge size={21} />
      <div><strong>{speed}</strong><span>{available ? "KM/H" : "—"}</span></div>
    </div>
  );
}
