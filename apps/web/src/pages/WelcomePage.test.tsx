import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WelcomePage } from "./WelcomePage.js";

describe("WelcomePage", () => {
  it("displays the application name", () => {
    render(<WelcomePage />);

    expect(
      screen.getByRole("heading", { name: "Task Management System" }),
    ).toBeInTheDocument();
  });
});
