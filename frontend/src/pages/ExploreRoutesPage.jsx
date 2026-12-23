import { useMemo, useState } from "react";
import { Mountain, Search } from "lucide-react";
import RouteCard from "../components/RouteCard.jsx";
import { PageHeading, SelectField, TextField } from "../components/ui.jsx";
import { routes } from "../data/game-data.js";

export default function ExploreRoutesPage() {
  const [difficulty, setDifficulty] = useState("all");
  const [query, setQuery] = useState("");
  const visibleRoutes = useMemo(() => routes.filter((route) => (
    (difficulty === "all" || route.difficulty.toLowerCase() === difficulty)
    && route.name.toLowerCase().includes(query.toLowerCase())
  )), [difficulty, query]);

  return (
    <div className="page-container">
      <PageHeading
        eyebrow="THE MOUNTAIN IS YOURS"
        title="Find your line."
        description="Six winter trails. Different lines, different stories. Which one are you dropping into?"
      />
      <div className="route-controls">
        <TextField label="Search routes" name="route-search" placeholder="Try Frozen River…" value={query} onChange={(event) => setQuery(event.target.value)} />
        <SelectField label="Difficulty" name="route-difficulty" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="all">All difficulties</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
        </SelectField>
      </div>
      <div className="route-grid">
        {visibleRoutes.map((route) => <RouteCard key={route.id} route={route} />)}
      </div>
      {!visibleRoutes.length && (
        <div className="empty-state"><Mountain size={24} /><h3>No routes found</h3><p>Try another name or difficulty.</p></div>
      )}
      <p className="preview-note"><Search size={14} /> Route details are preview content until the route catalog API is connected.</p>
    </div>
  );
}
