import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";

describe("application routes", () => {
  it("renders the landing identity panel with Create Room and Join Room cards", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain("PLAYER IDENTITY");
    expect(markup).toContain("Enter your player name");
    expect(markup).toContain("Confirm &amp; Continue");
    expect(markup).toContain("CREATE ROOM");
    expect(markup).toContain("Create your own snow racing room and invite your friends.");
    expect(markup).toContain("JOIN ROOM");
    expect(markup).toContain("Join your friends and compete in exciting snow races.");
    expect(markup).not.toContain("Scattergories");
  });

  it("opens the Join Room step and pre-fills a SNOW-#### invite code", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/?code=SNOW-4821"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain("JOIN ROOM");
    expect(markup).toContain("SNOW-");
    expect(markup).toContain('value="4821"');
  });

  it("accepts a bare 4-digit room code in the invite query", () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/?code=7314"]}>
        <App />
      </MemoryRouter>,
    );

    expect(markup).toContain('value="7314"');
  });
});
