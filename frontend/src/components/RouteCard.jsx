import { ArrowUpRight, Clock3, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "./ui.jsx";

export default function RouteCard({ route, compact = false }) {
  return (
    <article className={`route-card ${compact ? "route-card-compact" : ""}`} id={route.id}>
      <Link className={`route-art route-art-${route.tone}`} to={`/routes#${route.id}`} aria-label={`View ${route.name}`}>
        <span className="route-art-label"><MapPin size={14} /> {route.environment}</span>
        <span className="route-art-index">{String(route.id).slice(0, 2).toUpperCase()}</span>
      </Link>
      <div className="route-card-body">
        <div className="route-card-heading">
          <div>
            <Badge tone={route.difficulty.toLowerCase()}>{route.difficulty}</Badge>
            <h3>{route.name}</h3>
          </div>
          <span className="route-distance">{route.distance}</span>
        </div>
        {!compact && <p>{route.description}</p>}
        <div className="route-card-meta">
          <span><Clock3 size={14} /> Best {route.bestTime}</span>
          <Link className="round-arrow" to={`/routes#${route.id}`} aria-label={`Explore ${route.name}`}>
            <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
    </article>
  );
}
