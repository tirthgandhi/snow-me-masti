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
});
