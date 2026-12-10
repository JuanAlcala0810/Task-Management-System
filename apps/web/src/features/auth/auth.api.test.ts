import { afterEach, describe, expect, it, vi } from "vitest";
import { loginWithPassword } from "./auth.api.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser authentication API", () => {
  it("obtains a credentialed CSRF token before posting credentials", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: "synthetic-csrf-token" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: "c2d2e8bf-723a-4a75-8797-000000000001",
              email: "person@example.test",
              createdAt: "2026-01-01T00:00:00Z",
            },
            accessToken: "synthetic-access-token",
            tokenType: "Bearer",
            expiresIn: 900,
            csrfToken: "rotated-csrf-token",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await loginWithPassword({
      email: "person@example.test",
      password: "synthetic-password",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const csrfRequest = fetchMock.mock.calls[0];
    const loginRequest = fetchMock.mock.calls[1];
    expect(csrfRequest?.[0]).toContain("/api/v1/auth/csrf");
    expect(csrfRequest?.[1]?.credentials).toBe("include");
    expect(loginRequest?.[0]).toContain("/api/v1/auth/login");
    expect(loginRequest?.[1]?.credentials).toBe("include");
    expect(new Headers(loginRequest?.[1]?.headers).get("X-CSRF-Token")).toBe(
      "synthetic-csrf-token",
    );
    expect(JSON.parse(String(loginRequest?.[1]?.body))).toEqual({
      email: "person@example.test",
      password: "synthetic-password",
    });
  });
});
