import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "./health.js";

describe("healthResponseSchema", () => {
  it("accepts the healthy response shape", () => {
    expect(healthResponseSchema.parse({ status: "ok" })).toEqual({
      status: "ok",
    });
  });

  it("rejects an unexpected status", () => {
    expect(healthResponseSchema.safeParse({ status: "unavailable" }).success).toBe(false);
  });
});
