import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";

describe("application routes", () => {
  it("renders the single landing page with Create Room and Join Room options", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain("Create Room");
    expect(markup).toContain("Join Room");
    expect(markup).toContain("5-character");
    expect(markup).not.toContain("Explore routes");
    expect(markup).not.toContain("Leaderboard");
    expect(markup).not.toContain("Dashboard");
  });

  it("pre-fills a 5-character invite code from the query string", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/?code=k7p2a"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain('value="K7P2A"');
  });
});
