import { ArrowRight, Clock3, Flag, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { DEMO_MODE, demoHistory } from "../data/game-data.js";
import { Badge, Button, EmptyState, PageHeading } from "../components/ui.jsx";

function ordinal(position) {
  if (position % 100 >= 11 && position % 100 <= 13) return `${position}TH PLACE`;
  const suffix = { 1: "ST", 2: "ND", 3: "RD" }[position % 10] || "TH";
  return `${position}${suffix} PLACE`;
}

export default function RaceHistoryPage() {
  return (
    <div className="page-container">
      <PageHeading eyebrow="EVERY RUN COUNTS" title="Race history." description="Your finishes, your times, your favorite lines." action={<Badge tone="blue">{DEMO_MODE ? "DEMO DATA" : "RACE LOG"}</Badge>} />
      {DEMO_MODE ? (
        <div className="history-list">
          {demoHistory.map((race) => (
            <Link className="history-card" to={`/results/${race.id}`} key={race.id}>
              <span className={`history-art route-art-${race.tone}`}><span>{race.position === 1 ? <Trophy size={19} /> : `#${race.position}`}</span></span>
              <span className="history-main"><b>{race.route}</b><small>{race.date} · Route finish</small></span>
              <span className={`history-place ${race.position === 1 ? "history-place-first" : ""}`}>{ordinal(race.position)}</span>
              <span className="history-time"><Clock3 size={15} /> {race.time}</span>
              <span className="history-xp">+{race.xp} XP</span>
              <span className="history-arrow"><ArrowRight size={17} /></span>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState icon={Flag} title="Your first finish is waiting" description="After a race, your results and route times will be collected here." action={<Button as="link" to="/rooms">Find a room</Button>} />
      )}
      <div className="history-footer"><span><Clock3 size={15} /> Showing recent races</span><Link to="/dashboard">Back to base camp <ArrowRight size={15} /></Link></div>
    </div>
  );
}
