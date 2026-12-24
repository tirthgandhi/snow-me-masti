import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";

describe("application routes", () => {
  it("renders the initial home page", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain("RIDE THE SNOW.");
    expect(markup).toContain("RULE THE RACE.");
    expect(markup).toContain("Explore routes");
  });

  it.each([
    ["/routes", "Find your line."],
    ["/login", "Welcome back."],
    ["/register", "Create your rider."],
    ["/forgot-password", "Reset your password."],
    ["/dashboard", "YOUR BASE CAMP"],
    ["/profile", "Profile"],
    ["/rooms/create", "Build your starting gate."],
    ["/rooms/join", "Meet them"],
    ["/rooms", "Find a room."],
    ["/lobby/FROST7", "starting gate"],
    ["/customize/character", "Show them your style."],
    ["/customize/sled", "Make the sled yours."],
    ["/leaderboard", "The leaderboard."],
    ["/history", "Race history."],
    ["/game/preview", "RACE SESSION NOT CONNECTED"],
    ["/results/preview", "Race result unavailable"],
  ])("resolves %s", (path, expectedContent) => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain(expectedContent);
  });
});
