import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api/transport.js";
import type { PublicUserResponse, RefreshResponse } from "@task-management/contracts";

vi.mock("./auth.api.js", () => ({
  fetchAuthenticatedUser: vi.fn(),
  loginWithPassword: vi.fn(),
  logoutFromServer: vi.fn(),
  refreshAuthentication: vi.fn(),
  registerWithPassword: vi.fn(),
}));

const user: PublicUserResponse = {
  id: "c2d2e8bf-723a-4a75-8797-000000000001",
  email: "session@example.test",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const refreshResponse: RefreshResponse = {
  accessToken: "synthetic-access-token",
  tokenType: "Bearer",
  expiresIn: 900,
  csrfToken: "synthetic-csrf-token",
};

describe("browser session coordination", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it("coalesces overlapping refresh requests in one tab", async () => {
    const authApi = await import("./auth.api.js");
    const session = await import("./session.js");
    vi.mocked(authApi.refreshAuthentication).mockResolvedValue(refreshResponse);
    vi.mocked(authApi.fetchAuthenticatedUser).mockResolvedValue(user);

    const results = await Promise.all([
      session.refreshAccessToken(null),
      session.refreshAccessToken(null),
    ]);

    expect(results).toEqual([refreshResponse.accessToken, refreshResponse.accessToken]);
    expect(authApi.refreshAuthentication).toHaveBeenCalledOnce();
    expect(authApi.fetchAuthenticatedUser).toHaveBeenCalledOnce();
    expect(session.getSessionSnapshot()).toMatchObject({
      status: "authenticated",
      user,
    });
  });

  it("does not restore a refresh response after logout wins the race", async () => {
    const authApi = await import("./auth.api.js");
    const session = await import("./session.js");
    let resolveRefresh: ((response: RefreshResponse) => void) | undefined;
    vi.mocked(authApi.refreshAuthentication).mockReturnValue(
      new Promise((resolve) => {
        resolveRefresh = resolve;
      }),
    );
    vi.mocked(authApi.logoutFromServer).mockResolvedValue(undefined);

    const refresh = session.refreshAccessToken(null);
    await session.logoutSession();
    resolveRefresh?.(refreshResponse);

    await expect(refresh).rejects.toThrow(
      "The session changed while refresh was in progress.",
    );
    expect(session.getSessionSnapshot()).toMatchObject({
      status: "unauthenticated",
      user: null,
    });
    expect(session.getAccessToken()).toBeNull();
    expect(authApi.fetchAuthenticatedUser).not.toHaveBeenCalled();
  });

  it("clears invalid refresh sessions without exposing the server error", async () => {
    const authApi = await import("./auth.api.js");
    const session = await import("./session.js");
    vi.mocked(authApi.refreshAuthentication).mockRejectedValue(
      new ApiError(401, "INVALID_REFRESH_TOKEN", "Invalid refresh token."),
    );

    await session.initializeSession();

    expect(session.getSessionSnapshot()).toMatchObject({
      status: "unauthenticated",
      user: null,
    });
    expect(session.getAccessToken()).toBeNull();
  });
});
