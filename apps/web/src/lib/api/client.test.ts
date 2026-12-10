import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("../../features/auth/session.js", () => ({
  getAccessToken: vi.fn(),
  refreshAccessToken: vi.fn(),
}));

import { getAccessToken, refreshAccessToken } from "../../features/auth/session.js";
import { protectedRequest } from "./client.js";

const responseSchema = z.object({ success: z.boolean() });

function unauthorizedResponse(): Response {
  return new Response(
    JSON.stringify({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    }),
    {
      status: 401,
      headers: { "Content-Type": "application/json" },
    },
  );
}

describe("protected API requests", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    vi.mocked(getAccessToken).mockReturnValue("expired-access-token");
    vi.mocked(refreshAccessToken).mockResolvedValue("refreshed-access-token");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("refreshes after 401 and retries once with the new access token", async () => {
    fetchMock.mockResolvedValueOnce(unauthorizedResponse()).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(protectedRequest("/private", responseSchema)).resolves.toEqual({
      success: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(refreshAccessToken).toHaveBeenCalledOnce();
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer expired-access-token",
    );
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer refreshed-access-token",
    );
  });

  it("does not refresh or retry again when the retried request is unauthorized", async () => {
    fetchMock
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(unauthorizedResponse());

    await expect(protectedRequest("/private", responseSchema)).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(refreshAccessToken).toHaveBeenCalledOnce();
  });
});
