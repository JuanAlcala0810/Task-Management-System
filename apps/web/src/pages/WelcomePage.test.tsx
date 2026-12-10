import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { WelcomePage } from "./WelcomePage.js";

describe("WelcomePage", () => {
  it("displays the application name", () => {
    render(
      <MemoryRouter>
        <WelcomePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: "Make space for your best work." }),
    ).toBeInTheDocument();
  });
});
