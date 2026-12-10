import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api/transport.js";
import { useAuth } from "./AuthContext.js";
import { LoginPage } from "./LoginPage.js";
import { RegisterPage } from "./RegisterPage.js";

vi.mock("./AuthContext.js", () => ({
  useAuth: vi.fn(),
}));

const loginMock = vi.fn();
const registerMock = vi.fn();

function renderPage(page: ReactNode) {
  return render(<MemoryRouter>{page}</MemoryRouter>);
}

describe("authentication forms", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      status: "unauthenticated",
      user: null,
      notice: null,
      login: loginMock,
      register: registerMock,
      logout: vi.fn().mockResolvedValue(true),
    });
  });

  it("rejects malformed login input before calling the API", async () => {
    const user = userEvent.setup();
    renderPage(<LoginPage />);

    await user.type(screen.getByLabelText("Email address"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "password-value");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Invalid email address")).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("uses a non-enumerating message for rejected credentials", async () => {
    const user = userEvent.setup();
    loginMock.mockRejectedValueOnce(
      new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password."),
    );
    renderPage(<LoginPage />);

    await user.type(screen.getByLabelText("Email address"), "person@example.test");
    await user.type(screen.getByLabelText("Password"), "correct-horse-battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("The email or password is incorrect."),
    ).toBeInTheDocument();
    expect(loginMock).toHaveBeenCalledOnce();
  });

  it("requires matching registration passwords before account creation", async () => {
    const user = userEvent.setup();
    renderPage(<RegisterPage />);

    await user.type(screen.getByLabelText("Email address"), "new@example.test");
    await user.type(screen.getByLabelText("Password"), "a-long-password");
    await user.type(screen.getByLabelText("Confirm password"), "another-password");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it("submits valid registration without the confirmation-only field", async () => {
    const user = userEvent.setup();
    registerMock.mockResolvedValueOnce(undefined);
    renderPage(<RegisterPage />);

    await user.type(screen.getByLabelText("Email address"), "new@example.test");
    await user.type(screen.getByLabelText("Password"), "a-long-password");
    await user.type(screen.getByLabelText("Confirm password"), "a-long-password");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith({
        email: "new@example.test",
        password: "a-long-password",
      });
    });
  });

  it("allows revealing and hiding the password field", async () => {
    const user = userEvent.setup();
    renderPage(<LoginPage />);
    const password = screen.getByLabelText("Password");

    expect(password).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });
});
